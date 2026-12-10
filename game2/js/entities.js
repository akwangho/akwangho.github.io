'use strict';
/* 星星猴子大冒險 — entities.js：物理、玩家、敵人、投射物、道具 */
const PHYS = {
  grav: 2300, maxFall: 920,
  acc: 2400, airAcc: 1900, fric: 2600,
  maxSpeed: 280, boostSpeed: 330,
  jumpV: 810, springJumpV: 935,
  stompBounce: 560, stompBounceHold: 720,
  coyote: 0.1, buffer: 0.13, jumpCut: 430
};
const ENEMY_COLOR = {
  snail: '#ff9f43', bee: '#ffd32a', frog: '#2ed573', spiky: '#747d8c',
  bat: '#a55eea', ghost: '#dfe4ea', cloud: '#a4b0be', crab: '#ff6b5e', turtle: '#3f9e4d', penguin: '#5a6b8a', chameleon: '#4fb286', owl: '#9c7b4f', boss: '#8854d0'
};
/* ---- AABB 移動 + 碰撞（先水平後垂直） ---- */
function moveAndCollide(ent, dt, plats) {
  const res = { ground: false, wall: 0, ceil: false, plat: null };
  if (ent.isEnemy && ent.standPlat && ent.standPlat.mv) { /* 敵人站在移動平台上要被載送（與玩家相同） */
    ent.x += ent.standPlat.mvDelta || 0;
    ent.y += ent.standPlat.mvDeltaY || 0;
  }
  ent.x += ent.vx * dt;
  for (const p of plats) {
    if (p.oneWay || !overlap(ent, p)) continue;
    if (ent.vx > 0) { ent.x = p.x - ent.w; res.wall = 1; }
    else if (ent.vx < 0) { ent.x = p.x + p.w; res.wall = -1; }
    ent.vx = 0;
  }
  ent.y += ent.vy * dt;
  const prevBottom = ent.y + ent.h - ent.vy * dt;
  for (const p of plats) {
    if (!overlap(ent, p)) continue;
    if (p.oneWay) {
      if (ent.vy > 0 && prevBottom <= p.y + 6) { ent.y = p.y - ent.h; ent.vy = 0; res.ground = true; res.plat = p; }
      continue;
    }
    if (ent.vy > 0 && prevBottom <= p.y + 16) { ent.y = p.y - ent.h; ent.vy = 0; res.ground = true; res.plat = p; }
    else if (ent.vy < 0) { ent.y = p.y + p.h; ent.vy = 0; res.ceil = true; }
  }
  ent.standPlat = res.plat;
  return res;
}
function groundAhead(e, plats) {
  const px = e.dir > 0 ? e.x + e.w + 5 : e.x - 5;
  const py = e.y + e.h + 10;
  for (const p of plats) {
    if (px > p.x && px < p.x + p.w && py > p.y - 6 && py < p.y + p.h + 12) return true;
  }
  return false;
}
/* ---- 藤蔓：找玩家中心附近的可爬藤蔓 ---- */
function findVine(G, cx, cy) {
  for (const v of G.lvl.vines || []) {
    if (Math.abs(cx - v.x) < 30 && cy > v.y1 - 10 && cy < v.y2 + 30) return v;
  }
  return null;
}
/* ---- 問號磚：上升撞擊觸發（oneWay 平台不擋上升，這裡手動偵測） ---- */
/* 頂磚殺敵：站在這塊磚上的敵人被震死（瑪利歐式） */
function bumpEnemiesOnBlock(G, qb) {
  for (const e of G.enemies) {
    if (!e.alive) continue;
    const feet = e.y + e.h, ecx = e.x + e.w / 2;
    if (Math.abs(feet - qb.y) > 8 || ecx < qb.x - 8 || ecx > qb.x + qb.w + 8) continue;
    if (e.type === 'boss') damageBoss(G, e);
    else killEnemy(G, e);
  }
}
/* 頂出問號磚內容（頭撞或踐踏都適用） */
function popQBlock(G, qb) {
  if (!qb || qb.used || qb.gone || qb.content === 'brick') return;
  qb.used = true; qb.t = 0.32;
  A.sfx.bump();
  G.shake(2, 0.08);
  const cx = qb.x + qb.w / 2;
  if (qb.content === 'heart') {
    G.items.push(makeItem('heart', cx, qb.y - 30));
    G.float(cx, qb.y - 46, '愛心！', '#ff7eb0');
    G.burst(cx, qb.y - 24, 8, '#ff7eb0', 'spark');
  } else if (qb.content === 'star') {
    G.items.push(makeItem('star', cx, qb.y - 34));
    G.float(cx, qb.y - 46, '星星！', '#ffd23f');
    G.burst(cx, qb.y - 24, 10, '#ffd23f', 'pop');
  } else {
    G.run.bananas += 3;
    G.float(cx, qb.y - 46, '+3', '#ffd23f');
    G.burst(cx, qb.y - 24, 8, '#ffd23f', 'spark');
    A.sfx.coin(3);
  }
  bumpEnemiesOnBlock(G, qb);
}
/* 碎磚：移除碰撞平台並噴出磚塊碎片 */
function breakBlock(G, qb) {
  if (!qb || qb.gone) return;
  qb.gone = true;
  G.lvl.plats = G.lvl.plats.filter(pl => pl.qb !== qb);
  const cx = qb.x + qb.w / 2, cy = qb.y + qb.h / 2;
  A.sfx.pop();
  G.burst(cx, cy, 8, '#c96f4a', 'dust');
  if (qb.cache) { /* 藏寶磚：碎裂時噴出香蕉 */
    G.run.bananas += 5;
    G.float(cx, cy - 24, '藏寶磚！+5🍌', '#ffd23f');
    G.burst(cx, cy, 12, '#ffd23f', 'pop');
  }
  for (let i = 0; i < 4; i++) {
    G.parts.push({ kind: 'chunk', x: cx + rand(-16, 16), y: cy + rand(-16, 16), vx: rand(-170, 170), vy: rand(-400, -140), life: 0.9, maxLife: 0.9, size: rand(9, 15), color: i % 2 ? '#c96f4a' : '#a5522f', rot: rand(0, 3), vr: rand(-9, 9) });
  }
}
function bumpQBlocks(p, G, prevVy) {
  if ((prevVy == null ? p.vy : prevVy) >= 0 || !G.lvl.qblocks) return;
  const head = { x: p.x + 4, y: p.y - 8, w: p.w - 8, h: 14 };
  for (const qb of G.lvl.qblocks) {
    if (qb.gone || qb.used && qb.content !== 'brick') continue;
    if (!overlap(head, { x: qb.x, y: qb.y, w: qb.w, h: qb.h })) continue;
    if (qb.content === 'brick') { bumpEnemiesOnBlock(G, qb); breakBlock(G, qb); G.shake(3, 0.1); }
    else popQBlock(G, qb);
  }
}
/* ---- 玩家 ---- */
function makePlayer(x, y, run) {
  const u = run.upg;
  return {
    x, y, w: 46, h: 64, vx: 0, vy: 0, face: 1,
    ground: false, wasGround: false, coyote: 0, buffer: 0, jumps: 0,
    maxJumps: u.includes('tjump') ? 3 : u.includes('djump') ? 2 : 1,
    wallSide: 0,
    jumpV: u.includes('spring') ? PHYS.springJumpV : PHYS.jumpV,
    maxSpeed: u.includes('boots') ? PHYS.boostSpeed : PHYS.maxSpeed,
    feather: u.includes('feather'), inv: 0,
    squash: 0, stretch: 0, runT: 0, airT: 0, flipT: 0, turnT: 0, dustT: 0, stepT: 0,
    landT: 0, hurtT: 0, /* runT=距離驅動的正規化步態相位；land/hurt 只影響演出 */
    dashT: 0, dashCd: 0, dashGhostT: 0, fireCd: 0, trailT: 0,
    onVine: null, vineCd: 0, idleT: 0, pounded: false, stepAcc: 0
  };
}
function doJump(p, G) {
  p.vy = -p.jumpV; p.ground = false; p.coyote = 0; p.landT = 0;
  p.stretch = 0.14; p.squash = 0;
  G.burst(p.x + p.w / 2, p.y + p.h, 6, '#ffffff', 'dust');
}
function updatePlayer(p, dt, G) {
  const run = G.run, u = run.upg;
  const prevFace = p.face, prevX = p.x;
  p.turnT = Math.max(0, (p.turnT || 0) - dt); /* 轉向動畫只影響繪製，不改變操控與碰撞 */
  p.landT = Math.max(0, (p.landT || 0) - dt);
  p.hurtT = Math.max(0, (p.hurtT || 0) - dt);
  p.inv -= dt; p.dashCd -= dt; p.fireCd -= dt; p.vineCd -= dt;
  p.starT = Math.max(0, (p.starT || 0) - dt); /* 星星無敵倒數 */
  if (p.starT > 0 && chance(dt * 18)) { /* 無敵星星的彩虹火花尾 */
    const cols = ['#ff5c7a', '#ffd23f', '#7ee8fa', '#b6ff7e'];
    G.parts.push({ kind: 'spark', x: p.x + p.w / 2 + rand(-16, 16), y: p.y + p.h / 2 + rand(-20, 20), vx: rand(-40, 40), vy: rand(-60, 10), life: 0.35, maxLife: 0.35, size: 5, color: cols[(Math.random() * 4) | 0], rot: 0, vr: 0 });
  }
  p.squash = Math.max(0, p.squash - dt * 2.2);
  p.stretch = Math.max(0, p.stretch - dt * 2.2);
  /* ---- 藤蔓攀爬（官方「爬藤」姿態） ---- */
  if (p.onVine) {
    p.landT = 0;
    const v = p.onVine;
    const wantV = (Input.jump ? -170 : 0) + (Input.down ? 210 : 0);
    p.vy = wantV;
    p.vx = 0;
    p.x += (v.x - p.w / 2 - p.x) * Math.min(1, dt * 12);
    p.y += p.vy * dt;
    /* 頂端／底端離開 */
    if (p.y + p.h / 2 < v.y1) { p.onVine = null; p.vineCd = 0.22; p.vy = -260; }
    else if (p.y + p.h > v.y2 + 46) { p.onVine = null; p.vineCd = 0.22; }
    if (p.onVine && Input.jp) { /* 跳離藤蔓 */
      p.onVine = null; p.vineCd = 0.25;
      p.vy = -p.jumpV * 0.88; p.vx = p.face * 230; p.ground = false; p.jumps = 1;
      A.sfx.jump();
      G.burst(p.x + p.w / 2, p.y + p.h / 2, 5, '#aef3a0', 'dust');
    }
    if (p.onVine && chance(dt * 6)) {
      G.parts.push({ kind: 'leaf', x: v.x + rand(-10, 10), y: p.y + rand(-20, 30), vx: rand(-14, 14), vy: rand(20, 60), life: 1.2, maxLife: 1.2, size: rand(4, 7), color: '#8ed081', rot: rand(0, TAU), vr: rand(-3, 3) });
    }
    if (p.onVine) { p.airT = 0; return; } /* 攀爬中不跑一般物理 */
  } else if (p.vineCd <= 0 && !p.dashT) {
    const v = findVine(G, p.x + p.w / 2, p.y + p.h / 2);
    if (v && (Input.jump || Input.down) && !p.ground) {
      p.onVine = v; p.vy = 0; p.vx = 0; p.jumps = 0;
      A.sfx.grab();
    }
  }
  /* 衝刺中：鎖定方向、無敵、殘影 */
  if (p.dashT > 0) {
    p.dashT -= dt; p.vy = 0; p.vx = p.face * 640;
    p.dashGhostT -= dt;
    if (p.dashGhostT <= 0) {
      p.dashGhostT = 0.03;
      G.parts.push({ kind: 'ghost', x: p.x + p.w / 2, y: p.y + p.h / 2, face: p.face, vx: 0, vy: 0, life: 0.28, maxLife: 0.28, size: 1, color: '#8fe3ff', rot: 0, vr: 0 });
    }
  } else {
    const want = (Input.right ? 1 : 0) - (Input.left ? 1 : 0);
    if (want !== 0) {
      p.face = want;
      if (p.ground && Math.abs(p.vx) > 140) { /* 奔跑揚塵 + 腳步聲 */
        p.dustT = (p.dustT || 0) - dt;
        if (p.dustT <= 0) { p.dustT = 0.13; G.burst(p.x + p.w / 2 - want * 10, p.y + p.h - 3, 1, 'rgba(255,255,255,0.75)', 'dust'); }
        p.stepT = (p.stepT || 0) - dt;
        if (p.stepT <= 0) { p.stepT = 0.17; A.sfx.step(); }
      }
      p.vx += want * (p.ground ? PHYS.acc : (p.feather ? 2200 : PHYS.airAcc)) * dt;
    }
    if (want === 0 && p.ground) {
      const s = Math.sign(p.vx);
      p.vx -= s * PHYS.fric * dt;
      if (Math.sign(p.vx) !== s) p.vx = 0;
    }
    p.vx = clamp(p.vx, -p.maxSpeed, p.maxSpeed);
  }
  /* 跳躍：土狼時間 + 輸入緩衝 + 二段跳 */
  if (Input.jp) p.buffer = PHYS.buffer; else p.buffer -= dt;
  if (p.ground) { p.coyote = PHYS.coyote; p.jumps = 0; } else { p.coyote -= dt; }
  if (p.buffer > 0 && p.dashT <= 0) {
    if (p.ground || p.coyote > 0) {
      doJump(p, G); p.jumps = 1; p.buffer = 0;
      A.sfx.jump();
    } else if (p.wallSide !== 0 && p.dashT <= 0 && ((p.wallSide === 1 && Input.right) || (p.wallSide === -1 && Input.left))) {
      /* 蹬牆跳：貼牆並朝牆壓著方向時按跳，向外上方彈出（之後仍可用空中跳） */
      p.vy = -p.jumpV * 0.95; p.vx = -p.wallSide * 340;
      p.face = -p.wallSide; p.jumps = 1; p.buffer = 0; p.flipT = 0.28;
      A.sfx.djump();
      G.burst(p.x + p.w / 2 + p.wallSide * 22, p.y + p.h - 8, 5, '#ffffff', 'dust');
    } else if (p.maxJumps > 1 && p.jumps < p.maxJumps) {
      doJump(p, G); p.jumps++; p.buffer = 0;
      p.flipT = 0.3; /* 二段跳前空翻 */
      A.sfx.djump();
      for (let i = 0; i < 10; i++) {
        const a = TAU * i / 10;
        G.parts.push({ kind: 'spark', x: p.x + p.w / 2 + Math.cos(a) * 26, y: p.y + p.h / 2 + Math.sin(a) * 26, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.3, maxLife: 0.3, size: 7, color: '#aef3ff', rot: 0, vr: 0 });
      }
    }
  }
  if (Input.jr && p.vy < -PHYS.jumpCut) p.vy = -PHYS.jumpCut; /* 可變跳高，短按仍保留最小跳躍 */
  if (p.flipT > 0) p.flipT = Math.max(0, p.flipT - dt);
  /* 火球 */
  if (u.includes('fire') && (Input.fireEdge || Input.fire) && p.fireCd <= 0) { /* 按住也能連發 */
    p.fireCd = 0.38;
    G.projs.push({ kind: 'fire', x: p.x + p.w / 2 + p.face * 30, y: p.y + 24, vx: p.face * 560, vy: -30, w: 20, h: 20, life: 1.15, t: 0 });
    A.sfx.shoot();
    G.burst(p.x + p.w / 2 + p.face * 34, p.y + 28, 5, '#ff9f43', 'spark');
  }
  /* 衝刺 */
  if (u.includes('dash') && Input.dashEdge && p.dashCd <= 0 && p.dashT <= 0) {
    const wind = u.includes('wind'); /* 疾風腰帶：衝刺更久、冷卻更快 */
    p.dashT = wind ? 0.26 : 0.18; p.dashCd = wind ? 0.45 : 0.9; p.dashGhostT = 0; p.face = (Input.left ? -1 : Input.right ? 1 : p.face);
    p.vx = p.face * 640; p.vy = 0; /* 按下當幀即生效，不等下一幀 */
    A.sfx.dash();
    G.burst(p.x + p.w / 2, p.y + p.h / 2, 8, '#cfefff', 'dust');
  }
  /* 大地踐踏：空中按住 ↓ 以高速下砸（每段跳躍一次，落地產生衝擊波） */
  if (!p.ground && !p.onVine && p.dashT <= 0 && !p.pounded && Input.down && p.vy > -160) {
    p.pounded = true; p.vy = 1000; p.vx *= 0.15;
    A.sfx.dash();
    G.burst(p.x + p.w / 2, p.y + p.h / 2, 6, '#ffd23f', 'spark');
  }
  /* 重力（羽毛帽：下落更慢更好控制；apex hang 讓跳躍頂點多停留、落下加速更俐落） */
  if (p.dashT <= 0) {
    let g = PHYS.grav;
    if (p.feather && p.vy > 0 && Input.jump) g *= 0.7;
    if (p.pounded) g *= 1.6;
    else if (p.vy < 0 && p.vy > -140) g *= 0.55;      /* 跳躍頂點懸停，操作更精準 */
    else if (p.vy > 320) g *= 1.28;                    /* 下落加速，減少浮空感 */
    p.vy = Math.min(p.vy + g * dt, p.pounded ? 1250 : PHYS.maxFall);
  }
  /* 貼牆滑落：朝牆壓著方向下滑時減速（封頂），並偶爾濺出火花 */
  if (!p.ground && p.dashT <= 0 && !p.pounded && p.wallSide !== 0 && p.vy > 165 &&
      ((p.wallSide === 1 && Input.right) || (p.wallSide === -1 && Input.left))) {
    p.vy = 165;
    if (chance(dt * 14)) G.parts.push({ kind: 'spark', x: p.x + p.w / 2 + p.wallSide * 24, y: p.y + p.h - 6, vx: -p.wallSide * rand(20, 70), vy: rand(30, 90), life: 0.25, maxLife: 0.25, size: 4, color: '#ffd23f', rot: 0, vr: 0 });
  }
  const prevVy = p.vy;
  const r = moveAndCollide(p, dt, G.lvl.plats);
  bumpQBlocks(p, G, prevVy);
  p.ground = r.ground;
  p.wallSide = r.ground ? 0 : (r.wall || 0); /* 記住貼牆方向供滑落與蹬牆跳 */
  /* 發呆計時（姿態：坐著 → 睡著） */
  if (p.ground && Math.abs(p.vx) < 12 && !Input.left && !Input.right && p.dashT <= 0) p.idleT += dt;
  else p.idleT = 0;
  if (p.ground) {
    p.airT = 0;
    if (!p.wasGround && prevVy > 0) { /* 軟落地 0.10s、重落地 0.16s；不鎖輸入或物理 */
      p.landT = prevVy > 500 ? 0.16 : 0.10;
    }
    if (Math.abs(p.vx) > 30) { /* 以實際位移驅動步態：滑行可延續、撞牆不原地踏步、空中凍結 */
      const speedK = clamp(Math.abs(p.vx) / p.maxSpeed, 0, 1);
      const stride = lerp(72, 112, speedK);
      p.runT = ((p.runT || 0) + Math.abs(p.x - prevX) / stride) % 1;
    } else if (Math.abs(p.vx) <= 12) p.runT = 0;
  } else { p.airT += dt; p.landT = 0; }
  if (r.ceil && prevVy < -520 && !p.pounded) { /* 用力撞到天花板：星星火花 + 小震 */
    G.burst(p.x + p.w / 2, p.y + 2, 6, '#ffd23f', 'spark');
    A.sfx.bump();
    G.shake(1.5, 0.05);
  }
  if (p.ground && prevVy > 500) {
    p.squash = 0.16;
    const dustN = Math.min(18, Math.round(prevVy / 90)); /* 落地越重、揚塵越多 */
    G.burst(p.x + p.w / 2, p.y + p.h, dustN, '#ffffff', 'dust');
    G.shake(0.8, 0.08);
    A.sfx.land();
    if (prevVy > 800 && !p.pounded) G.float(p.x + p.w / 2, p.y - 16, '完美落地！✨', '#ffe066');
    p._poundSpring = false;
    if (p.pounded) {
      p.pounded = false;
      p._poundSpring = true;
      const qb = r.plat && r.plat.qb;
      if (qb && !qb.gone) { /* 踐踏落在磚塊：碎磚；落在問號磚：頂出內容 */
        if (qb.content === 'brick') breakBlock(G, qb);
        else popQBlock(G, qb);
      }
      poundShock(G, p);
    }
  }
  /* 彈跳蘑菇：重重落下時彈飛 */
  const padPlatNow = (r.ground && prevVy > 400) ? G.lvl.plats.find(pl => pl.pad && p.x + p.w > pl.x && p.x < pl.x + pl.w && Math.abs((p.y + p.h) - pl.y) < 12) : null; /* 高速同幀跨過彈簧與地面時改主動搜尋 */
  if (padPlatNow) {
    p.vy = p._poundSpring ? -1600 : -1180; p.ground = false; p.wasGround = false; /* 踐踏落彈簧：超級彈跳 */
    p.stretch = 0.22; p.jumps = 1; p.landT = 0; /* 彈起時立即取消落地姿態 */
    padPlatNow.padT = 0.25;
    A.sfx.bounce();
    if (p._poundSpring) G.float(p.x + p.w / 2, p.y - 20, '踐踏超級彈跳！', '#ff6b81');
    G.burst(p.x + p.w / 2, p.y + p.h, 12, '#ff6b81', 'pop');
  } else if (r.ground && r.plat && r.plat.mv) {
    p.x += (r.plat.mvDelta || 0); /* 被移動平台載送（水平） */
    p.y += (r.plat.mvDeltaY || 0); /* 被升降梯載送（垂直） */
  }
  if (!p.ground && p.wasGround && p.jumps === 0 && p.vy > 0) p.jumps = 1;
  p.wasGround = p.ground;
  /* 腳步聲：依移動距離觸發（離地時歸零） */
  if (p.ground && Math.abs(p.vx) > 60 && p.dashT <= 0) {
    p.stepAcc = (p.stepAcc || 0) + Math.abs(p.vx) * dt;
    if (p.stepAcc > 115) { p.stepAcc = 0; A.sfx.step(); }
  } else if (!p.ground) p.stepAcc = 0;
  /* 跑步揚塵 */
  if (p.ground && Math.abs(p.vx) > 200) {
    p.trailT -= dt;
    if (p.trailT <= 0) {
      p.trailT = 0.09;
      G.parts.push({ kind: 'dust', x: p.x + p.w / 2 - p.face * 18, y: p.y + p.h - 4, vx: -p.face * rand(20, 60), vy: rand(-50, -15), life: 0.4, maxLife: 0.4, size: rand(5, 9), color: 'rgba(255,255,255,0.8)', rot: 0, vr: 0 });
    }
  }
  /* 煞車揚塵 */
  if (p.ground && Math.abs(p.vx) > 130 && ((Input.left && p.vx > 60) || (Input.right && p.vx < -60))) {
    p.trailT -= dt;
    if (p.trailT <= 0) {
      p.trailT = 0.03;
      G.parts.push({ kind: 'dust', x: p.x + p.w / 2 + p.face * 14, y: p.y + p.h - 3, vx: p.face * rand(40, 120), vy: rand(-95, -30), life: 0.35, maxLife: 0.35, size: rand(4, 8), color: 'rgba(255,255,255,0.85)', rot: 0, vr: 0 });
    }
  }
  if (p.face !== prevFace) p.turnT = MONKEY_TURN_DURATION; /* 方向真正改變時播放背面幀過場，輸入不延遲 */
}
/* ---- 大地踐踏衝擊波：落地時震倒附近敵人、重擊魔王 ---- */
function poundShock(G, p) {
  const cx = p.x + p.w / 2, feet = p.y + p.h;
  A.sfx.pound(); G.hitstop = 0.07; G.shake(10, 0.3);
  G.burst(cx, feet - 4, 20, '#e8d8b0', 'dust');
  G.parts.push({ kind: 'shock', x: cx, y: feet - 6, vx: 0, vy: 0, life: 0.32, maxLife: 0.32, size: 14, color: '#ffd23f', rot: 0, vr: 0 });
  G.float(cx, feet - 84, '大地踐踏！', '#ffd23f');
  for (const e of G.enemies) {
    if (!e.alive) continue;
    const ex = e.x + e.w / 2, ey = e.y + e.h / 2;
    if (Math.abs(ex - cx) > 150 || ey < feet - 110 || ey > feet + 26) continue;
    if (e.type === 'boss') damageBoss(G, e);
    else killEnemy(G, e);
  }
  for (const pr of G.projs) { /* 衝擊波掃除近身敵方投射物 */
    if (pr.life <= 0 || pr.kind === 'fire') continue;
    if (Math.abs(pr.x - cx) > 150 || pr.y < feet - 110 || pr.y > feet + 26) continue;
    pr.life = 0;
    G.burst(pr.x, pr.y, 6, '#e8d8b0', 'spark');
  }
  for (const qb of G.lvl.qblocks) { /* 衝擊波連鎖：附近的磚塊碎裂、問號磚頂出內容 */
    if (qb.gone || (qb.used && qb.content !== 'brick')) continue;
    const qcx = qb.x + qb.w / 2;
    if (Math.abs(qcx - cx) > 95 || qb.y < feet - 175 || qb.y > feet + 30) continue;
    if (qb.content === 'brick') breakBlock(G, qb); else popQBlock(G, qb);
  }
}
/* ---- 玩家受傷（含星星護盾） ---- */
function damagePlayer(G, srcX) {
  const p = G.player;
  if (p.inv > 0 || p.starT > 0 || p.dashT > 0 || G.state !== 'play') return false; /* 星星無敵中不受傷 */
  if (G.run.shield) {
    G.run.shield = false; p.inv = 1.0;
    A.sfx.shieldHit(); G.flash('#7ee8fa', 0.3); G.shake(5, 0.2);
    G.burst(p.x + p.w / 2, p.y + p.h / 2, 16, '#7ee8fa', 'spark');
    G.float(p.x + p.w / 2, p.y - 16, '護盾擋下！', '#7ee8fa');
    return false;
  }
  G.run.hearts--;
  G.run._stageHurt = true;
  p.inv = 1.6; p.vy = -380;
  p.hurtT = MONKEY_HURT_DURATION; p.landT = 0; /* 受傷演出與無敵／坑洞重生解耦 */
  p.vx = (p.x + p.w / 2 <= srcX ? -1 : 1) * 300;
  /* 抱著的大星星會掉在原地（可以再撿起來） */
  if (G.run.carryStar) {
    G.run.carryStar = false;
    G.items.push(makeItem('bigstar', p.x + p.w / 2, p.y - 20));
    G.float(p.x + p.w / 2, p.y - 30, '星星掉下來了！', '#ffd23f');
  }
  A.sfx.hurt(); G.hitstop = 0.06; G.shake(9, 0.3); G.flash('#ff5e7a', 0.28);
  G.burst(p.x + p.w / 2, p.y + p.h / 2, 12, '#ff5e7a', 'pop');
  G.float(p.x + p.w / 2, p.y - 10, G.run.hearts > 0 ? '哎呀！' : '', '#ff5e7a');
  if (G.run.hearts <= 0) G.startDying();
  return true;
}
/* ---- 敵人 ---- */
function makeEnemy(type, x, y) {
  const base = { type, x, y, vx: 0, vy: 0, dir: -1, t: rand(0, 9), alive: true, flash: 0, stompable: true, ground: false, isEnemy: true };
  switch (type) {
    case 'snail': return Object.assign(base, { w: 52, h: 38, speed: 34 });
    case 'spiky': return Object.assign(base, { w: 46, h: 46, stompable: false, speed: 66, spin: 0 });
    case 'frog': return Object.assign(base, { w: 50, h: 44, hopT: rand(0.6, 1.6), hop: 1 });
    case 'bee': return Object.assign(base, { w: 46, h: 40, ax: x, ay: y, fly: true });
    case 'bat': return Object.assign(base, { w: 48, h: 40, ax: x, ay: y, state: 'hang', st: 0, fly: true });
    case 'ghost': return Object.assign(base, { w: 44, h: 52, fly: true });
    case 'cloud': return Object.assign(base, { w: 68, h: 42, ax: x, ay: y, dropT: rand(1.2, 2.4), fly: true });
    case 'crab': return Object.assign(base, { w: 48, h: 36, speed: 52, st: rand(0.4, 1.1) });
    case 'turtle': return Object.assign(base, { w: 44, h: 42, speed: 26, shell: false, slide: false, st: 0, spin: 0 });
    case 'penguin': return Object.assign(base, { w: 48, h: 44, speed: 38, state: 'walk', st: 0, cd: 0 });
    case 'chameleon': return Object.assign(base, { w: 54, h: 42, speed: 26, state: 'walk', st: 0, cd: 0, didHit: false });
    case 'owl': return Object.assign(base, { w: 50, h: 46, speed: 205, state: 'perch', st: 0, homeX: x, homeY: y });
    case 'boss': return Object.assign(base, { w: 150, h: 170, hp: 6, maxHp: 6, state: 'wait', st: 0, crouch: 0, invT: 0 });
  }
}
function updateEnemy(e, dt, G) {
  e.t += dt; e.flash = Math.max(0, e.flash - dt * 3);
  const p = G.player, pcx = p.x + p.w / 2;
  /* 敵人啟動距離：避免畫面外敵人消耗 CPU 與不公平側面撞擊 */
  const ecx = e.x + e.w / 2, ecy = e.y + e.h / 2;
  const dist2Player = (pcx - ecx) ** 2 + (p.y + p.h / 2 - ecy) ** 2;
  const ACTIVATION_RANGE_SQ = 1200 * 1200; /* 1200px ≈ 1.25 螢幕寬 */
  const DEACTIVATION_RANGE_SQ = 1600 * 1600;
  const isGlobalEnemy = e.type === 'ghost' || e.type === 'cloud' || e.type === 'bat' || e.type === 'owl';
  if (isGlobalEnemy) {
    if (!e._active && dist2Player > ACTIVATION_RANGE_SQ) return; /* 尚未啟動且太遠 */
    if (e._active && dist2Player > DEACTIVATION_RANGE_SQ) { e._active = false; return; } /* 太遠休眠 */
    e._active = true;
  }
  switch (e.type) {
    case 'snail': case 'spiky': {
      e.vx = e.dir * e.speed;
      e.vy = Math.min(e.vy + PHYS.grav * dt, PHYS.maxFall);
      const r = moveAndCollide(e, dt, G.lvl.plats);
      if (r.wall) e.dir = -r.wall;
      if (r.ground && !groundAhead(e, G.lvl.plats)) e.dir *= -1;
      if (e.type === 'spiky') e.spin += e.dir * dt * 7;
      break;
    }
    case 'turtle': {
      /* 烏龜：清醒慢行；變殼後靜止（可安全觸碰）；滑行殼會撞飛其他敵人、碰到禦邊轉向 */
      if (e.shell && e.slide) {
        e.st -= dt;
        e.vx = e.dir * 440;
        e.vy = Math.min(e.vy + PHYS.grav * dt, PHYS.maxFall);
        const r = moveAndCollide(e, dt, G.lvl.plats);
        if (r.wall) {
          e.dir = -r.wall;
          /* 滑行殼撞到紅磚：直接撞碎（瑪利歐式） */
          for (const qb of G.lvl.qblocks) {
            if (qb.gone || qb.content !== 'brick') continue;
            if (e.y + e.h <= qb.y + 4 || e.y >= qb.y + qb.h - 4) continue;
            const near = r.wall > 0
              ? (qb.x >= e.x + e.w - 8 && qb.x - (e.x + e.w) < 16)
              : (qb.x + qb.w <= e.x + 8 && e.x - (qb.x + qb.w) < 16);
            if (near) { breakBlock(G, qb); break; }
          }
        }
        if (r.ground && !groundAhead(e, G.lvl.plats)) e.dir *= -1;
        e.spin += e.dir * dt * 9;
        for (const o of G.enemies) {
          if (o.alive && o !== e && o.type !== 'boss' && overlap(e, o)) {
            killEnemy(G, o);
            G.burst(o.x + o.w / 2, o.y + o.h / 2, 6, '#7ee8fa', 'spark');
          }
        }
        if (e.st <= 0) { e.slide = false; e.vx = 0; }
      } else if (e.shell) {
        e.vx = 0;
        e.vy = Math.min(e.vy + PHYS.grav * dt, PHYS.maxFall);
        moveAndCollide(e, dt, G.lvl.plats);
        e.st += dt;
        if (e.st > 7) { e.shell = false; e.st = 0; e.dir = pcx < e.x + e.w / 2 ? -1 : 1; } /* 躲久了會醒來 */
      } else {
        e.vx = e.dir * e.speed;
        e.vy = Math.min(e.vy + PHYS.grav * dt, PHYS.maxFall);
        const r = moveAndCollide(e, dt, G.lvl.plats);
        if (r.wall) e.dir = -r.wall;
        if (r.ground && !groundAhead(e, G.lvl.plats)) e.dir *= -1;
      }
      break;
    }
    case 'crab': {
      /* 螃蟹：慢行與橫行衝刺交替，衝刺時舉起大鉗 */
      const wasWalk = e.st > 0;
      e.st -= dt;
      if (e.st <= -0.3) e.st = rand(0.6, 1.2);
      const dashing = e.st <= 0;
      if (wasWalk && dashing && dist2(e.x, e.y, p.x, p.y) < 520 * 520) A.at(e.x + e.w / 2, A.sfx.snap);
      e.vx = e.dir * (dashing ? 175 : e.speed);
      e.vy = Math.min(e.vy + PHYS.grav * dt, PHYS.maxFall);
      const r = moveAndCollide(e, dt, G.lvl.plats);
      if (r.wall) e.dir = -r.wall;
      if (r.ground && !groundAhead(e, G.lvl.plats)) e.dir *= -1;
      break;
    }
    case 'owl': {
      /* 貓頭鷹：棲息不動 → 玩家到下方時無聲俯衝 → 盤旋回到棲點 */
      const ecx2 = e.x + e.w / 2;
      if (e.state === 'swoop') {
        e.st += dt;
        e.vx = e.dir * e.speed;
        e.vy = clamp((G.player.y + 24) - e.y, -110, 320) * 0.9 + Math.sin(e.st * 7) * 24;
        moveAndCollide(e, dt, G.lvl.plats);
        if (e.st > 1.7 || e.y > G.player.y + 280) e.state = 'return';
      } else if (e.state === 'return') {
        const dx = e.homeX - e.x, dy = e.homeY - e.y;
        e.dir = dx < 0 ? -1 : 1;
        e.vx = e.dir * 165;
        e.vy = dy * 2.2;
        moveAndCollide(e, dt, G.lvl.plats);
        if (Math.abs(dx) < 16 && Math.abs(dy) < 18) { e.state = 'perch'; e.vx = 0; e.vy = 0; }
      } else { /* perch 棲息 */
        e.vy = Math.min(e.vy + PHYS.grav * dt, PHYS.maxFall);
        e.vx = 0;
        moveAndCollide(e, dt, G.lvl.plats);
        const dx = pcx - ecx2;
        if (Math.abs(dx) < 270 && G.player.y > e.y + 26) {
          e.state = 'swoop'; e.st = 0; e.dir = dx < 0 ? -1 : 1;
          A.at(ecx2, A.sfx.glide);
        }
      }
      break;
    }
    case 'chameleon': {
      /* 變色龍：慢步巡邏 → 瞄準（❗）→ 吐舌攻擊 → 休息冷卻 */
      e.vy = Math.min(e.vy + PHYS.grav * dt, PHYS.maxFall);
      if (e.cd > 0) e.cd -= dt;
      const efeet = e.y + e.h, pfeet = G.player.y + G.player.h;
      if (e.state === 'aim') {
        e.st += dt; e.vx = 0;
        /* 進入 aim 時已鎖定方向；前搖不再追蹤，繞背能真正閃掉舌頭 */
        moveAndCollide(e, dt, G.lvl.plats);
        if (e.st >= 0.45) { e.state = 'fire'; e.st = 0; e.didHit = false; A.at(e.x + e.w / 2, A.sfx.tongue); }
      } else if (e.state === 'fire') {
        e.st += dt; e.vx = 0;
        moveAndCollide(e, dt, G.lvl.plats);
        const len = Math.sin(Math.PI * Math.min(e.st / 0.3, 1)) * 320;
        const tipX = e.x + e.w / 2 + e.dir * (len + 16);
        const pcy = G.player.y + G.player.h / 2;
        if (!e.didHit && tipX > G.player.x - 12 && tipX < G.player.x + G.player.w + 12 && Math.abs(pcy - (efeet - 24)) < 42) {
          e.didHit = true;
          damagePlayer(G, e.x + e.w / 2);
        }
        if (e.st >= 0.3) { e.state = 'rest'; e.st = 0; e.cd = 2.4; }
      } else if (e.state === 'rest') {
        e.st += dt; e.vx = 0;
        moveAndCollide(e, dt, G.lvl.plats);
        if (e.st >= 0.7) e.state = 'walk';
      } else { /* walk */
        e.vx = e.dir * e.speed;
        const r = moveAndCollide(e, dt, G.lvl.plats);
        if (r.wall) e.dir = -r.wall;
        if (r.ground && !groundAhead(e, G.lvl.plats)) e.dir *= -1;
        const d = pcx - (e.x + e.w / 2);
        if (e.cd <= 0 && Math.abs(pfeet - efeet) < 55 && Math.abs(d) > 110 && Math.abs(d) < 330) {
          e.state = 'aim'; e.st = 0; e.dir = d < 0 ? -1 : 1;
        }
      }
      break;
    }
    case 'penguin': {
      /* 企鵝：搖擺散步 → 看到玩家原地助跑 → 肚皮滑行 → 累了/暈了停下來喘氣 */
      e.vy = Math.min(e.vy + PHYS.grav * dt, PHYS.maxFall);
      if (e.state === 'slide') {
        e.st -= dt;
        e.vx = e.dir * 235;
        const r = moveAndCollide(e, dt, G.lvl.plats);
        if (r.wall || (r.ground && !groundAhead(e, G.lvl.plats)) || e.st <= 0) { e.state = 'tired'; e.st = 0.9; e.vx = 0; }
      } else if (e.state === 'wind') {
        e.st -= dt;
        e.vx = 0;
        moveAndCollide(e, dt, G.lvl.plats);
        if (e.st <= 0) { e.state = 'slide'; e.st = 0.95; e.dir = pcx < e.x + e.w / 2 ? -1 : 1; }
      } else if (e.state === 'tired' || e.state === 'dizzy') {
        e.st -= dt;
        e.vx = 0;
        moveAndCollide(e, dt, G.lvl.plats);
        if (e.st <= 0) { e.state = 'walk'; e.cd = 1.6; }
      } else { /* walk */
        e.vx = e.dir * e.speed;
        const r = moveAndCollide(e, dt, G.lvl.plats);
        if (r.wall) e.dir = -r.wall;
        if (r.ground && !groundAhead(e, G.lvl.plats)) e.dir *= -1;
        e.cd -= dt;
        if (r.ground && e.cd <= 0 && Math.abs(pcx - (e.x + e.w / 2)) < 280 && Math.abs((p.y + p.h) - (e.y + e.h)) < 70) {
          e.state = 'wind'; e.st = 0.35; e.vx = 0;
        }
      }
      break;
    }
    case 'frog': {
      e.vy = Math.min(e.vy + PHYS.grav * dt, PHYS.maxFall);
      const r = moveAndCollide(e, dt, G.lvl.plats);
      e.ground = r.ground;
      if (r.ground) {
        e.vx = 0; e.hop = lerp(e.hop, 1, dt * 8);
        e.hopT -= dt;
        if (e.hopT <= 0 && dist2(e.x, e.y, p.x, p.y) < 430 * 430) {
          e.dir = pcx < e.x + e.w / 2 ? -1 : 1;
          e.vx = e.dir * 150; e.vy = -400; e.hopT = rand(1.1, 1.8);
          G.burst(e.x + e.w / 2, e.y + e.h, 4, '#d1f5d1', 'dust');
        }
      } else e.hop = lerp(e.hop, 0, dt * 10);
      break;
    }
    case 'bee': {
      const d2 = dist2(e.x + e.w / 2, e.y + e.h / 2, pcx, p.y);
      if (e.mode === 'aim') { /* 蓄勢：方向與俯衝向量在進入 aim 時已鎖定 */
        e.mt -= dt; e.vx = 0; e.vy = 0;
        if (e.mt <= 0) {
          e.mode = 'dive'; e.mt = 0.5; e.sx = e.x; e.sy = e.y;
        }
      } else if (e.mode === 'dive') { /* 俯衝：直線短衝，之後冷卻一陣子 */
        e.mt -= dt;
        e.vx = e.dvx; e.vy = e.dvy;
        e.x += e.vx * dt; e.y += e.vy * dt;
        e.dir = e.vx >= 0 ? 1 : -1;
        if (e.mt <= 0 || dist2(e.x, e.y, e.sx, e.sy) > 340 * 340) { e.mode = ''; e.cd = 2.2; }
      } else {
        if (e.cd > 0) e.cd -= dt;
        if (d2 < 330 * 330) {
          e.vx = lerp(e.vx, Math.sign(pcx - e.x) * 62, dt * 2.2);
          e.vy = lerp(e.vy, Math.sign(p.y - 46 - e.y) * 54, dt * 2.2);
        } else {
          e.vx = Math.cos(e.t * 1.1 + e.ax) * 42;
          e.vy = Math.sin(e.t * 2.0) * 26;
        }
        e.dir = e.vx >= 0 ? 1 : -1;
        e.x = clamp(e.x + e.vx * dt, e.ax - 280, e.ax + 280);
        e.y += e.vy * dt;
        if (!(e.cd > 0) && d2 < 260 * 260 && Math.abs(p.y - e.y) < 170) {
          e.mode = 'aim'; e.mt = 0.45;
          const dx = pcx - (e.x + e.w / 2), dy = (p.y + 30) - (e.y + e.h / 2);
          const len = Math.sqrt(dx * dx + dy * dy) || 1;
          e.dvx = dx / len * 320; e.dvy = dy / len * 320; /* 預告當下承諾的方向，不再逐幀改瞄 */
          e.dir = dx >= 0 ? 1 : -1;
          A.at(e.x + e.w / 2, A.sfx.buzz);
        }
      }
      break;
    }
    case 'bat': {
      if (e.state === 'hang') {
        e.x = e.ax + Math.sin(e.t * 1.6) * 8; e.y = e.ay;
        if (dist2(pcx, p.y, e.x + e.w / 2, e.y) < 250 * 250 && p.y > e.y) {
          e.state = 'swoop'; e.st = 0;
          e.vx = Math.sign(pcx - e.x) * 190; e.vy = 250;
          e.dir = e.vx >= 0 ? 1 : -1;
        }
      } else if (e.state === 'swoop') {
        e.st += dt; e.vy += 340 * dt;
        e.x += e.vx * dt; e.y += e.vy * dt;
        if (e.st > 1.3) e.state = 'return';
      } else {
        e.x = lerp(e.x, e.ax, dt * 2.4); e.y = lerp(e.y, e.ay, dt * 2.4);
        if (dist2(e.x, e.y, e.ax, e.ay) < 200) e.state = 'hang';
      }
      break;
    }
    case 'ghost': {
      const tx = pcx - (e.x + e.w / 2), ty = p.y + p.h / 2 - (e.y + e.h / 2);
      const d = Math.hypot(tx, ty) || 1;
      e.x += (tx / d) * 52 * dt;
      e.y += (ty / d) * 52 * dt + Math.sin(e.t * 3) * 14 * dt;
      e.dir = tx >= 0 ? 1 : -1;
      break;
    }
    case 'cloud': {
      e.x = e.ax + Math.sin(e.t * 0.5) * 130;
      e.y = e.ay + Math.sin(e.t * 0.9) * 12;
      e.dropT -= dt;
      if (e.dropT <= 0 && Math.abs(p.x - e.x) < 240) {
        e.dropT = 2.3;
        G.projs.push({ kind: 'rain', x: e.x + e.w / 2, y: e.y + e.h, vx: 0, vy: 330, w: 10, h: 22, life: 3, t: 0, owner: e });
      }
      break;
    }
    case 'boss': updateBoss(e, dt, G); break;
  }
}
/* ---- 香蕉大王 ---- */
function updateBoss(e, dt, G) {
  const p = G.player, pcx = p.x + p.w / 2, ecx = e.x + e.w / 2;
  const rage = e.hp <= 3; /* 二階段：血量過半後加速 */
  e.invT -= dt; e.st += dt;
  e.hitT = Math.max(0, (e.hitT || 0) - dt); /* 受擊壓扁只影響演出，不延長無敵或改變碰撞 */
  /* 衝鋒與暈眩時身體也要保持衝刺方向，避免玩家繞背後出現「倒著衝」 */
  e.dir = (e.state === 'charge' || e.state === 'stun') && e.chargeDir ? e.chargeDir : (pcx < ecx ? -1 : 1);
  if (e.state === 'wait') {
    e.crouch = lerp(e.crouch, 0, dt * 6);
    if (e.st > (rage ? 0.55 : 0.9)) {
      /* 狂暴階段新增第三招「衝鋒」：跳躍／投椰／衝鋒三選一 */
      e.state = rage ? (chance(0.34) ? 'chargePrep' : (chance(0.55) ? 'jumpPrep' : 'throwPrep'))
                     : (chance(0.55) ? 'jumpPrep' : 'throwPrep');
      e.st = 0;
    }
  } else if (e.state === 'jumpPrep') {
    e.crouch = lerp(e.crouch, 1, dt * 9);
    if (e.st > (rage ? 0.38 : 0.55)) {
      e.state = 'jump'; e.st = 0;
      e.vy = -700; e.vx = clamp((pcx - ecx) * (rage ? 1.15 : 0.9), -460, 460);
      A.at(ecx, A.sfx.bossRoar);
    }
  } else if (e.state === 'jump') {
    e.vy += 2100 * dt; e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.y + e.h >= G.lvl.groundY) {
      e.y = G.lvl.groundY - e.h; e.vy = 0; e.vx = 0;
      e.state = 'land'; e.st = 0;
      G.shake(12, 0.4); G.hitstop = 0.03; A.at(ecx, A.sfx.stomp);
      G.burst(ecx, G.lvl.groundY, 16, '#cbb7e8', 'dust');
      const gy = G.lvl.groundY - 30;
      const wv = rage ? 330 : 270;
      G.projs.push({ kind: 'gwave', x: ecx - 60, y: gy, vx: -wv, vy: 0, w: 28, h: 40, life: 1.7, t: 0 });
      G.projs.push({ kind: 'gwave', x: ecx + 60, y: gy, vx: wv, vy: 0, w: 28, h: 40, life: 1.7, t: 0 });
    }
  } else if (e.state === 'land') {
    e.crouch = lerp(e.crouch, 0.45, dt * 10);
    if (e.st > (rage ? 0.5 : 0.7)) { e.state = 'wait'; e.st = 0; }
  } else if (e.state === 'throwPrep') {
    e.crouch = lerp(e.crouch, 0.5, dt * 9);
    if (e.st > (rage ? 0.35 : 0.5)) {
      e.state = 'wait'; e.st = 0;
      const n = rage ? 3 : 2, base = rage ? 280 : 230;
      for (let i = 0; i < n; i++) {
        G.projs.push({ kind: 'nut', x: ecx + e.dir * 40, y: e.y + 40, vx: e.dir * (base + i * 70), vy: -520 - i * 60, w: 26, h: 26, life: 4, t: 0, rot: 0, owner: e });
      }
      A.sfx.shoot();
    }
  } else if (e.state === 'chargePrep') {
    /* 衝鋒前搖：壓低身體、腳後跟刮地揚塵，方向在衝出瞬間鎖定 */
    e.crouch = lerp(e.crouch, 0.55, dt * 9);
    if (chance(0.55)) G.parts.push({ kind: 'dust', x: ecx - e.dir * e.w * 0.42, y: G.lvl.groundY - 4, vx: -e.dir * rand(30, 90), vy: rand(-40, -8), life: 0.4, maxLife: 0.4, size: rand(5, 10), color: '#cbb7e8', rot: 0, vr: 0 });
    if (e.st > 0.45) {
      e.state = 'charge'; e.st = 0;
      e.chargeDir = e.dir; /* 鎖定方向：前搖結束後不再追蹤玩家（可往反方向走位閃躲） */
      e.vx = e.chargeDir * 560;
      A.at(ecx, A.sfx.bossRoar);
    }
  } else if (e.state === 'charge') {
    e.crouch = lerp(e.crouch, 0.35, dt * 8);
    e.x += e.vx * dt;
    if (chance(0.7)) G.parts.push({ kind: 'dust', x: ecx - e.chargeDir * e.w * 0.4, y: G.lvl.groundY - 4, vx: -e.chargeDir * rand(60, 140), vy: rand(-60, -10), life: 0.45, maxLife: 0.45, size: rand(6, 12), color: '#cbb7e8', rot: 0, vr: 0 });
    const wallL = G.lvl.arenaL + 10, wallR = G.lvl.arenaR - e.w - 10;
    const hitWall = (e.vx < 0 && e.x <= wallL + 1) || (e.vx > 0 && e.x >= wallR - 1);
    if (hitWall || e.st > 1.15) { /* 撞牆（或衝太久）→ 暈眩破綻：給玩家踩頭窗口 */
      e.state = 'stun'; e.st = 0; e.vx = 0;
      const hx = e.x + e.w / 2;
      G.shake(12, 0.35); G.hitstop = 0.04; A.at(ecx, A.sfx.stomp);
      G.burst(hx, G.lvl.groundY - 10, 12, '#cbb7e8', 'dust');
      G.float(hx, e.y - 16, '撞暈了！快踩頭！💫', '#ffd23f');
    }
  } else if (e.state === 'stun') {
    e.crouch = lerp(e.crouch, 0.25, dt * 8);
    if (e.st > 0.95) { e.state = 'wait'; e.st = 0; }
  }
  if (e.state !== 'jump') {
    e.vy = Math.min(e.vy + 2200 * dt, PHYS.maxFall);
    e.y += e.vy * dt;
    if (e.y + e.h > G.lvl.groundY) { e.y = G.lvl.groundY - e.h; e.vy = 0; }
  }
  e.x = clamp(e.x, G.lvl.arenaL + 10, G.lvl.arenaR - e.w - 10);
}
function damageBoss(G, e) {
  if (e.invT > 0 || !e.alive) return false;
  e.hp--; e.invT = 1.0; e.flash = 1; e.hitT = 0.14;
  e.state = 'wait'; e.st = 0.4;
  A.at(e.x + e.w / 2, A.sfx.bossHit); G.shake(10, 0.35); G.hitstop = 0.05;
  G.burst(e.x + e.w / 2, e.y + 30, 14, '#ffd23f', 'pop');
  if (e.hp === 3 && !e.rageShown) { /* 二階段演出：只觸發一次 */
    e.rageShown = true;
    A.at(e.x + e.w / 2, A.sfx.bossRoar); G.shake(14, 0.5); G.flash('#ffb3ba', 0.25);
    A.setTempo(Math.min(1.5, (A._tempoMul || 1) + 0.3)); /* 狂暴：音樂加速 */
    G.float(e.x + e.w / 2, e.y - 12, '魔王生氣了！💢', '#ff8f8f');
    G.burst(e.x + e.w / 2, e.y + 40, 20, '#ff9f43', 'spark');
  }
  if (e.hp > 0) G.float(e.x + e.w / 2, e.y - 6, '哇！', '#ffd23f');
  else { e.alive = false; G.onBossDead(); }
  return true;
}
/* ---- 擊殺敵人 ---- */
function killEnemy(G, e) {
  if (!e.alive) return;
  e.alive = false;
  G.run.kills++;
  if (G.player) G.player.dashCd = 0; /* 擊殺立即回復衝刺，鼓勵積極進攻 */
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  /* 死亡演出與邏輯分離：碰撞/獎勵立即結算，殘姿保留 0.24 秒壓扁彈出 */
  e.deadT = e.deadMax = 0.24;
  e.deadDir = G.player && cx < G.player.x + G.player.w / 2 ? -1 : 1;
  e.deadVy = -170;
  G.burst(cx, cy, 12, ENEMY_COLOR[e.type] || '#fff', 'pop');
  G.run.bananas += 2;
  G.float(cx, e.y - 8, '+2', '#ffd23f');
  if (e.golden) { /* 金色稀有敵人：額外 +5 香蕉 */
    G.run.bananas += 5;
    G.float(cx, e.y - 30, '金色敵人！+5🍌', '#ffd23f');
    G.burst(cx, cy, 10, '#ffd23f', 'spark');
  }
  A.at(cx, A.sfx.stomp, 1 + (G.airStomps || 0) * 0.14); /* 連擊越高、踩踏音越高，聲像跟隨敵人 */
  if (chance(0.22)) G.items.push(makeItem('heart', cx, cy - 6));
}
/* 殘姿更新只在 play 進行；暫停、選卡與死亡畫面不會偷跑 */
function updateEnemyCorpse(e, dt) {
  if (e.alive || !(e.deadT > 0)) return false;
  e.deadT = Math.max(0, e.deadT - dt);
  e.deadVy = (e.deadVy == null ? -170 : e.deadVy) + 900 * dt;
  e.x += (e.deadDir || 1) * 80 * dt;
  e.y += e.deadVy * dt;
  return e.deadT > 0;
}
/* 敵人出場縮放：0→1 在 0.25 秒內放大（老敵人 age 未計時視為全尺寸） */
function spawnScale(e) {
  if (e.age == null) return 1;
  return Math.min(1, Math.max(0, e.age / 0.25));
}
/* ---- 道具 ---- */
function makeItem(type, x, y) {
  return { type, x, y, t: rand(0, 9), taken: false, w: 34, h: 34 };
}
/* ---- 投射物（回傳 false 代表要移除） ---- */
function updateProj(pr, dt, G) {
  pr.t += dt; pr.life -= dt;
  const p = G.player;
  if (pr.kind === 'fire') {
    pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.vy += 420 * dt;
    if (chance(0.5)) G.parts.push({ kind: 'spark', x: pr.x + 10, y: pr.y + 10, vx: rand(-30, 30), vy: rand(-30, 30), life: 0.25, maxLife: 0.25, size: 6, color: chance(0.5) ? '#ff9f43' : '#ffd32a', rot: 0, vr: 0 });
    for (const e of G.enemies) {
      if (!e.alive || !overlap(pr, e)) continue;
      if (e.type === 'boss') damageBoss(G, e); else killEnemy(G, e);
      pr.life = 0; G.burst(pr.x, pr.y, 8, '#ff9f43', 'pop');
      break;
    }
    if (pr.life > 0) for (const it of G.items) { /* 火球引爆木桶、戳破汽球 */
      if (it.type === 'barrel' && !it.taken && !it.boom && Math.abs(it.x - (pr.x + 10)) < 36 && Math.abs(it.y - (pr.y + 10)) < 42) {
        G.explodeBarrel(it); pr.life = 0; break;
      }
      if (it.type === 'balloon' && !it.taken && Math.abs(it.x - (pr.x + 10)) < 36 && Math.abs(it.y - (pr.y + 10)) < 42) {
        it.taken = true;
        const v = G.run.upg.includes('lucky') ? 6 : 3;
        G.run.bananas += v;
        A.sfx.pop();
        G.float(it.x, it.y - 18, '啪！+' + v, '#ff6b9d');
        G.burst(it.x, it.y, 10, '#ff6b9d', 'pop');
        pr.life = 0; break;
      }
    }
    for (const pl of G.lvl.plats) {
      if (pr.x > pl.x && pr.x < pl.x + pl.w && pr.y > pl.y && pr.y < pl.y + pl.h) {
        pr.life = 0;
        if (pl.qb && pl.qb.content === 'brick') { breakBlock(G, pl.qb); G.burst(pr.x, pr.y, 6, '#c96f4a', 'dust'); }
        else G.burst(pr.x, pr.y, 6, '#ffd32a', 'spark');
        break;
      }
    }
  } else if (pr.kind === 'nut') {
    pr.vy += 1500 * dt; pr.x += pr.vx * dt; pr.y += pr.vy * dt;
    pr.rot += dt * 9;
    for (const pl of G.lvl.plats) {
      if (pr.vy > 0 && pr.x + pr.w > pl.x && pr.x < pl.x + pl.w && pr.y + pr.h > pl.y && pr.y < pl.y + pl.h) {
        pr.life = 0; G.burst(pr.x + 13, pr.y + 13, 8, '#a3714f', 'pop'); break;
      }
    }
    if (pr.life > 0 && overlap(pr, p) && damagePlayer(G, pr.x)) pr.life = 0;
    else if (pr.life > 0 && overlap(pr, p) && (p.dashT > 0 || p.starT > 0)) { /* 衝刺或星星無敵撞碎敵方投射物 */
      pr.life = 0; G.burst(pr.x + 13, pr.y + 13, 8, '#ffffff', 'pop'); A.sfx.pop();
    }
    if (pr.life > 0) for (const e of G.enemies) { /* 誤傷：橡實也會打中其他敵人（不含發射者與魔王） */
      if (e.alive && e.type !== 'boss' && e !== pr.owner && overlap(pr, e)) { killEnemy(G, e); pr.life = 0; G.float(pr.x + 13, pr.y - 6, '誤傷！', '#ff9f43'); break; }
    }
  } else if (pr.kind === 'rain') {
    const prevY = pr.y;
    pr.y += pr.vy * dt;
    for (const pl of G.lvl.plats) {
      /* 掃掠前一點到目前點，低幀率時也不會穿過薄平台。 */
      if (pr.x > pl.x && pr.x < pl.x + pl.w && pr.y >= pl.y && prevY <= pl.y + 12) {
        pr.y = pl.y; pr.life = 0;
        G.parts.push({ kind: 'spark', x: pr.x, y: pr.y, vx: rand(-40, 40), vy: -60, life: 0.25, maxLife: 0.25, size: 5, color: '#74b9ff', rot: 0, vr: 0 });
        break;
      }
    }
    if (pr.life > 0 && overlap(pr, p) && damagePlayer(G, pr.x)) pr.life = 0;
    else if (pr.life > 0 && overlap(pr, p) && (p.dashT > 0 || p.starT > 0)) { /* 衝刺或星星無敵撞碎敵方投射物 */
      pr.life = 0; G.burst(pr.x + 13, pr.y + 13, 8, '#ffffff', 'pop'); A.sfx.pop();
    }
    if (pr.life > 0) for (const e of G.enemies) { /* 誤傷：雨滴也會打中下方敵人 */
      if (e.alive && e.type !== 'boss' && e !== pr.owner && overlap(pr, e)) { killEnemy(G, e); pr.life = 0; G.float(pr.x + 7, pr.y - 6, '誤傷！', '#ff9f43'); break; }
    }
  } else if (pr.kind === 'gwave') {
    pr.x += pr.vx * dt;
    if (chance(0.6)) G.parts.push({ kind: 'spark', x: pr.x + 14, y: pr.y + rand(0, 30), vx: 0, vy: rand(-80, -30), life: 0.3, maxLife: 0.3, size: 7, color: '#cbb7e8', rot: 0, vr: 0 });
    if (pr.life > 0) for (const e of G.enemies) { /* 誤傷：魔王波也會打中自己的小弟 */
      if (e.alive && e.type !== 'boss' && overlap(pr, e)) { killEnemy(G, e); pr.life = 0; G.float(pr.x + 14, pr.y - 6, '誤傷！', '#ff9f43'); break; }
    }
    if (pr.life > 0 && overlap(pr, p) && (p.dashT > 0 || p.starT > 0)) { pr.life = 0; G.burst(pr.x + 14, pr.y + 20, 10, '#cbb7e8', 'pop'); A.sfx.pop(); } /* 衝刺或星星無敵也能撞碎魔王波 */
    else if (!pr.hit && overlap(pr, p)) { pr.hit = true; damagePlayer(G, pr.x); }
  }
  return pr.life > 0;
}
