#!/usr/bin/env python3
"""Produce the learning site's audio set from scripts/spoken.json:
  - items with `reuse`  -> copy the 3D theater's recording (byte-identical voices)
  - everything else     -> generate with free Microsoft neural TTS (edge-tts)

Run from the project root:
  node scripts/extract-spoken.mjs
  python3 scripts/gen-audio.py        (needs: pip install edge-tts)

Outputs:
  src/audio/*.mp3          one clip per spoken string
  src/audio/manifest.json  {"<exact spoken text>": "<file>.mp3"} used by lib.tsx
"""
import asyncio, json, re, shutil, sys
from pathlib import Path
import edge_tts

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "audio"
THREE_AUDIO = ROOT.parent / "threejs-script-animation-development" / "src" / "audio"

items = json.loads((ROOT / "scripts" / "spoken.json").read_text())

# Same normalization the 3D theater uses before sending text to TTS
# (all-caps words like "BOOM" are lowercased so they read naturally, not speller-style).
def tts_text(text: str) -> str:
    return re.sub(r"\b[A-Z]{2,}\b", lambda m: m.group(0).lower(), text)

sem = asyncio.Semaphore(4)
failed = []
manifest = {}


async def gen(it):
    text, voice, pitch, rate = it["text"], *it["voice"]
    path = OUT / it["file"]
    if it["reuse"]:
        src = THREE_AUDIO / it["reuse"]
        if not src.exists():
            failed.append((it["file"], f"missing 3D source {src}"))
            return
        shutil.copyfile(src, path)
        manifest[text] = it["file"]
        return
    async with sem:
        for attempt in range(3):
            try:
                await edge_tts.Communicate(tts_text(text), voice, pitch=pitch, rate=rate).save(str(path))
                if path.stat().st_size > 300:
                    manifest[text] = it["file"]
                    return
            except Exception as e:
                if attempt == 2:
                    failed.append((it["file"], str(e)))
                await asyncio.sleep(1.5 * (attempt + 1))


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    await asyncio.gather(*(gen(it) for it in items))

asyncio.run(main())
(OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")))
copied = sum(1 for it in items if it["reuse"])
print(f"audio files: {len(list(OUT.glob('*.mp3')))} (copied from 3D theater: {copied}, generated: {len(manifest) - copied})")
print(f"manifest entries: {len(manifest)}")
if failed:
    print("FAILED:")
    for f, e in failed[:20]:
        print(" ", f, e)
    sys.exit(1)
print("OK")