'use strict';
/* ============================================================
   monkey.js — 貼圖小猴（官方形象表切割幀）+ 向量小猴備援
   - 幀表：js/monkey_frames.js（tools/slice_monkey_sheet.py 自動產生，
     錨點=腳底中心，原圖去背已徹底去除白邊/影子/雜點）
   - 姿態：idle/walk/run/jump/fall/skid/hurt/dead/win/climb/carry/
     carryWalk/shoot/sit/sleep/hang（缺的動作由近似幀＋程式變形合成）
   - drawMonkey(ctx, o) 介面與舊版完全相容：x/y/size/dir/pose/phase/
     t/squash/stretch/rot/blink（另支援 vineX：climb 時對位藤蔓）
   ============================================================ */
const MonkeyArt = {
  ready: false, loaded: 0, total: 0, cv: {}, tintCache: {},
  load() {
    if (this.total) return;
    this.total = MONKEY_FRAME_META.length;
    for (const m of MONKEY_FRAME_META) {
      if (typeof window !== 'undefined' && window.__SMOKE__) {
        /* 測試環境：直接以畫布佔位（尺寸用真實幀表值） */
        const c = document.createElement('canvas');
        c.width = m.w; c.height = m.h;
        this.cv[m.key] = c; this.loaded++;
        continue;
      }
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        this.cv[m.key] = c;
        this.loaded++;
        this.ready = this.loaded >= this.total;
      };
      img.onerror = () => { this.loaded++; this.ready = this.loaded >= this.total; };
      img.src = m.file;
    }
    this.ready = typeof window !== 'undefined' && !!window.__SMOKE__;
  },
  get(key) { return this.cv[key] || null; },
  meta(key) { for (const m of MONKEY_FRAME_META) if (m.key === key) return m; return null; },
  /* 受傷/死亡泛紅版本（快取） */
  tinted(key, color) {
    const id = key + '|' + color;
    if (this.tintCache[id]) return this.tintCache[id];
    const src = this.cv[key];
    if (!src) return null;
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    this.tintCache[id] = c;
    return c;
  }
};
const MONKEY_REF_H = 324;            /* idle1 幀高＝遊戲中 size 的基準 */
/* 每幀尺寸正規化：形象表不同格的猴子大小不一（run/jump/shock 格畫得較小），
   以 idle1 的頭闊（耳距 184px／臉闊 179px）為基準逐幀量測修正，
   套在縮放 s 上，腳底錨點 ax/ay 與 climb 藤蔓對位都不受影響。
   坐／躺／抱坐等姿態本來就矮，只把頭部大小對齊，不拉到站立高度。 */
const FRAME_SCALE = {
  idle1: 1.00, idle2: 1.06, side: 1.00, back1: 1.02, back2: 1.02, back3: 1.02, run: 1.18, wave: 1.35, jump: 1.47,
  sit: 1.20, crouch: 1.38, lie: 1.24, sleep: 1.28, carry: 1.15,
  carryWalk: 1.18, climb: 1.39, hang: 1.05, cheer: 1.12, shock: 1.72
};
const POSE_FRAMES = {
  /* walk 只用 side 側面幀（run 幀是蹲跑姿勢，交替播放會一高一矮脈衝） */
  idle: ['idle1', 'idle2'], walk: ['side'], run: ['run'],
  jump: ['jump'], fall: ['shock'], skid: ['crouch'], crouch: ['crouch'], hurt: ['shock'],
  dead: ['lie'], win: ['cheer'], climb: ['climb'], carry: ['carry'],
  carryWalk: ['carryWalk'], shoot: ['wave'], sit: ['sit'], sleep: ['sleep'], hang: ['hang']
};
const MONKEY_POSES = Object.keys(POSE_FRAMES);
/* 單幀程序關鍵姿態：不把身形不同的 side/run 硬拼成連續幀。
   每個循環包含接觸、下沉、經過、抬起四個姿態，smoothstep 插值避免機械式跳動。 */
