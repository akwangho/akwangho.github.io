import type { Line, Music, Who } from "./script";
import TIMINGS from "./audio/timings.json";

let ctx: AudioContext | null = null;
let master: GainNode, musicBus: GainNode, sfxBus: GainNode;
let timers: number[] = [];
let loopId = 0;
let currentMusic: Music = "none";
let custom: HTMLAudioElement | null = null;
let curAudio: HTMLAudioElement | null = null;

// Pre-recorded human voices (Microsoft neural TTS via edge-tts, one mp3 per dialogue line).
// Inlined as data URIs by vite-plugin-singlefile at build time.
const LINE_AUDIO = import.meta.glob("./audio/*.mp3", { eager: true, query: "?url", import: "default" }) as Record<string, string>;

// Word-level timestamps from the TTS engine (scripts/gen-voices.py):
// d = audio duration in seconds; w = [wordStartInSeconds, displayTextCharOffset][]
type WordTiming = { d: number; w: [number, number][] };
const WORD_TIMINGS = TIMINGS as unknown as Record<string, WordTiming>;

export const settings = { voice: true, sfx: true, music: true };

export function initAudio() {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    musicBus = ctx.createGain();
    sfxBus = ctx.createGain();
    musicBus.gain.value = 0.35;
    sfxBus.gain.value = 0.6;
    musicBus.connect(master);
    sfxBus.connect(master);
  }
  void ctx.resume();
  speechSynthesis?.getVoices();
}

const hz = (n: string) => {
  const map: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const oct = Number(n.slice(-1));
  return 440 * Math.pow(2, (map[n[0]] + (n[1] === "#" ? 1 : 0) + (oct + 1) * 12 - 69) / 12);
};

function tone(f: number, at: number, dur: number, type: OscillatorType = "sine", vol = 0.3, bus = sfxBus, slide?: number) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(at: number, dur: number, freq: number, vol = 0.4, bus = sfxBus, type: BiquadFilterType = "lowpass", slide?: number) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf;
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (slide) f.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(bus);
  s.start(t);
}

const clap = (at: number, bus = sfxBus, v = 0.6) => {
  noise(at, 0.09, 1500, v, bus, "bandpass");
  noise(at + 0.015, 0.1, 1200, v * 0.7, bus, "bandpass");
};
const kick = (at: number, bus = musicBus) => tone(150, at, 0.18, "sine", 0.7, bus, 45);

