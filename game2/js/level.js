'use strict';
/* 星星猴子大冒險 — level.js：程序化關卡生成（低難度、豐富收集要素） */
const STAGES = [
  { biome: 'jungle', name: '第 1 關・陽光叢林', len: 3600, density: 0.8 },
  { biome: 'cave', name: '第 2 關・微光洞窟', len: 4000, density: 1.0 },
  { biome: 'sky', name: '第 3 關・彩虹雲端', len: 4200, density: 1.15 },
  { biome: 'boss', name: '最終關・香蕉大王城堡', len: 1500, boss: true }
];
const GROUND_Y = 460;
const ENEMY_SETS = {
  jungle: ['snail', 'snail', 'bee', 'frog', 'spiky'],
  cave: ['snail', 'bat', 'ghost', 'spiky', 'frog'],
  sky: ['bee', 'cloud', 'frog', 'bee', 'spiky']
};
function groundAt(lvl, x) {
  for (const p of lvl.plats) {
    if (p.ground && x >= p.x && x <= p.x + p.w) return p;
  }
  return null;
}
function generateLevel(idx, seedBase) {
  const cfg = STAGES[Math.min(idx, STAGES.length - 1)];
  const rng = mulberry32((seedBase + 1) | 0);
  const R = (a, b) => a + rng() * (b - a);
  const RI = (a, b) => Math.floor(a + rng() * (b - a + 1));
  const RC = p => rng() < p;
  const lvl = {
    idx, biome: cfg.biome, name: cfg.name, len: cfg.len, boss: !!cfg.boss,
    plats: [], enemies: [], items: [], decos: [], hints: [], checkpoints: [],
    goal: { x: cfg.len - 140, y: GROUND_Y },
    spawn: { x: 90, y: GROUND_Y - 100 },
    theme: THEMES[cfg.biome] || THEMES.jungle
  };
  const plats = lvl.plats;
  const banana = (x, y) => lvl.items.push(makeItem('banana', x, y));
  const heart = (x, y) => lvl.items.push(makeItem('heart', x, y));
  const star = (x, y) => lvl.items.push(makeItem('star', x, y));
  const enemy = (t, x, y) => lvl.enemies.push(makeEnemy(t, x, y));
  const deco = (kind, x, y, s) => lvl.decos.push({ kind, x, y, s });
  let n = 1;
  const ground = (x, w) => { if (w > 30) plats.push({ x, y: GROUND_Y, w, h: 140, ground: true, seed: n++ }); };
  if (cfg.boss) { /* ---- 香蕉大王競技場 ---- */
    lvl.len = 1500;
    lvl.goal = null;
    ground(0, 1500);
    plats.push({ x: 50, y: 330, w: 150, h: 20, oneWay: true, seed: n++ });
    plats.push({ x: 1300, y: 330, w: 150, h: 20, oneWay: true, seed: n++ });
    plats.push({ x: 350, y: 255, w: 170, h: 20, oneWay: true, seed: n++ });
    plats.push({ x: 980, y: 255, w: 170, h: 20, oneWay: true, seed: n++ });
    lvl.arenaL = 0; lvl.arenaR = 1500; lvl.groundY = GROUND_Y;
    lvl.spawn = { x: 110, y: 300 };
    lvl.enemies.push(makeEnemy('boss', 1000, GROUND_Y - 170));
    for (let i = 0; i < 6; i++) banana(200 + i * 44, GROUND_Y - 44);
    for (let i = 0; i < 6; i++) banana(1150 + i * 44, GROUND_Y - 44);
    heart(125, 284); heart(1375, 284);
    star(435, 209); star(1065, 209);
    for (let tx = 160; tx < 1400; tx += 260) deco('torch', tx, GROUND_Y, R(0.9, 1.2));
    deco('rock', 700, GROUND_Y, 1.1);
    lvl.hints = [{ x: 340, y: 310, txt: '跳到香蕉大王的頭上！' }, { x: 780, y: 200, txt: '小心椰子與震波！' }];
    return lvl;
  }
  /* ---- 一般關卡：段落式生成 ---- */
  const set = ENEMY_SETS[cfg.biome];
  const airEnemy = (t, x) => enemy(t, x, R(170, 270));
  const gapW = () => (idx === 0 ? R(80, 125) : R(95, 150));
  ground(0, 470); /* 起點安全區 */
  let x = 470;
  const stepSeg = () => {
    let cx = x; let y = GROUND_Y;
    const k = RI(2, 3);
    for (let i = 0; i < k; i++) {
      y -= RI(72, 104);
      const w = R(130, 180);
      plats.push({ x: cx, y, w, h: 600 - y, seed: n++ });
      if (RC(0.6)) banana(cx + w / 2, y - 44);
      cx += w + R(48, 80);
    }
    const tw = R(150, 230);
    plats.push({ x: cx, y, w: tw, h: 600 - y, seed: n++ });
    for (let i = 0; i < 3; i++) banana(cx + tw / 2 - 44 + i * 44, y - 46);
    if (RC(0.45)) star(cx + tw / 2, y - 88);
    if (RC(0.5)) enemy(pick(set), cx + tw / 2 - 20, y - 60);
    cx += tw + R(70, 110);
    const gw = R(250, 340);
    ground(cx, gw);
    if (RC(0.5)) deco(cfg.biome === 'sky' ? 'rainbow' : cfg.biome === 'cave' ? 'crystal' : 'bush', cx + gw * R(0.2, 0.8), GROUND_Y, R(0.8, 1.25));
    return cx + gw - x;
  };
  const gapSeg = () => {
    const g = gapW();
    for (let i = 0; i < 5; i++) banana(x + g * (i + 0.5) / 5, GROUND_Y - 42 - Math.sin(Math.PI * (i + 0.5) / 5) * 60);
    const r2 = rng();
    if (r2 < 0.4) {
      plats.push({ x: x + g / 2 - 60, y: GROUND_Y - R(20, 55), w: 120, h: 20, oneWay: true, seed: n++ });
    } else if (r2 < 0.62) { /* 移動平台 */
      const amp = R(28, 52);
      plats.push({ x: x + g / 2 - 55, y: GROUND_Y - R(15, 45), w: 110, h: 18, oneWay: true, seed: n++, baseX: x + g / 2 - 55, mv: { amp, speed: R(0.9, 1.4), phase: rng() * TAU } });
    }
    return g;
  };
  const padSeg = () => { /* 彈跳蘑菇 → 高處獎勵（獎勵錨定在高台上，確保可達） */
    const w = R(430, 560);
    ground(x, w);
    const px = x + w * R(0.3, 0.55);
    plats.push({ x: px, y: GROUND_Y - 14, w: 64, h: 14, pad: true, oneWay: true, seed: n++ });
    const hy = GROUND_Y - 245, pw2 = R(150, 210);
    const bx2 = clamp(px + R(-50, 50), x + 30, x + w - pw2 - 30);
    plats.push({ x: bx2, y: hy, w: pw2, h: 18, oneWay: true, seed: n++ });
    star(bx2 + pw2 / 2, hy - 44);
    for (let i = 0; i < 3; i++) banana(bx2 + pw2 / 2 - 44 + i * 44, hy - 40);
    if (RC(0.6)) deco(cfg.biome === 'cave' ? 'crystal' : cfg.biome === 'sky' ? 'rainbow' : 'flower', x + w * R(0.7, 0.9), GROUND_Y, R(0.8, 1.2));
    return w;
  };
  const floatSeg = () => {
    const w = R(400, 540);
    ground(x, w);
    let fx = x + R(70, 130);
    let fy = R(330, 375); /* 首座平台離地 ≤ 130px，單跳即可踩上 */
    const cnt = RI(2, 3);
    for (let i = 0; i < cnt; i++) {
      const pw = R(115, 155);
      plats.push({ x: fx, y: fy, w: pw, h: 20, oneWay: true, seed: n++ });
      for (let j = 0; j < 3; j++) banana(fx + pw / 2 - 40 + j * 40, fy - 42);
      if (RC(0.4)) star(fx + pw / 2, fy - 78);
      fx += pw + R(135, 185);
      fy = clamp(fy - RI(0, 38), 260, 380);
    }
    if (RC(0.45)) airEnemy('bee', x + w * R(0.3, 0.7));
    if (RC(0.6)) deco(cfg.biome === 'cave' ? 'mushroom' : 'flower', x + R(40, w - 40), GROUND_Y, R(0.8, 1.2));
    return w;
  };
  const campSeg = () => {
    const w = R(320, 470);
    ground(x, w);
    const c = RI(1, 2);
    for (let i = 0; i < c; i++) {
      const t = pick(set);
      const ex = x + w * (0.3 + 0.4 * i) - 20;
      if (t === 'bee' || t === 'cloud') airEnemy(t, ex);
      else enemy(t, ex, GROUND_Y - 60);
    }
    if (RC(0.55)) for (let i = 0; i < 4; i++) banana(x + w * 0.5 - 60 + i * 40, GROUND_Y - 40);
    if (RC(0.2)) heart(x + w * R(0.2, 0.8), GROUND_Y - 120);
    if (RC(0.7)) deco(cfg.biome === 'cave' ? 'crystal' : cfg.biome === 'sky' ? 'rainbow' : (RC(0.5) ? 'bush' : 'flower'), x + w * R(0.15, 0.85), GROUND_Y, R(0.8, 1.3));
    return w;
  };
  const flatSeg = () => {
    const w = R(250, 380);
    ground(x, w);
    if (RC(0.5)) for (let i = 0; i < 3; i++) banana(x + w / 2 - 40 + i * 40, GROUND_Y - 40);
    if (w > 300 && RC(0.55)) enemy(pick(set), x + w * R(0.4, 0.7) - 20, GROUND_Y - 60);
    if (RC(0.5)) deco(cfg.biome === 'cave' ? 'mushroom' : cfg.biome === 'sky' ? 'rainbow' : 'bush', x + w * R(0.2, 0.8), GROUND_Y, R(0.8, 1.2));
    return w;
  };
  while (x < cfg.len - 620) {
    const r = rng();
    let w;
    if (r < 0.16) w = gapSeg();
    else if (r < 0.36) w = stepSeg();
    else if (r < 0.54) w = floatSeg();
    else if (r < 0.68) w = padSeg();
    else if (r < 0.84) w = campSeg();
    else w = flatSeg();
    x += w;
  }
  ground(x, cfg.len - x); /* 終點安全區 */
  /* 補足敵人數量（依難度） */
  const target = Math.min(16, Math.round(cfg.len / 520 * cfg.density));
  let tries = 0;
  while (lvl.enemies.length < target && tries++ < 200) {
    const gx = R(650, cfg.len - 450);
    if (!groundAt(lvl, gx)) continue;
    const t = pick(set);
    if (t === 'bee' || t === 'cloud') airEnemy(t, gx);
    else enemy(t, gx - 20, GROUND_Y - 60);
  }
  /* 香蕉總量補足 */
  tries = 0;
  let bc = lvl.items.filter(i => i.type === 'banana').length;
  const bTarget = Math.round(cfg.len / 46);
  while (bc < bTarget && tries++ < 300) {
    const gx = R(560, cfg.len - 380);
    if (!groundAt(lvl, gx)) continue;
    const c = RI(3, 5);
    for (let i = 0; i < c; i++) { banana(gx + i * 40, GROUND_Y - 42); bc++; }
  }
  /* 星星至少 2 顆 */
  const stars = lvl.items.filter(i => i.type === 'star');
  for (const sx of [cfg.len * 0.33, cfg.len * 0.68]) {
    if (stars.length >= 2) break;
    star(sx, GROUND_Y - 136);
  }
  /* 補血與檢查點（檢查點放在實際可站立的表面上） */
  heart(cfg.len * 0.25, GROUND_Y - 130);
  if (RC(0.75)) heart(cfg.len * 0.55, GROUND_Y - 130);
  const cpx = cfg.len * 0.5;
  let cpPlaced = false;
  for (let gx = cpx; gx <= cpx + 320 && !cpPlaced; gx += 10) {
    for (const p of lvl.plats) {
      if (gx < p.x + 45 || gx > p.x + p.w - 45) continue;
      if (p.y > GROUND_Y + 1) continue;
      lvl.checkpoints.push({ x: gx, y: p.y, on: false });
      cpPlaced = true;
      break;
    }
  }
  if (!cpPlaced) lvl.checkpoints.push({ x: cpx, y: GROUND_Y, on: false });
  /* 終點旗：放在終點附近實際可站立的表面（避免被階梯柱體埋住） */
  let goalPlaced = false;
  for (let gx = cfg.len - 140; gx <= cfg.len - 40 && !goalPlaced; gx += 10) {
    for (const p of lvl.plats) {
      if (gx < p.x + 45 || gx > p.x + p.w - 45) continue;
      if (p.y > GROUND_Y + 1) continue;
      lvl.goal = { x: gx, y: p.y };
      goalPlaced = true;
      break;
    }
  }
  for (let gx = cfg.len - 150; gx >= cfg.len - 640 && !goalPlaced; gx -= 10) {
    for (const p of lvl.plats) {
      if (gx < p.x + 45 || gx > p.x + p.w - 45) continue;
      if (p.y > GROUND_Y + 1) continue;
      lvl.goal = { x: gx, y: p.y };
      goalPlaced = true;
      break;
    }
  }
  if (!goalPlaced) lvl.goal = { x: cfg.len - 140, y: GROUND_Y };
  if (idx === 0) {
    lvl.hints = [
      { x: 150, y: 320, txt: '← → 移動' },
      { x: 430, y: 320, txt: '空白鍵跳躍' },
      { x: 820, y: 300, txt: '跳到敵人頭上！' },
      { x: 1300, y: 300, txt: '收集香蕉與星星' }
    ];
  }
  return lvl;
}