const MONKEY_WALK_CLIP = [
  { bob: 2, rot: -0.045, lean: 0.045, squash: 0.014 },
  { bob: -6, rot: 0, lean: 0.065, stretch: 0.012 },
  { bob: 2, rot: 0.045, lean: 0.045, squash: 0.014 },
  { bob: -6, rot: 0, lean: 0.065, stretch: 0.012 }
];
const MONKEY_RUN_CLIP = [
  { bob: 3, rot: -0.07, lean: 0.16, squash: 0.026 },
  { bob: -12, rot: 0.025, lean: 0.12, stretch: 0.022 },
  { bob: 3, rot: 0.07, lean: 0.16, squash: 0.026 },
  { bob: -12, rot: -0.025, lean: 0.12, stretch: 0.022 }
];
function monkeyKeyframed(ph, frames) {
  const x = (((ph || 0) % 1 + 1) % 1) * frames.length;
  const i = Math.floor(x) % frames.length, j = (i + 1) % frames.length;
  const u = x - Math.floor(x), k = u * u * (3 - 2 * u), a = frames[i], b = frames[j], out = {};
  for (const prop of ['bob', 'rot', 'lean', 'squash', 'stretch']) out[prop] = lerp(a[prop] || 0, b[prop] || 0, k);
  return out;
}
/* 每幀微調：傾斜／抬起（sheet px）；air/land/hurt 由獨立動作時間驅動。 */
const POSE_DYN = {
  idle: t => ({ bob: Math.sin(t * 2.1) * 7, rot: Math.sin(t * 2.1) * 0.015 }),
  walk: (t, ph) => monkeyKeyframed(ph, MONKEY_WALK_CLIP),
  run: (t, ph) => monkeyKeyframed(ph, MONKEY_RUN_CLIP),
  jump: (t, ph, o) => { /* 起跳壓縮→上升伸展→頂點安定；不曾延遲實際跳躍 */
    const air = Math.max(0, (o && o.airT) || 0), vy = (o && o.vy) || 0;
    const takeoff = 1 - clamp(air / MONKEY_TAKEOFF_DURATION, 0, 1);
    const apex = 1 - clamp(Math.abs(vy) / 170, 0, 1);
    return { bob: -4 * takeoff + 2 * apex, rot: lerp(-0.11, -0.02, clamp(air / 0.18, 0, 1)), lean: -0.04 + apex * 0.08, stretch: takeoff * 0.035 };
  },
  fall: (t, ph, o) => {
    const k = clamp(Math.max(0, (o && o.vy) || 0) / 920, 0, 1);
    return { rot: Math.sin(t * 8) * 0.025 + k * 0.055, bob: Math.sin(t * 6) * 2 + k * 3, lean: 0.03 + k * 0.07 };
  },
  skid: (t, ph, o) => { /* 煞車速度越快，後仰與壓低越明顯 */
    const k = clamp(Math.abs((o && o.speed) || 0) / 330, 0, 1);
    return { rot: -0.10 - k * 0.18, lean: -0.08 - k * 0.12, squash: 0.035 * k };
  },
  crouch: (t, ph, o) => {
    if (o && o.landT > 0) { /* 落地只補重心過場；重落地 squash 由物理事件統一處理，不重複壓扁 */
      const q = 1 - clamp(o.landT / 0.16, 0, 1);
      return { bob: (1 - q) * 3, rot: Math.sin(q * Math.PI) * 0.035, lean: (1 - q) * 0.06 };
    }
    return { bob: Math.sin(t * 2.1) * 2.5 };
  },
  hurt: (t, ph, o) => { /* 0.36 秒後仰→抖動→恢復，不再從 inv 猜測動作 */
    const q = o && o.hurtT != null ? 1 - clamp(o.hurtT / MONKEY_HURT_DURATION, 0, 1) : 0.35;
    return { rot: -(1 - q) * 0.18 + Math.sin(q * Math.PI * 5) * (1 - q) * 0.12, bob: -Math.sin(q * Math.PI) * 8 };
  },
  dead: (t) => ({ bob: Math.sin(t * 3) * 4 }),
  win: (t) => ({ bob: Math.abs(Math.sin(t * 6.2)) * -14, rot: Math.sin(t * 6.2) * 0.05 }),
  climb: (t) => ({ bob: Math.sin(t * 4.5) * 6, rot: Math.sin(t * 4.5) * 0.04 }),
  carry: (t) => ({ bob: Math.sin(t * 2.1) * 6 }),
  carryWalk: (t, ph) => ({ bob: -Math.abs(Math.cos(Math.PI * 2 * ph)) * 8, rot: Math.sin(Math.PI * 2 * ph) * 0.04 }),
  shoot: () => ({ rot: 0.1, lean: 0.12 }),
  sit: (t) => ({ bob: Math.sin(t * 1.8) * 4 }),
  sleep: (t) => ({ bob: Math.sin(t * 1.1) * 5, rot: Math.sin(t * 1.1) * 0.02 }),
  hang: (t) => ({ bob: Math.sin(t * 2.4) * 8, rot: Math.sin(t * 2.4) * 0.05 })
};
/* 真實轉向幀：舊側面 → 背面四分之三 → 正背面 → 新四分之三 → 新側面。
   不使用水平壓扁，因此中間幀不會變成紙片；地面移動姿態專用。 */