export function playFx(name: string) {
  if (!ctx || !settings.sfx) return;
  const times = (n: number, gap: number, f: (t: number, i: number) => void) => {
    for (let i = 0; i < n; i++) f(i * gap, i);
  };
  const boom = (t: number) => {
    noise(t, 0.9, 900, 0.9, sfxBus, "lowpass", 60);
    tone(110, t, 0.7, "sine", 0.8, sfxBus, 30);
  };
  const sparkle = () => times(6, 0.08, (t, i) => tone(hz("C6") * Math.pow(1.19, i), t, 0.25, "triangle", 0.12));
  const fx: Record<string, () => void> = {
    ticktock: () => times(6, 0.45, (t, i) => tone(i % 2 ? 900 : 1300, t, 0.07, "square", 0.18)),
    boom: () => boom(0),
    crash: () => { noise(0, 0.9, 3000, 0.7, sfxBus, "highpass"); boom(0.02); },
    bang: () => times(3, 0.5, (t) => boom(t)),
    beep: () => times(4, 0.4, (t, i) => tone(i % 2 ? 520 : 1040, t, 0.2, "square", 0.15)),
    robot: () => times(5, 0.09, (t, i) => tone(300 + i * 180, t, 0.08, "sawtooth", 0.07)),
    shh: () => noise(0, 0.7, 4000, 0.25, sfxBus, "highpass"),
    siren: () => times(3, 0.7, (t) => { tone(600, t, 0.35, "sawtooth", 0.14, sfxBus, 1100); tone(1100, t + 0.35, 0.35, "sawtooth", 0.14, sfxBus, 600); }),
    splash: () => { times(3, 0.35, (t) => tone(700, t, 0.15, "triangle", 0.2)); noise(1.4, 0.9, 4000, 0.7, sfxBus, "lowpass", 300); },
    tiptoe: () => times(6, 0.38, (t, i) => tone(hz(i % 2 ? "E5" : "C5"), t, 0.1, "triangle", 0.25)),
    rumble: () => { noise(0, 2.2, 160, 1.2); tone(45, 0, 2.2, "sawtooth", 0.3); boom(2); },
    burp: () => times(9, 0.09, (t, i) => tone(120 - i * 6 + (i % 2) * 35, t, 0.13, "sawtooth", 0.35)),
    grow: () => { tone(80, 0, 1.4, "sawtooth", 0.25, sfxBus, 420); boom(1.2); },
    gasp: () => noise(0, 0.5, 600, 0.5, sfxBus, "bandpass", 2500),
    ahh: () => { tone(700, 0, 0.9, "triangle", 0.2, sfxBus, 1200); tone(880, 0.05, 0.9, "triangle", 0.15, sfxBus, 1500); },
    attack: () => ["C5", "E5", "G5", "C6"].forEach((n, i) => tone(hz(n), 3 + i * 0.14, 0.4, "square", 0.15)),
    yes: () => ["G4", "C5", "E5"].forEach((n) => tone(hz(n), 0, 0.6, "square", 0.08)),
    munch: () => times(7, 0.28, (t) => noise(t, 0.09, 900, 0.5, sfxBus, "bandpass")),
    crunch: () => times(3, 0.55, (t) => { noise(t, 0.12, 2500, 0.8, sfxBus, "bandpass"); noise(t + 0.13, 0.12, 1800, 0.6, sfxBus, "bandpass"); }),
    shrink: () => tone(900, 0.2, 1.4, "sine", 0.2, sfxBus, 180),
    deflate: () => { noise(0, 2.4, 5000, 0.35, sfxBus, "bandpass", 400); tone(700, 0, 2.2, "sine", 0.08, sfxBus, 100); },
    slurp: () => noise(0, 0.6, 500, 0.5, sfxBus, "bandpass", 3000),
    pop: () => { tone(200, 0, 1, "sine", 0.25, sfxBus, 2000); tone(900, 1, 0.12, "sine", 0.8, sfxBus, 100); noise(1, 0.15, 3000, 0.6); },
    hooray: () => ["C5", "E5", "G5", "C6", "G5", "C6"].forEach((n, i) => tone(hz(n), i * 0.13, 0.3, "square", 0.12)),
    confetti: () => times(14, 0.07, (t) => clap(t + Math.random() * 0.05, sfxBus, 0.25)),
    fireworks: () => times(5, 0.6, (t) => { tone(500, t, 0.25, "sine", 0.1, sfxBus, 1600); noise(t + 0.25, 0.5, 5000, 0.3, sfxBus, "highpass"); }),
    sparkle, sparkfull: sparkle, hearts: sparkle, rule1: sparkle, rule2: sparkle, earth: sparkle, hero: sparkle, energy: sparkle, bowl: sparkle,
    question: () => tone(400, 0, 0.35, "triangle", 0.25, sfxBus, 900),
    dream: () => times(5, 0.14, (t, i) => tone(hz(["C5", "E5", "G5", "B5", "D6"][i]), t, 0.6, "sine", 0.14)),
    wait: () => times(3, 0.45, (t) => tone(330, 1.2 + t, 0.18, "square", 0.15)),
    tree: () => tone(160, 1.2, 0.9, "sawtooth", 0.25, sfxBus, 70),
  };
  fx[name]?.();
}

