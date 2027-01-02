#!/usr/bin/env python3
"""Generate all character voices (Microsoft neural TTS via free edge-tts) WITH
word-level timestamps, aligned to the on-screen text.

Run from the project root:
  node scripts/extract-lines.mjs
  python3 scripts/gen-voices.py        (needs: pip install edge-tts)

Outputs:
  src/audio/line-NNN.mp3   one recording per spoken line (title included)
  src/audio/timings.json   {"<lineId>": {"d": audioSeconds, "w": [[wordStartAudioSeconds, displayCharOffset], ...]}}

Word offsets come from edge-tts WordBoundary events (100ns units) and are mapped
onto display-text character positions so the page highlights the exact word
being spoken. Songs (tune lines) keep the instrumental melody and are not recorded.
"""
import asyncio, json, re, subprocess, sys
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "audio"

# character -> (voice, pitch, rate); every character has a unique base voice,
# gender- and age-correct (verified by F0 measurement):
#   monster deepest (~90 Hz) < N2 (~107) < Sam (~170) < Leo (~195) < N1 (~215) < ALL < Mia (child girl ~300)
VOICES = {
    "leo":     ("en-US-GuyNeural",         "+25Hz", "+10%"),
    "sam":     ("en-US-RogerNeural",       "+20Hz", "+6%"),
    "mia":     ("en-US-AnaNeural",         "+0Hz",  "+6%"),
    "monster": ("en-US-ChristopherNeural", "-35Hz", "-12%"),
    "n1":      ("en-US-AriaNeural",        "+0Hz",  "-5%"),
    "n2":      ("en-US-EricNeural",        "-5Hz",  "-5%"),
    "all":     ("en-US-JennyNeural",       "+12Hz", "+5%"),
}

WORD_RE = re.compile(r"[A-Za-z0-9'-]+")
PAREN_RE = re.compile(r"^\((clap|sing)\)\s*")


def display_tokens(text: str):
    """[(lowercased core, start, end)] for word spans in the displayed text.
    The leading '(clap) '/'(sing) ' stage direction is not spoken, so it is skipped."""
    toks = [(m.group(0).lower(), m.start(), m.end()) for m in WORD_RE.finditer(text)]
    return toks[1:] if PAREN_RE.match(text) else toks


def spoken_cores(spoken: str):
    return [c for c in (re.sub(r"[^A-Za-z0-9'-]", "", w).lower() for w in spoken.split()) if c]


def align(bound_words, spoken: str, text: str):
    """Map each WordBoundary to a display-text character offset.
    Returns (offsets, n_mismatch)."""
    disp = display_tokens(text)
    sp = spoken_cores(spoken)
    bc = [re.sub(r"[^a-z0-9'-]", "", b.lower()) for b in bound_words]
    if len(sp) == len(disp) and len(sp) == len(bc) and sp == bc:
        return [d[1] for d in disp], 0
    # fallback: greedy in-order core matching
    offsets, j, mismatch = [], 0, 0
    for i, core in enumerate(sp):
        if i >= len(bc) or bc[i] != core:
            mismatch += 1
        k = j
        while k < len(disp) and disp[k][0] != core:
            k += 1
        if k < len(disp):
            offsets.append(disp[k][1])
            j = k + 1
        else:
            offsets.append(offsets[-1] if offsets else 0)
            mismatch += 1
    return offsets, mismatch


def file_seconds(path: Path) -> float:
    out = subprocess.run(["afinfo", str(path)], capture_output=True, text=True).stdout
    m = re.search(r"estimated duration:\s*([\d.]+)", out)
    return float(m.group(1)) if m else 0.0


lines = json.loads((ROOT / "scripts" / "lines.json").read_text())
jobs = [l for l in lines
        if l["kind"] in ("line", "title", "scene", "heading") and not l["tune"] and l["spoken"].strip()]

sem = asyncio.Semaphore(4)
timings: dict = {}
problems = []


async def gen(l):
    # title/scene/heading announcements are read by the narrator (N1, Aria)
    who = "n1" if l["kind"] in ("title", "scene", "heading") else (l["who"] or ["n1"])[0]
    voice, pitch, rate = VOICES.get(who, VOICES["n1"])
    path = OUT / f"line-{l['id']:03d}.mp3"
    async with sem:
        for attempt in range(3):
            try:
                c = edge_tts.Communicate(l["spoken"], voice, pitch=pitch, rate=rate,
                                         boundary="WordBoundary")
                audio, bounds = b"", []  # bounds: (offset_100ns, text)
                async for chunk in c.stream():
                    if chunk["type"] == "audio":
                        audio += chunk["data"]
                    elif chunk["type"] == "WordBoundary":
                        bounds.append((chunk["offset"], chunk["text"]))
                if len(audio) < 500 or not bounds:
                    raise RuntimeError(f"empty audio or no boundaries ({len(audio)}b, {len(bounds)}w)")
                path.write_bytes(audio)
                offsets, mismatch = align([t for _, t in bounds], l["spoken"], l["text"])
                if mismatch:
                    problems.append(f"line {l['id']} ({l['speaker']}): {mismatch} token mismatch")
                timings[str(l["id"])] = {
                    "d": round(file_seconds(path), 3),
                    "w": [[round(o / 1e7, 3), off] for (o, _), off in zip(bounds, offsets)],
                }
                return
            except Exception as e:
                if attempt == 2:
                    problems.append(f"line {l['id']}: {e}")
                await asyncio.sleep(1.5 * (attempt + 1))


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    await asyncio.gather(*(gen(l) for l in jobs))

asyncio.run(main())
(OUT / "timings.json").write_text(json.dumps(timings, separators=(",", ":")))
print(f"generated {len(timings)}/{len(jobs)} files + timings.json")
if problems:
    print("PROBLEMS:")
    for p in problems:
        print(" ", p)
    sys.exit(1)
print("all lines aligned 1:1 with display text")
