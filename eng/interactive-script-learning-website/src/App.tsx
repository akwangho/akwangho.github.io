import { useState } from "react";
import hero from "./assets/hero.jpg";
import ScriptReader from "./components/ScriptReader";
import Flashcards from "./components/Flashcards";
import Games from "./components/Games";
import DrawingBoard from "./components/DrawingBoard";
import { avatars, beep, speak, stopSpeak } from "./lib";

const tabs = [
  { id: "script", label: "看劇本", icon: "📜" },
  { id: "words", label: "學單字", icon: "🃏" },
  { id: "games", label: "玩遊戲", icon: "🎮" },
  { id: "draw", label: "畫一畫", icon: "🎨" },
] as const;

const characters = [
  { img: avatars.Leo, name: "Leo", zh: "挑食男孩", say: "Ugh! I hate vegetables!", mean: "我討厭蔬菜！", pitch: 1.3, color: "bg-sky-200" },
  { img: avatars.Sam, name: "Sam", zh: "電玩迷", say: "Did you see that cool robot?", mean: "你有看到那個酷機器人嗎？", pitch: 1.5, color: "bg-orange-200" },
  { img: avatars.Mia, name: "Mia", zh: "光盤隊長", say: "Never waste a single bite!", mean: "一口都不能浪費！", pitch: 1.7, color: "bg-pink-200" },
  { img: avatars.Monster, name: "Monster", zh: "剩食怪獸", say: "I am the Leftover Monster!", mean: "我是剩食怪獸！", pitch: 0.2, color: "bg-lime-200" },
];

function readStars() {
  try {
    return Number(localStorage.getItem("stars503")) || 0;
  } catch {
    return 0;
  }
}

export default function App() {
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("script");
  const [stars, setStars] = useState(readStars);
  const [talk, setTalk] = useState<string | null>(null);

  const addStars = (n: number) =>
    setStars((s) => {
      try {
        localStorage.setItem("stars503", String(s + n));
      } catch {
        /* storage unavailable */
      }
      return s + n;
    });

  return (
    <div className="min-h-screen pb-16">
      <header className="mx-auto max-w-5xl px-3 pt-4">
        <div className="overflow-hidden rounded-[2rem] border-8 border-white bg-white shadow-2xl">
          <div className="relative">
            <img src={hero} alt="小朋友們大戰剩食怪獸" className="w-full" />
            <span className="absolute top-3 left-3 rounded-full bg-yellow-300 px-4 py-1 font-black shadow">🏫 503 班英文劇場</span>
            <span className="absolute top-3 right-3 rounded-full bg-white px-4 py-1 font-black shadow">⭐ {stars}</span>
          </div>
          <div className="bg-gradient-to-r from-emerald-500 to-lime-500 px-4 py-4 text-center text-white">
            <h1 className="font-display text-3xl font-extrabold drop-shadow sm:text-5xl">Attack of the Leftover Monster!</h1>
            <p className="mt-1 text-2xl font-black sm:text-3xl">👾 剩食怪獸大進擊！</p>
          </div>
        </div>

        <a
          href="2027-01-02-attack-of-the-leftover-monster.html"
          className="mt-4 flex items-center justify-center gap-2 rounded-3xl border-4 border-white bg-gradient-to-r from-sky-500 to-emerald-500 px-4 py-3 text-center text-xl font-black text-white shadow-xl transition hover:-translate-y-1 hover:shadow-2xl"
        >
          🎬 進入 3D 動畫劇場（Three.js ．大模型真人語音版）➜
        </a>

        <h2 className="mt-6 mb-2 text-center text-xl font-black">✨ 認識角色（點點看，他會說話喔！）</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {characters.map((c) => (
            <button
              key={c.name}
              onClick={() => {
                setTalk(c.name);
                speak(c.say, { pitch: c.pitch, onEnd: () => setTalk(null) });
              }}
              className={`rounded-3xl border-4 border-white p-3 shadow-lg transition hover:-translate-y-1 ${c.color}`}
            >
              <img src={c.img} alt={c.name} className={`mx-auto h-28 w-28 rounded-full border-4 border-white object-cover ${talk === c.name ? "animate-bounce" : ""}`} />
              <p className="font-display mt-1 text-xl font-extrabold">{c.name}</p>
              <p className="font-bold">{c.zh}</p>
              <p className="mt-1 rounded-xl bg-white/80 p-1.5 text-sm">
                💬 {c.say}
                <br />
                <span className="text-slate-600">{c.mean}</span>
              </p>
            </button>
          ))}
        </div>
      </header>

      <nav className="sticky top-0 z-30 mt-5 bg-amber-50/95 py-2 shadow-md backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-4 gap-2 px-3">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                stopSpeak();
                beep([600, 800], 0.06);
                setTab(t.id);
              }}
              className={`rounded-2xl border-b-4 py-2 font-black transition ${tab === t.id ? "border-orange-700 bg-orange-500 text-white" : "border-slate-300 bg-white"}`}
            >
              <span className="block text-2xl">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      <main className="mx-auto max-w-5xl px-3 pt-5">
        {tab === "script" && <ScriptReader />}
        {tab === "words" && <Flashcards />}
        {tab === "games" && <Games addStars={addStars} />}
        {tab === "draw" && <DrawingBoard />}
      </main>

      <footer className="mt-10 px-3 text-center font-bold text-emerald-800">
        <p className="font-display text-xl">Take what you need, and eat what you take! 🌍</p>
        <p>需要多少拿多少，拿了就要吃完！</p>
        <p className="mt-3">
          <a href="2027-01-02-attack-of-the-leftover-monster.html" className="inline-block rounded-full bg-emerald-600 px-5 py-2 text-white shadow transition hover:-translate-y-0.5 hover:bg-emerald-500">
            🎬 看 3D 動畫劇場版 ➜
          </a>
        </p>
      </footer>
    </div>
  );
}
