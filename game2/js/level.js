'use strict';
/* 星星猴子大冒險 — level.js：程序化關卡生成（低難度、豐富收集要素） */
const STAGES = [
  { biome: 'jungle', name: '第 1 關・陽光叢林', len: 3600, density: 0.8 },
  { biome: 'cave', name: '第 2 關・微光洞窟', len: 4000, density: 1.0 },
  { biome: 'sky', name: '第 3 關・彩虹雲端', len: 4200, density: 1.15 },
  { biome: 'beach', name: '第 4 關・陽光沙灘', len: 4400, density: 1.25 },
  { biome: 'sky', name: '第 5 關・雲端激戰', len: 4700, density: 1.35 },
  { biome: 'night', name: '第 6 關・星空雲端', len: 4900, density: 1.45 },
  { biome: 'boss', name: '最終關・香蕉大王城堡', len: 1500, boss: true }
];
const GROUND_Y = 460;
const ENEMY_SETS = {
  jungle: ['snail', 'snail', 'bee', 'frog', 'spiky', 'turtle', 'chameleon'],
  cave: ['snail', 'bat', 'ghost', 'spiky', 'frog', 'chameleon'],
  sky: ['bee', 'cloud', 'frog', 'bee', 'spiky', 'penguin', 'owl'],
  night: ['bee', 'cloud', 'bat', 'ghost', 'spiky', 'owl'],
  beach: ['crab', 'crab', 'bee', 'frog', 'cloud', 'turtle', 'penguin']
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
  const choose = arr => arr[RI(0, arr.length - 1)];
  const lvl = {
    idx, biome: cfg.biome, name: cfg.name, len: cfg.len, boss: !!cfg.boss,
    plats: [], enemies: [], items: [], decos: [], hints: [], checkpoints: [],
    vines: [], qblocks: [], props: [],
    goal: { x: cfg.len - 140, y: GROUND_Y },
    spawn: { x: 90, y: GROUND_Y - 100 },
    theme: THEMES[cfg.biome] || THEMES.jungle
  };
  const plats = lvl.plats;
  const banana = (x, y) => lvl.items.push(makeItem('banana', x, y));
  const heart = (x, y) => lvl.items.push(makeItem('heart', x, y));
  const star = (x, y) => lvl.items.push(makeItem('star', x, y));
  const balloon = (x, y) => lvl.items.push(makeItem('balloon', x, y));
  const enemy = (t, x, y) => lvl.enemies.push(makeEnemy(t, x, y));
  const deco = (kind, x, y, s) => lvl.decos.push({ kind, x, y, s });
  const qblock = (x, y) => {
    const r = rng();
    const content = r < 0.32 ? 'brick' : r < 0.78 ? 'banana' : r < 0.96 ? 'heart' : 'star';
    const qb = { x: x - 26, y, w: 52, h: 52, used: false, t: 0, content, cache: content === 'brick' && rng() < 0.22 }; /* 藏寶磚：碎裂時噴出香蕉 */
    lvl.qblocks.push(qb);
    plats.push({ x: qb.x, y: qb.y, w: qb.w, h: qb.h, seed: n++, qb }); /* 實體：可站立、頭撞、側撞（瑪利歐式） */
  };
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
    if (RC(0.5)) enemy(choose(set), cx + tw / 2 - 20, y - 60);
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
    } else if (r2 < 0.74) { /* 升降梯：跳上去搭到高處再跳向對岸 */
      plats.push({ x: x + g / 2 - 55, y: GROUND_Y - 105, w: 110, h: 18, oneWay: true, seed: n++, baseY: GROUND_Y - 105, mv: { amp: 62, speed: R(0.85, 1.15), phase: rng() * TAU, axis: 'y' } });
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
      if (i === 0 && RC(0.55)) qblock(fx + pw / 2, fy - 112);
      if (i === cnt - 1 && RC(0.4)) balloon(fx + pw / 2, fy - 68);
      fx += pw + R(135, 185);
      fy = clamp(fy - RI(0, 38), 260, 380);
    }
    if (RC(0.45)) airEnemy('bee', x + w * R(0.3, 0.7));
    if (RC(0.6)) deco(cfg.biome === 'cave' ? 'mushroom' : cfg.biome === 'beach' ? 'shell' : 'flower', x + R(40, w - 40), GROUND_Y, R(0.8, 1.2));
    return w;
  };
  const islandSeg = () => { /* 跳島：深坑上的三連浮島（上升 ≤ 70px、間距 30px，單跳可達） */
    const y1 = GROUND_Y - 95, y2 = GROUND_Y - 165;
    const spots = [[x + 30, y1], [x + 170, y2], [x + 310, y1]];
    for (const [ix, iy] of spots) plats.push({ x: ix, y: iy, w: 110, h: 18, oneWay: true, seed: n++ });
    spots.forEach(([ix, iy], i) => {
      for (let j = 0; j < 2; j++) banana(ix + 35 + j * 40, iy - 42);
      if (i === 1 && RC(0.4)) star(ix + 55, iy - 82);
    });
    if (RC(0.35)) airEnemy('bee', x + 220);
    return 450;
  };
  const campSeg = () => {
    const w = R(320, 470);
    ground(x, w);
    const c = RI(1, 2);
    for (let i = 0; i < c; i++) {
      const t = choose(set);
      const ex = x + w * (0.3 + 0.4 * i) - 20;
      if (t === 'bee' || t === 'cloud') airEnemy(t, ex);
      else enemy(t, ex, GROUND_Y - 60);
    }
    if (RC(0.55)) for (let i = 0; i < 4; i++) banana(x + w * 0.5 - 60 + i * 40, GROUND_Y - 40);
    if (RC(0.2)) heart(x + w * R(0.2, 0.8), GROUND_Y - 120);
    if (RC(0.7)) deco(cfg.biome === 'cave' ? 'crystal' : cfg.biome === 'sky' ? 'rainbow' : cfg.biome === 'beach' ? 'starfish' : (RC(0.5) ? 'bush' : 'flower'), x + w * R(0.15, 0.85), GROUND_Y, R(0.8, 1.3));
    return w;
  };
  const flatSeg = () => {
    const w = R(250, 380);
    ground(x, w);
    if (RC(0.5)) for (let i = 0; i < 3; i++) banana(x + w / 2 - 40 + i * 40, GROUND_Y - 40);
    if (w > 300 && RC(0.55)) enemy(choose(set), x + w * R(0.4, 0.7) - 20, GROUND_Y - 60);
    if (RC(0.45)) qblock(x + w * R(0.3, 0.7), GROUND_Y - 128); /* 跳躍可達：頭撞或站上去 */
    if (RC(0.5)) deco(cfg.biome === 'cave' ? 'mushroom' : cfg.biome === 'sky' ? 'rainbow' : cfg.biome === 'beach' ? 'shell' : 'bush', x + w * R(0.2, 0.8), GROUND_Y, R(0.8, 1.2));
    return w;
  };
  const towerSeg = () => { /* 雙層高塔：跳上去拿塔頂獎勵（上升皆在單跳範圍內） */
    const w = R(560, 680);
    ground(x, w);
    const p1x = x + R(90, 150), p1t = GROUND_Y - 92;
    plats.push({ x: p1x, y: p1t, w: 120, h: GROUND_Y - p1t, seed: n++ });
    const p2x = x + w * R(0.52, 0.62), p2t = GROUND_Y - 182;
    plats.push({ x: p2x, y: p2t, w: 110, h: GROUND_Y - p2t, seed: n++ });
    if (RC(0.5)) heart(p2x + 55, p2t - 34); else star(p2x + 55, p2t - 44);
    for (let i = 0; i < 3; i++) banana(p1x + 20 + i * 40, p1t - 40);
    if (RC(0.65)) enemy(cfg.biome === 'beach' ? 'crab' : choose(set), x + w - 90, GROUND_Y - 60);
    if (RC(0.6)) deco(cfg.biome === 'beach' ? 'shell' : cfg.biome === 'cave' ? 'crystal' : 'flower', x + 40, GROUND_Y, R(0.8, 1.1));
    return w;
  };
  const vineSeg = () => { /* 爬藤蔓上高台拿星星（官方「爬藤」動作） */
    const w = R(430, 560);
    ground(x, w);
    const vx = x + w * R(0.4, 0.62);
    const topY = GROUND_Y - R(215, 255);
    plats.push({ x: vx - 185, y: topY, w: 140, h: 18, oneWay: true, seed: n++ });
    lvl.vines.push({ x: vx, y1: topY - 26, y2: GROUND_Y - 6 });
    banana(vx, topY + 66);
    banana(vx, topY + 138);
    star(vx - 115, topY - 44);
    if (RC(0.55)) enemy(choose(set), x + w * R(0.72, 0.9) - 20, GROUND_Y - 60);
    if (RC(0.6)) deco(cfg.biome === 'sky' ? 'rainbow' : cfg.biome === 'cave' ? 'crystal' : cfg.biome === 'beach' ? 'starfish' : 'flower', x + w * 0.12, GROUND_Y, R(0.8, 1.15));
    return w;
  };
  while (x < cfg.len - 620) {
    const r = rng();
    let w;
    if (r < 0.13) w = gapSeg();
    else if (r < 0.21) w = islandSeg();
    else if (r < 0.34) w = stepSeg();
    else if (r < 0.50) w = floatSeg();
    else if (r < 0.63) w = padSeg();
    else if (r < 0.77) w = campSeg();
    else if (r < 0.84) w = towerSeg();
    else if (r < 0.92) w = vineSeg();
    else w = flatSeg();
    x += w;
  }
  ground(x, cfg.len - x); /* 終點安全區 */
  /* 保底：每關至少 1 條藤蔓與 1 個問號磚（新玩法每輪都會登場） */
  if (lvl.vines.length === 0) {
    const g2 = lvl.plats.filter(p => p.ground && p.w >= 340).sort((a, b) => b.w - a.w)[0];
    if (g2) {
      const vx = clamp(g2.x + g2.w * 0.55, g2.x + 150, g2.x + g2.w - 60);
      const topY = GROUND_Y - 225;
      plats.push({ x: vx - 185, y: topY, w: 140, h: 18, oneWay: true, seed: n++ });
      lvl.vines.push({ x: vx, y1: topY - 26, y2: GROUND_Y - 6 });
      banana(vx, topY + 66);
      banana(vx, topY + 138);
      star(vx - 115, topY - 44);
    }
  }
  if (lvl.qblocks.length === 0) {
    const g3 = lvl.plats.find(p => p.ground && p.w >= 240 && p.x > 500);
    if (g3) qblock(g3.x + g3.w * 0.5, GROUND_Y - 128);
  }
  /* 補足敵人數量（依難度） */
  const target = Math.min(16, Math.round(cfg.len / 520 * cfg.density));
  let tries = 0;
  while (lvl.enemies.length < target && tries++ < 200) {
    const gx = R(650, cfg.len - 450);
    if (!groundAt(lvl, gx)) continue;
    const t = choose(set);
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
  let starCount = lvl.items.filter(i => i.type === 'star').length;
  for (const sx of [cfg.len * 0.33, cfg.len * 0.68]) {
    if (starCount >= 2) break;
    const ss = nearestSurfaceX(lvl.plats, sx, 30) || { x: lvl.spawn.x, y: GROUND_Y };
    star(ss.x, ss.y - 136); starCount++;
  }
  /* 幸運大星星（抱起來）＋星星王座（搬過去換獎勵）——用「抱星」動作 */
  {
    const cand = lvl.plats.filter(p => !p.ground && p.y < GROUND_Y - 140 && p.w >= 120);
    cand.sort((a, b) => a.y - b.y);
    const perX = cfg.len * 0.87;
    const pedestalSpot = nearestSurfaceX(lvl.plats.filter(p => p.ground), perX, 52)
      || nearestSurfaceX(lvl.plats, perX, 52);
    if (pedestalSpot) lvl.props.push({ kind: 'pedestal', x: pedestalSpot.x, y: pedestalSpot.y, done: false });
    if (cand.length) {
      const hp = cand[(rng() * Math.min(3, cand.length)) | 0];
      lvl.items.push(makeItem('bigstar', clamp(hp.x + hp.w / 2, hp.x + 20, hp.x + hp.w - 20), hp.y - 46));
    } else {
      const starSpot = nearestSurfaceX(lvl.plats, cfg.len * 0.45, 28)
        || { x: lvl.spawn.x, y: GROUND_Y };
      lvl.items.push(makeItem('bigstar', starSpot.x, starSpot.y - 46));
    }
  }
  /* 金香蕉（稀有獎勵）：放在夠高的浮台上，+5 隻（幸運加倍變 +10） */
  if (RC(0.8)) {
    const highs = lvl.plats.filter(p => p.oneWay && !p.pad && p.y < GROUND_Y - 150 && p.w >= 100);
    if (highs.length) {
      const gp = highs[(rng() * highs.length) | 0];
      lvl.items.push(makeItem('goldbanana', clamp(gp.x + gp.w / 2 + (rng() < 0.5 ? -30 : 30), gp.x + 24, gp.x + gp.w - 24), gp.y - 84));
    }
  }
  /* TNT 木桶：放在寬地面上，碰到點火、火球可引爆，爆炸可清附近敵人（也會傷到自己） */
  if (RC(0.65)) {
    const grounds = lvl.plats.filter(p => p.ground && p.w >= 180 && p.x > 400);
    if (grounds.length) {
      const gp = grounds[(rng() * grounds.length) | 0];
      const bx = gp.x + 60 + rng() * Math.max(10, gp.w - 120);
      if (!lvl.qblocks.some(q => Math.abs(q.x - bx) < 90)) lvl.items.push(makeItem('barrel', bx, gp.y - 26));
    }
  }
  /* 移動鋸片：在寬地面上來回滑動，碰到會受傷（從上方跳過去閃開） */
  lvl.saws = [];
  if (RC(0.75)) {
    const grounds = lvl.plats.filter(p => p.ground && p.w >= 260 && p.x > 500);
    if (grounds.length) {
      const gp = grounds[(rng() * grounds.length) | 0];
      const cx = gp.x + 130 + rng() * Math.max(10, gp.w - 260);
      lvl.saws.push({ x: cx, y: gp.y - 24, baseX: cx, amp: 60 + rng() * 55, speed: 0.9 + rng() * 0.7, phase: rng() * TAU, r: 22 });
    }
  }
  /* 綠水管：可站立的實體（貼圖＋碰撞平台），並吸附到實際地面避免懸空 */
  if (cfg.biome === 'jungle' || cfg.biome === 'cave') {
    const pipeAt = (dx, s) => {
      const pw = 60 * s, ph = 88 * s;
      /* 找不被柱形平台遮住的位置：與其他平台重疊就往旁邊挪 */
      for (const off of [0, -140, 140, -280, 280, -420, 420]) {
        const spot = nearestSurfaceX(lvl.plats.filter(p => p.ground), dx + off, 52)
          || nearestSurfaceX(lvl.plats, dx + off, 52);
        if (!spot) continue;
        const rect = { x: spot.x - pw / 2, y: spot.y - ph, w: pw, h: ph };
        const clash = lvl.plats.some(p => !p.ground && !p.pipe
          && rect.x < p.x + p.w - 4 && rect.x + rect.w > p.x + 4
          && rect.y < p.y + p.h - 4 && rect.y + rect.h > p.y + 4);
        if (clash) continue;
        deco('pipe', spot.x, spot.y, s);
        lvl.plats.push({ ...rect, pipe: true, seed: n++ });
        /* 原本站在水管位置的敵人移到管頂，避免卡進管身 */
        for (const e of lvl.enemies) {
          if (e.x + e.w > rect.x && e.x < rect.x + rect.w && e.y + e.h > rect.y && e.y < rect.y + rect.h) e.y = rect.y - e.h;
        }
        return;
      }
    };
    pipeAt(cfg.len * 0.18, 1);
    if (RC(0.7)) pipeAt(cfg.len * 0.62, 0.9);
  }
  /* 補血與檢查點（檢查點放在實際可站立的表面上） */
  const heartAt = (desiredX) => {
    const hs = nearestSurfaceX(lvl.plats.filter(p => p.ground), desiredX, 32)
      || nearestSurfaceX(lvl.plats, desiredX, 32);
    if (hs) heart(hs.x, hs.y - 130);
  };
  heartAt(cfg.len * 0.25);
  if (RC(0.75)) heartAt(cfg.len * 0.55);
  const cpx = cfg.len * 0.5;
  const cpSpot = nearestSurfaceX(lvl.plats.filter(p => p.ground), cpx, 46)
    || nearestSurfaceX(lvl.plats, cpx, 46)
    || { x: lvl.spawn.x, y: GROUND_Y };
  lvl.checkpoints.push({ x: cpSpot.x, y: cpSpot.y, on: false });
  /* 終點旗：從終點安全區選實際可站立處，绝不落在缺口或高台柱體內。 */
  const goalSpot = nearestSurfaceX(lvl.plats.filter(p => p.ground), cfg.len - 140, 48)
    || nearestSurfaceX(lvl.plats, cfg.len - 140, 48)
    || { x: lvl.spawn.x, y: GROUND_Y };
  lvl.goal = { x: goalSpot.x, y: goalSpot.y };
  /* 道具淨化：移出實體平台/問號磚（香蕉常卡在塔柱與水管裡）；間距太近的道具去重疊，優先保留星星/愛心 */
  {
    for (const e of lvl.enemies) if (!e.fly && e.type !== 'boss' && RC(0.07)) e.golden = true; /* 金色稀有敵人 */
  const boxes = lvl.plats.filter(p => !p.oneWay).concat(lvl.qblocks);
    for (const it of lvl.items) {
      const lift = it.type === 'bigstar' ? 46 : 26;
      for (let k = 0; k < 8; k++) {
        const hit = boxes.find(p => it.x >= p.x && it.x <= p.x + p.w && it.y >= p.y && it.y <= p.y + p.h);
        if (!hit) break;
        it.y = hit.y - lift;
      }
    }
    const prio = { bigstar: 0, star: 1, goldbanana: 1, heart: 2, balloon: 3, banana: 4 };
    const sorted = lvl.items.slice().sort((a, b) => (prio[a.type] ?? 5) - (prio[b.type] ?? 5));
    const kept = [];
    for (const it of sorted) {
      if (it.type === 'bigstar' || it.type === 'star' || it.type === 'goldbanana') { kept.push(it); continue; } /* 保證數量，不去重 */
      const minD = it.type === 'banana' ? 30 : 22;
      const clash = kept.some(k => { const dx = k.x - it.x, dy = k.y - it.y; return dx * dx + dy * dy < minD * minD; });
      if (!clash) kept.push(it);
    }
    lvl.items = lvl.items.filter(it => kept.includes(it));
  }
  if (idx === 0) {
    lvl.hints = [
      { x: 150, y: 320, txt: '← → 移動' },
      { x: 430, y: 320, txt: '空白鍵跳躍' },
      { x: 820, y: 300, txt: '跳到敵人頭上！' },
      { x: 1300, y: 300, txt: '收集香蕉與星星' },
      { x: 1900, y: 300, txt: '空中按住 ↓ 大地踐踏！' },
      { x: 2550, y: 300, txt: '變色龍會吐舌頭，看到牠瞄準要跳開！' }
    ];
    if (lvl.vines[0]) {
      const v = lvl.vines[0];
      lvl.hints.push({ x: v.x - 110, y: v.y1 - 42, txt: '空中靠近藤蔓，按住空白鍵攀爬' });
    }
    if (lvl.qblocks[0]) {
      const q = lvl.qblocks[0];
      lvl.hints.push({ x: q.x - 56, y: q.y - 32, txt: '從下面撞問號磚！' });
    }
    const bk = lvl.qblocks.find(q => q.content === 'brick');
    if (bk) lvl.hints.push({ x: bk.x - 56, y: bk.y - 32, txt: '紅磚：頭撞或 ↓ 踩踏都會碎！' });
    const st = (lvl.items || []).find(it => it.type === 'star');
    if (st) lvl.hints.push({ x: st.x - 80, y: st.y - 40, txt: '星星：6 秒無敵衝刺！' });
  } else if (idx === 2) {
    lvl.hints = [{ x: 700, y: 290, txt: '企鵝會助跑滑行，跳起來踩牠讓牠滑倒！' }];
  } else if (idx === 3) {
    lvl.hints = [{ x: 700, y: 290, txt: '螃蟹舉起爪子時要衝刺了，跳起來踩牠！' },
      { x: 2100, y: 290, txt: '企鵝肚皮滑行好快，踩牠的頭讓牠暈倒！' }];
  } else if (idx === 4) {
    lvl.hints = [{ x: 700, y: 290, txt: '雲端激戰！蜜蜂與烏雲比較多，善用衝刺躲開牠們！' }];
  } else if (idx === 5) {
    lvl.hints = [{ x: 700, y: 290, txt: '星空雲端！螢火蟲在飛，小心俯衝的蜜蜂與蝙蝠！' }, { x: 2100, y: 290, txt: '踩一下烏龜變成殼，再踩一次把殼踢飛消滅敵人！' }];
  }
  return lvl;
}
