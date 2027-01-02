import { useEffect, useRef, useState } from "react";

const COLORS = ["#222222", "#e53935", "#fb8c00", "#fdd835", "#43a047", "#1e88e5", "#8e24aa", "#ec407a", "#8d5524", "#ffffff"];
const STAMPS = ["🥦", "🥕", "🌽", "🍚", "🍗", "🍦", "👾", "🤖", "🌍", "⭐", "🥄", "🍱"];
const W = 1200, H = 800;

export default function DrawingBoard({ title, photos, onClose, onReplay }: { title: string; photos: string[]; onClose: () => void; onReplay: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [color, setColor] = useState(COLORS[4]);
  const [size, setSize] = useState(12);
  const [stamp, setStamp] = useState("");
  const [photo, setPhoto] = useState("");
  const history = useRef<ImageData[]>([]);
  const last = useRef<[number, number] | null>(null);
  const g = () => ref.current!.getContext("2d", { willReadFrequently: true })!;

  const clear = () => {
    g().fillStyle = "#fff";
    g().fillRect(0, 0, W, H);
  };
  useEffect(clear, []);

  const save = () => {
    history.current.push(g().getImageData(0, 0, W, H));
    if (history.current.length > 20) history.current.shift();
  };
  const pos = (e: React.PointerEvent): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  };
  const stroke = (a: [number, number], b: [number, number]) => {
    const c = g();
    c.strokeStyle = color;
    c.lineWidth = size;
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(b[0] + 0.1, b[1]);
    c.stroke();
  };
  const down = (e: React.PointerEvent) => {
    save();
    const p = pos(e);
    if (stamp) {
      const c = g();
      c.font = `${60 + size * 3}px sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "#000";
      c.fillText(stamp, ...p);
      return;
    }
    ref.current!.setPointerCapture(e.pointerId);
    last.current = p;
    stroke(p, p);
  };
  const move = (e: React.PointerEvent) => {
    if (!last.current) return;
    const p = pos(e);
    stroke(last.current, p);
    last.current = p;
  };
  const download = () => {
    const a = document.createElement("a");
    a.href = ref.current!.toDataURL("image/png");
    a.download = "class503-my-drawing.png";
    a.click();
  };
  const btn = "rounded-full bg-white px-4 py-2 font-semibold text-slate-700 shadow hover:scale-105 active:scale-95 transition";

  return (
    <div className="absolute inset-0 z-40 overflow-auto bg-gradient-to-b from-amber-100 via-lime-100 to-sky-200 p-3 md:p-5">
      <div className="mx-auto flex max-w-6xl flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-2xl font-bold text-emerald-800 md:text-4xl">🎨 {title}</h2>
          <div className="flex gap-2">
            <button className={btn} onClick={onClose}>回到舞台</button>
            <button className={btn} onClick={onReplay}>🔁 再演一次</button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/70 p-2">
          {COLORS.map((c) => (
            <button key={c} aria-label={c} onClick={() => { setColor(c); setStamp(""); }} className={`h-9 w-9 rounded-full border-4 ${color === c && !stamp ? "scale-125 border-slate-800" : "border-white"}`} style={{ background: c }} />
          ))}
          <label className="ml-2 flex items-center gap-2 text-sm font-semibold">
            粗細
            <input type="range" min={3} max={45} value={size} onChange={(e) => setSize(+e.target.value)} />
          </label>
          <button className={btn} onClick={() => { const d = history.current.pop(); if (d) g().putImageData(d, 0, 0); }}>↩ 復原</button>
          <button className={btn} onClick={() => { save(); clear(); }}>🗑 清除</button>
          <button className={btn} onClick={download}>💾 存成圖片</button>
        </div>
        <div className="flex flex-wrap gap-1 rounded-2xl bg-white/70 p-2">
          <span className="self-center px-2 text-sm font-semibold">貼紙</span>
          {STAMPS.map((s) => (
            <button key={s} onClick={() => setStamp(stamp === s ? "" : s)} className={`rounded-xl px-2 text-2xl ${stamp === s ? "bg-amber-300 scale-110" : "hover:bg-white"}`}>{s}</button>
          ))}
        </div>
        <div className="flex flex-col gap-3 lg:flex-row">
          <canvas ref={ref} width={W} height={H} onPointerDown={down} onPointerMove={move} onPointerUp={() => (last.current = null)} onPointerCancel={() => (last.current = null)} className="w-full min-w-0 flex-1 cursor-crosshair touch-none self-start rounded-2xl border-8 border-amber-700/70 bg-white shadow-xl" />
          {photos.length > 0 && (
            <div className="flex shrink-0 gap-2 overflow-auto lg:w-52 lg:flex-col">
              <p className="text-sm font-semibold text-slate-600">劇照參考（點一下放大）</p>
              {photos.map((p, i) => (
                <img key={i} src={p} alt={`劇照 ${i + 1}`} onClick={() => setPhoto(p)} className="w-40 cursor-zoom-in rounded-lg shadow lg:w-full" />
              ))}
            </div>
          )}
        </div>
      </div>
      {photo && <img src={photo} alt="劇照" onClick={() => setPhoto("")} className="fixed inset-0 z-50 h-full w-full cursor-zoom-out bg-black/80 object-contain p-4" />}
    </div>
  );
}
