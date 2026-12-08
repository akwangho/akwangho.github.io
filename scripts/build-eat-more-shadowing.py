#!/usr/bin/env python3
"""Build the curated, independently audited 100-sentence speaking quest.

The checked-in selection manifest is produced by audit-clear-sentences.py.
Each clip uses anchored MMS_FA word spans and explicit safe boundaries; no
blanket 0.5-second correction or Whisper timestamp is used for cutting audio.
"""
from __future__ import annotations

import json
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "assets/eat-more-vegetables"
MANIFEST_PATH = ROOT / "scripts/eat-more-clear-selection.json"
DATA_PATH = DATA_DIR / "sentences.json"
WAV_PATH = ROOT / "scripts/.cache/dfgUcVVO-KI-source.wav"
SRT_PATH = ROOT / "eng/sub/2026-12-04-eat-more-vegetables-shadowing-100.srt"
VOLUME_GAIN = 7.943282  # 10 ** (18 / 20): +15 dB plus the user-approved additional +3 dB.
VOLUME_GAIN_DB = 18.0
AUDIO_FILTER = "volume=7.943282:precision=double,alimiter=limit=0.5:level=false:latency=true"


def timestamp(seconds: float) -> str:
    ms = round(seconds * 1000)
    hours, ms = divmod(ms, 3_600_000)
    minutes, ms = divmod(ms, 60_000)
    secs, ms = divmod(ms, 1000)
    return f"{hours:02d}:{minutes:02d}:{secs:02d},{ms:03d}"


def cut_one(row: dict) -> None:
    start = row["clip"]["start"]
    end = row["clip"]["end"]
    if not 0 <= start < end <= 1440:
        raise ValueError(f"Invalid clip bounds for {row['id']}: {start}-{end}")
    base = DATA_DIR / "audio" / f"{row['id']:03d}"
    commands = [
        ["ffmpeg", "-v", "error", "-y", "-i", str(WAV_PATH),
         "-ss", f"{start:.4f}", "-to", f"{end:.4f}", "-af", AUDIO_FILTER, "-vn", "-ac", "1", "-ar", "48000",
         "-c:a", "libopus", "-b:a", "32k", str(base.with_suffix(".webm"))],
        ["ffmpeg", "-v", "error", "-y", "-i", str(WAV_PATH),
         "-ss", f"{start:.4f}", "-to", f"{end:.4f}", "-af", AUDIO_FILTER, "-vn", "-ac", "1", "-ar", "44100",
         "-c:a", "aac", "-b:a", "128k", str(base.with_suffix(".m4a"))],
    ]
    for command in commands:
        subprocess.run(command, check=True)


def main() -> None:
    selected = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    if len(selected) != 100 or [row["id"] for row in selected] != list(range(1, 101)):
        raise ValueError("The curated manifest must contain exactly 100 ordered rows")
    old = json.loads(DATA_PATH.read_text(encoding="utf-8")) if DATA_PATH.exists() else {}
    groups = old.get("groups", [])
    if len(groups) != 10:
        raise ValueError("Expected the existing ten topic groups")
    rows = []
    for item in selected:
        row = {
            "id": item["id"], "group": item["group"], "text": item["text"], "zh": item["zh"],
            "focus": item["focus"], "level": item["level"], "duration": item["duration"],
            "volumeGain": VOLUME_GAIN, "volumeBoost": round(VOLUME_GAIN - 1.0, 6),
            "audio": {"opus": f"audio/{item['id']:03d}.webm", "m4a": f"audio/{item['id']:03d}.m4a"},
            "source": item["source"], "clip": item["clip"], "sourceIndex": item["sourceIndex"],
            "quality": item["quality"],
        }
        rows.append(row)
    data = {
        "title": "Eat More Vegetables!",
        "subtitle": "Veggie Speak Lab · 蔬菜口說實驗室",
        "source": "https://www.youtube.com/watch?v=dfgUcVVO-KI",
        "generated": "2026-12-06",
        "count": 100,
        "audioVolume": {
            "gain": VOLUME_GAIN,
            "boost": round(VOLUME_GAIN - 1.0, 6),
            "gainDb": VOLUME_GAIN_DB,
            "targetDecibels": VOLUME_GAIN_DB,
            "filter": AUDIO_FILTER,
            "source": "Applied once to source WAV samples before the single Opus/AAC encode; playback must not boost again",
        },
        "selection": {
            "method": "anchored MMS_FA CTC + independent large-v3 clip transcription",
            "boundary": "word spans with at most 55ms lead / 75ms tail and neighbor guards",
            "minimumCtcScore": 0.90,
            "minimumNeighborGap": 0.20,
            "note": "Only complete, comparatively clear standalone utterances are included."
        },
        "groups": groups,
        "sentences": rows,
    }
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / "audio").mkdir(exist_ok=True)
    DATA_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (DATA_DIR / "sentences.js").write_text(
        "window.VEGGIE_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8")
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(cut_one, selected))
    cues = []
    for row in rows:
        cues.extend([str(row["id"]), f"{timestamp(row['source']['start'])} --> {timestamp(row['source']['end'])}", row["text"], ""])
    SRT_PATH.write_text("\n".join(cues), encoding="utf-8")
    print(f"Built {len(rows)} curated sentences and 200 clips with volume gain {VOLUME_GAIN:.3f}")
    print(f"Wrote {DATA_PATH} and {SRT_PATH}")


if __name__ == "__main__":
    main()
