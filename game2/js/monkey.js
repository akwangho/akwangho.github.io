'use strict';
/* ============================================================
   monkey.js — 向量小猴繪製器（參考 game/assets/monkey-sheet.png 重新繪製）
   - 以程式即時繪製，解析度跟隨畫布 DPR（高於 1536×1024 圖檔，無上限）
   - 姿態：idle / walk / run / jump / fall / hurt / dead / win
   - 錨點：腳底中心；面向：dir=1 朝右、-1 朝左（鏡射）
   ============================================================ */
const MonkeyPal = {
  out: '#3a3f4a', body: '#9aa0a8', bodyDark: '#7d838d', bodyLight: '#b3b9c2',
  cream: '#f8eed9', creamShade: '#eedbba',
  ginghamA: '#e85d5d', navy: '#2c4a8a', navyL: '#8fa9d9',
  star: '#ffd23f', starOut: '#c8871a', eye: '#2b2340',
  blush: '#f2a9a9', tongue: '#ff8a9a', mouth: '#5b4636'
};
let _ginghamPat = null, _plaidPat = null, _patCtx = null;
function monkeyPatterns(ctx) {
  if (_ginghamPat && _patCtx === ctx) return;
  _patCtx = ctx;
  const g = document.createElement('canvas');
  g.width = 8; g.height = 8;
  const gg = g.getContext('2d');
  gg.fillStyle = MonkeyPal.ginghamA; gg.fillRect(0, 0, 8, 8);
  gg.fillStyle = 'rgba(255,255,255,0.6)'; gg.fillRect(0, 0, 4, 4); gg.fillRect(4, 4, 4, 4);
  gg.fillStyle = 'rgba(255,255,255,0.28)'; gg.fillRect(4, 0, 4, 4); gg.fillRect(0, 4, 4, 4);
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
function monkeyStar(ctx, cx, cy, R, rot, fill, line) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(rot || 0);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? R : R * 0.45;
    const a = -Math.PI / 2 + Math.PI * i / 5;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill || MonkeyPal.star;
  ctx.fill();
  ctx.strokeStyle = line || MonkeyPal.starOut;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}
