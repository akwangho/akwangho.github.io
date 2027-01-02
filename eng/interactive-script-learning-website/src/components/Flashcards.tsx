import { useState } from "react";
import { groups } from "../data/vocab";
import { speak } from "../lib";

export default function Flashcards() {
  const [g, setG] = useState(0);
  const [flipped, setFlipped] = useState<string[]>([]);
  const group = groups[g];
  return (
    <div className="space-y-5">
      <div className="card text-center">
        <h2 className="text-2xl font-black">🃏 單字魔法卡</h2>
        <p className="text-slate-600">先看圖猜猜看，點卡片翻面看中文和例句！</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {groups.map((x, i) => (
            <button key={x.name} onClick={() => setG(i)} className={`btn ${i === g ? "bg-orange-500 text-white" : "bg-white"}`}>
              {x.icon} {x.name}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {group.words.map((w) => {
          const back = flipped.includes(w.en);
          const toggle = () => {
            setFlipped((f) => (back ? f.filter((x) => x !== w.en) : [...f, w.en]));
            speak(w.en, { rate: 0.75 });
          };
          return (
            <button key={w.en} onClick={toggle} className="h-60 [perspective:900px]">
              <div className={`relative h-full w-full transition-transform duration-500 [transform-style:preserve-3d] ${back ? "[transform:rotateY(180deg)]" : ""}`}>
                <div className={`absolute inset-0 flex flex-col items-center justify-center rounded-3xl border-4 border-white shadow-lg [backface-visibility:hidden] ${group.color}`}>
                  <span className="text-7xl drop-shadow">{w.emoji}</span>
                  <span className="font-display mt-3 px-1 text-2xl font-extrabold">{w.en}</span>
                  <span className="text-sm text-slate-600">🔊 點我翻面</span>
                </div>
                <div className="absolute inset-0 flex [transform:rotateY(180deg)] flex-col items-center justify-center gap-2 rounded-3xl border-4 border-orange-400 bg-white p-3 shadow-lg [backface-visibility:hidden]">
                  <span className="text-3xl font-black">{w.zh}</span>
                  <span className="font-display text-lg font-semibold text-indigo-700">{w.ex}</span>
                  <span className="text-sm text-slate-600">{w.exZh}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
