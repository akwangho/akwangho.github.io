import { useEffect, useRef, useState } from "react";
import { allLines, isBlock, scenes, type Line, type Who } from "../data/script";
import { dict, WORD_RE } from "../data/dictionary";
import { Avatar, avatars, beep, cast, speak, stopSpeak } from "../lib";

const roles: Who[] = ["Leo", "Sam", "Mia", "Monster", "N1", "N2"];

function isMine(line: Line, role: Who | null) {
  if (!role) return false;
  if (line.who === role) return true;
  if (line.who === "LeoSam") return role === "Leo" || role === "Sam";
  if (line.who === "N12") return role === "N1" || role === "N2";
  return false;
}

type Popup = { word: string; zh: string };

export default function ScriptReader() {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [showZh, setShowZh] = useState(true);
  const [slow, setSlow] = useState(false);
  const [role, setRole] = useState<Who | null>(null);
  const [hideMine, setHideMine] = useState(false);
  const [playing, setPlaying] = useState<number | null>(null);
  const [auto, setAuto] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [popup, setPopup] = useState<Popup | null>(null);
  const [peek, setPeek] = useState<number[]>([]);
  const refs = useRef<Record<number, HTMLDivElement | null>>({});
  const scene = scenes[sceneIdx];
  const lines = scene.parts.flatMap((p) => (isBlock(p) ? p.lines : [p]));

  const halt = () => {
    stopSpeak();
    setAuto(false);
    setWaiting(false);
    setPlaying(null);
  };
  useEffect(() => () => stopSpeak(), []);

  const say = (line: Line, onEnd?: () => void) => {
    const c = cast[line.who];
    setPlaying(line.id);
    speak(line.en, { pitch: c.pitch, rate: slow ? 0.6 : c.rate, onEnd });
  };

  const run = (i: number) => {
    const line = lines[i];
    if (!line) return halt();
    setAuto(true);
    refs.current[line.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (isMine(line, role)) {
      stopSpeak();
      setPlaying(line.id);
      setWaiting(true);
      beep([660, 880]);
    } else {
      setWaiting(false);
      say(line, () => run(i + 1));
    }
  };

  const single = (line: Line) => {
    halt();
    say(line, () => setPlaying(null));
  };

  const lookup = (word: string) => {
    halt();
    const key = word.toLowerCase().replace("’", "'");
    setPopup({ word, zh: dict[key] ?? "（人名或聲音）" });
    speak(word, { rate: 0.7 });
  };

  const renderEn = (text: string) =>
    text.split(new RegExp(WORD_RE, "g")).map((part, i) =>
      i % 2 ? (
        <button key={i} onClick={() => lookup(part)} className="cursor-pointer rounded-md px-0.5 transition hover:bg-yellow-300">
          {part}
        </button>
      ) : (
        <span key={i}>{part}</span>
      ),
    );

  const renderLine = (line: Line) => {
    const c = cast[line.who];
    const mine = isMine(line, role);
    const hidden = mine && hideMine && !peek.includes(line.id);
    const active = playing === line.id;
    const right = line.who === "Monster" || line.who === "Mia";
    return (
      <div key={line.id} ref={(el) => { refs.current[line.id] = el; }} className={`flex items-start gap-2 sm:gap-3 ${right ? "flex-row-reverse" : ""}`}>
        <div className="pt-1"><Avatar who={line.who} size="h-11 w-11 sm:h-16 sm:w-16" /></div>
        <div className={`min-w-0 max-w-2xl flex-1 rounded-3xl border-b-4 border-2 p-3 sm:p-4 transition ${c.color} ${active ? "scale-[1.02] ring-4 ring-yellow-400 shadow-xl" : "shadow"}`}>
          <div className="mb-1 flex flex-wrap items-center gap-2 text-sm font-bold">
            <span className="rounded-full bg-white px-3 py-0.5">{c.name}</span>
            <span className="text-slate-500">{c.zh}</span>
            {mine && <span className="rounded-full bg-red-500 px-2 py-0.5 text-white">⭐ 我的台詞</span>}
            {line.action && <span className="rounded-full bg-fuchsia-500 px-2 py-0.5 text-white">{line.action}</span>}
            <button onClick={() => single(line)} aria-label="聽發音" className="ml-auto rounded-full bg-white px-3 py-1 text-lg shadow active:scale-90">
              {active && !waiting ? "🎶" : "🔊"}
            </button>
          </div>
          {hidden ? (
            <button onClick={() => setPeek((p) => [...p, line.id])} className="w-full rounded-xl border-2 border-dashed border-slate-400 bg-white/60 py-3 font-bold text-slate-500">
              🙈 背背看！（忘記了就點我偷看）
            </button>
          ) : (
            <p className="font-display text-xl leading-relaxed font-semibold sm:text-2xl">{renderEn(line.en)}</p>
          )}
          {showZh && <p className="mt-1 text-base text-slate-700">{line.zh}</p>}
          {showZh && line.tip && <p className="mt-2 rounded-xl bg-white/80 px-3 py-1.5 text-sm text-indigo-700">💡 {line.tip}</p>}
        </div>
      </div>
    );
  };

  const pick = (i: number) => {
    halt();
    setSceneIdx(i);
    setPeek([]);
  };

  const myCount = role ? allLines.filter((l) => isMine(l, role)).length : 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {scenes.map((s, i) => (
          <button key={s.key} onClick={() => pick(i)} className={`overflow-hidden rounded-2xl border-4 bg-white text-left shadow-md transition hover:-translate-y-1 ${i === sceneIdx ? "border-orange-500" : "border-white"}`}>
            <img src={s.img} alt={s.zh} className="aspect-[3/2] w-full object-cover" />
            <div className={`px-3 py-2 text-sm font-bold ${i === sceneIdx ? "bg-orange-500 text-white" : ""}`}>{s.zh}</div>
          </button>
        ))}
      </div>

      <div className="card overflow-hidden !p-0 md:flex">
        <img src={scene.img} alt={scene.title} className="w-full object-cover md:w-1/2" />
        <div className="flex flex-col justify-center gap-2 p-5">
          <h2 className="font-display text-2xl font-extrabold text-emerald-700">{scene.title}</h2>
          <h3 className="text-xl font-black">{scene.zh}</h3>
          <p className="rounded-2xl bg-yellow-100 p-3 text-lg">📖 {scene.summary}</p>
        </div>
      </div>

      <div className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-black">🎭 我演誰？</span>
          {[null, ...roles].map((r) => (
            <button key={r ?? "none"} onClick={() => { halt(); setRole(r); setPeek([]); }} className={`flex items-center gap-1 rounded-full border-2 px-3 py-1 font-bold ${role === r ? "border-red-500 bg-red-100" : "border-slate-200 bg-white"}`}>
              {r && r in avatars && <img src={avatars[r as keyof typeof avatars]} alt="" className="h-7 w-7 rounded-full" />}
              {r ?? "只是看看"}
            </button>
          ))}
        </div>
        {role && <p className="text-sm text-slate-600">整齣戲你有 <b className="text-red-600">{myCount}</b> 句專屬台詞。按「開始排練」，電腦唸別人的部分，輪到你時會「叮咚」停下來等你！（ALL 台詞可以跟著電腦一起大聲唸）</p>}
        <div className="flex flex-wrap gap-2">
          <button onClick={() => (auto ? halt() : run(0))} className="btn bg-emerald-500 text-white">
            {auto ? "⏹ 停止" : role ? "▶ 開始排練這一幕" : "▶ 整幕朗讀"}
          </button>
          <button onClick={() => setShowZh(!showZh)} className="btn bg-sky-200">{showZh ? "🙊 隱藏中文" : "🀄 顯示中文"}</button>
          <button onClick={() => { halt(); setSlow(!slow); }} className={`btn ${slow ? "bg-lime-400" : "bg-lime-100"}`}>🐢 慢慢唸：{slow ? "開" : "關"}</button>
          {role && <button onClick={() => { setHideMine(!hideMine); setPeek([]); }} className={`btn ${hideMine ? "bg-violet-400 text-white" : "bg-violet-100"}`}>🧠 背台詞模式：{hideMine ? "開" : "關"}</button>}
        </div>
        <p className="text-sm font-bold text-orange-600">👆 看不懂的單字，點一下就會告訴你意思和唸法！</p>
      </div>

      <div className="space-y-4">
        {scene.parts.map((p) =>
          isBlock(p) ? (
            <div key={p.title} className="space-y-4 rounded-[2rem] border-4 border-dashed border-fuchsia-400 bg-fuchsia-50/80 p-3 sm:p-5">
              <div className="text-center">
                <div className="animate-bounce text-3xl">🎵🥁🎶</div>
                <h3 className="font-display text-2xl font-extrabold text-fuchsia-700">【{p.title}】</h3>
                <p className="text-lg font-black">{p.zh}</p>
                <p className="text-sm text-slate-600">{p.note}</p>
                {p.title.startsWith("Chant 1") && <Rhythm />}
              </div>
              {p.lines.map(renderLine)}
            </div>
          ) : (
            renderLine(p)
          ),
        )}
      </div>

      <div className="flex justify-center gap-3">
        {sceneIdx < scenes.length - 1 ? (
          <button onClick={() => { pick(sceneIdx + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="btn bg-orange-500 text-lg text-white">下一幕 ➡️</button>
        ) : (
          <p className="text-2xl font-black text-emerald-700">🎉 全劇終！The End!</p>
        )}
      </div>

      {waiting && (
        <div className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-3xl border-4 border-red-500 bg-white p-3 shadow-2xl">
          <span className="text-xl font-black">🎤 換你了！大聲唸！</span>
          <div className="flex gap-2">
            <button onClick={halt} className="btn bg-slate-200">⏹</button>
            <button onClick={() => run(lines.findIndex((l) => l.id === playing) + 1)} className="btn bg-red-500 text-white">唸完了 ✔</button>
          </div>
        </div>
      )}

      {popup && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" onClick={() => setPopup(null)}>
          <div className="pop w-full max-w-xs rounded-3xl border-8 border-yellow-300 bg-white p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <p className="font-display text-4xl font-extrabold break-words text-indigo-700">{popup.word}</p>
            <p className="my-3 text-3xl font-black">{popup.zh}</p>
            <div className="flex justify-center gap-2">
              <button onClick={() => speak(popup.word, { rate: 0.7 })} className="btn bg-sky-200">🔊 再聽</button>
              <button onClick={() => speak(popup.word, { rate: 0.4 })} className="btn bg-lime-200">🐢 超慢</button>
              <button onClick={() => setPopup(null)} className="btn bg-orange-400 text-white">懂了！</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Rhythm() {
  const [beat, setBeat] = useState(-1);
  const timer = useRef<number | null>(null);
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setBeat(-1);
  };
  useEffect(() => stop, []);
  // 2-2-3 : clap clap | clap clap | clap clap clap
  const pattern = [1, 1, 0, 1, 1, 0, 1, 1, 1, 0];
  const start = () => {
    if (timer.current) return stop();
    let i = 0;
    const tick = () => {
      const k = i++ % pattern.length;
      setBeat(k);
      if (pattern[k]) beep([k >= 6 ? 520 : 390], 0.08);
    };
    tick();
    timer.current = window.setInterval(tick, 380);
  };
  return (
    <div className="mt-2 flex flex-col items-center gap-2">
      <div className="flex gap-1 text-2xl">
        {pattern.map((p, i) => (p ? <span key={i} className={`transition ${beat === i ? "scale-150" : "opacity-40"}`}>👏</span> : <span key={i} className="w-3" />))}
      </div>
      <button onClick={start} className="btn bg-fuchsia-500 text-white">{beat >= 0 ? "⏹ 停止節拍" : "🥁 練習 2-2-3 節拍"}</button>
    </div>
  );
}