/* 姿態 → 骨架參數 */
function monkeyPose(o) {
  const pose = o.pose || 'idle';
  const t = o.t || 0, ph = o.phase || 0;
  const w = Math.sin(Math.PI * 2 * ph), w2 = Math.sin(Math.PI * 2 * ph + Math.PI);
  const P = {
    bob: 0, lean: 0, legF: 0, legB: 0, armF: 0.35, armB: -0.3, earL: 0,
    eyes: 'open', mouth: 'smile', lie: 0, starTilt: 0, flail: 0
  };
  switch (pose) {
    case 'idle':
      P.bob = Math.sin(t * 2.3) * 1.6;
      P.armF = 0.4 + Math.sin(t * 2.3) * 0.04;
      break;
    case 'walk':
      P.legF = w * 0.5; P.legB = w2 * 0.5;
      P.bob = -Math.abs(Math.cos(Math.PI * 2 * ph)) * 2;
      P.lean = 0.05; P.armF = 0.25 - w * 0.45; P.armB = -0.25 + w * 0.45;
      break;
    case 'run':
      P.legF = w * 0.85; P.legB = w2 * 0.85;
      P.bob = -Math.abs(Math.cos(Math.PI * 2 * ph)) * 4.5;
      P.lean = 0.17; P.armF = 0.3 - w * 0.75; P.armB = -0.3 + w * 0.75;
      P.earL = 0.18; P.mouth = 'grin';
      break;
    case 'jump':
      P.legF = 0.85; P.legB = 0.5; P.armF = 2.15; P.armB = 1.85;
      P.earL = 0.4; P.mouth = 'open'; P.lean = -0.06; P.bob = -2;
      break;
    case 'fall':
      P.legF = -0.4; P.legB = 0.3; P.armF = 2.5; P.armB = 2.3;
      P.earL = 0.6; P.mouth = 'o'; P.lean = 0.04; P.bob = 2;
      break;
    case 'hurt':
      P.lean = -0.34; P.armF = 2.75; P.armB = 2.95;
      P.legF = -0.5; P.legB = 0.55; P.earL = 0.6;
      P.eyes = 'x'; P.mouth = 'wavy'; P.starTilt = 0.9; P.flail = 1;
      break;
    case 'dead':
      P.lie = 1; P.lean = -0.2;
      P.armF = 2.9; P.armB = 2.6; P.legF = 0.55; P.legB = -0.45;
      P.eyes = 'x'; P.mouth = 'wavy'; P.starTilt = 1.4; P.flail = 1;
      break;
    case 'win':
      P.armF = 2.85; P.armB = 2.85; P.legF = -0.25;
      P.bob = Math.sin(t * 6.2) * 3.5; P.earL = 0.45; P.mouth = 'grin';
      break;
  }
  return P;
}
/* ---- 主繪製函式 ---- */
function drawMonkey(ctx, o) {
  const s = (o.size || 120) / 120;
  const P = monkeyPose(o);
  monkeyPatterns(ctx);
  ctx.save();
  ctx.translate(o.x, o.y);
  ctx.scale((o.dir || 1) * s, s);
  if (o.rot) ctx.rotate(o.rot);
  if (P.lie) ctx.rotate(-1.28);
  const sq = o.squash || 0, st = o.stretch || 0;
  ctx.scale(1 + sq * 1.1 - st * 0.45, 1 - sq * 1.6 + st * 1.25);
  const t = o.t || 0, OUT = MonkeyPal.out, bob = P.bob;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const cap = (x1, y1, x2, y2, r, fill) => {
    ctx.strokeStyle = OUT; ctx.lineWidth = r * 2 + 4.2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = fill; ctx.lineWidth = r * 2;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };
  const hipY = -26 + bob, shY = -58 + bob, headY = -87 + bob;
  const foot = (hx, a) => ({ x: hx + Math.sin(a) * 24, y: hipY + Math.cos(a) * 24 });
  const fF = foot(7, P.legF), fB = foot(-7, P.legB);
  const hand = (sx, a) => ({ x: sx + Math.sin(a) * 21, y: shY + Math.cos(a) * 21 });
  const hF = hand(13, P.armF), hB = hand(-13, P.armB);
  /* 尾巴 */
  ctx.strokeStyle = MonkeyPal.bodyDark; ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-16, -42 + bob);
  ctx.bezierCurveTo(-34, -38 + bob, -45, -50 + bob, -41, -64 + bob);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-42, -70 + bob, 6.5, 0.5, 4.8);
  ctx.stroke();
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-16, -42 + bob);
  ctx.bezierCurveTo(-34, -38 + bob, -45, -50 + bob, -41, -64 + bob);
  ctx.stroke();
  /* 後側手臂與腳 */
  cap(-13, shY, hB.x, hB.y, 4.6, MonkeyPal.body);
  ctx.fillStyle = MonkeyPal.body;
  ctx.beginPath(); ctx.arc(hB.x, hB.y, 5.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke();
  cap(-7, hipY, fB.x, fB.y, 5, MonkeyPal.body);
  ctx.fillStyle = MonkeyPal.body;
  ctx.beginPath(); ctx.ellipse(fB.x, fB.y + 1.5, 8.4, 5.6, P.legB * 0.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = _ginghamPat;
  ctx.beginPath(); ctx.ellipse(fB.x, fB.y + 3, 5.8, 2.4, P.legB * 0.5, 0, TAU); ctx.fill();
  /* 身體 */
  ctx.fillStyle = MonkeyPal.body;
  ctx.beginPath(); ctx.ellipse(0, -48 + bob, 21, 27, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.fillStyle = MonkeyPal.cream;
  ctx.beginPath(); ctx.ellipse(3, -42 + bob, 12.5, 15.5, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = MonkeyPal.creamShade; ctx.lineWidth = 1.6; ctx.stroke();
  /* 斜背帶（藍格紋）+ 垂尾 + 結 */
  ctx.save();
  ctx.strokeStyle = OUT; ctx.lineWidth = 12.5;
  ctx.beginPath(); ctx.moveTo(-11, -55 + bob); ctx.lineTo(9, -33 + bob); ctx.stroke();
  ctx.strokeStyle = _plaidPat; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(-11, -55 + bob); ctx.lineTo(9, -33 + bob); ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.fillStyle = _plaidPat;
  ctx.strokeStyle = OUT; ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(8, -33 + bob); ctx.lineTo(21, -27 + bob); ctx.lineTo(17, -12 + bob); ctx.lineTo(5, -22 + bob);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = _ginghamPat;
  ctx.beginPath(); ctx.arc(9, -33 + bob, 4.6, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.8; ctx.stroke();
  /* 前腳 */
  cap(7, hipY, fF.x, fF.y, 5, MonkeyPal.body);
  ctx.fillStyle = MonkeyPal.body;
  ctx.beginPath(); ctx.ellipse(fF.x, fF.y + 1.5, 8.4, 5.6, P.legF * 0.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = _ginghamPat;
  ctx.beginPath(); ctx.ellipse(fF.x, fF.y + 3, 5.8, 2.4, P.legF * 0.5, 0, TAU); ctx.fill();
  /* 頭部 */
  ctx.save();
  ctx.translate(1, headY);
  ctx.rotate(P.lean * 0.55 + Math.sin(t * 2.3) * 0.02);
  const earY = -10 - P.earL * 6;
  for (const ex of [-20, 20]) {
    ctx.fillStyle = MonkeyPal.body;
    ctx.beginPath(); ctx.arc(ex, earY, 10.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = _ginghamPat;
    ctx.beginPath(); ctx.arc(ex, earY, 6.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 1.4; ctx.stroke();
  }
  ctx.fillStyle = MonkeyPal.body;
  ctx.beginPath(); ctx.arc(0, 0, 23, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.fillStyle = MonkeyPal.cream;
  ctx.beginPath(); ctx.ellipse(4, 2.5, 17.2, 15, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = MonkeyPal.creamShade; ctx.lineWidth = 1.4; ctx.stroke();
  /* 眼睛 */
  const eyeAt = [[5, -4.5], [15, -5]];
  if (P.eyes === 'x') {
    ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    for (const [exx, eyy] of eyeAt) {
      ctx.beginPath();
      ctx.moveTo(exx - 3.6, eyy - 3.6); ctx.lineTo(exx + 3.6, eyy + 3.6);
      ctx.moveTo(exx + 3.6, eyy - 3.6); ctx.lineTo(exx - 3.6, eyy + 3.6);
      ctx.stroke();
    }
  } else if (o.blink) {
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.6;
    for (const [exx, eyy] of eyeAt) {
      ctx.beginPath(); ctx.arc(exx, eyy - 1, 3.4, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
  } else {
    for (const [exx, eyy] of eyeAt) {
      ctx.fillStyle = MonkeyPal.eye;
      ctx.beginPath(); ctx.ellipse(exx, eyy, 3.7, 4.3, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(exx + 1.2, eyy - 1.5, 1.3, 0, TAU); ctx.fill();
    }
  }
  /* 口鼻 */
  ctx.fillStyle = MonkeyPal.creamShade;
  ctx.beginPath(); ctx.ellipse(10, 8.5, 9.5, 6.8, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = MonkeyPal.creamShade; ctx.stroke();
  ctx.fillStyle = MonkeyPal.eye;
  ctx.beginPath(); ctx.arc(7.6, 6.6, 1.1, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(12.6, 6.6, 1.1, 0, TAU); ctx.fill();
  if (P.mouth === 'open' || P.mouth === 'o') {
    ctx.fillStyle = '#7a4a3a';
    ctx.beginPath();
    ctx.ellipse(10, 11.5, P.mouth === 'o' ? 2.8 : 4.6, P.mouth === 'o' ? 3.2 : 5.4, 0, 0, TAU);
    ctx.fill();
  } else if (P.mouth === 'wavy') {
    ctx.strokeStyle = MonkeyPal.mouth; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(4, 11); ctx.lineTo(7, 9.4); ctx.lineTo(10, 11.6); ctx.lineTo(13, 9.4); ctx.lineTo(16, 11);
    ctx.stroke();
  } else if (P.mouth === 'grin') {
    ctx.fillStyle = '#7a4a3a';
    ctx.beginPath();
    ctx.arc(10, 9, 7.2, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = MonkeyPal.tongue;
    ctx.beginPath(); ctx.ellipse(10, 13.4, 3.4, 2, 0, 0, TAU); ctx.fill();
  } else {
    ctx.strokeStyle = MonkeyPal.mouth; ctx.lineWidth = 2.3;
    ctx.beginPath(); ctx.arc(10, 8, 5.6, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  }
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = MonkeyPal.blush;
  ctx.beginPath(); ctx.ellipse(-2, 4.5, 3, 1.8, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(17.5, 4.5, 3, 1.8, 0, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = MonkeyPal.bodyDark; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(-2, -21.5);
  ctx.quadraticCurveTo(2, -27, 6, -21.5);
  ctx.stroke();
  ctx.restore();
  /* 前手臂 + 手 + 星星 */
  cap(13, shY, hF.x, hF.y, 4.6, MonkeyPal.body);
  ctx.fillStyle = MonkeyPal.body;
  ctx.beginPath(); ctx.arc(hF.x, hF.y, 5.4, 0, TAU); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.stroke();
  monkeyStar(ctx, hF.x + 4, hF.y - 2 + P.starTilt * 14, 14, -0.3 + P.starTilt + Math.sin(t * 2) * 0.08);
  /* 受傷/死亡泛紅 */
  if (P.eyes === 'x') {
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#ff5e6c';
    ctx.beginPath(); ctx.ellipse(0, -48 + bob, 21, 27, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(1, headY, 23, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
const MONKEY_POSES = ['idle', 'walk', 'run', 'jump', 'fall', 'hurt', 'dead', 'win'];
