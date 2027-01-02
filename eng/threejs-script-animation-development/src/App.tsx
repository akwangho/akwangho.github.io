import { useCallback, useEffect, useRef, useState } from "react";
import "@fontsource/fredoka/500.css";
import "@fontsource/fredoka/700.css";
import { initAudio, pauseAudio, performLine, setCustomSong, setMusic, settings, stopAll } from "./audio";
import DrawingBoard from "./components/DrawingBoard";
import { LINES, SCENES, type Who } from "./script";
import { TheatreStage } from "./three/stage";

const STYLE: Record<Who, { icon: string; color: string }> = {
  leo: { icon: "🧒", color: "#f97316" },
  sam: { icon: "🎮", color: "#2563eb" },
  mia: { icon: "⭐", color: "#db2777" },
  monster: { icon: "👾", color: "#4d7c0f" },
  n1: { icon: "🎤", color: "#7c3aed" },
  n2: { icon: "🎙️", color: "#0d9488" },
  all: { icon: "👥", color: "#b45309" },
};
const ROLES = [
  ["", "全部自動播放"],
  ["leo", "我演 Leo"],
  ["sam", "我演 Sam"],
  ["mia", "我演 Mia"],
  ["monster", "我演 Monster"],
  ["n1", "我演 N1"],
  ["n2", "我演 N2"],
  ["all", "我演 ALL（全班）"],
];

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<TheatreStage | null>(null);
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [idx, setIdx] = useState(0);
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [chars, setChars] = useState(0);
  const [rate, setRate] = useState(1);
  const [role, setRole] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [voice, setVoice] = useState(true);
  const [music, setMusicOn] = useState(true);
  const [sfx, setSfx] = useState(true);
  const [names, setNames] = useState(true);
  const [more, setMore] = useState(false);
  const [showScript, setShowScript] = useState(false);
  const [showDraw, setShowDraw] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [flash, setFlash] = useState(false);
  const timer = useRef(0);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const paused = useRef(false);
  const completed = useRef(false);

  const line = LINES[idx];

  useEffect(() => {
    let dead = false;
    // wait for the font so that textures use it
    const go = () => {
      if (dead || stage.current) return;
      stage.current = new TheatreStage(host.current!);
      setReady(true);
    };
    Promise.race([document.fonts.load("700 40px Fredoka"), new Promise((r) => setTimeout(r, 1500))]).then(go, go);
    return () => {
      dead = true;
      stage.current?.dispose();
      stage.current = null;
      stopAll();
      setMusic("none");
    };
  }, []);

  const jump = useCallback((i: number) => {
    const n = Math.max(0, Math.min(LINES.length - 1, i));
    setIdx((cur) => {
      stage.current?.setLine(n, Math.abs(n - cur) > 1);
      return n;
    });
    setRun((r) => r + 1);
    setShowDraw(false);
    if (paused.current) {
      paused.current = false;
      pauseAudio(false);
    }
    setPlaying(true);
  }, []);

  // perform the current line
  useEffect(() => {
    if (!started) return;
    const l = LINES[idx];
    clearTimeout(timer.current);
    setChars(0);
    completed.current = false;
    const mine = l.kind === "line" && !!role && l.who.includes(role as Who);
    setWaiting(mine);
    setMusic(l.stage.music);
    if (stage.current) stage.current.speaking = l.kind === "line" && !mine;
    performLine(l, rate, mine, setChars, () => {
      completed.current = true;
      if (stage.current) stage.current.speaking = false;
      if (l.kind === "end") {
        setShowDraw(true);
        setPlaying(false);
      } else if (!mine && playingRef.current) {
        timer.current = window.setTimeout(() => jump(idx + 1), 450);
      }
    });
    return () => {
      clearTimeout(timer.current);
      stopAll();
    };
  }, [idx, run, started, role, rate, jump]);

  const toggle = useCallback(() => {
    if (waiting) return jump(idx + 1);
    if (playing) {
      paused.current = true;
      clearTimeout(timer.current);
      pauseAudio(true);
      speechSynthesis?.cancel();
      if (stage.current) {
        stage.current.paused = true;
        stage.current.speaking = false;
      }
      setPlaying(false);
    } else {
      jump(idx);
    }
  }, [playing, waiting, idx, jump]);

  useEffect(() => {
    if (stage.current && playing) stage.current.paused = false;
  }, [playing, run]);

  useEffect(() => {
    if (stage.current) stage.current.showNames = names;
  }, [names, ready]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!started || showDraw || (e.target as HTMLElement).tagName === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      } else if (e.code === "ArrowRight" || e.code === "PageDown") jump(idx + 1);
      else if (e.code === "ArrowLeft" || e.code === "PageUp") jump(idx - 1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [started, showDraw, toggle, jump, idx]);

  const start = (r = role) => {
    initAudio();
    setRole(r);
    setStarted(true);
    jump(0);
  };

  const photo = () => {
    const url = stage.current?.snapshot();
    if (!url) return;
    setPhotos((p) => [...p.slice(-7), url]);
    setFlash(true);
    setTimeout(() => setFlash(false), 180);
  };

  const flip = (key: "voice" | "sfx" | "music", v: boolean, set: (b: boolean) => void) => {
    settings[key] = v;
    set(v);
    if (key === "music") setMusic(v ? line.stage.music : "none");
    else setRun((r) => r + 1);
  };

  // karaoke words
  let pos = 0;
  const words = line.text.split(/(\s+)/).map((w, i) => {
    const s = pos;
    pos += w.length;
    const on = chars >= s && chars < pos && chars < line.text.length;
    const read = chars >= pos || chars >= line.text.length;
    return (
      <span key={i} className={`rounded-md transition-colors ${on ? "bg-yellow-300 text-slate-900" : read ? "text-slate-900" : "text-slate-400"}`}>
        {w}
      </span>
    );
  });

  const who = line.who.length === 1 ? STYLE[line.who[0]] : STYLE.all;
  const btn = "rounded-full bg-white/10 px-3 py-1.5 text-sm font-medium hover:bg-white/25 active:scale-95 transition whitespace-nowrap";
  const chip = (on: boolean) => `${btn} ${on ? "!bg-emerald-500 text-white" : "opacity-60"}`;

  return (
    <div ref={root} className="flex h-dvh w-full flex-col overflow-hidden bg-slate-900 text-white" style={{ fontFamily: "Fredoka, 'Noto Sans TC', 'Microsoft JhengHei', sans-serif" }}>
      <div className="relative min-h-0 flex-1">
        <div ref={host} className="absolute inset-0" />
        {flash && <div className="absolute inset-0 bg-white/80" />}

        {started && (
          <>
            <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-slate-900/70 px-4 py-1 text-sm font-semibold backdrop-blur">
              {SCENES.slice(0, -1).filter((s) => s.index <= idx).pop()?.label}
            </div>
            <div className="absolute right-3 top-3 flex gap-2">
              <button className="rounded-full bg-slate-900/70 px-3 py-1 text-sm backdrop-blur hover:bg-slate-700" onClick={photo}>📸 拍劇照{photos.length ? ` (${photos.length})` : ""}</button>
              <button className="rounded-full bg-slate-900/70 px-3 py-1 text-sm backdrop-blur hover:bg-slate-700" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen())}>⛶ 全螢幕</button>
            </div>

            {(line.kind === "scene" || line.kind === "heading" || line.kind === "title") && (
              <div key={idx} className="card-in pointer-events-none absolute inset-x-3 top-[18%] mx-auto max-w-3xl rounded-3xl border-4 border-yellow-300 bg-emerald-800/90 px-6 py-6 text-center shadow-2xl">
                <p className="text-2xl font-bold text-yellow-100 md:text-5xl">{line.text}</p>
              </div>
            )}

            {line.kind === "line" && (
              <div className="pointer-events-none absolute inset-x-2 bottom-2 mx-auto max-w-5xl">
                <div key={idx} className="card-in rounded-3xl border-4 bg-white/95 px-4 pb-3 pt-5 shadow-2xl md:px-7" style={{ borderColor: who.color }}>
                  <div className="absolute -top-4 left-5 rounded-full px-4 py-1 text-lg font-bold shadow-lg md:text-xl" style={{ background: who.color }}>
                    {line.who.map((w) => STYLE[w].icon).join("")} {line.speaker}
                  </div>
                  <p className="text-center text-xl font-bold leading-snug md:text-3xl">{words}</p>
                  {waiting && (
                    <div className="pointer-events-auto mt-2 flex items-center justify-center gap-3">
                      <span className="animate-bounce text-lg font-bold text-rose-600">🎭 換你了！大聲唸出來</span>
                      <button onClick={() => jump(idx + 1)} className="rounded-full bg-rose-500 px-5 py-1.5 font-bold text-white shadow hover:bg-rose-600">唸完了 ➜</button>
                    </div>
                  )}
                </div>
              </div>
            )}
            {line.kind === "end" && !showDraw && (
              <button onClick={() => setShowDraw(true)} className="absolute bottom-6 left-1/2 -translate-x-1/2 animate-pulse whitespace-nowrap rounded-full bg-yellow-300 px-7 py-3 text-xl font-bold text-slate-900 shadow-2xl">🎨 {line.text}</button>
            )}
          </>
        )}

        {!started && (
          <div className="absolute inset-0 flex flex-col items-center justify-between bg-gradient-to-b from-slate-900/75 via-transparent to-slate-900/85 p-5 text-center">
            <div className="mt-[3vh]">
              <p className="mb-2 inline-block rounded-full bg-yellow-300 px-4 py-1 font-bold text-slate-900">Class 503 · English Play</p>
              <h1 className="title-wobble text-4xl font-bold text-lime-300 md:text-7xl" style={{ textShadow: "0 5px 0 #14532d, 0 10px 30px #000" }}>
                Attack of the Leftover Monster!
              </h1>
            </div>
            <div className="mb-[2vh] flex flex-col items-center gap-3">
              <button disabled={!ready} onClick={() => start("")} className="rounded-full border-4 border-white bg-gradient-to-b from-orange-400 to-rose-500 px-10 py-4 text-2xl font-bold shadow-2xl transition hover:scale-105 disabled:opacity-50">
                {ready ? "▶ 開始表演" : "佈置教室中…"}
              </button>
              <div className="flex flex-wrap justify-center gap-2">
                {ROLES.slice(1).map(([v, n]) => (
                  <button key={v} disabled={!ready} onClick={() => start(v)} className="rounded-full bg-white/90 px-4 py-1.5 font-semibold text-slate-800 shadow hover:bg-yellow-200">{n}</button>
                ))}
              </div>
              <a
                href="2027-01-02-attack-of-the-leftover-monster-learning.html"
                className="rounded-full border-2 border-yellow-300 bg-slate-900/70 px-5 py-2 font-bold text-yellow-200 shadow backdrop-blur transition hover:bg-slate-800"
              >
                📜 學習網頁：劇本・單字・遊戲 ➜
              </a>
              <p className="text-sm text-white/90">選角色可以練習台詞：輪到你時，電腦會安靜等你唸。請開啟喇叭 🔊（空白鍵：播放／暫停，←→：上一句／下一句）</p>
            </div>
          </div>
        )}
      </div>

      {started && (
        <div className="shrink-0 bg-slate-900 px-2 pb-2 pt-1">
          <input aria-label="進度" type="range" min={0} max={LINES.length - 1} value={idx} onChange={(e) => jump(+e.target.value)} className="block w-full accent-lime-400" />
          <div className="flex items-center gap-1.5 overflow-x-auto md:justify-center">
            <button className={btn} onClick={() => jump(idx - 1)}>⏮</button>
            <button className="whitespace-nowrap rounded-full bg-orange-500 px-5 py-1.5 font-bold hover:bg-orange-400" onClick={toggle}>{waiting ? "➜ 下一句" : playing ? "⏸ 暫停" : "▶ 播放"}</button>
            <button className={btn} onClick={() => jump(idx + 1)}>⏭</button>
            <span className="px-1 text-xs tabular-nums text-slate-400">{idx + 1}/{LINES.length}</span>
            {SCENES.map((s, i) => (
              <button key={s.index} title={s.label} className={btn} onClick={() => jump(s.index)}>
                {i === 0 ? "開場" : i === SCENES.length - 1 ? "🎨 畫畫" : `第${i}幕`}
              </button>
            ))}
            <button className={chip(more)} onClick={() => setMore(!more)}>⚙️ 設定</button>
            <button className={btn} onClick={() => setShowScript(true)}>📜 劇本</button>
            <a className={btn} href="2027-01-02-attack-of-the-leftover-monster-learning.html" title="劇本朗讀、單字卡、遊戲">📖 學習網頁</a>
          </div>
          {more && (
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
            <select aria-label="角色練習" value={role} onChange={(e) => { setRole(e.target.value); e.target.blur(); }} className="rounded-full bg-slate-700 px-2 py-1.5 text-sm">
              {ROLES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
            <select aria-label="速度" value={rate} onChange={(e) => { setRate(+e.target.value); e.target.blur(); }} className="rounded-full bg-slate-700 px-2 py-1.5 text-sm">
              <option value={0.7}>慢速</option>
              <option value={0.85}>稍慢</option>
              <option value={1}>正常</option>
              <option value={1.2}>快速</option>
            </select>
            <button className={chip(voice)} onClick={() => flip("voice", !voice, setVoice)}>🗣 配音</button>
            <button className={chip(music)} onClick={() => flip("music", !music, setMusicOn)}>🎵 音樂</button>
            <button className={chip(sfx)} onClick={() => flip("sfx", !sfx, setSfx)}>💥 音效</button>
            <button className={chip(names)} onClick={() => setNames(!names)}>🏷 名牌</button>
            <label className={`${btn} cursor-pointer`} title="Song 2 可以換成老師自備的音樂檔">
              📁 Song 2 音樂
              <input type="file" accept="audio/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { setCustomSong(f); setMusic(line.stage.music); } }} />
            </label>
          </div>
          )}
        </div>
      )}

      {showScript && (
        <div className="absolute inset-0 z-30 flex justify-center bg-black/70 p-3" onClick={() => setShowScript(false)}>
          <div className="w-full max-w-3xl overflow-auto rounded-3xl bg-amber-50 p-5 text-slate-800" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end">
              <button className="sticky top-0 rounded-full bg-slate-800 px-4 py-1 text-white" onClick={() => setShowScript(false)}>✕ 關閉</button>
            </div>
            {LINES.map((l, i) => (
              <button key={i} onClick={() => { setShowScript(false); jump(i); }} className={`block w-full rounded-lg px-2 py-1 text-left hover:bg-yellow-200 ${i === idx ? "bg-yellow-200" : ""} ${l.kind !== "line" ? "mt-3 text-lg font-bold text-emerald-800" : ""}`}>
                {l.speaker && <b style={{ color: (l.who.length === 1 ? STYLE[l.who[0]] : STYLE.all).color }}>{l.speaker}: </b>}
                {l.text}
              </button>
            ))}
          </div>
        </div>
      )}

      {showDraw && (
        <DrawingBoard title={LINES[LINES.length - 1].text} photos={photos} onClose={() => setShowDraw(false)} onReplay={() => { setShowDraw(false); jump(0); }} />
      )}
    </div>
  );
}
