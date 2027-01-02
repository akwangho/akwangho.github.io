import { useEffect, useRef, useState } from "react";

const colors = ["#222222", "#ef4444", "#f97316", "#facc15", "#22c55e", "#15803d", "#38bdf8", "#2563eb", "#a855f7", "#ec4899", "#92400e", "#fdd0a2"];
const stickers = ["👾", "🥦", "🥕", "🌽", "🍚", "🍱", "🥄", "🥢", "🪣", "⭐", "❤️", "🏆"];

export default function DrawingBoard() {
  const ref = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const history = useRef<ImageData[]>([]);
  const [color, setColor] = useState(colors[4]);
  const [width, setWidth] = useState(10);
  const [sticker, setSticker] = useState<string | null>(null);

  const ctx = () => ref.current!.getContext("2d", { willReadFrequently: true })!;
  const clear = () => {
    const c = ctx();
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 900, 600);
  };
  useEffect(clear, []);

  const save = () => {
    history.current.push(ctx().getImageData(0, 0, 900, 600));
    if (history.current.length > 20) history.current.shift();
  };
  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left - 4) / (r.width - 8)) * 900, y: ((e.clientY - r.top - 4) / (r.height - 8)) * 600 };
  };
  const line = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const c = ctx();
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
  };
  const down = (e: React.PointerEvent) => {
    save();
    const p = pos(e);
    if (sticker) {
      const c = ctx();
      c.font = "80px serif";
      c.fillStyle = "#000";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(sticker, p.x, p.y);
      return;
    }
    ref.current!.setPointerCapture(e.pointerId);
    last.current = p;
    line(p, { x: p.x + 0.1, y: p.y });
  };
  const move = (e: React.PointerEvent) => {
    if (!last.current) return;
    const p = pos(e);
    line(last.current, p);
    last.current = p;
  };
  const up = () => (last.current = null);

  const download = () => {
    const a = document.createElement("a");
    a.href = ref.current!.toDataURL("image/png");
    a.download = "leftover-monster-503.png";
    a.click();
  };

  return (
    <div className="card space-y-3">
      <div className="text-center">
        <h2 className="font-display text-2xl font-extrabold">🎨 Draw a picture about this script.</h2>
        <p className="font-bold">畫一張和這個劇本有關的圖吧！（例如：剩食怪獸、你最喜歡的一幕）</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {colors.map((c) => (
          <button key={c} aria-label={`顏色 ${c}`} onClick={() => { setColor(c); setSticker(null); }} style={{ background: c }} className={`h-9 w-9 rounded-full border-4 ${!sticker && color === c ? "scale-125 border-slate-800" : "border-white shadow"}`} />
        ))}
        <button onClick={() => { setColor("#ffffff"); setSticker(null); }} className={`btn !py-1 ${!sticker && color === "#ffffff" ? "bg-slate-400" : "bg-slate-100"}`}>🧽 橡皮擦</button>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1">
        <span className="font-bold">貼紙：</span>
        {stickers.map((s) => (
          <button key={s} onClick={() => setSticker(sticker === s ? null : s)} className={`rounded-xl p-1 text-3xl ${sticker === s ? "bg-yellow-300" : ""}`}>{s}</button>
        ))}
      </div>
      <label className="flex items-center justify-center gap-2 font-bold">
        筆的粗細 <input type="range" min={3} max={50} value={width} onChange={(e) => setWidth(+e.target.value)} />
      </label>
      <canvas ref={ref} width={900} height={600} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className="aspect-[3/2] w-full cursor-crosshair touch-none rounded-2xl border-4 border-dashed border-emerald-400 bg-white" />
      <div className="flex flex-wrap justify-center gap-2">
        <button onClick={() => { const d = history.current.pop(); if (d) ctx().putImageData(d, 0, 0); }} className="btn bg-sky-200">↩️ 上一步</button>
        <button onClick={() => { save(); clear(); }} className="btn bg-rose-200">🗑️ 全部清除</button>
        <button onClick={download} className="btn bg-emerald-500 text-white">💾 存成圖片</button>
      </div>
    </div>
  );
}