function monkeyTurnFrame(o) {
  const tt = (o && o.turnT) || 0;
  const pose = (o && o.pose) || 'idle';
  if (tt <= 0 || !['idle', 'walk', 'run', 'skid', 'crouch'].includes(pose)) return null;
  const nextDir = (o && o.dir) || 1, prevDir = -nextDir;
  const q = clamp(1 - tt / MONKEY_TURN_DURATION, 0, 1);
  if (q < 0.2) return { key: 'side', dir: prevDir, q };
  if (q < 0.4) return { key: 'back2', dir: prevDir, q };
  if (q < 0.6) return { key: 'back3', dir: 1, q };
  if (q < 0.8) return { key: 'back2', dir: nextDir, q };
  return { key: 'side', dir: nextDir, q };
}
/* 貼圖眨眼的眼眶位置（原始 PNG 座標；只覆蓋 0.13 秒，不修改自動生成素材） */
const SPRITE_BLINK_EYES = {
  idle1: [[87, 71], [119, 71]],
  idle2: [[78, 75], [108, 75]],
  side: [[115, 72]]
};
/* ---- 主繪製：貼圖優先，未載入完成時退回向量小猴 ---- */
function drawMonkey(ctx, o) {
  if (MonkeyArt.ready) drawMonkeySprite(ctx, o);
  else drawMonkeyVector(ctx, o);
}
function drawMonkeySprite(ctx, o) {
  const pose = o.pose || 'idle';
  const turn = monkeyTurnFrame(o);
  let keys = POSE_FRAMES[pose] || POSE_FRAMES.idle;
  let key = turn ? turn.key : keys[0];
  if (!turn && keys.length > 1) {
    const ph = (o.t || 0) * 1.4;
    key = keys[Math.floor(ph) % keys.length];
  }
  const m = MonkeyArt.meta(key), img = MonkeyArt.get(key);
  if (!m || !img) { drawMonkeyVector(ctx, o); return; }
  const hurt = pose === 'hurt' || pose === 'dead';
  const use = hurt ? (MonkeyArt.tinted(key, 'rgba(255,70,90,0.42)') || img) : img;
  const s = ((o.size || 118) / MONKEY_REF_H) * (FRAME_SCALE[key] || 1);
  const dyn = turn
    ? { bob: -Math.sin(turn.q * Math.PI) * 5, rot: 0, lean: 0 }
    : (POSE_DYN[pose] || (() => ({})))((o.t || 0), o.phase || 0, o);
  const bob = dyn.bob || 0, rot = (dyn.rot || 0) + (o.rot || 0) + (dyn.lean || 0) * (o.dir || 1);
  const sq = (o.squash || 0) + (dyn.squash || 0), st = (o.stretch || 0) + (dyn.stretch || 0);
  ctx.save();
  /* climb：把幀內建藤蔓對位到關卡藤蔓（vineX），其餘以腳底中心錨點 */
  let x = o.x;
  if (pose === 'climb' && o.vineX !== undefined && m.vine) {
    const vineC = (m.vine[0] + m.vine[1]) / 2;
    x = o.vineX - (o.dir || 1) * s * (vineC - m.ax);
  }
  ctx.translate(x, o.y + bob * s);
  ctx.scale((turn ? turn.dir : (o.dir || 1)) * s, s);
  if (rot) ctx.rotate(rot);
  if (sq || st) ctx.scale(1 + sq * 1.1 - st * 0.45, 1 - sq * 1.6 + st * 1.25);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(use, -m.ax, -m.ay);
  if (o.blink && SPRITE_BLINK_EYES[key]) { /* 貼圖路徑也眨眼：用同色眼眶與深色笑弧覆蓋 */
    ctx.fillStyle = '#fff2dc';
    ctx.strokeStyle = '#4a4f5a';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (const [ex, ey] of SPRITE_BLINK_EYES[key]) {
      const lx = ex - m.ax, ly = ey - m.ay;
      ctx.beginPath(); ctx.ellipse(lx, ly, 6.5, 8.5, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(lx, ly - 1, 4.2, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
  }
  ctx.restore();
  /* 睡覺時補上 Zzz（ sleep 幀原本的 Zz 已在去背時移除） */
  if (pose === 'sleep' && o.zzz !== false) {
    ctx.save();
    ctx.globalAlpha = 0.55 + Math.sin((o.t || 0) * 2.4) * 0.25;
    text(ctx, '💤', o.x + (o.dir || 1) * 34 * s + 14, o.y - 118 * s, 22, '#bfe3ff');
    ctx.restore();
  }
}
/* ============================================================
   向量小猴 v2（備援：圖檔載入失敗/未完成時使用；介面相同）
   ============================================================ */
const MonkeyPal = {
  out: '#4a4f5a', body: '#aeb1b6', bodyDark: '#8f939b',
  cream: '#f7eedd', creamShade: '#e9d9bd',
  ginghamA: '#d95454', navy: '#2b4986', navyL: '#8ea8d6',
  star: '#ffd23f', starOut: '#cf8a16', eye: '#33302e',
  blush: '#f2b3b3', tongue: '#ff9aa8', mouth: '#6b5340', heart: '#e05252'
};
let _ginghamPat = null, _plaidPat = null, _patCtx = null;
function monkeyPatterns(ctx) {
  if (_ginghamPat && _patCtx === ctx) return;
  _patCtx = ctx;
  const g = document.createElement('canvas');
  g.width = 8; g.height = 8;
  const gg = g.getContext('2d');
  gg.fillStyle = MonkeyPal.ginghamA; gg.fillRect(0, 0, 8, 8);
  gg.fillStyle = 'rgba(255,255,255,0.62)'; gg.fillRect(0, 0, 4, 4); gg.fillRect(4, 4, 4, 4);
  gg.fillStyle = 'rgba(255,255,255,0.3)'; gg.fillRect(4, 0, 4, 4); gg.fillRect(0, 4, 4, 4);
  _ginghamPat = ctx.createPattern(g, 'repeat');
  const p = document.createElement('canvas');
  p.width = 14; p.height = 14;
  const pg = p.getContext('2d');
  pg.fillStyle = MonkeyPal.navy; pg.fillRect(0, 0, 14, 14);
  pg.strokeStyle = MonkeyPal.navyL; pg.lineWidth = 2.4;
  pg.beginPath(); pg.moveTo(3.2, 0); pg.lineTo(3.2, 14); pg.moveTo(0, 3.2); pg.lineTo(14, 3.2); pg.stroke();
  pg.strokeStyle = 'rgba(255,255,255,0.55)'; pg.lineWidth = 1.1;
  pg.beginPath(); pg.moveTo(9.5, 0); pg.lineTo(9.5, 14); pg.moveTo(0, 9.5); pg.lineTo(14, 9.5); pg.stroke();
  _plaidPat = ctx.createPattern(p, 'repeat');
}
function monkeyStar(ctx, cx, cy, R, rot) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(rot || 0);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? R : R * 0.5;
    const a = -Math.PI / 2 + Math.PI * i / 5;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = MonkeyPal.star;
  ctx.fill();
  ctx.strokeStyle = MonkeyPal.starOut;
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}
/* 姿態 → 骨架參數（肢體邏輯：交叉擺動、收腿、後傾等） */
function monkeyPose(o) {
  const pose = o.pose || 'idle';
  const t = o.t || 0, ph = o.phase || 0;
  const w = Math.sin(Math.PI * 2 * ph), w2 = Math.sin(Math.PI * 2 * ph + Math.PI);
  const P = {
    bob: 0, lean: 0, legF: 0, legB: 0, armF: 0.32, armB: -0.28, earL: 0,
    eyes: 'open', mouth: 'smile', lie: 0, swing: 0.1, armWig: 0
  };
  switch (pose) {
    case 'idle':
      P.bob = Math.sin(t * 2.1) * 1.4;
      P.armF = 0.32 + Math.sin(t * 2.1) * 0.05;
      P.armB = -0.28 - Math.sin(t * 2.1) * 0.04;
      P.swing = 0.12 * Math.sin(t * 2.1 + 1);
      break;
    case 'walk':
      P.legF = w * 0.55; P.legB = w2 * 0.55;
      P.bob = -Math.abs(Math.cos(Math.PI * 2 * ph)) * 2;
      P.lean = 0.07;
      P.armF = 0.22 - w * 0.42; P.armB = -0.22 + w * 0.42;
      P.earL = -P.bob * 0.22; P.swing = -w * 0.35;
      break;
    case 'run':
      P.legF = w * 0.92; P.legB = w2 * 0.92;
      P.bob = -Math.abs(Math.cos(Math.PI * 2 * ph)) * 5;
      P.lean = 0.22; P.earL = 0.15;
      P.armF = 0.15 - w * 0.68; P.armB = -0.15 + w * 0.68;
      P.mouth = 'grin'; P.swing = -w * 0.7;
      break;
    case 'jump':
      P.legF = -0.78; P.legB = -0.38;
      P.armF = 2.05; P.armB = 1.75;
      P.earL = 0.45; P.mouth = 'open'; P.lean = -0.03; P.bob = -2;
      P.swing = -0.55;
      break;
    case 'fall':
      P.legF = 0.58; P.legB = 0.16;
      P.armF = 2.5; P.armB = 2.28;
      P.earL = 0.7; P.mouth = 'o'; P.lean = 0.05; P.bob = 2;
      P.swing = 0.42;
      break;
    case 'skid':
      P.lean = -0.3; P.legF = 0.95; P.legB = -0.55;
      P.armF = 0.85; P.armB = 0.55;
      P.earL = 0.3; P.mouth = 'o'; P.swing = 0.8;
      break;
    case 'crouch': {
      const landQ = o.landT > 0 ? 1 - clamp(o.landT / 0.16, 0, 1) : 0;
      P.bob = 6 - landQ * 5; P.lean = 0.18; P.legF = 0.82; P.legB = -0.62;
      P.armF = 0.85; P.armB = 0.62; P.earL = 0.22; P.mouth = 'o'; P.swing = 0.45;
      break;
    }
    case 'hurt':
      P.lean = -0.42; P.legF = -0.2; P.legB = 0.5;
      P.armF = 2.8; P.armB = 2.95; P.armWig = 1;
      P.earL = 0.7; P.eyes = 'x'; P.mouth = 'wavy'; P.swing = 1.25;
      break;
    case 'dead':
      P.lie = 1; P.lean = -0.18;
      P.armF = 2.72; P.armB = 2.4; P.legF = 0.5; P.legB = -0.35;
      P.eyes = 'x'; P.mouth = 'wavy'; P.swing = 0.5;
      break;
    case 'win':
      P.armF = 2.72; P.armB = 2.72;
      P.legF = -0.18; P.bob = Math.sin(t * 6.2) * 3.5;
      P.earL = 0.5; P.mouth = 'grin'; P.swing = 0.35 * Math.sin(t * 6.2);
      break;
  }
  return P;
}
/* ---- 向量主繪製函式 ---- */
function drawMonkeyVector(ctx, o) {
  const s = (o.size || 120) / 124;
  const P = monkeyPose(o);
  monkeyPatterns(ctx);
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale((o.dir || 1) * s, s); /* 備援不壓扁；貼圖就緒時使用真正的背面轉向幀 */
  if (o.rot) ctx.rotate(o.rot);
  if (P.lie) ctx.rotate(-1.32);
  const sq = o.squash || 0, st = o.stretch || 0;
  ctx.scale(1 + sq * 1.1 - st * 0.45, 1 - sq * 1.6 + st * 1.25);
  const t = o.t || 0, OUT = MonkeyPal.out, bob = P.bob;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const cap = (x1, y1, x2, y2, r, fill) => {
    ctx.strokeStyle = OUT; ctx.lineWidth = r * 2 + 3.8;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = fill; ctx.lineWidth = r * 2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };
  const hipY = -23.5 + bob, shY = -57 + bob, headY = -84 + bob;
  const foot = (hx, a) => ({ x: hx + Math.sin(a) * 24, y: hipY + Math.cos(a) * 24 });
  const hand = (sx, a) => ({ x: sx + Math.sin(a) * 29, y: shY + Math.cos(a) * 29 });
  const fF = foot(6.5, P.legF), fB = foot(-6.5, P.legB);
  const hF = hand(14.5, P.armF), hB = hand(-14.5, P.armB);
  const wig = P.armWig ? Math.sin(t * 26) * 0.14 : 0;
  /* 尾巴：從底部垂下再捲起 */
  ctx.strokeStyle = MonkeyPal.bodyDark; ctx.lineWidth = 6.4;
  ctx.beginPath();
  ctx.moveTo(-5, -12 + bob);
  ctx.bezierCurveTo(-16, -7 + bob, -25, -1 + bob, -23, 8 + bob);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-21.5, 9.5 + bob, 4.4, 0.5, 4.7);
  ctx.stroke();
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-5, -12 + bob);
  ctx.bezierCurveTo(-16, -7 + bob, -25, -1 + bob, -23, 8 + bob);
  ctx.stroke();
  /* 後手臂（細長管狀 + 圓掌） */
  cap(-14.5, shY, hB.x, hB.y, 4.3, MonkeyPal.body);
  ctx.save();
  ctx.translate(hB.x, hB.y); ctx.rotate(P.armB + wig);
  ctx.fillStyle = MonkeyPal.body;
  ctx.beginPath(); ctx.ellipse(0, 0, 6.3, 5, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  /* 後腳（大腳掌 + 格紋腳底） */
  cap(-6.5, hipY, fB.x, fB.y, 4.7, MonkeyPal.body);
  ctx.save();
  ctx.translate(fB.x + 1.5, fB.y + 2); ctx.rotate(P.legB * 0.4);
  ctx.fillStyle = MonkeyPal.body;
  ctx.beginPath(); ctx.ellipse(0, 0, 9.6, 5.7, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = _ginghamPat;
  ctx.beginPath(); ctx.ellipse(0, 3, 7.4, 2.9, 0, 0, TAU); ctx.fill();
  ctx.restore();
  /* 身體（圓胖）+ 肚肚 + 愛心刺繡 */
  ctx.fillStyle = MonkeyPal.body;
  ctx.beginPath(); ctx.ellipse(0, -39 + bob, 18.5, 24, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.fillStyle = MonkeyPal.cream;
  ctx.beginPath(); ctx.ellipse(0, -33.5 + bob, 12.6, 15.2, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = MonkeyPal.creamShade; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = MonkeyPal.heart; ctx.lineWidth = 1.7;
  ctx.beginPath(); ctx.arc(-1.7, -39.6 + bob, 2.1, Math.PI, 0); ctx.stroke();
  ctx.beginPath(); ctx.arc(1.7, -39.6 + bob, 2.1, Math.PI, 0); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-3.8, -39 + bob); ctx.lineTo(0, -32.8 + bob); ctx.lineTo(3.8, -39 + bob);
  ctx.stroke();
  ctx.fillStyle = MonkeyPal.heart;
  for (const [dx, dy] of [[3.4, -44.5], [5.4, -47.6], [6.0, -51]]) {
    ctx.beginPath(); ctx.arc(dx, dy + bob, 0.95, 0, TAU); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(6.4, -52.8 + bob, 1.7, -0.6, 2.6); ctx.stroke();
  /* 斜背帶 + 小包 + 掛星 */
  ctx.strokeStyle = OUT; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.moveTo(-12, -54 + bob); ctx.lineTo(10, -33 + bob); ctx.stroke();
  ctx.strokeStyle = _plaidPat; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(-12, -54 + bob); ctx.lineTo(10, -33 + bob); ctx.stroke();
  ctx.save();
  ctx.translate(10, -33 + bob);
  ctx.rotate(P.swing);
  ctx.fillStyle = _plaidPat;
  ctx.strokeStyle = OUT; ctx.lineWidth = 2.4;
  ctx.beginPath(); rr(ctx, -12, -2, 25, 22, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-12, 4.5); ctx.lineTo(13, 4.5); ctx.stroke();
  monkeyStar(ctx, 8, 23, 14.5, 0.15 + P.swing * 0.25);
  ctx.restore();
  /* 前腳 */
  cap(6.5, hipY, fF.x, fF.y, 4.7, MonkeyPal.body);
  ctx.save();
  ctx.translate(fF.x + 1.5, fF.y + 2); ctx.rotate(P.legF * 0.4);
  ctx.fillStyle = MonkeyPal.body;
  ctx.beginPath(); ctx.ellipse(0, 0, 9.6, 5.7, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = _ginghamPat;
  ctx.beginPath(); ctx.ellipse(0, 3, 7.4, 2.9, 0, 0, TAU); ctx.fill();
  ctx.restore();
  /* 頭（大圓頭 + 花生臉 + 格紋耳） */
  ctx.save();
  ctx.translate(1, headY);
  ctx.rotate(P.lean * 0.5 + Math.sin(t * 2.1) * 0.02);
  const earY = -8 - P.earL * 5, earX = 23.5 + P.earL * 2;
  for (const ex of [-earX, earX]) {
    ctx.fillStyle = MonkeyPal.body;
    ctx.beginPath(); ctx.arc(ex, earY, 10.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = _ginghamPat;
    ctx.beginPath(); ctx.arc(ex, earY, 7.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; ctx.stroke();
  }
  /* 花生臉：先畫放大外框（輪廓），再疊奶油色 */
  const faceParts = [[-8.5, -3.5, 10.4, 10.4], [8.5, -3.5, 10.4, 10.4], [0, 10.5, 14.8, 11.4]];
  ctx.fillStyle = OUT;
  for (const [fx, fy, frx, fry] of faceParts) {
    ctx.beginPath(); ctx.ellipse(fx, fy, frx + 2, fry + 2, 0, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = MonkeyPal.cream;
  for (const [fx, fy, frx, fry] of faceParts) {
    ctx.beginPath(); ctx.ellipse(fx, fy, frx, fry, 0, 0, TAU); ctx.fill();
  }
  /* 豆豆眼 */
  const eyeAt = [[-7.6, -4.2], [7.6, -4.6]];
  if (P.eyes === 'x') {
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.8;
    for (const [exx, eyy] of eyeAt) {
      ctx.beginPath();
      ctx.moveTo(exx - 3.2, eyy - 3.2); ctx.lineTo(exx + 3.2, eyy + 3.2);
      ctx.moveTo(exx + 3.2, eyy - 3.2); ctx.lineTo(exx - 3.2, eyy + 3.2);
      ctx.stroke();
    }
  } else if (o.blink) {
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.2;
    for (const [exx, eyy] of eyeAt) {
      ctx.beginPath(); ctx.arc(exx, eyy - 0.8, 2.8, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
  } else {
    for (const [exx, eyy] of eyeAt) {
      ctx.fillStyle = MonkeyPal.eye;
      ctx.beginPath(); ctx.ellipse(exx, eyy, 2.3, 3.2, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(exx + 0.8, eyy - 1.2, 0.9, 0, TAU); ctx.fill();
    }
  }
  /* 鼻孔 + 縫線式微笑 */
  ctx.fillStyle = MonkeyPal.eye;
  for (const nx of [-2.6, 2.6]) {
    ctx.beginPath(); ctx.arc(nx, 5.4, 1.05, 0, TAU); ctx.fill();
  }
  if (P.mouth === 'open' || P.mouth === 'o') {
    ctx.fillStyle = '#7a4a3a';
    ctx.beginPath();
    ctx.ellipse(0, 12.5, P.mouth === 'o' ? 2.6 : 4.4, P.mouth === 'o' ? 3 : 5.2, 0, 0, TAU);
    ctx.fill();
  } else if (P.mouth === 'wavy') {
    ctx.strokeStyle = MonkeyPal.mouth; ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.moveTo(-6, 11.5); ctx.lineTo(-3, 9.8); ctx.lineTo(0, 12); ctx.lineTo(3, 9.8); ctx.lineTo(6, 11.5);
    ctx.stroke();
  } else if (P.mouth === 'grin') {
    ctx.fillStyle = '#7a4a3a';
    ctx.beginPath(); ctx.arc(0, 9.5, 7, 0.12 * Math.PI, 0.88 * Math.PI); ctx.closePath(); ctx.fill();
    ctx.fillStyle = MonkeyPal.tongue;
    ctx.beginPath(); ctx.ellipse(0, 13.6, 3.2, 1.9, 0, 0, TAU); ctx.fill();
  } else {
    ctx.strokeStyle = MonkeyPal.mouth; ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.ellipse(0, 8.2, 6.4, 5, 0, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-6.2, 6.2); ctx.lineTo(-7.2, 3.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6.2, 6.2); ctx.lineTo(7.2, 3.2); ctx.stroke();
  }
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = MonkeyPal.blush;
  ctx.beginPath(); ctx.ellipse(-13, 6, 3, 1.9, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(13, 6, 3, 1.9, 0, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
  /* 前手臂 + 圓掌（星星掛在小包上，隨姿態擺盪） */
  cap(14.5, shY, hF.x, hF.y, 4.3, MonkeyPal.body);
  ctx.save();
  ctx.translate(hF.x, hF.y); ctx.rotate(P.armF - wig);
  ctx.fillStyle = MonkeyPal.body;
  ctx.beginPath(); ctx.ellipse(0, 0, 6.3, 5, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  /* 受傷/死亡泛紅 */
  if (P.eyes === 'x') {
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ff5e6c';
    ctx.beginPath(); ctx.ellipse(0, -39 + bob, 18.5, 24, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(1, headY, 25, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
