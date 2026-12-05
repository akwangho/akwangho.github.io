#!/usr/bin/env python3
"""Align the 100 selected Eat More Vegetables lines and rebuild their audio clips."""
from __future__ import annotations

import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "assets/eat-more-vegetables"
DATA_PATH = DATA_DIR / "sentences.json"
ASR_PATH = ROOT / "scripts/.cache/dfgUcVVO-KI.json"
WAV_PATH = ROOT / "scripts/.cache/dfgUcVVO-KI-source.wav"
SRT_PATH = ROOT / "eng/sub/2026-12-04-eat-more-vegetables-shadowing-100.srt"


def tokens(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower().replace("'", ""))


def timestamp(seconds: float) -> str:
    ms = round(seconds * 1000)
    hours, ms = divmod(ms, 3_600_000)
    minutes, ms = divmod(ms, 60_000)
    secs, ms = divmod(ms, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}"


def align(data: dict, asr: dict) -> None:
    # The cached ASR pass duplicated "raw vegetables" and invented a "But" at
    # the start of this line. Fresh large-v3 and medium.en passes both confirm
    # the source audio says the full sentence below, starting around 612.1.
    row99 = data["sentences"][98]
    row99.update(text="I know my mom says that raw vegetables are like eating grass.",
                 zh="我知道我媽說生蔬菜吃起來像在吃草。", focus="grass",
                 source={"start": 612.08, "end": 616.64})
    # The auto-caption-only "I love corn" has no intelligible speech in its
    # clip. Replace it with a complete, independently confirmed corn sentence.
    row61 = data["sentences"][60]
    row61.update(text="Such as carrots, cabbage, and corn.",
                 zh="例如紅蘿蔔、高麗菜和玉米。", focus="corn",
                 source={"start": 1189.85, "end": 1193.09})

    words = [w for segment in asr["segments"] for w in segment.get("words", [])
             if w.get("start") is not None and w.get("end") is not None and tokens(w["word"])]
    word_tokens = [tokens(w["word"])[0] for w in words]
    unmatched = []
    for row in data["sentences"]:
        if row["id"] == 99:
            continue
        target = tokens(row["text"])
        candidates = []
        for i in range(len(words) - len(target) + 1):
            if word_tokens[i:i + len(target)] == target:
                start, end = words[i]["start"], words[i + len(target) - 1]["end"]
                old_mid = (row["source"]["start"] + row["source"]["end"]) / 2
                candidates.append((abs((start + end) / 2 - old_mid), start, end))
        nearby = [c for c in candidates if c[0] < 20]
        if nearby:
            _, start, end = min(nearby)
            row["source"] = {"start": round(start, 3), "end": round(end, 3)}
        else:
            unmatched.append(row["id"])
    # One short interjection is present in YouTube's original caption track but
    # omitted by Whisper. Keep its original caption timing, with a little more
    # room before "Ah" so its initial sound is not clipped.
    if unmatched != [8]:
        raise RuntimeError(f"Unexpected unaligned rows: {unmatched}")
    data["sentences"][7]["source"] = {"start": 47.95, "end": 51.94}


def cut_one(row: dict) -> None:
    start = max(0, row["source"]["start"] - 0.08)
    end = min(1440, row["source"]["end"] + 0.18)
    row["duration"] = round(end - start, 3)
    base = DATA_DIR / "audio" / f"{row['id']:03d}"
    commands = [
        ["ffmpeg", "-v", "error", "-y", "-ss", f"{start:.3f}", "-to", f"{end:.3f}",
         "-i", str(WAV_PATH), "-vn", "-ac", "1", "-ar", "48000", "-c:a", "libopus",
         "-b:a", "32k", str(base.with_suffix(".webm"))],
        ["ffmpeg", "-v", "error", "-y", "-ss", f"{start:.3f}", "-to", f"{end:.3f}",
         "-i", str(WAV_PATH), "-vn", "-ac", "1", "-ar", "44100", "-c:a", "aac",
         "-b:a", "64k", str(base.with_suffix(".m4a"))],
    ]
    for command in commands:
        subprocess.run(command, check=True)


def main() -> None:
    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    asr = json.loads(ASR_PATH.read_text(encoding="utf-8"))
    if len(data["sentences"]) != 100:
        raise ValueError("Expected exactly 100 selected sentences")
    align(data, asr)
    DATA_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (DATA_DIR / "sentences.js").write_text(
        "window.VEGGIE_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8")
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(cut_one, data["sentences"]))
    cues = []
    for index, row in enumerate(data["sentences"], 1):
        cues.extend([str(index), f"{timestamp(row['source']['start'])} --> {timestamp(row['source']['end'])}",
                     row["text"], ""])
    SRT_PATH.write_text("\n".join(cues), encoding="utf-8")
    print(f"Aligned {len(data['sentences'])} rows (99 word-exact + 1 caption-only interjection)")
    print(f"Rebuilt 200 clips in {DATA_DIR / 'audio'}")
    print(f"Wrote {SRT_PATH}")


if __name__ == "__main__":
    main()
