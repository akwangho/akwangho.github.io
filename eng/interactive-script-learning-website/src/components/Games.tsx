import { useState } from "react";
import { allVocab } from "../data/vocab";
import { allLines } from "../data/script";
import { Avatar, beep, cast, speak } from "../lib";

const shuffle = <T,>(a: T[]) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

type Mode = "listen" | "picture" | "sentence" | "story";
type Q = { prompt: string; say?: string; emoji?: string; answer: string; options: string[]; who?: (typeof allLines)[number]["who"] };

const story = [
  "🕛 午餐快結束，Leo 和 Sam 還沒吃完",
  "👮‍♀️ 光盤隊長 Mia 來檢查盤子",
  "🚮 兩人偷偷把飯菜倒進廚餘桶",
  "👾 剩食怪獸醒來了",
  "🥢 全班拿起湯匙和筷子一起進攻",
  "🥦 Leo 勇敢吃下花椰菜",
  "🐜 怪獸變得像螞蟻一樣小，逃走了",
  "🥣 Leo 想再來一碗花椰菜",
];

const modes: { id: Mode; icon: string; name: string; desc: string; color: string }[] = [
  { id: "picture", icon: "🖼️", name: "看圖猜單字", desc: "看圖案，選出英文", color: "bg-lime-200" },
  { id: "listen", icon: "👂", name: "順風耳挑戰", desc: "聽聲音，選出中文", color: "bg-sky-200" },
  { id: "sentence", icon: "💬", name: "台詞偵探", desc: "這句英文是什麼意思？", color: "bg-pink-200" },
  { id: "story", icon: "🧩", name: "故事排排看", desc: "照劇情順序點一點", color: "bg-violet-200" },
];

function makeQuiz(mode: Mode): Q[] {
  if (mode === "sentence") {
    const pool = allLines.filter((l) => l.en.split(" ").length >= 5);
    return shuffle(pool).slice(0, 8).map((l) => ({
      prompt: l.en,
      say: l.en,
      who: l.who,
      answer: l.zh,
      options: shuffle([l.zh, ...shuffle(pool.filter((x) => x.zh !== l.zh)).slice(0, 2).map((x) => x.zh)]),
    }));
  }
  return shuffle(allVocab).slice(0, 8).map((w) => {
    const key = mode === "picture" ? "en" : "zh";
    return {
      prompt: mode === "picture" ? w.zh : "按喇叭再聽一次",
      say: w.en,
      emoji: mode === "picture" ? w.emoji : "🔊",
      answer: w[key],
      options: shuffle([w[key], ...shuffle(allVocab.filter((x) => x.en !== w.en)).slice(0, 3).map((x) => x[key])]),
    };
  });
}