/* ───── background music (all original patterns, plus the traditional London Bridge tune) ───── */
export function setMusic(m: Music) {
  if (!settings.music) m = "none";
  if (m === currentMusic) return;
  currentMusic = m;
  clearInterval(loopId);
  if (custom && m !== "funk") custom.pause();
  if (!ctx || m === "none" || m === "london") return;
  if (m === "funk" && custom) {
    custom.currentTime = 0;
    void custom.play();
    return;
  }
  const bpm = { sneaky: 92, chant: 112, scary: 70, battle: 132, happy: 108, funk: 114 }[m];
  const step = 60 / bpm / 2;
  let i = 0;
  let next = ctx.currentTime + 0.05;
  const b = musicBus;
  const schedule = () => {
    while (ctx && next < ctx.currentTime + 0.25) {
      const at = next - ctx.currentTime;
      const s = i % 16, bar = Math.floor(i / 16) % 4;
      if (m === "sneaky") {
        const n = ["C3", "", "D#3", "", "F3", "F#3", "G3", "", "C3", "", "D#3", "", "G3", "", "", ""][s];
        if (n) tone(hz(n), at, 0.18, "triangle", 0.45, b);
        if (s % 4 === 2) noise(at, 0.04, 6000, 0.12, b, "highpass");
      } else if (m === "chant") {
        // 2-2-3 clapping pattern
        if ([0, 1, 4, 5, 8, 9, 10].includes(i % 12)) clap(at, b, i % 12 > 7 ? 0.65 : 0.45);
        if (i % 4 === 0) kick(at);
        if (i % 12 === 0) tone(hz("C3"), at, 0.5, "triangle", 0.35, b);
      } else if (m === "scary") {
        if (s % 8 === 0) { tone(hz("C2"), at, 1.6, "sawtooth", 0.2, b); tone(hz("F#2"), at, 1.6, "sawtooth", 0.12, b); }
        if (s % 4 === 0) kick(at);
        if (s === 6 || s === 14) tone(hz("C5"), at, 0.6, "sine", 0.08, b, hz("B4") * 0.9);
      } else if (m === "battle") {
        if (s % 4 === 0) kick(at);
        if (s % 4 === 2) noise(at, 0.12, 2000, 0.4, b, "bandpass");
        const root = ["A2", "F2", "G2", "E2"][bar];
        tone(hz(root) * (s % 2 ? 2 : 1), at, step * 0.8, "sawtooth", 0.14, b);
        if (s % 8 === 0) tone(hz(["A4", "C5", "B4", "G#4"][bar]), at, step * 6, "square", 0.06, b);
      } else {
        const root = (m === "funk" ? ["A2", "D3", "G2", "E2"] : ["C3", "G2", "A2", "F2"])[bar];
        const chord = (m === "funk" ? [["C4", "E4", "A4"], ["D4", "F#4", "A4"], ["B3", "D4", "G4"], ["B3", "E4", "G4"]] : [["C4", "E4", "G4"], ["B3", "D4", "G4"], ["C4", "E4", "A4"], ["C4", "F4", "A4"]])[bar];
        if (s % 4 === 0) { kick(at); tone(hz(root), at, step * 1.5, "triangle", 0.4, b); }
        if (s % 8 === 4) clap(at, b, 0.35);
        if (s % 4 === 2) { chord.forEach((n) => tone(hz(n), at, step * 0.9, "triangle", 0.09, b)); tone(hz(root) * 2, at, step, "square", 0.06, b); }
        if (m === "funk") noise(at, 0.03, 7000, s % 2 ? 0.08 : 0.14, b, "highpass");
        if (m === "happy" && (s === 0 || s === 6)) tone(hz(chord[2]) * 2, at, step * 2, "sine", 0.07, b);
      }
      next += step;
      i++;
    }
  };
  schedule();
  loopId = window.setInterval(schedule, 80);
}

/** Traditional melody "London Bridge". Returns duration in seconds. */
function playBridge(part: string, rate: number, melody: boolean) {
  const parts: Record<string, string> = {
    bridge1: "G4:1.5 A4:.5 G4:1 F4:1 E4:1 F4:1 G4:2 D4:1 E4:1 F4:2 E4:1 F4:1 G4:2",
    bridge2: "G4:1.5 A4:.5 G4:1 F4:1 E4:1 F4:1 G4:2 D4:2 G4:2 E4:1 C4:3",
    bridge3: "G4:1.5 A4:.5 G4:1 F4:1 E4:1 F4:1 G4:2 D4:1 E4:1 F4:2 E4:1 F4:1 G4:2",
  };
  const beat = 0.4 / rate;
  let t = 0.1;
  for (const item of parts[part].split(" ")) {
    const [n, d] = item.split(":");
    const dur = Number(d) * beat;
    if (melody && ctx) {
      const low = part === "bridge3" ? 0.5 : 1;
      tone(hz(n) * low, t, dur * 0.95, low < 1 ? "sawtooth" : "square", low < 1 ? 0.16 : 0.13);
      tone(hz(n) * 2 * low, t, dur * 0.8, "triangle", 0.12);
    }
    t += dur;
  }
  if (melody && ctx) for (let b = 0.1, i = 0; b < t; b += beat, i++) (i % 2 ? clap(b, musicBus, 0.5) : kick(b));
  return t + 0.2;
}

export function setCustomSong(file: File) {
  custom?.pause();
  custom = new Audio(URL.createObjectURL(file));
  custom.loop = true;
  currentMusic = "none";
}

export function stopAll() {
  timers.forEach(clearTimeout);
  timers = [];
  speechSynthesis?.cancel();
  if (curAudio) {
    curAudio.pause();
    curAudio = null;
  }
  // cut any scheduled sound effects
  if (ctx) {
    sfxBus.disconnect();
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.6;
    sfxBus.connect(master);
  }
}

export function pauseAudio(p: boolean) {
  if (p) {
    void ctx?.suspend();
    custom?.pause();
    curAudio?.pause();
  } else {
    void ctx?.resume();
    if (currentMusic === "funk") void custom?.play();
    if (curAudio && !curAudio.ended) void curAudio.play();
  }
}

/* ───── narration ───── */
const PROFILE: Record<Who, { pitch: number; rate: number; pick: number }> = {
  leo: { pitch: 1.25, rate: 1, pick: 0 },
  sam: { pitch: 1.05, rate: 1.03, pick: 1 },
  mia: { pitch: 1.5, rate: 1, pick: 2 },
  monster: { pitch: 0.35, rate: 0.85, pick: 1 },
  n1: { pitch: 1.15, rate: 0.93, pick: 3 },
  n2: { pitch: 0.95, rate: 0.93, pick: 4 },
  all: { pitch: 1.35, rate: 0.95, pick: 0 },
};

