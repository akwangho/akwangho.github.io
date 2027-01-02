// Collect every string this site speaks and decide its audio source:
//   reuse  -> the exact mp3 recorded for the 3D theater (same play, same voices)
//   gen    -> generate with edge-tts (Microsoft neural TTS) using scripts/gen-audio.py
// Run: node scripts/extract-spoken.mjs   -> scripts/spoken.json
import { build } from "esbuild";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const THREE_AUDIO = path.resolve(ROOT, "../threejs-script-animation-development/src/audio");
const THREE_LINES = path.resolve(ROOT, "../threejs-script-animation-development/scripts/lines.json");

const bundle = async (entry) => {
  const r = await build({
    entryPoints: [entry],
    bundle: true,
    format: "esm",
    write: false,
    platform: "neutral",
    loader: { ".jpg": "empty" },
  });
  return import("data:text/javascript;base64," + Buffer.from(r.outputFiles[0].text).toString("base64"));
};

const { allLines } = await bundle(path.resolve(ROOT, "src/data/script.ts"));
const { allVocab } = await bundle(path.resolve(ROOT, "src/data/vocab.ts"));

// Character catchphrases from App.tsx (characters array) — spoken when a portrait is tapped.
const catchphrases = [
  { text: "Ugh! I hate vegetables!", who: "Leo" },
  { text: "Did you see that cool robot?", who: "Sam" },
  { text: "Never waste a single bite!", who: "Mia" },
  { text: "I am the Leftover Monster!", who: "Monster" },
];

// Voice map — identical to the 3D theater's scripts/gen-voices.py (same play = same voices)
const VOICES = {
  leo:     ["en-US-GuyNeural", "+25Hz", "+10%"],
  sam:     ["en-US-RogerNeural", "+20Hz", "+6%"],
  mia:     ["en-US-AnaNeural", "+0Hz", "+6%"],
  monster: ["en-US-ChristopherNeural", "-35Hz", "-12%"],
  n1:      ["en-US-AriaNeural", "+0Hz", "-5%"],
  n2:      ["en-US-EricNeural", "-5Hz", "-5%"],
  all:     ["en-US-JennyNeural", "+12Hz", "+5%"],
};
const WHO_VOICE = {
  Leo: "leo", Sam: "sam", Mia: "mia", Monster: "monster",
  ALL: "all", N1: "n1", N2: "n2", N12: "n1", LeoSam: "leo",
};

// 3D theater: spoken text (prefix-stripped) -> recorded mp3, if one exists
const threeLines = JSON.parse(readFileSync(THREE_LINES, "utf8"));
const threeMap = new Map();
for (const l of threeLines) {
  if (l.kind !== "line" || l.tune) continue;
  const file = `line-${String(l.id).padStart(3, "0")}.mp3`;
  if (!existsSync(path.join(THREE_AUDIO, file))) continue;
  const key = l.text.replace(/^\((clap|sing)\)\s*/, "");
  threeMap.set(key, file);
}

// Same site's WORD_RE (dictionary.ts) — exactly the tokens that become clickable buttons
const WORD_RE = /([A-Za-z]+(?:['’-][A-Za-z]+)*)/;
const tokensOf = (text) => text.split(new RegExp(WORD_RE, "g")).filter((_, i) => i % 2);

// Assemble with dedupe; priority: catchphrase > script line > vocab > clickable token
const items = new Map(); // text -> item
const add = (text, voiceKey, category, reuse = null) => {
  text = text.trim();
  if (!text || items.has(text)) return;
  items.set(text, { text, voice: VOICES[voiceKey], category, reuse });
};

for (const c of catchphrases) add(c.text, WHO_VOICE[c.who], "catchphrase");
for (const l of allLines) add(l.en, WHO_VOICE[l.who], "line", threeMap.get(l.en.replace(/^\((clap|sing)\)\s*/, "")) ?? null);
for (const w of allVocab) add(w.en, "n1", "vocab");
for (const l of allLines) for (const t of tokensOf(l.en)) add(t, "n1", "token");

// file names: reused 3D recordings keep their names; new ones get category-prefixed ids
const counters = { line: 900, vocab: 0, token: 0, catchphrase: 0 };
for (const it of items.values()) {
  it.file = it.reuse ?? `${it.category}-${String(++counters[it.category]).padStart(3, "0")}.mp3`;
}

const list = [...items.values()];
const reused = list.filter((i) => i.reuse).length;
console.log(`items: ${list.length} (reuse 3D recordings: ${reused}, new: ${list.length - reused})`);
console.log("by category:", JSON.stringify(list.reduce((a, i) => ((a[i.category] = (a[i.category] || 0) + 1), a), {})));
const missing = list.filter((i) => i.category === "line" && !i.reuse);
if (missing.length) console.log("lines needing fresh recording:", missing.map((i) => i.text.slice(0, 50)));
writeFileSync(path.resolve(ROOT, "scripts/spoken.json"), JSON.stringify(list, null, 1));