export default function Games({ addStars }: { addStars: (n: number) => void }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [qs, setQs] = useState<Q[]>([]);
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [order, setOrder] = useState<string[]>([]);
  const [cards, setCards] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);

  const start = (m: Mode) => {
    setMode(m);
    setI(0);
    setScore(0);
    setChosen(null);
    setOrder([]);
    setWrong(null);
    if (m === "story") setCards(shuffle(story));
    else {
      const q = makeQuiz(m);
      setQs(q);
      if (m === "listen") speak(q[0].say!, { rate: 0.75 });
    }
  };

  const good = () => beep([523, 659, 784]);
  const bad = () => beep([220, 180], 0.15);

  const choose = (o: string) => {
    if (chosen) return;
    setChosen(o);
    if (o === qs[i].answer) {
      good();
      setScore((s) => s + 1);
      addStars(1);
    } else bad();
  };

  const next = () => {
    setChosen(null);
    setI(i + 1);
    if (mode === "listen" && qs[i + 1]) speak(qs[i + 1].say!, { rate: 0.75 });
  };

  const tapStory = (c: string) => {
    if (c === story[order.length]) {
      good();
      setOrder([...order, c]);
      setWrong(null);
      addStars(1);
    } else {
      bad();
      setWrong(c);
    }
  };

  if (!mode)
    return (
      <div className="space-y-5">
        <div className="card text-center">
          <h2 className="text-2xl font-black">🎮 打怪闖關</h2>
          <p>答對一題就得到一顆 ⭐，收集星星打敗剩食怪獸！</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {modes.map((m) => (
            <button key={m.id} onClick={() => start(m.id)} className={`rounded-3xl border-4 border-white p-6 shadow-lg transition hover:-translate-y-1 hover:rotate-1 ${m.color}`}>
              <div className="text-6xl">{m.icon}</div>
              <div className="mt-2 text-2xl font-black">{m.name}</div>
              <div>{m.desc}</div>
            </button>
          ))}
        </div>
      </div>
    );

  const finished = mode === "story" ? order.length === story.length : i >= qs.length;
  const q = qs[i];
  const total = mode === "story" ? story.length : qs.length;
  const done = mode === "story" ? order.length : score;
  const size = Math.max(0.25, 1 - done / total);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <button onClick={() => setMode(null)} className="btn bg-white">⬅️ 回遊戲選單</button>
      <div className="card flex items-center gap-3">
        <div className="grid h-20 w-20 shrink-0 place-items-center">
          <div style={{ transform: `scale(${size})` }} className="transition-transform duration-500"><Avatar who="Monster" size="h-20 w-20" /></div>
        </div>
        <div className="flex-1">
          <p className="font-bold">👾 怪獸的力量（答對牠就縮小！）</p>
          <div className="h-5 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full bg-lime-500 transition-all duration-500" style={{ width: `${100 - (done / total) * 100}%` }} />
          </div>
        </div>
      </div>

      {finished ? (
        <div className="card pop text-center">
          <div className="text-7xl">{done >= total * 0.75 ? "🏆🎉" : "💪🥦"}</div>
          <h3 className="mt-2 text-3xl font-black">{done >= total * 0.75 ? "怪獸被打敗啦！" : "差一點點！再挑戰一次！"}</h3>
          <p className="my-2 text-xl">成績：{done} / {total}</p>
          <button onClick={() => start(mode)} className="btn bg-orange-500 text-white">🔁 再玩一次</button>
        </div>
      ) : mode === "story" ? (
        <div className="card space-y-3">
          <p className="text-lg font-black">按照故事發生的順序點下去！</p>
          <ol className="space-y-2">
            {order.map((c, n) => <li key={c} className="rounded-xl bg-lime-200 p-3 font-bold">{n + 1}. {c}</li>)}
          </ol>
          <div className="grid gap-2">
            {cards.filter((c) => !order.includes(c)).map((c) => (
              <button key={c} onClick={() => tapStory(c)} className={`rounded-xl border-2 p-3 text-left font-bold ${wrong === c ? "border-red-500 bg-red-100" : "border-violet-300 bg-violet-50"}`}>{c}</button>
            ))}
          </div>
        </div>
      ) : (
        <div className="card space-y-4 text-center">
          <p className="font-bold text-slate-500">第 {i + 1} / {qs.length} 題</p>
          {q.emoji && <button onClick={() => speak(q.say!, { rate: 0.75 })} className="text-8xl">{q.emoji}</button>}
          {q.who && <div className="flex items-center justify-center gap-2"><Avatar who={q.who} />{cast[q.who].name} 說：</div>}
          <p className={mode === "sentence" ? "font-display text-2xl font-bold" : "text-2xl font-black"}>{q.prompt}</p>
          {mode === "sentence" && <button onClick={() => speak(q.say!, { pitch: cast[q.who!].pitch })} className="btn bg-sky-200">🔊 聽聽看</button>}
          <div className={`grid gap-3 ${mode === "sentence" ? "" : "grid-cols-2"}`}>
            {q.options.map((o) => (
              <button key={o} onClick={() => choose(o)} className={`rounded-2xl border-4 p-3 text-xl font-bold transition ${chosen && o === q.answer ? "border-green-500 bg-green-200" : chosen === o ? "border-red-500 bg-red-200" : "border-amber-200 bg-amber-50 hover:bg-amber-100"}`}>{o}</button>
            ))}
          </div>
          {chosen && (
            <div className="pop space-y-2">
              <p className="text-2xl font-black">{chosen === q.answer ? "🎉 答對了！Great job!" : "😅 沒關係！正確答案是綠色那個"}</p>
              <button onClick={next} className="btn bg-emerald-500 text-white">下一題 ➡️</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
