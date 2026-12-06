#!/usr/bin/env python3
"""Audit standalone candidate sentences with anchored MMS_FA CTC alignment.

Whisper/caption times are search hints only. When neighboring sentences are
close, their known text is aligned as an anchor so the middle sentence cannot
absorb the previous tail or the next sentence's onset.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "scripts/.cache"
WAV_PATH = CACHE / "dfgUcVVO-KI-source.wav"
CANDIDATE_PATH = CACHE / "standalone-candidates.json"
SPLIT_PATH = CACHE / "sentences-split.txt"
EMISSION_PATH = CACHE / "dfgUcVVO-KI-source.emission.pt"
REPORT_PATH = CACHE / "clear-sentence-ctc-report.json"
SR = 16000
STRIDE = 0.02
CHUNK_SEC = 30.0
PAD_SEC = 0.6


def chars_for(text: str, dictionary: dict) -> list[str]:
    return [c for c in text.lower() if c in dictionary and c not in ("-", "*")]


def words_for(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+(?:'[a-z0-9]+)?", text.lower().replace("’", "'"))


def load_pcm() -> np.ndarray:
    with wave.open(str(WAV_PATH), "rb") as wav:
        if wav.getframerate() != SR or wav.getnchannels() != 1 or wav.getsampwidth() != 2:
            raise ValueError("Expected mono 16-bit 16 kHz WAV")
        return np.frombuffer(wav.readframes(wav.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0


def load_all_rows() -> dict[int, dict]:
    rows = {}
    for line in SPLIT_PATH.read_text(encoding="utf-8").splitlines():
        parts = line.split("\t")
        if len(parts) < 5:
            continue
        try:
            index = int(parts[0]); start = float(parts[1]); end = float(parts[2])
        except (ValueError, IndexError):
            continue
        rows[index] = {"source_index": index, "start": start, "end": end, "text": parts[-1].strip()}
    return rows


def compute_emission(model, pcm: np.ndarray):
    import torch
    total = len(pcm) / SR
    pieces = []
    for core_start in np.arange(0, total, CHUNK_SEC):
        core_end = min(total, float(core_start + CHUNK_SEC))
        a = max(0.0, float(core_start) - PAD_SEC)
        b = min(total, core_end + PAD_SEC)
        waveform = torch.from_numpy(pcm[int(a * SR):int(b * SR)]).unsqueeze(0)
        with torch.inference_mode():
            emission, _ = model(waveform)
        emission = emission[0]
        left = int(round((core_start - a) / STRIDE))
        length = int(round((core_end - core_start) / STRIDE))
        pieces.append(emission[left:left + length])
        print(f"emission {core_end:7.1f}/{total:.1f}s", file=sys.stderr, flush=True)
    return torch.cat(pieces, dim=0)


def rms(pcm: np.ndarray, start: float, end: float) -> float:
    a = max(0, int(start * SR)); b = min(len(pcm), int(end * SR))
    if b <= a: return 0.0
    return float(np.sqrt(np.mean(pcm[a:b] ** 2) + 1e-12))


def align_candidate(candidate: dict, emission, dictionary: dict, pcm: np.ndarray, all_rows: dict[int, dict]) -> dict:
    import torch
    import torchaudio.functional as F

    total = len(pcm) / SR
    current_index = candidate["source_index"]
    previous = all_rows.get(current_index - 1)
    following = all_rows.get(current_index + 1)
    # Only use nearby anchors. Distant caption lines often contain music or a
    # different speaker and would make the forced alignment less reliable.
    if previous and candidate["start"] - previous["end"] > 1.4:
        previous = None
    if following and following["start"] - candidate["end"] > 1.4:
        following = None
    segments = [row for row in (previous, candidate, following) if row]
    window_start = max(0.0, min(row["start"] for row in segments) - 0.70)
    window_end = min(total, max(row["end"] for row in segments) + 0.70)
    f0 = max(0, int(round(window_start / STRIDE)))
    f1 = min(emission.shape[0], int(round(window_end / STRIDE)))
    local = emission[f0:f1].unsqueeze(0)
    chars = []
    owners = []
    for owner, row in enumerate(segments):
        for char in chars_for(row["text"], dictionary):
            chars.append(char); owners.append(owner)
    if not chars:
        return {**candidate, "ok": False, "reason": "no alignable characters"}
    target = torch.tensor([[dictionary[c] for c in chars]], dtype=torch.int32)
    try:
        aligned, scores = F.forced_align(local, target, blank=0)
    except Exception as exc:
        return {**candidate, "ok": False, "reason": f"align error: {exc}"}
    spans = F.merge_tokens(aligned[0], scores[0].exp())
    if len(spans) != len(chars):
        return {**candidate, "ok": False, "reason": "span mismatch"}
    probabilities = scores[0].exp().clamp(min=1e-8)
    word_rows_by_owner: dict[int, list[dict]] = {i: [] for i in range(len(segments))}
    cursor = 0
    for owner, row in enumerate(segments):
        for word in words_for(row["text"]):
            n = len(chars_for(word, dictionary))
            if not n:
                continue
            span = spans[cursor:cursor + n]
            probs = probabilities[cursor:cursor + n]
            cursor += n
            start = window_start + float(span[0].start) * STRIDE
            end = window_start + float(span[-1].end) * STRIDE
            word_rows_by_owner[owner].append({
                "word": word, "start": round(start, 4), "end": round(end, 4),
                "score": round(float(probs.mean()), 4),
            })
    current_owner = 1 if previous else 0
    word_rows = word_rows_by_owner[current_owner]
    if not word_rows:
        return {**candidate, "ok": False, "reason": "no word spans"}
    first, last = word_rows[0], word_rows[-1]
    previous_words = word_rows_by_owner.get(0, []) if previous else []
    next_words = word_rows_by_owner.get(current_owner + 1, []) if following else []
    previous_end = previous_words[-1]["end"] if previous_words else None
    next_start = next_words[0]["start"] if next_words else None
    gap_before = first["start"] - previous_end if previous_end is not None else None
    gap_after = next_start - last["end"] if next_start is not None else None

    # Tiny handles retain consonants and natural decay without swallowing the
    # neighboring utterance. If there is no safe handle, mark it for rejection.
    clip_start = max(0.0, first["start"] - 0.055)
    clip_end = min(total, last["end"] + 0.075)
    start_safe = True; end_safe = True
    if previous_end is not None:
        start_safe = clip_start >= previous_end + 0.015
        clip_start = max(clip_start, previous_end + 0.015)
    if next_start is not None:
        end_safe = clip_end <= next_start - 0.025
        clip_end = min(clip_end, next_start - 0.025)
    if clip_end < last["end"] + 0.01:
        end_safe = False
        clip_end = last["end"] + 0.01
    before = rms(pcm, max(0, first["start"] - .30), max(0, first["start"] - .08))
    after = rms(pcm, last["end"] + .06, min(total, last["end"] + .32))
    inside = rms(pcm, first["start"], last["end"])
    current_probs = [w["score"] for w in word_rows]
    return {
        **candidate, "ok": True, "words": word_rows,
        "aligned_start": round(first["start"], 4), "aligned_end": round(last["end"], 4),
        "clip_start": round(clip_start, 4), "clip_end": round(clip_end, 4),
        "aligned_duration": round(last["end"] - first["start"], 4),
        "clip_duration": round(clip_end - clip_start, 4),
        "ctc_score": round(float(np.mean(current_probs)), 4),
        "first_word_score": first["score"], "last_word_score": last["score"],
        "approx_start_error": round(first["start"] - candidate["start"], 4),
        "approx_end_error": round(last["end"] - candidate["end"], 4),
        "before_rms": round(before, 5), "after_rms": round(after, 5), "inside_rms": round(inside, 5),
        "before_ratio": round(before / max(inside, .001), 3),
        "after_ratio": round(after / max(inside, .001), 3),
        "previous_text": previous["text"] if previous else None,
        "next_text": following["text"] if following else None,
        "previous_end": previous_end, "next_start": next_start,
        "gap_before": round(gap_before, 4) if gap_before is not None else None,
        "gap_after": round(gap_after, 4) if gap_after is not None else None,
        "start_safe": start_safe, "end_safe": end_safe,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--reuse-emission", action="store_true")
    args = parser.parse_args()
    import torch
    import torchaudio

    candidates = json.loads(CANDIDATE_PATH.read_text(encoding="utf-8"))
    if args.limit:
        candidates = candidates[:args.limit]
    all_rows = load_all_rows()
    pcm = load_pcm()
    bundle = torchaudio.pipelines.MMS_FA
    dictionary = bundle.get_dict()
    model = bundle.get_model().eval()
    if args.reuse_emission and EMISSION_PATH.exists():
        emission = torch.load(EMISSION_PATH, weights_only=True)
        print(f"Loaded {EMISSION_PATH}", file=sys.stderr)
    else:
        emission = compute_emission(model, pcm)
        torch.save(emission, EMISSION_PATH)
        print(f"Saved {EMISSION_PATH}", file=sys.stderr)
    print(f"Emission shape: {tuple(emission.shape)}", file=sys.stderr)
    results = []
    for index, candidate in enumerate(candidates, 1):
        row = align_candidate(candidate, emission, dictionary, pcm, all_rows)
        results.append(row)
        if row.get("ok"):
            print(f"{index:3}/{len(candidates)} ctc={row['ctc_score']:.3f} "
                  f"{row['aligned_start']:8.3f}-{row['aligned_end']:8.3f} "
                  f"gaps={row['gap_before']}/{row['gap_after']} "
                  f"safe={row['start_safe']}/{row['end_safe']} {candidate['text']}", flush=True)
        else:
            print(f"{index:3}/{len(candidates)} FAIL {row['reason']} {candidate['text']}", flush=True)
    REPORT_PATH.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {REPORT_PATH} ({len(results)} rows)", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
