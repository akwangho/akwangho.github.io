// Extract spoken lines from src/script.ts into scripts/lines.json (run: node scripts/extract-lines.mjs)
import { build } from "esbuild";
import { writeFileSync } from "node:fs";

const out = await build({
  entryPoints: ["src/script.ts"],
  bundle: true,
  format: "esm",
  write: false,
  platform: "neutral",
});
const mod = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const LINES = mod.LINES;

// Mirror of spokenText() in audio.ts — exactly what gets sent to TTS
const spokenText = (s) =>
  s.replace(/\((clap|sing)\)\s*/g, "").replace(/\b[A-Z]{2,}\b/g, (w) => w.toLowerCase()).replace(/—/g, ", ");

const rows = LINES.map((l, i) => ({
  id: i,
  kind: l.kind,
  speaker: l.speaker,
  who: l.who,
  text: l.text,
  spoken: spokenText(l.text),
  tune: l.tune ?? null,
}));
writeFileSync(new URL("./lines.json", import.meta.url), JSON.stringify(rows, null, 1));
const speakable = rows.filter((r) => (r.kind === "line" || r.kind === "title") && !r.tune && r.spoken.trim());
console.log(`total ${rows.length} lines, ${speakable.length} speakable -> scripts/lines.json`);