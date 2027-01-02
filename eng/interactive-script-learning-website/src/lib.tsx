import leo from "./assets/leo.jpg";
import sam from "./assets/sam.jpg";
import mia from "./assets/mia.jpg";
import monster from "./assets/monster.jpg";
import type { Who } from "./data/script";

export const avatars = { Leo: leo, Sam: sam, Mia: mia, Monster: monster };

type Cast = { name: string; zh: string; imgs: string[]; emoji: string; color: string; pitch: number; rate: number };
export const cast: Record<Who, Cast> = {
  ALL: { name: "ALL", zh: "全班一起", imgs: [], emoji: "👨‍👩‍👧‍👦", color: "bg-amber-100 border-amber-400", pitch: 1.15, rate: 0.9 },
  N1: { name: "N1", zh: "旁白 1", imgs: [], emoji: "🎙️", color: "bg-slate-100 border-slate-400", pitch: 1, rate: 0.9 },
  N2: { name: "N2", zh: "旁白 2", imgs: [], emoji: "📢", color: "bg-stone-100 border-stone-400", pitch: 1.2, rate: 0.9 },
  N12: { name: "N1 & N2", zh: "旁白 1 和 2", imgs: [], emoji: "🎙️", color: "bg-slate-100 border-slate-400", pitch: 1.1, rate: 0.9 },
  Leo: { name: "Leo", zh: "Leo（挑食男孩）", imgs: [leo], emoji: "🥦", color: "bg-sky-100 border-sky-400", pitch: 1.3, rate: 0.95 },
  Sam: { name: "Sam", zh: "Sam（電玩迷）", imgs: [sam], emoji: "🤖", color: "bg-orange-100 border-orange-400", pitch: 1.5, rate: 1 },
  LeoSam: { name: "Leo & Sam", zh: "Leo 和 Sam", imgs: [leo, sam], emoji: "👬", color: "bg-teal-100 border-teal-400", pitch: 1.4, rate: 0.95 },
  Mia: { name: "Mia", zh: "Mia（光盤隊長）", imgs: [mia], emoji: "🥄", color: "bg-pink-100 border-pink-400", pitch: 1.7, rate: 0.92 },
  Monster: { name: "Monster", zh: "剩食怪獸", imgs: [monster], emoji: "👾", color: "bg-lime-100 border-lime-500", pitch: 0.2, rate: 0.82 },
};

import MANIFEST from "./audio/manifest.json";

// Neural-voice recordings (Microsoft neural TTS via edge-tts). Script dialogue uses
// the exact same recordings as the 3D theater (../threejs-script-animation-development).
// speechSynthesis below is only a fallback for text without a recording.
const AUDIO = import.meta.glob("./audio/*.mp3", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const TEXT_TO_FILE = MANIFEST as Record<string, string>;

let token = 0;
let curAudio: HTMLAudioElement | null = null;

function stopAudio() {
  if (curAudio) {
    curAudio.pause();
    curAudio = null;
  }
}

/** Speak English text. onEnd is only called if this utterance was not cancelled. */
export function speak(text: string, opts: { pitch?: number; rate?: number; onEnd?: () => void } = {}) {
  const my = ++token;
  const file = TEXT_TO_FILE[text];
  const url = file ? AUDIO[`./audio/${file}`] : undefined;
  if (url) {
    stopAudio();
    const a = new Audio(url);
    curAudio = a;
    if (opts.rate && opts.rate !== 1) a.playbackRate = opts.rate;
    // keep the original pitch while slowing down (no chipmunk/demon effect)
    Object.assign(a, { preservesPitch: true, webkitPreservesPitch: true });
    const done = () => {
      if (my === token) opts.onEnd?.();
    };
    a.onended = done;
    a.onerror = done;
    void a.play().catch(done);
    return;
  }
  // Fallback: browser speechSynthesis (robotic — only if no recording exists)
  if (!("speechSynthesis" in window)) {
    if (opts.onEnd) setTimeout(() => my === token && opts.onEnd!(), 1500 + text.length * 60);
    return;
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  // Make stretched sound effects pronounceable
  const clean = text
    .replace(/Pss+h+/gi, "pshh")
    .replace(/BUU+RP/gi, "burp")
    .replace(/Zooo+p/gi, "zoop")
    .replace(/\b[A-Z]{2,}\b/g, (w) => w.toLowerCase());
  const u = new SpeechSynthesisUtterance(clean);
  u.lang = "en-US";
  const voice = synth.getVoices().find((v) => v.lang.replace("_", "-") === "en-US");
  if (voice) u.voice = voice;
  u.pitch = opts.pitch ?? 1.1;
  u.rate = opts.rate ?? 0.85;
  let finished = false;
  const done = () => {
    if (finished || my !== token) return;
    finished = true;
    clearTimeout(guard);
    opts.onEnd?.();
  };
  // Some browsers never fire onend, so keep a fallback timer
  const guard = setTimeout(done, 4000 + (clean.length * 110) / u.rate);
  u.onend = done;
  u.onerror = done;
  synth.speak(u);
}

export function stopSpeak() {
  token++;
  stopAudio();
  window.speechSynthesis?.cancel();
}

/** Short sound effects with Web Audio */
let ctx: AudioContext | null = null;
export function beep(freqs: number[], step = 0.1) {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
    freqs.forEach((f, i) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      const t = ctx!.currentTime + i * step;
      o.type = "triangle";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + step * 1.5);
      o.connect(g).connect(ctx!.destination);
      o.start(t);
      o.stop(t + step * 1.5);
    });
  } catch {
    /* audio not available */
  }
}

export function Avatar({ who, size = "h-14 w-14" }: { who: Who; size?: string }) {
  const c = cast[who];
  if (!c.imgs.length)
    return <div className={`${size} grid shrink-0 place-items-center rounded-full border-4 border-white bg-yellow-200 text-2xl shadow`}>{c.emoji}</div>;
  return (
    <div className="flex shrink-0 -space-x-6">
      {c.imgs.map((s) => (
        <img key={s} src={s} alt={c.name} className={`${size} rounded-full border-4 border-white object-cover shadow`} />
      ))}
    </div>
  );
}