export const spokenText = (s: string) =>
  s.replace(/\((clap|sing)\)\s*/g, "").replace(/\b[A-Z]{2,}\b/g, (w) => w.toLowerCase()).replace(/—/g, ", ");

/** Speaks / sings a line. Calls done() when finished. */
export function performLine(line: Line, rate: number, muted: boolean, onChar: (i: number) => void, done: () => void) {
  stopAll();
  const text = line.text;
  const words = text.split(/\s+/).length;
  const est = line.kind !== "line" ? (line.kind === "title" ? 4 : 2.8) / rate : (words * 0.4 + 1.1) / rate;
  const melodyDur = line.tune ? playBridge(line.tune, rate, !muted) : 0;
  if (text.startsWith("(clap)") && settings.sfx) [0, 0.28].forEach((t) => clap(t, sfxBus, 0.8));
  line.fx?.forEach(playFx);

  // minimum time so that animations can be seen
  const slow = line.fx?.some((f) => ["dream", "farmer", "ant", "earth", "splash", "rumble", "pop", "attack", "tree", "bowl"].includes(f));
  const minDur = line.tune ? melodyDur : Math.max(line.kind === "line" ? (slow ? 4 : 2.4) / rate : est, line.fx?.includes("earth") ? 8 : 0);
  const start = performance.now();
  let finished = false, speechDone = true, boundary = false;
  const after = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms));

  const synth = window.speechSynthesis;
  const wantVoice = !muted && settings.voice && line.kind !== "end" && !line.tune;
  // Human voice recording for this line; browser speechSynthesis is only a fallback.
  const audioUrl = wantVoice ? LINE_AUDIO[`./audio/line-${String(line.id).padStart(3, "0")}.mp3`] : undefined;
  const timing = audioUrl ? WORD_TIMINGS[String(line.id)] : undefined;
  let realDur = 0;
  let useSynth = false;
  let wordPtr = 0;
  const dur = line.tune ? melodyDur : est;

  if (audioUrl) {
    speechDone = false;
    const el = new Audio(audioUrl);
    curAudio = el;
    el.playbackRate = rate;
    el.onloadedmetadata = () => {
      realDur = el.duration / (el.playbackRate || 1);
    };
    el.onended = () => (speechDone = true);
    el.onerror = () => (speechDone = true); // let the timer fallback carry the line
    void el.play().catch(() => (speechDone = true));
  } else if (wantVoice && !!synth) {
    useSynth = true;
    speechDone = false;
    const u = new SpeechSynthesisUtterance(spokenText(text));
    const who = line.who.length > 1 ? "all" : line.who[0] ?? "n1";
    const p = PROFILE[who];
    const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
    voices.sort((a, b) => Number(b.lang === "en-US") - Number(a.lang === "en-US"));
    if (voices.length) u.voice = voices[p.pick % Math.min(voices.length, 5)];
    u.lang = "en-US";
    u.pitch = p.pitch;
    u.rate = p.rate * rate;
    const offset = text.length - text.replace(/^\((clap|sing)\)\s*/, "").length;
    u.onboundary = (e) => {
      boundary = true;
      onChar(e.charIndex + offset);
    };
    u.onend = u.onerror = () => (speechDone = true);
    timers.push(window.setTimeout(() => synth.speak(u), 80));
    (window as unknown as { _u: unknown })._u = u; // keep a reference (Chrome GC bug)
  }

  const tick = () => {
    if (finished) return;
    if (ctx?.state === "suspended") return;
    const el = (performance.now() - start) / 1000;
    if (timing && timing.w.length) {
      // word-exact karaoke: highlight each word exactly when the recording speaks it
      const at = el * rate; // audio seconds (playbackRate = rate)
      while (wordPtr < timing.w.length && at >= timing.w[wordPtr][0]) onChar(timing.w[wordPtr++][1]);
    } else if (!boundary) {
      // fallback: proportional highlight (songs span the whole melody)
      const effDur = realDur || dur;
      const prog = line.tune ? el / effDur : el / (effDur * 0.9);
      onChar(Math.min(text.length, prog * text.length));
    }
    // if the browser has no working voice, fall back to the timer
    const stuck = useSynth && !speechDone && ((el > est + 0.5 && !synth.speaking) || el > est * 2.5 + 3);
    const known = timing?.d || realDur;
    const min = known ? Math.max(minDur, known / rate + 0.25) : minDur;
    if (el >= min && (audioUrl || useSynth ? speechDone || stuck : el >= dur)) {
      finished = true;
      onChar(text.length);
      done();
      return;
    }
    after(70, tick);
  };
  after(70, tick);
}
