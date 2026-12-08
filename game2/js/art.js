'use strict';
/* ============================================================
   星星猴子大冒險 — 自製 Canvas 2D 美術模組（art.js）
   零外部圖片、零字型載入；所有圖形皆以程式繪製。
   風格：可愛 kawaii、圓角、粗深色描邊 rgba(45,32,60,.85)、
         高飽和、大眼睛、定期眨眼、輕微待機擺動。
   座標系：Y 向下、x 向右。
   ============================================================ */

/* ---- 螢火蟲光暈快取：預渲染成可重定位 sprite（Gradient 不能跨座標重用） ---- */
const FIREFLY_SPRITE_CACHE = new Map();
function getFireflySprite(color) {
  if (FIREFLY_SPRITE_CACHE.has(color)) return FIREFLY_SPRITE_CACHE.get(color);
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, color);
  grad.addColorStop(1, /^#[0-9a-f]{6}$/i.test(color) ? color + '00' : 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  FIREFLY_SPRITE_CACHE.set(color, cv);
  return cv;
}

/* 圓角矩形：只建立 path，不 fill / stroke */
function rr(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* 各關卡主題配色 */
const THEMES = {
  jungle: {
    skyTop: '#6ecbff', skyBot: '#c9f2d8', sun: '#ffe066',
    hillFar: '#79cf7f', hillNear: '#46b95f',
    tree: '#2fa057', treeDark: '#1f7f45',
    plat: '#c98a54', platTop: '#7ed957', platEdge: '#6b3f1f',
    ground: '#a96f3d', groundTop: '#66c95a',
    cloud: '#ffffff', accent: '#ff7fa5', text: '#2d203c',
    crystal: '#7ee8fa', crystal2: '#b18cff'
  },
  cave: {
    skyTop: '#131a30', skyBot: '#232c50', sun: '#44518a',
    hillFar: '#1c2547', hillNear: '#2b3768',
    tree: '#31407a', treeDark: '#232e5c',
    plat: '#4d5a8c', platTop: '#6b7ab2', platEdge: '#0e1430',
    ground: '#3c4878', groundTop: '#5a68a5',
    cloud: '#3a4676', accent: '#7ee8fa', text: '#e9edff',
    crystal: '#7ee8fa', crystal2: '#b18cff'
  },
  sky: {
    skyTop: '#8ec9ff', skyBot: '#ffe0b8', sun: '#ffcf5c',
    hillFar: '#ffc4d6', hillNear: '#ff9ec4',
    tree: '#f7a8c8', treeDark: '#e88bb2',
    plat: '#ffffff', platTop: '#ffeef6', platEdge: '#c2729f',
    ground: '#fff6fa', groundTop: '#ffffff',
    cloud: '#ffffff', accent: '#ff8fb8', text: '#6b4a8a',
    crystal: '#ffd6ea', crystal2: '#cbb8ff'
  },
  night: {
    skyTop: '#1b2450', skyBot: '#4a3f78', sun: '#f4f1de',
    hillFar: '#55528f', hillNear: '#6f6aa8',
    tree: '#7d79b8', treeDark: '#5d5896',
    plat: '#cfd3ff', platTop: '#eef0ff', platEdge: '#5a5496',
    ground: '#b9bde8', groundTop: '#e6e8ff',
    cloud: '#c9cdf5', accent: '#ffd98e', text: '#ffeef8',
    crystal: '#aee9ff', crystal2: '#ffd98e'
  },
  beach: {
    skyTop: '#5ec8f2', skyBot: '#d9f7e9', sun: '#ffe066',
    hillFar: '#2fa8bc', hillNear: '#f2d492',
    tree: '#2fae6e', treeDark: '#1f8266',
    plat: '#e8c877', platTop: '#fff3c4', platEdge: '#a97d3f',
    ground: '#eed88f', groundTop: '#fff6cf',
    cloud: '#ffffff', accent: '#ff8fb8', text: '#2d4a3c',
    crystal: '#ffd6ea', crystal2: '#8be8d8'
  },
  boss: {
    skyTop: '#251436', skyBot: '#3d2158', sun: '#ff5e7a',
    hillFar: '#2e1a48', hillNear: '#40245f',
    tree: '#4a2c70', treeDark: '#37205a',
    plat: '#5c3f82', platTop: '#7e59ab', platEdge: '#150a26',
    ground: '#4c3470', groundTop: '#6d4c96',
    cloud: '#4c3770', accent: '#ff5e7a', text: '#ffeaf2',
    crystal: '#ff5e7a', crystal2: '#ffb347'
  }
};

/* ----------------------------------------
   背景：離屏 canvas 圖層（水平平鋪 + 視差）
   ---------------------------------------- */
function buildBackground(biome) {
  const kind = THEMES[biome] ? biome : 'jungle';
  const th = THEMES[kind];
  const TAU = Math.PI * 2;
  const layers = [];

  const mk = (w, h) => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    cv._period = w; /* 水平平鋪週期 */
    return cv;
  };
  const h32 = (n) => { n = (n * 9301 + 49297) % 233280; return n / 233280; };

  /* 一朵蓬蓬雲（分顆填色，避免半透明接縫） */
  const puff = (g, x, y, s, col) => {
    g.fillStyle = col;
    g.beginPath(); g.arc(x, y, 20 * s, 0, TAU); g.fill();
    g.beginPath(); g.arc(x + 19 * s, y - 13 * s, 16 * s, 0, TAU); g.fill();
    g.beginPath(); g.arc(x + 40 * s, y - 4 * s, 19 * s, 0, TAU); g.fill();
    g.beginPath(); g.arc(x + 20 * s, y + 9 * s, 17 * s, 0, TAU); g.fill();
  };

  /* 無接縫山丘帶（sine 週期 = 整數圈） */
  const hillBand = (g, w, h, base, amp, col, k1, k2) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) {
      const u = (x / w) * TAU;
      g.lineTo(x, base + Math.sin(u * k1) * amp + Math.sin(u * k2 + 1.7) * amp * 0.45);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fill();
  };

  /* 圓頭樹 */
  const tree = (g, x, gy, s, trunk) => {
    g.fillStyle = trunk;
    g.beginPath();
    rr(g, x - 5 * s, gy - 50 * s, 10 * s, 50 * s, 4 * s);
    g.fill();
    g.fillStyle = th.tree;
    g.beginPath(); g.arc(x, gy - 60 * s, 22 * s, 0, TAU); g.fill();
    g.beginPath(); g.arc(x - 17 * s, gy - 46 * s, 16 * s, 0, TAU); g.fill();
    g.beginPath(); g.arc(x + 17 * s, gy - 46 * s, 16 * s, 0, TAU); g.fill();
    g.fillStyle = th.treeDark;
    g.beginPath(); g.arc(x + 10 * s, gy - 58 * s, 9 * s, 0, TAU); g.fill();
  };

  /* 尖水晶（純填色） */
  const crystalShape = (g, x, y, w, h, col) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(x, y - h);
    g.lineTo(x + w * 0.5, y - h * 0.3);
    g.lineTo(x + w * 0.32, y);
    g.lineTo(x - w * 0.32, y);
    g.lineTo(x - w * 0.5, y - h * 0.3);
    g.closePath();
    g.fill();
  };

  if (kind === 'jungle') {
    /* 遠雲 fx .15 */
    {
      const c = mk(480, 200), g = c.getContext('2d');
      for (let i = 0; i < 4; i++) {
        const x = h32(i * 3 + 1) * 480, y = 24 + h32(i * 3 + 2) * 92, s = 0.6 + h32(i * 3 + 3) * 0.6;
        puff(g, x - 480, y, s, '#ffffff');
        puff(g, x, y, s, '#ffffff');
        puff(g, x + 480, y, s, '#ffffff');
      }
      layers.push({ cv: c, fx: 0.15 });
    }
    /* 遠山丘 fx .3 */
    {
      const c = mk(560, 260), g = c.getContext('2d');
      hillBand(g, 560, 260, 186, 34, th.hillFar, 2, 5);
      hillBand(g, 560, 260, 224, 26, th.hillNear, 3, 7);
      layers.push({ cv: c, fx: 0.3 });
    }
    /* 樹林帶 fx .55 */
    {
      const c = mk(640, 300), g = c.getContext('2d');
      hillBand(g, 640, 300, 254, 16, th.treeDark, 2, 3);
      for (let i = 0; i < 5; i++) {
        const x = 30 + h32(i * 5 + 2) * 580, s = 0.75 + h32(i * 5 + 3) * 0.5;
        tree(g, x - 640, 300, s, '#8a5a33');
        tree(g, x, 300, s, '#8a5a33');
        tree(g, x + 640, 300, s, '#8a5a33');
      }
      layers.push({ cv: c, fx: 0.55 });
    }
    /* 近草叢 fx .85 */
    {
      const c = mk(420, 150), g = c.getContext('2d');
      g.fillStyle = th.groundTop;
      g.beginPath();
      g.moveTo(0, 150);
      for (let x = 0; x <= 420; x += 4) {
        const u = (x / 420) * TAU;
        g.lineTo(x, 98 + Math.sin(u * 3) * 9 + Math.sin(u * 8 + 2) * 5);
      }
      g.lineTo(420, 150);
      g.closePath();
      g.fill();
      for (let i = 0; i < 6; i++) {
        const x = 10 + h32(i * 7 + 5) * 400, s = 0.6 + h32(i * 7 + 6) * 0.7;
        for (const off of [-420, 0, 420]) {
          g.fillStyle = th.tree;
          g.beginPath(); g.arc(x + off, 122, 15 * s, 0, TAU); g.fill();
          g.beginPath(); g.arc(x + off - 13 * s, 128, 11 * s, 0, TAU); g.fill();
          g.beginPath(); g.arc(x + off + 13 * s, 128, 11 * s, 0, TAU); g.fill();
        }
      }
      layers.push({ cv: c, fx: 0.85 });
    }
  } else if (kind === 'cave') {
    /* 遠處微光水晶 fx .15 */
    {
      const c = mk(520, 240), g = c.getContext('2d');
      hillBand(g, 520, 240, 168, 30, th.hillFar, 2, 5);
      for (let i = 0; i < 6; i++) {
        const x = h32(i * 4 + 1) * 520, y = 150 + h32(i * 4 + 2) * 58, s = 0.5 + h32(i * 4 + 3) * 0.6;
        for (const off of [-520, 0, 520]) {
          g.globalAlpha = 0.45;
          crystalShape(g, x + off, y, 12 * s, 34 * s, i % 2 ? th.crystal : th.crystal2);
          g.globalAlpha = 1;
        }
      }
      layers.push({ cv: c, fx: 0.15 });
    }
    /* 鐘乳石與石筍 fx .3 */
    {
      const c = mk(560, 280), g = c.getContext('2d');
      g.fillStyle = th.hillNear;
      for (let i = 0; i < 8; i++) {
        const x = 20 + i * 70 + h32(i * 3 + 1) * 18, w2 = 26 + h32(i * 3 + 2) * 16, hh = 60 + h32(i * 3 + 3) * 90;
        for (const off of [-560, 0, 560]) {
          g.beginPath();
          g.moveTo(x + off - w2 / 2, 0);
          g.lineTo(x + off + w2 / 2, 0);
          g.lineTo(x + off, hh);
          g.closePath();
          g.fill();
        }
      }
      for (let i = 0; i < 6; i++) {
        const x = 40 + i * 95 + h32(i * 5 + 4) * 26, w2 = 30 + h32(i * 5 + 5) * 18, hh = 50 + h32(i * 5 + 6) * 78;
        for (const off of [-560, 0, 560]) {
          g.beginPath();
          g.moveTo(x + off - w2 / 2, 280);
          g.lineTo(x + off + w2 / 2, 280);
          g.lineTo(x + off, 280 - hh);
          g.closePath();
          g.fill();
        }
      }
      layers.push({ cv: c, fx: 0.3 });
    }
    /* 水晶叢 fx .55 */
    {
      const c = mk(480, 280), g = c.getContext('2d');
      hillBand(g, 480, 280, 242, 13, th.treeDark, 2, 3);
      for (let i = 0; i < 4; i++) {
        const x = 40 + h32(i * 6 + 1) * 400, s = 0.8 + h32(i * 6 + 2) * 0.7;
        const c1 = i % 2 ? th.crystal : th.crystal2, c2 = i % 2 ? th.crystal2 : th.crystal;
        for (const off of [-480, 0, 480]) {
          crystalShape(g, x + off, 278, 20 * s, 74 * s, c1);
          crystalShape(g, x + off + 17 * s, 278, 13 * s, 44 * s, c2);
          crystalShape(g, x + off - 15 * s, 278, 11 * s, 34 * s, c2);
        }
      }
      layers.push({ cv: c, fx: 0.55 });
    }
    /* 近處岩石 fx .85 */
    {
      const c = mk(420, 160), g = c.getContext('2d');
      g.fillStyle = th.groundTop;
      g.fillRect(0, 142, 420, 18);
      for (let i = 0; i < 5; i++) {
        const x = 20 + h32(i * 8 + 1) * 380, r2 = 24 + h32(i * 8 + 2) * 20;
        for (const off of [-420, 0, 420]) {
          g.fillStyle = th.ground;
          g.beginPath(); g.arc(x + off, 150, r2, 0, TAU); g.fill();
        }
      }
      layers.push({ cv: c, fx: 0.85 });
    }
  } else if (kind === 'sky' || kind === 'night') {
    /* 遠景淡雲 fx .15（夜空雲端共用同一套雲層，由主題色決定晝夜） */
    {
      const c = mk(520, 240), g = c.getContext('2d');
      for (let i = 0; i < 5; i++) {
        const x = h32(i * 3 + 1) * 520, y = 36 + h32(i * 3 + 2) * 116, s = 0.7 + h32(i * 3 + 3) * 0.7;
        const col = i % 2 ? '#ffe4ee' : '#ffffff';
        for (const off of [-520, 0, 520]) puff(g, x + off, y, s, col);
      }
      layers.push({ cv: c, fx: 0.15 });
    }
    /* 中景粉雲 fx .3 */
    {
      const c = mk(560, 260), g = c.getContext('2d');
      for (let i = 0; i < 4; i++) {
        const x = h32(i * 4 + 2) * 560, y = 88 + h32(i * 4 + 3) * 108, s = 0.9 + h32(i * 4 + 4) * 0.6;
        for (const off of [-560, 0, 560]) puff(g, x + off, y, s, '#fff2f7');
      }
      layers.push({ cv: c, fx: 0.3 });
    }
    /* 近景大雲 fx .55 */
    {
      const c = mk(600, 280), g = c.getContext('2d');
      for (let i = 0; i < 3; i++) {
        const x = 60 + h32(i * 5 + 1) * 480, y = 140 + h32(i * 5 + 2) * 84, s = 1.3 + h32(i * 5 + 3) * 0.6;
        for (const off of [-600, 0, 600]) puff(g, x + off, y, s, '#ffffff');
      }
      layers.push({ cv: c, fx: 0.55 });
    }
    /* 最近雲海（粉底白雲） fx .85 */
    {
      const c = mk(440, 160), g = c.getContext('2d');
      for (let i = 0; i < 4; i++) {
        const x = 30 + h32(i * 6 + 1) * 380, r2 = 34 + h32(i * 6 + 2) * 24;
        for (const off of [-440, 0, 440]) {
          g.fillStyle = '#ffc9dd';
          g.beginPath(); g.arc(x + off, 150, r2, 0, TAU); g.fill();
          g.fillStyle = '#ffffff';
          g.beginPath(); g.arc(x + off, 146, r2 * 0.88, 0, TAU); g.fill();
        }
      }
      layers.push({ cv: c, fx: 0.85 });
    }
  } else if (kind === 'beach') {
    /* 遠海與日光波光 fx .15 */
    {
      const c = mk(520, 240), g = c.getContext('2d');
      hillBand(g, 520, 240, 150, 10, th.hillFar, 2, 4);
      g.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 14; i++) {
        const x = h32(i * 5 + 1) * 520, y = 158 + h32(i * 5 + 2) * 66;
        const w2 = 8 + h32(i * 5 + 3) * 16;
        for (const off of [-520, 0, 520]) g.fillRect(x + off, y, w2, 3);
      }
      layers.push({ cv: c, fx: 0.15 });
    }
    /* 沙丘與椰子樹 fx .3 */
    {
      const c = mk(560, 260), g = c.getContext('2d');
      hillBand(g, 560, 260, 185, 18, th.hillNear, 2, 5);
      const palm = (x, gy, s) => {
        for (const off of [-560, 0, 560]) {
          g.strokeStyle = '#a97d3f'; g.lineWidth = 7 * s; g.lineCap = 'round';
          g.beginPath(); g.moveTo(x + off, gy);
          g.quadraticCurveTo(x + off + 10 * s, gy - 46 * s, x + off + 26 * s, gy - 82 * s);
          g.stroke();
          g.strokeStyle = '#1f9e5f'; g.lineWidth = 5 * s;
          for (let k = 0; k < 5; k++) {
            const a = -0.35 - k * 0.55, tx = x + off + 26 * s, ty = gy - 84 * s;
            g.beginPath(); g.moveTo(tx, ty);
            g.quadraticCurveTo(tx + Math.cos(a) * 26 * s, ty + Math.sin(a) * 22 * s - 8 * s,
              tx + Math.cos(a) * 44 * s, ty + Math.sin(a) * 34 * s + 12 * s);
            g.stroke();
          }
          g.fillStyle = '#8a5a2b';
          g.beginPath(); g.arc(x + off + 22 * s, gy - 78 * s, 5 * s, 0, TAU); g.fill();
          g.beginPath(); g.arc(x + off + 32 * s, gy - 76 * s, 5 * s, 0, TAU); g.fill();
        }
      };
      palm(90, 262, 1.05); palm(330, 262, 0.85); palm(500, 262, 1.15);
      layers.push({ cv: c, fx: 0.3 });
    }
    /* 近處沙灘與貝殼 fx .55 */
    {
      const c = mk(640, 280), g = c.getContext('2d');
      hillBand(g, 640, 280, 235, 12, '#ffe9b0', 2, 6);
      for (let i = 0; i < 8; i++) {
        const x = h32(i * 7 + 2) * 640, y = 246 + h32(i * 7 + 3) * 26;
        for (const off of [-640, 0, 640]) {
          if (i % 2) { /* 貝殼 */
            g.fillStyle = '#ffb7cd';
            g.beginPath(); g.arc(x + off, y, 8, Math.PI, 0); g.fill();
            g.strokeStyle = 'rgba(45,32,60,0.5)'; g.lineWidth = 1.5;
            g.beginPath(); g.moveTo(x + off, y); g.lineTo(x + off, y - 7); g.stroke();
          } else { /* 海星 */
            g.fillStyle = '#ff9f43';
            g.beginPath();
            for (let k = 0; k < 10; k++) {
              const a = -Math.PI / 2 + k * Math.PI / 5, rad = k % 2 ? 4 : 10;
              const px = x + off + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
              if (k) g.lineTo(px, py); else g.moveTo(px, py);
            }
            g.closePath(); g.fill();
          }
        }
      }
      layers.push({ cv: c, fx: 0.55 });
    }
    /* 前景浪花 fx .85 */
    {
      const c = mk(420, 160), g = c.getContext('2d');
      g.fillStyle = 'rgba(46,184,200,0.9)';
      g.fillRect(0, 122, 420, 38);
      for (let i = 0; i < 6; i++) {
        const x = 16 + i * 70 + h32(i * 4 + 1) * 20;
        for (const off of [-420, 0, 420]) {
          g.fillStyle = '#ffffff';
          g.beginPath(); g.arc(x + off, 122, 13, 0, TAU); g.fill();
          g.beginPath(); g.arc(x + off + 18, 126, 9, 0, TAU); g.fill();
        }
      }
      layers.push({ cv: c, fx: 0.85 });
    }
  } else {
    /* boss：遠處尖塔 fx .15 */
    {
      const c = mk(560, 260), g = c.getContext('2d');
      for (let i = 0; i < 4; i++) {
        const x = 40 + h32(i * 4 + 1) * 480, w2 = 34 + h32(i * 4 + 2) * 24, hh = 90 + h32(i * 4 + 3) * 88;
        for (const off of [-560, 0, 560]) {
          g.fillStyle = th.hillFar;
          g.fillRect(x + off - w2 / 2, 260 - hh, w2, hh);
          g.beginPath();
          g.moveTo(x + off - w2 / 2 - 7, 260 - hh);
          g.lineTo(x + off + w2 / 2 + 7, 260 - hh);
          g.lineTo(x + off, 260 - hh - w2 * 0.95);
          g.closePath();
          g.fill();
        }
      }
      layers.push({ cv: c, fx: 0.15 });
    }
    /* 山影 fx .3 */
    {
      const c = mk(600, 270), g = c.getContext('2d');
      hillBand(g, 600, 270, 198, 42, th.hillNear, 2, 4);
      layers.push({ cv: c, fx: 0.3 });
    }
    /* 城牆垛口與亮窗 fx .55 */
    {
      const c = mk(480, 280), g = c.getContext('2d');
      for (const off of [-480, 0, 480]) {
        g.fillStyle = th.treeDark;
        g.fillRect(off, 148, 480, 132);
        for (let i = 0; i < 8; i++) g.fillRect(off + i * 60 + 10, 126, 34, 24);
      }
      g.fillStyle = 'rgba(255,94,122,0.6)';
      for (let i = 0; i < 4; i++) {
        const x = i * 120 + 54;
        for (const off of [-480, 0, 480]) {
          g.beginPath();
          g.arc(x + off, 196, 9, Math.PI, 0);
          g.rect(x + off - 9, 196, 18, 24);
          g.fill();
        }
      }
      layers.push({ cv: c, fx: 0.55 });
    }
    /* 近處石柱 fx .85 */
    {
      const c = mk(420, 170), g = c.getContext('2d');
      for (let i = 0; i < 3; i++) {
        const x = 60 + i * 150 + h32(i * 3 + 1) * 26;
        for (const off of [-420, 0, 420]) {
          g.fillStyle = th.tree;
          rr(g, x + off - 15, 16, 30, 154, 10);
          g.fill();
          g.fillStyle = th.treeDark;
          rr(g, x + off - 21, 152, 42, 18, 8);
          g.fill();
        }
      }
      layers.push({ cv: c, fx: 0.85 });
    }
  }

  /* 前景剪影層（fx≈1.26，畫在實體之後製造景深） */
  let fgOut = null;
  {
    const c = mk(900, 620), g = c.getContext('2d');
    const dark = {
      jungle: 'rgba(22,58,34,0.9)', cave: 'rgba(10,12,26,0.92)',
      sky: 'rgba(255,255,255,0.85)', night: 'rgba(30,28,72,0.85)', beach: 'rgba(255,255,255,0.85)', boss: 'rgba(16,8,24,0.92)'
    }[kind];
    if (kind === 'jungle') {
      for (let i = 0; i < 7; i++) {
        const lx = 60 + i * 130 + h32(i * 31 + 3) * 50;
        const ly = 470 + h32(i * 17 + 5) * 90;
        const ls = 0.8 + h32(i * 13 + 7) * 0.7;
        for (const off of [-900, 0, 900]) {
          g.fillStyle = dark;
          g.beginPath();
          g.ellipse(lx + off, ly, 64 * ls, 20 * ls, -0.5 + h32(i) * 0.9, 0, TAU);
          g.fill();
          g.beginPath();
          g.ellipse(lx + off + 30 * ls, ly - 26 * ls, 52 * ls, 16 * ls, -0.9 + h32(i) * 0.9, 0, TAU);
          g.fill();
        }
      }
    } else if (kind === 'cave') {
      for (let i = 0; i < 9; i++) {
        const sx2 = 40 + i * 100 + h32(i * 7 + 2) * 40;
        const sh = 60 + h32(i * 11 + 4) * 130;
        for (const off of [-900, 0, 900]) {
          g.fillStyle = dark;
          g.beginPath();
          g.moveTo(sx2 + off - 26, -10);
          g.lineTo(sx2 + off + 26, -10);
          g.lineTo(sx2 + off, sh);
          g.closePath();
          g.fill();
        }
      }
    } else if (kind === 'sky' || kind === 'night') {
      for (let i = 0; i < 5; i++) {
        const cx2 = 80 + i * 190 + h32(i * 5 + 1) * 60;
        const cy2 = 500 + h32(i * 3 + 2) * 60;
        for (const off of [-900, 0, 900]) {
          g.fillStyle = dark;
          for (const [dx, dy, r2] of [[0, 0, 60], [45, -14, 44], [-42, -10, 40], [14, -30, 36]]) {
            g.beginPath(); g.arc(cx2 + off + dx, cy2 + dy, r2, 0, TAU); g.fill();
          }
        }
      }
    } else if (kind === 'beach') {
      /* 前景浪花堆（畫面下緣） */
      for (let i = 0; i < 7; i++) {
        const cx2 = 40 + i * 140 + h32(i * 7 + 1) * 50;
        for (const off of [-900, 0, 900]) {
          g.fillStyle = dark;
          g.beginPath(); g.arc(cx2 + off, 608, 52, 0, TAU); g.fill();
          g.beginPath(); g.arc(cx2 + off + 46, 614, 36, 0, TAU); g.fill();
        }
      }
    } else {
      for (let i = 0; i < 6; i++) {
        const px2 = 60 + i * 150 + h32(i * 9 + 6) * 40;
        for (const off of [-900, 0, 900]) {
          g.fillStyle = dark;
          rr(g, px2 + off, 120, 44, 500, 12); g.fill();
          rr(g, px2 + off - 12, 96, 68, 26, 10); g.fill();
        }
      }
    }
    c._period = 900;
    fgOut = c;
  }
  /* 圖層垂直錨點（by＝畫面底部 y）：讓每層的「地面線」落在正確的水平位置，
     而非全部貼齊畫面上方；drawWorld 另以最下行延伸填滿下緣避免接縫。 */
  const BY = {
    jungle: { 0.3: 446, 0.55: 486, 0.85: 540 },
    cave: { 0.15: 452, 0.55: 493, 0.85: 520 },
    sky: { 0.15: 300, 0.3: 380, 0.55: 470, 0.85: 540 },
    night: { 0.15: 300, 0.3: 380, 0.55: 470, 0.85: 540 },
    beach: { 0.15: 450, 0.3: 480, 0.55: 500, 0.85: 540 },
    boss: { 0.15: 470, 0.3: 487, 0.55: 512 }
  };
  for (const L of layers) {
    const m = BY[kind];
    if (m && m[L.fx] !== undefined) L.by = m[L.fx];
  }
  const ambientMap = { jungle: 'leaves', cave: 'fireflies', sky: 'wind', night: 'fireflies', beach: 'leaves', boss: 'embers' };
  return { layers: layers, fg: fgOut, ambient: ambientMap[kind] };
}

/* ----------------------------------------
   平台：圓角土塊 / 洞窟磚 / 蓬鬆雲朵
   ---------------------------------------- */
function drawPlatform(ctx, p, th, t) {
  const OUT = 'rgba(45,32,60,0.85)';
  const TAU = Math.PI * 2;
  const tArg = t || 0;
  const sd = p.seed || 0;
  const h32 = (n) => { n = (n * 9301 + 49297) % 233280; return n / 233280; };
  const x = p.x, y = p.y, w = p.w, h = p.h;
  const rad = p.ground ? 8 : Math.max(4, Math.min(14, h * 0.35, w * 0.2));

  /* 移動平台的虛線軌道（水平/升降梯） */
  if (p.mv && p.baseX != null) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 9]);
    ctx.beginPath();
    ctx.moveTo(p.baseX - p.mv.amp + 6, y + h / 2);
    ctx.lineTo(p.baseX + p.mv.amp + w - 6, y + h / 2);
    ctx.stroke();
    ctx.restore();
  }
  if (p.mv && p.mv.axis === 'y' && p.baseY != null) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 9]);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, p.baseY - p.mv.amp + h / 2);
    ctx.lineTo(x + w / 2, p.baseY + p.mv.amp + h / 2);
    ctx.stroke();
    ctx.restore();
    /* 上下箭頭提示 */
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↕', x + w / 2, p.baseY - p.mv.amp - 6);
    ctx.restore();
  }

  /* 彈跳蘑菇 */
  if (p.pad) {
    ctx.fillStyle = th.plat;
    rr(ctx, x, y, w, h, 7); ctx.fill();
    ctx.strokeStyle = th.platEdge; ctx.lineWidth = 3;
    rr(ctx, x, y, w, h, 7); ctx.stroke();
    const sq = clamp((p.padT || 0) / 0.25, 0, 1);
    const cx = x + w / 2, base = y + 4;
    ctx.fillStyle = '#ffe9c9';
    rr(ctx, cx - 13, base - 14, 26, 16, 6); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 3;
    rr(ctx, cx - 13, base - 14, 26, 16, 6); ctx.stroke();
    const capW = w * 0.62, capH = 22 - sq * 9;
    ctx.fillStyle = '#ff5e6c';
    ctx.beginPath();
    ctx.moveTo(cx - capW / 2, base - 12);
    ctx.quadraticCurveTo(cx - capW / 2, base - 12 - capH * 1.6, cx, base - 12 - capH * 1.6);
    ctx.quadraticCurveTo(cx + capW / 2, base - 12 - capH * 1.6, cx + capW / 2, base - 12);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUT; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(cx + i * 12, base - 12 - capH * (i === 0 ? 1.15 : 0.72), 3.4, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 0.45 + Math.sin(tArg * 4) * 0.25;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, base + 7, 26, 5, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }

  /* sky：整塊蓬鬆雲朵 */
  if (p.biome === 'sky' || p.biome === 'night') {
    const top = y + Math.min(h * 0.32, 14);
    const yB = y + h;
    const nb = Math.max(2, Math.round(w / 52));
    const sp = w / nb;
    const cloudPath = () => {
      ctx.beginPath();
      ctx.moveTo(x, top);
      for (let i = 0; i < nb; i++) {
        const r2 = sp * (0.36 + h32(sd * 3 + i * 7 + 1) * 0.13);
        ctx.arc(x + (i + 0.5) * sp, top, r2, Math.PI, 0);
      }
      ctx.lineTo(x + w, yB - 6);
      const nb2 = Math.max(2, Math.round(w / 64));
      const sp2 = w / nb2;
      for (let i = nb2 - 1; i >= 0; i--) {
        ctx.arc(x + (i + 0.5) * sp2, yB - 6, sp2 * 0.5, 0, Math.PI);
      }
      ctx.closePath();
    };
    cloudPath();
    ctx.fillStyle = th.plat;
    ctx.fill();
    ctx.save();
    cloudPath();
    ctx.clip();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = th.accent;
    ctx.fillRect(x, yB - 12, w, 16);
    ctx.globalAlpha = 1;
    ctx.restore();
    cloudPath();
    ctx.strokeStyle = th.platEdge;
    ctx.lineWidth = 3;
    ctx.stroke();
    return;
  }

  /* 主體土塊 */
  ctx.fillStyle = th.plat;
  rr(ctx, x, y, w, h, rad);
  ctx.fill();
  ctx.save();
  rr(ctx, x, y, w, h, rad);
  ctx.clip();
  /* 頂部 10px 條 */
  ctx.fillStyle = th.platTop;
  ctx.fillRect(x, y, w, 10);
  if (p.ground) {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x, y, w, 4);
  }
  /* seed 決定性小圓點裝飾（不用 Math.random） */
  const dots = 4 + Math.floor(h32(sd + 0.7) * 5);
  for (let i = 0; i < dots; i++) {
    const dx = x + 6 + h32(sd * 7 + i * 13 + 1) * (w - 12);
    const dy = y + 16 + h32(sd * 7 + i * 13 + 2) * Math.max(4, h - 22);
    const dr = 1.6 + h32(sd * 7 + i * 13 + 3) * 2.2;
    ctx.fillStyle = 'rgba(45,32,60,0.16)';
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, TAU);
    ctx.fill();
  }
  ctx.restore();

  /* 草葉（草原系主題） */
  if (p.biome !== 'cave' && p.biome !== 'boss') {
    ctx.fillStyle = th.platTop;
    const blades = Math.max(2, Math.round(w / 46));
    for (let i = 0; i < blades; i++) {
      const bx = x + 8 + h32(sd * 11 + i * 17 + 4) * (w - 16);
      const bh = 5 + h32(sd * 11 + i * 17 + 5) * 5;
      const swy = Math.sin(tArg * 2.2 + bx * 0.06 + sd) * 2.4;
      ctx.beginPath();
      ctx.moveTo(bx - 2.5, y + 1);
      ctx.quadraticCurveTo(bx + swy, y - bh * 2, bx + swy * 0.6 + 2.5, y + 1);
      ctx.closePath();
      ctx.fill();
    }
  }
  /* cave：頂部 1-2 顆小水晶 */
  if (p.biome === 'cave') {
    const nc = 1 + Math.round(h32(sd * 5 + 9));
    for (let i = 0; i < nc; i++) {
      const cx2 = x + w * (0.3 + 0.4 * h32(sd * 5 + i * 23 + 10));
      const ch = 10 + h32(sd * 5 + i * 23 + 11) * 9;
      const cw = 6 + h32(sd * 5 + i * 23 + 12) * 4;
      ctx.fillStyle = i % 2 ? th.crystal : th.crystal2;
      ctx.beginPath();
      ctx.moveTo(cx2, y - ch);
      ctx.lineTo(cx2 + cw / 2, y - ch * 0.3);
      ctx.lineTo(cx2 + cw * 0.4, y + 2);
      ctx.lineTo(cx2 - cw * 0.4, y + 2);
      ctx.lineTo(cx2 - cw / 2, y - ch * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  /* 邊線 */
  ctx.strokeStyle = th.platEdge;
  ctx.lineWidth = 3;
  rr(ctx, x, y, w, h, rad);
  ctx.stroke();
}

/* ----------------------------------------
   場景小裝飾（x,y 為底部錨點，s 為縮放）
   ---------------------------------------- */
function drawDeco(ctx, d, th, t) {
  const OUT = 'rgba(45,32,60,0.85)';
  const TAU = Math.PI * 2;
  const x = d.x, y = d.y, s = d.s || 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';

  if (d.kind === 'bush') {
    ctx.rotate(Math.sin(t * 1.6 + x * 0.05) * 0.04);
    ctx.fillStyle = th.treeDark;
    ctx.beginPath(); ctx.arc(-14 * s, -8 * s, 14 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(14 * s, -8 * s, 14 * s, 0, TAU); ctx.fill();
    ctx.fillStyle = th.tree;
    ctx.beginPath(); ctx.arc(0, -16 * s, 17 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-13 * s, -10 * s, 12 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(13 * s, -10 * s, 12 * s, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(-14 * s, -8 * s, 14 * s, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(14 * s, -8 * s, 14 * s, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -16 * s, 17 * s, 0, TAU); ctx.stroke();
    ctx.fillStyle = th.accent;
    ctx.beginPath(); ctx.arc(-6 * s, -14 * s, 2.6 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(8 * s, -18 * s, 2.6 * s, 0, TAU); ctx.fill();
  } else if (d.kind === 'flower') {
    ctx.rotate(Math.sin(t * 2 + x * 0.1) * 0.09);
    ctx.strokeStyle = '#3f9e4d';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(2 * s, -12 * s, 0, -22 * s);
    ctx.stroke();
    ctx.fillStyle = '#4fb45c';
    ctx.beginPath();
    ctx.ellipse(5 * s, -9 * s, 6 * s, 3 * s, -0.5, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2 + Math.sin(t * 1.3) * 0.05;
      ctx.fillStyle = th.accent;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 7 * s, -22 * s + Math.sin(a) * 7 * s, 5.2 * s, 4.2 * s, a, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#ffd93d';
    ctx.beginPath();
    ctx.arc(0, -22 * s, 4.4 * s, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (d.kind === 'crystal') {
    const gl = 0.75 + Math.sin(t * 2.2 + x) * 0.25;
    const glow = ctx.createRadialGradient(0, -14 * s, 2, 0, -14 * s, 34 * s);
    glow.addColorStop(0, 'rgba(126,232,250,' + (0.35 * gl).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(126,232,250,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-34 * s, -48 * s, 68 * s, 52 * s);
    const cry = (cx, cw, ch, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(cx, -ch);
      ctx.lineTo(cx + cw * 0.5, -ch * 0.35);
      ctx.lineTo(cx + cw * 0.32, 0);
      ctx.lineTo(cx - cw * 0.32, 0);
      ctx.lineTo(cx - cw * 0.5, -ch * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - cw * 0.12, -ch * 0.75);
      ctx.lineTo(cx - cw * 0.18, -ch * 0.3);
      ctx.stroke();
    };
    cry(-10 * s, 14 * s, 30 * s, th.crystal2);
    cry(8 * s, 12 * s, 22 * s, th.crystal);
    cry(-2 * s, 9 * s, 15 * s, th.crystal);
  } else if (d.kind === 'mushroom') {
    ctx.fillStyle = '#f5e6d3';
    rr(ctx, -5 * s, -16 * s, 10 * s, 16 * s, 4 * s);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = th.crystal2;
    ctx.beginPath();
    ctx.arc(0, -16 * s, 14 * s, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(-6 * s, -21 * s, 2.6 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(4 * s, -24 * s, 3.2 * s, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(9 * s, -18 * s, 2 * s, 0, TAU); ctx.fill();
  } else if (d.kind === 'rainbow') {
    const cols = ['#ff5e7a', '#ffb347', '#ffe066', '#5cd97a', '#5cb8ff', '#b18cff'];
    const R = 60 * s;
    ctx.lineWidth = 8 * s;
    ctx.globalAlpha = 0.85;
    for (let i = 0; i < cols.length; i++) {
      ctx.strokeStyle = cols[i];
      ctx.beginPath();
      ctx.arc(0, 0, R - i * 8 * s, Math.PI, 0);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const sx of [-R, R]) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(sx + (i - 1) * 9 * s, -4 * s + (i % 2) * 4 * s, 8 * s, 0, TAU);
        ctx.fill();
      }
    }
  } else if (d.kind === 'torch') {
    ctx.fillStyle = '#8a5a33';
    rr(ctx, -3.5 * s, -34 * s, 7 * s, 34 * s, 3 * s);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#6b4423';
    rr(ctx, -7 * s, -40 * s, 14 * s, 9 * s, 3 * s);
    ctx.fill();
    ctx.stroke();
    /* 隨 t 搖曳的火焰 */
    const fx = Math.sin(t * 9) * 2.2 * s;
    const fy = Math.sin(t * 13 + 1) * 1.6 * s;
    const fw = 1 + Math.sin(t * 11 + 2) * 0.12;
    const glow = ctx.createRadialGradient(fx, -52 * s, 2, fx, -52 * s, 26 * s);
    glow.addColorStop(0, 'rgba(255,180,80,0.5)');
    glow.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-26 * s, -78 * s, 52 * s, 52 * s);
    ctx.fillStyle = '#ff7a2f';
    ctx.beginPath();
    ctx.moveTo(fx - 7 * s * fw, -42 * s);
    ctx.quadraticCurveTo(fx - 8 * s, -54 * s + fy, fx, -62 * s + fy * 1.6);
    ctx.quadraticCurveTo(fx + 8 * s, -54 * s + fy, fx + 7 * s * fw, -42 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd93d';
    ctx.beginPath();
    ctx.moveTo(fx - 3.6 * s, -42 * s);
    ctx.quadraticCurveTo(fx - 4 * s, -50 * s, fx, -55 * s + fy);
    ctx.quadraticCurveTo(fx + 4 * s, -50 * s, fx + 3.6 * s, -42 * s);
    ctx.closePath();
    ctx.fill();
  } else if (d.kind === 'rock') {
    ctx.fillStyle = th.plat;
    ctx.beginPath();
    ctx.moveTo(-18 * s, 0);
    ctx.lineTo(-14 * s, -14 * s);
    ctx.quadraticCurveTo(-8 * s, -22 * s, 2 * s, -20 * s);
    ctx.lineTo(14 * s, -13 * s);
    ctx.quadraticCurveTo(19 * s, -6 * s, 16 * s, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(45,32,60,0.4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4 * s, -18 * s);
    ctx.lineTo(0, -10 * s);
    ctx.lineTo(-3 * s, -4 * s);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.ellipse(-6 * s, -14 * s, 6 * s, 3.4 * s, -0.6, 0, TAU);
    ctx.fill();
  } else if (d.kind === 'pipe') {
    /* 綠水管：優先用形象表的水管貼圖 */
    const img = (typeof MonkeyArt !== 'undefined' && MonkeyArt.ready) ? MonkeyArt.get('pipe') : null;
    if (img) {
      const h2 = 86 * s, w2 = img.width * (h2 / img.height);
      ctx.drawImage(img, -w2 / 2, -h2, w2, h2);
    } else {
      ctx.fillStyle = '#3fae4e';
      ctx.fillRect(-24 * s, -80 * s, 48 * s, 80 * s);
      ctx.fillStyle = '#57c95f';
      rr(ctx, -32 * s, -96 * s, 64 * s, 22 * s, 5 * s); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 3;
      ctx.strokeRect(-24 * s, -80 * s, 48 * s, 80 * s);
      rr(ctx, -32 * s, -96 * s, 64 * s, 22 * s, 5 * s); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(-16 * s, -74 * s, 7 * s, 56 * s);
    }
  } else if (d.kind === 'shell') {
    /* 貝殼（沙灘） */
    ctx.fillStyle = '#ffb7cd';
    ctx.beginPath(); ctx.arc(0, 0, 16 * s, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.5 * s; ctx.stroke();
    ctx.strokeStyle = 'rgba(45,32,60,0.45)'; ctx.lineWidth = 2 * s;
    for (const a of [-0.9, -0.4, 0, 0.4, 0.9]) {
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(Math.sin(a) * 15 * s, -Math.cos(a) * 15 * s); ctx.stroke();
    }
    ctx.fillStyle = '#fff0f5';
    ctx.beginPath(); ctx.arc(0, 1 * s, 5 * s, 0, TAU); ctx.fill();
  } else if (d.kind === 'starfish') {
    /* 海星（沙灘） */
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + k * Math.PI / 5, rad = (k % 2 ? 9 : 20) * s;
      const px = Math.cos(a) * rad, py = -6 * s + Math.sin(a) * rad;
      if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.5 * s; ctx.stroke();
    ctx.fillStyle = '#ffcf8a';
    ctx.beginPath(); ctx.arc(0, -6 * s, 4.5 * s, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/* ----------------------------------------
   敵人：q 版可愛風（大眼、眨眼、待機擺動）
   地面型底部對齊 e.y+e.h；飛行型以中心繪製。
   ---------------------------------------- */
function drawEnemy(ctx, e, t) {
  const OUT = 'rgba(45,32,60,0.85)';
  const TAU = Math.PI * 2;
  const seed = e.seed || 0;
  const blink = ((t * 2 + seed) % 3) < 0.12;
  const cx = e.x + e.w / 2;
  const flying = e.type === 'bee' || e.type === 'bat' || e.type === 'ghost' || e.type === 'cloud';
  const cy = flying ? e.y + e.h / 2 : e.y + e.h;

  /* 大眼睛（含眨眼） */
  const eye = (ex, ey, r2, look) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex, ey, r2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = Math.max(1.6, r2 * 0.24);
    ctx.stroke();
    if (blink) {
      ctx.beginPath();
      ctx.moveTo(ex - r2 * 0.6, ey);
      ctx.lineTo(ex + r2 * 0.6, ey);
      ctx.stroke();
    } else {
      ctx.fillStyle = OUT;
      ctx.beginPath();
      ctx.arc(ex + (look || 0) * r2 * 0.3, ey + r2 * 0.1, r2 * 0.45, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex + (look || 0) * r2 * 0.3 - r2 * 0.16, ey - r2 * 0.08, r2 * 0.16, 0, TAU);
      ctx.fill();
    }
  };

  if (e.type === 'snail') {
    const bob = Math.sin(t * 2 + seed) * 1.5;
    const hw = e.w / 2, hh = e.h;
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.scale(e.dir || 1, 1);
    /* 身體 */
    ctx.fillStyle = '#a8e063';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.9, 0);
    ctx.quadraticCurveTo(-hw, -hh * 0.52, -hw * 0.5, -hh * 0.58);
    ctx.quadraticCurveTo(hw * 0.25, -hh * 0.64, hw * 0.75, -hh * 0.5);
    ctx.quadraticCurveTo(hw, -hh * 0.38, hw * 0.92, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    /* 腹足紋 */
    ctx.strokeStyle = 'rgba(45,32,60,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 3; i++) {
      const mx = -hw * 0.45 + i * hw * 0.5 + Math.sin(t * 4) * 2;
      ctx.moveTo(mx, -3);
      ctx.lineTo(mx + 6, -0.5);
    }
    ctx.stroke();
    /* 殼 + 螺旋紋 */
    const sx = -hw * 0.26, sy = -hh * 0.75;
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath();
    ctx.arc(sx, sy, hh * 0.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(122,60,20,0.55)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let a = 0; a <= TAU * 1.55; a += 0.22) {
      const r2 = hh * 0.46 * (a / (TAU * 1.55));
      const px = sx + Math.cos(a) * r2, py = sy + Math.sin(a) * r2;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    /* 觸角與眼睛 */
    const aw = Math.sin(t * 3) * 0.1;
    const ants = [
      { ex: hw * 0.88 + aw * 5, ey: -hh * 1.14, r2: 4.6 },
      { ex: hw * 0.68 + aw * 4, ey: -hh * 1.02, r2: 4 }
    ];
    for (const an of ants) {
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(hw * 0.55, -hh * 0.5);
      ctx.quadraticCurveTo(an.ex - 4, an.ey + hh * 0.3, an.ex, an.ey);
      ctx.stroke();
      eye(an.ex, an.ey, an.r2, 0.5);
    }
    ctx.fillStyle = 'rgba(255,120,150,0.45)';
    ctx.beginPath();
    ctx.ellipse(hw * 0.55, -hh * 0.34, 4, 2.6, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else if (e.type === 'bee') {
    const bob = Math.sin(t * 3.1 + seed) * 3;
    const bw = e.w / 2, bh = e.h / 2;
    ctx.save();
    ctx.translate(cx, cy + bob);
    if (e.mode === 'aim') { /* 蓄勢俯衝前：原地抖動 + 警示 */
      ctx.translate(Math.sin(t * 55) * 2.5, 0);
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff5e7a';
      ctx.fillText('❗', 0, -bh - 16);
    }
    ctx.scale(e.dir || 1, 1);
    /* 半透明翅膀快速拍動 */
    const wing = Math.sin(t * 40);
    for (const sgn of [-1, 1]) {
      ctx.save();
      ctx.translate(sgn * bw * 0.12, -bh * 0.5);
      ctx.rotate(sgn * (0.45 + wing * 0.45));
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.ellipse(0, -bh * 0.6, bh * 0.34, bh * 0.68, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(45,32,60,0.45)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }
    /* 尾針 */
    ctx.fillStyle = '#4a3b2a';
    ctx.beginPath();
    ctx.moveTo(-bw * 0.88, -2);
    ctx.lineTo(-bw * 1.3, 0);
    ctx.lineTo(-bw * 0.88, 5);
    ctx.closePath();
    ctx.fill();
    /* 身體 + 黃黑紋 */
    ctx.fillStyle = '#ffd93d';
    ctx.beginPath();
    ctx.ellipse(0, 0, bw, bh, 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, bw, bh, 0, 0, TAU);
    ctx.clip();
    ctx.fillStyle = '#4a3b2a';
    ctx.fillRect(-bw * 0.22, -bh - 2, bw * 0.2, bh * 2 + 4);
    ctx.fillRect(-bw * 0.62, -bh - 2, bw * 0.2, bh * 2 + 4);
    ctx.restore();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, bw, bh, 0, 0, TAU);
    ctx.stroke();
    /* 觸角 */
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(bw * 0.42, -bh * 0.72);
      ctx.quadraticCurveTo(bw * 0.75, -bh * (1.1 + sgn * 0.12), bw * 0.98, -bh * (1.28 + sgn * 0.18));
      ctx.stroke();
    }
    eye(bw * 0.42, -bh * 0.12, bh * 0.36, 0.5);
    eye(bw * 0.02, -bh * 0.2, bh * 0.3, 0.5);
    ctx.fillStyle = 'rgba(255,120,150,0.5)';
    ctx.beginPath();
    ctx.ellipse(bw * 0.6, bh * 0.18, 4, 2.6, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else if (e.type === 'frog') {
    const hop = Math.max(0, Math.min(1, e.hop || 0));
    const hh2 = e.h * (1 - hop * 0.4); /* 蓄力越大越扁 */
    const ww = e.w * (1 + hop * 0.18);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(e.dir || 1, 1);
    ctx.fillStyle = '#5cd97a';
    ctx.beginPath();
    ctx.ellipse(0, -hh2 / 2, ww / 2, hh2 / 2, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#eaffd0';
    ctx.beginPath();
    ctx.ellipse(0, -hh2 * 0.32, ww * 0.3, hh2 * 0.24, 0, 0, TAU);
    ctx.fill();
    /* 頭頂大眼 */
    for (const sgn of [-1, 1]) {
      ctx.fillStyle = '#5cd97a';
      ctx.beginPath();
      ctx.arc(sgn * ww * 0.22, -hh2 * 0.92, ww * 0.13, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      eye(sgn * ww * 0.22, -hh2 * 0.94, ww * 0.095, 0.3 * sgn);
    }
    /* 嘴：平時微笑，蓄力張嘴 */
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    if (hop > 0.55) {
      ctx.ellipse(0, -hh2 * 0.42, ww * 0.16, hh2 * 0.14 + hop * 3, 0, 0, Math.PI);
    } else {
      ctx.moveTo(-ww * 0.14, -hh2 * 0.4);
      ctx.quadraticCurveTo(0, -hh2 * 0.3, ww * 0.14, -hh2 * 0.4);
    }
    ctx.stroke();
    /* 腳 */
    ctx.fillStyle = '#3fbf62';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sgn * ww * 0.32, -3, ww * 0.14, 5, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();
  }
  else if (e.type === 'spiky') {
    const r0 = Math.min(e.w, e.h) / 2;
    const br = 1 + Math.sin(t * 2.4 + seed) * 0.035;
    ctx.save();
    ctx.translate(cx, cy - r0);
    ctx.scale(br, 2 - br);
    /* 12 根三角刺（整體旋轉 e.spin） */
    ctx.save();
    ctx.rotate(e.spin || 0);
    ctx.fillStyle = '#5a5f78';
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.13) * r0 * 0.8, Math.sin(a - 0.13) * r0 * 0.8);
      ctx.lineTo(Math.cos(a) * r0 * 1.3, Math.sin(a) * r0 * 1.3);
      ctx.lineTo(Math.cos(a + 0.13) * r0 * 0.8, Math.sin(a + 0.13) * r0 * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#737a94';
    ctx.beginPath();
    ctx.arc(0, 0, r0 * 0.86, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    /* 生氣眉 */
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.6;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * r0 * 0.48, -r0 * 0.46);
      ctx.lineTo(sgn * r0 * 0.14, -r0 * 0.26);
      ctx.stroke();
    }
    eye(-r0 * 0.24, -r0 * 0.02, r0 * 0.19, 0);
    eye(r0 * 0.24, -r0 * 0.02, r0 * 0.19, 0);
    ctx.beginPath();
    ctx.moveTo(-r0 * 0.15, r0 * 0.44);
    ctx.quadraticCurveTo(0, r0 * 0.3, r0 * 0.15, r0 * 0.44);
    ctx.stroke();
    ctx.restore();
  } else if (e.type === 'bat') {
    const bob = Math.sin(t * 2.6 + seed) * 3;
    const flap = Math.sin(t * 10);
    const bw = e.w / 2, bh = e.h / 2;
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.scale(e.dir || 1, 1);
    /* 翅膀上下拍 */
    for (const sgn of [-1, 1]) {
      ctx.save();
      ctx.scale(sgn, 1);
      ctx.translate(bw * 0.55, -bh * 0.1);
      ctx.rotate(flap * 0.5);
      ctx.fillStyle = '#8e6cd9';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(bw * 0.75, -bh * (0.75 + flap * 0.3), bw * 1.3, -bh * 0.15);
      ctx.quadraticCurveTo(bw * 1.05, bh * 0.28, bw * 0.8, bh * 0.1);
      ctx.quadraticCurveTo(bw * 0.6, bh * 0.42, bw * 0.35, bh * 0.22);
      ctx.quadraticCurveTo(bw * 0.2, bh * 0.4, 0, bh * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.restore();
    }
    /* 身體與耳朵 */
    ctx.fillStyle = '#a58ae0';
    ctx.beginPath();
    ctx.ellipse(0, 0, bw * 0.5, bh * 0.62, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * bw * 0.34, -bh * 0.4);
      ctx.lineTo(sgn * bw * 0.46, -bh * 1.05);
      ctx.lineTo(sgn * bw * 0.1, -bh * 0.55);
      ctx.closePath();
      ctx.fillStyle = '#a58ae0';
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
    eye(-bw * 0.18, -bh * 0.12, bh * 0.2, 0.2);
    eye(bw * 0.18, -bh * 0.12, bh * 0.2, 0.2);
    /* 小尖牙 */
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-3, bh * 0.22); ctx.lineTo(-1.2, bh * 0.44); ctx.lineTo(0.6, bh * 0.22);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(2, bh * 0.22); ctx.lineTo(3.8, bh * 0.42); ctx.lineTo(5.6, bh * 0.2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if (e.type === 'ghost') {
    const bob = Math.sin(t * 2.2 + seed) * 4;
    const bw = e.w / 2, bh = e.h / 2;
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.globalAlpha = 0.88;
    /* 半透明身體 + 波浪下擺 */
    ctx.fillStyle = '#f4f1ff';
    ctx.beginPath();
    ctx.moveTo(-bw, bh * 0.55);
    ctx.lineTo(-bw, -bh * 0.1);
    ctx.arc(0, -bh * 0.1, bw, Math.PI, 0);
    ctx.lineTo(bw, bh * 0.55);
    const seg = (bw * 2) / 4;
    for (let i = 0; i < 4; i++) {
      const x0 = bw - i * seg, x1 = x0 - seg;
      const my = bh * 0.55 + (i % 2 ? -4 : 4) + Math.sin(t * 5 + i * 1.7) * 2.5;
      ctx.quadraticCurveTo((x0 + x1) / 2, my, x1, bh * 0.55);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    /* 無辜眼與腮紅 */
    eye(-bw * 0.34, -bh * 0.18, bh * 0.17, 0.2);
    eye(bw * 0.34, -bh * 0.18, bh * 0.17, 0.2);
    ctx.fillStyle = OUT;
    ctx.beginPath();
    ctx.ellipse(0, bh * 0.08, bh * 0.09, bh * 0.12, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,150,180,0.5)';
    ctx.beginPath(); ctx.ellipse(-bw * 0.55, bh * 0.02, 4.5, 2.8, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(bw * 0.55, bh * 0.02, 4.5, 2.8, 0, 0, TAU); ctx.fill();
    /* 小手 */
    ctx.fillStyle = '#f4f1ff';
    ctx.beginPath(); ctx.arc(-bw * 0.95, -bh * 0.05, 5, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath(); ctx.arc(bw * 0.95, -bh * 0.05, 5, 0, TAU); ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  } else if (e.type === 'cloud') {
    const bob = Math.sin(t * 1.8 + seed) * 3;
    const bw = e.w / 2, bh = e.h / 2;
    ctx.save();
    ctx.translate(cx, cy + bob);
    const puffs = [
      { x: -bw * 0.55, y: bh * 0.15, r: bh * 0.62 },
      { x: 0, y: -bh * 0.25, r: bh * 0.8 },
      { x: bw * 0.55, y: bh * 0.15, r: bh * 0.62 }
    ];
    /* 灰雲主體 */
    ctx.fillStyle = '#b9c4d6';
    rr(ctx, -bw * 0.85, 0, bw * 1.7, bh * 0.6, bh * 0.3);
    ctx.fill();
    for (const pd of puffs) {
      ctx.beginPath();
      ctx.arc(pd.x, pd.y, pd.r, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    rr(ctx, -bw * 0.85, 0, bw * 1.7, bh * 0.6, bh * 0.3);
    ctx.stroke();
    for (const pd of puffs) {
      ctx.beginPath();
      ctx.arc(pd.x, pd.y, pd.r, 0, TAU);
      ctx.stroke();
    }
    /* 生氣眉與臉 */
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.6;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * bw * 0.42, -bh * 0.4);
      ctx.lineTo(sgn * bw * 0.12, -bh * 0.22);
      ctx.stroke();
    }
    eye(-bw * 0.28, -bh * 0.05, bh * 0.17, 0.3);
    eye(bw * 0.28, -bh * 0.05, bh * 0.17, 0.3);
    ctx.beginPath();
    ctx.moveTo(-bh * 0.18, bh * 0.32);
    ctx.quadraticCurveTo(0, bh * 0.14, bh * 0.18, bh * 0.32);
    ctx.stroke();
    /* 下雨水滴 */
    if (e.raining) {
      ctx.strokeStyle = '#6fc3ff';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const ph = (t * 2.2 + i * 0.37) % 1;
        const rx = -bw * 0.4 + i * bw * 0.4;
        const ry = bh * 0.55 + ph * bh * 1.5;
        ctx.globalAlpha = 1 - ph;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 2, ry + 7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  } else if (e.type === 'turtle') {
    const bw = e.w / 2, bh = e.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(e.dir || 1, 1);
    ctx.translate(0, -bh); /* cy 是腳底位置，轉到中心原點再畫（修正烏龜沉入地面） */
    if (e.slide) { /* 滑行速度線 */
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const ly of [-bh * 0.4, 0, bh * 0.4]) {
        ctx.beginPath(); ctx.moveTo(-bw - 4, ly); ctx.lineTo(-bw - 18 - Math.sin(t * 30) * 3, ly); ctx.stroke();
      }
    }
    if (!e.shell) { /* 腳與小尾巴 */
      ctx.fillStyle = '#79c47e';
      ctx.beginPath(); ctx.ellipse(-bw * 0.38, bh - 3, 7, 4, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(bw * 0.3, bh - 3, 7, 4, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-bw * 0.95, bh * 0.3); ctx.lineTo(-bw * 1.25, bh * 0.05); ctx.lineTo(-bw * 0.9, bh * 0.55); ctx.closePath(); ctx.fill();
    }
    /* 龜殼 */
    ctx.fillStyle = '#3f9e4d';
    ctx.beginPath(); ctx.ellipse(0, bh * 0.18, bw * 0.98, bh * 0.72, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2.5;
    for (const [px2, py2, pr] of [[-bw * 0.35, -bh * 0.05, bh * 0.3], [bw * 0.3, -bh * 0.3, bh * 0.24], [bw * 0.05, bh * 0.35, bh * 0.2]]) {
      ctx.beginPath(); ctx.arc(px2, py2, pr, 0, TAU); ctx.stroke();
    }
    rr(ctx, -bw * 0.9, bh * 0.52, bw * 1.8, bh * 0.34, 3);
    ctx.fillStyle = '#c97e3f'; ctx.fill();
    if (!e.shell) { /* 頭 */
      ctx.fillStyle = '#8fd694';
      ctx.beginPath(); ctx.arc(bw * 0.88, bh * 0.28, bh * 0.42, 0, TAU); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
      eye(bw * 0.98, bh * 0.18, bh * 0.15, 0.5);
    } else if (e.slide) { /* 滑行中生氣的眼睛 */
      eye(bw * 0.5, bh * 0.02, bh * 0.17, 0.5);
      ctx.strokeStyle = OUT; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(bw * 0.3, -bh * 0.3); ctx.lineTo(bw * 0.68, -bh * 0.12); ctx.stroke();
    }
    ctx.restore();
  } else if (e.type === 'penguin') {
    const bw = e.w / 2, bh = e.h / 2;
    const st2 = e.state || 'walk';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(e.dir || 1, 1);
    ctx.translate(0, -bh); /* cy 是腳底位置，轉到中心原點再畫 */
    if (st2 === 'slide') { /* 肚皮滑行：壓平、速度線、雪屑 */
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const ly of [-bh * 0.5, -bh * 0.1, bh * 0.3]) {
        ctx.beginPath(); ctx.moveTo(-bw - 2, ly); ctx.lineTo(-bw - 16 - Math.sin(t * 30) * 3, ly); ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      for (const [px2, py2] of [[-bw * 1.15, bh * 0.75], [-bw * 0.9, bh * 0.9], [-bw * 1.3, bh * 0.45]]) {
        ctx.beginPath(); ctx.arc(px2, py2, 3.2, 0, TAU); ctx.fill();
      }
      /* 身體（水平橢圓）＋白肚 */
      ctx.fillStyle = '#2f3542';
      ctx.beginPath(); ctx.ellipse(-bw * 0.08, bh * 0.42, bw * 1.15, bh * 0.58, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#f5f6fa';
      ctx.beginPath(); ctx.ellipse(bw * 0.18, bh * 0.62, bw * 0.78, bh * 0.36, 0, 0, TAU); ctx.fill();
      /* 腳在後方蹬 */
      ctx.fillStyle = '#ff9f43';
      ctx.beginPath(); ctx.ellipse(-bw * 1.22, bh * 0.82, 8, 4.5, -0.5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-bw * 1.05, bh * 0.98, 8, 4.5, -0.3, 0, TAU); ctx.fill();
      /* 頭在前上方 */
      ctx.fillStyle = '#2f3542';
      ctx.beginPath(); ctx.arc(bw * 0.72, -bh * 0.18, bh * 0.52, 0, TAU); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#f5f6fa';
      ctx.beginPath(); ctx.ellipse(bw * 0.78, bh * 0.02, bh * 0.34, bh * 0.3, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ff9f43'; /* 鳥喙 */
      ctx.beginPath(); ctx.moveTo(bw * 1.05, -bh * 0.28); ctx.lineTo(bw * 1.42, -bh * 0.12); ctx.lineTo(bw * 1.05, bh * 0.02); ctx.closePath(); ctx.fill();
      eye(bw * 0.82, -bh * 0.3, bh * 0.13, 0.5);
      /* 翅膀貼在背上 */
      ctx.fillStyle = '#57606f';
      ctx.beginPath(); ctx.ellipse(-bw * 0.25, -bh * 0.05, bw * 0.55, bh * 0.2, -0.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.stroke();
    } else {
      /* 站立：搖擺散步 / 助跑預備（下蹲抖動）/ 累了垂頭 / 暈眩冒星星 */
      const waddle = st2 === 'walk' ? Math.sin(t * 10 + seed) * 0.09 : st2 === 'wind' ? Math.sin(t * 42) * 0.03 : 0;
      const squashY = st2 === 'wind' ? 0.82 : 1;
      ctx.rotate(waddle);
      ctx.scale(1, squashY);
      /* 腳 */
      ctx.fillStyle = '#ff9f43';
      const step = st2 === 'walk' ? Math.sin(t * 10 + seed) * 4 : 0;
      ctx.beginPath(); ctx.ellipse(-bw * 0.35 + step, bh * 0.92, 8, 4, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(bw * 0.35 - step, bh * 0.92, 8, 4, 0, 0, TAU); ctx.fill();
      /* 身體 */
      ctx.fillStyle = '#2f3542';
      ctx.beginPath(); ctx.ellipse(0, bh * 0.1, bw * 0.9, bh * 0.92, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#f5f6fa'; /* 白肚 */
      ctx.beginPath(); ctx.ellipse(0, bh * 0.38, bw * 0.58, bh * 0.62, 0, 0, TAU); ctx.fill();
      /* 翅膀 */
      ctx.fillStyle = '#57606f';
      const flap = st2 === 'wind' ? Math.sin(t * 30) * 4 : 0;
      ctx.beginPath(); ctx.ellipse(-bw * 0.92, bh * 0.25 + flap, bw * 0.24, bh * 0.5, 0.35, 0, TAU); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(bw * 0.92, bh * 0.25 - flap, bw * 0.24, bh * 0.5, -0.35, 0, TAU); ctx.fill();
      ctx.stroke();
      /* 臉 */
      const fy = st2 === 'tired' || st2 === 'dizzy' ? bh * 0.18 : 0;
      ctx.fillStyle = '#2f3542';
      ctx.beginPath(); ctx.arc(0, -bh * 0.55 + fy, bh * 0.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#ff9f43';
      ctx.beginPath(); ctx.moveTo(-5, -bh * 0.42 + fy); ctx.lineTo(5, -bh * 0.42 + fy); ctx.lineTo(0, -bh * 0.22 + fy); ctx.closePath(); ctx.fill();
      if (st2 === 'tired') { /* 閉眼喘氣 */
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sgn * bh * 0.3 - 4, -bh * 0.62 + fy); ctx.lineTo(sgn * bh * 0.3 + 4, -bh * 0.62 + fy); ctx.stroke(); }
        ctx.fillStyle = '#ff8fab';
        ctx.beginPath(); ctx.ellipse(0, -bh * 0.1 + fy, 5, 7, 0, 0, TAU); ctx.fill();
      } else if (st2 === 'dizzy') { /* 暈眩：X X 眼＋旋轉星星 */
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        for (const sgn of [-1, 1]) {
          const ex2 = sgn * bh * 0.28, ey2 = -bh * 0.66 + fy;
          ctx.beginPath(); ctx.moveTo(ex2 - 4, ey2 - 4); ctx.lineTo(ex2 + 4, ey2 + 4); ctx.moveTo(ex2 + 4, ey2 - 4); ctx.lineTo(ex2 - 4, ey2 + 4); ctx.stroke();
        }
        ctx.fillStyle = '#ffd23f';
        for (let i = 0; i < 3; i++) {
          const a = t * 3.2 + i * TAU / 3, sx = Math.cos(a) * bw * 0.85, sy = -bh * 1.15 + Math.sin(a) * bh * 0.22;
          ctx.beginPath(); ctx.arc(sx, sy, 4, 0, TAU); ctx.fill();
        }
      } else {
        eye(-bh * 0.26, -bh * 0.66 + fy, bh * 0.12, 0.5);
        eye(bh * 0.26, -bh * 0.66 + fy, bh * 0.12, 0.5);
      }
      if (st2 === 'wind') { /* 助跑前兆：紅色驚嘆號 */
        ctx.fillStyle = '#ff5e5e';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', bw * 0.9, -bh * 1.35);
      }
    }
    ctx.restore();
  } else if (e.type === 'owl') {
    /* 貓頭鷹：棲息時翅膀收起、俯衝時展翅；腳底原點 */
    const st2 = e.state || 'perch';
    const swooping = st2 === 'swoop', returning = st2 === 'return';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(e.dir || 1, 1);
    ctx.lineCap = 'round';
    /* 腳 */
    ctx.strokeStyle = '#e08a3c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-6, -2); ctx.lineTo(-6, -8);
    ctx.moveTo(6, -2); ctx.lineTo(6, -8);
    ctx.stroke();
    /* 翅膀 */
    ctx.fillStyle = '#7a5a38';
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.4;
    const flap = swooping ? Math.sin(t * 16) * 0.5 : returning ? Math.sin(t * 10) * 0.35 : 0;
    for (const sgn of [-1, 1]) {
      ctx.save();
      ctx.translate(sgn * 17, -26);
      ctx.rotate(sgn * (swooping ? -0.9 - flap : returning ? -0.5 - flap : 0.25));
      ctx.beginPath();
      ctx.ellipse(sgn * 13, 0, 16, 7, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    /* 身體 */
    ctx.fillStyle = '#9c7b4f';
    ctx.beginPath();
    ctx.ellipse(0, -22, 22, 19, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#e8d5ae';
    ctx.beginPath();
    ctx.ellipse(2, -17, 13, 12, 0, 0, TAU);
    ctx.fill();
    /* 頭部 */
    ctx.fillStyle = '#9c7b4f';
    ctx.beginPath();
    ctx.ellipse(0, -40, 19, 16, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    /* 耳羽 */
    ctx.fillStyle = '#7a5a38';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * 13, -52);
      ctx.lineTo(sgn * 18, -62);
      ctx.lineTo(sgn * 8, -54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    /* 臉盤 + 大眼睛 */
    ctx.fillStyle = '#f2e3c2';
    ctx.beginPath(); ctx.ellipse(-8, -41, 8.5, 9.5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(8, -41, 8.5, 9.5, 0, 0, TAU); ctx.fill();
    eye(-8, -41, 6, 0.15);
    eye(8, -41, 6, 0.15);
    /* 喙 */
    ctx.fillStyle = '#ff9f43';
    ctx.beginPath();
    ctx.moveTo(-4, -35);
    ctx.lineTo(4, -35);
    ctx.lineTo(0, -29);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  } else if (e.type === 'chameleon') {
    /* 變色龍：捲尾、背刺、炮塔眼；瞄準抖動❗、吐舌伸長 */
    const st2 = e.state || 'walk';
    const aim = st2 === 'aim', firing = st2 === 'fire', rest = st2 === 'rest';
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(e.dir || 1, 1);
    const waddle = st2 === 'walk' ? Math.sin(t * 9 + seed) * 1.6 : 0;
    ctx.translate(0, waddle * 0.35 + (aim ? 3 : 0));
    ctx.lineCap = 'round';
    /* 腳 */
    ctx.fillStyle = '#35794a';
    for (const lp of [-1, 1]) {
      const fx = lp * 13 + (st2 === 'walk' ? Math.sin(t * 9 + seed + (lp > 0 ? 0 : Math.PI)) * 3 : 0);
      ctx.beginPath();
      ctx.ellipse(fx, -3, 7.5, 4, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    /* 捲尾巴 */
    ctx.strokeStyle = '#3f9e57';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let a = 0; a <= TAU * 1.7; a += 0.35) {
      const rr2 = Math.max(2, 10 - a * 1.1);
      const px2 = -25 + Math.cos(a + Math.PI * 0.5) * rr2, py2 = -13 + Math.sin(a + Math.PI * 0.5) * rr2 * 0.8;
      if (a === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
    }
    ctx.stroke();
    /* 身體 */
    ctx.fillStyle = '#63c774';
    ctx.beginPath();
    ctx.ellipse(0, -20, 26, 15, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#c9f2cf';
    ctx.beginPath();
    ctx.ellipse(3, -14, 17, 9, 0, 0, TAU);
    ctx.fill();
    /* 黃斑點 */
    ctx.fillStyle = '#ffe066';
    for (const [sx, sy] of [[-14, -26], [-3, -30], [8, -25]]) {
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2, 0, TAU);
      ctx.fill();
    }
    /* 背刺 */
    ctx.fillStyle = '#3f9e57';
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 4; i++) {
      const bx = -16 + i * 10, by = -31 + Math.abs(i - 1.5) * 1.6;
      ctx.beginPath();
      ctx.moveTo(bx - 4, by + 3);
      ctx.lineTo(bx, by - 6);
      ctx.lineTo(bx + 4, by + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    /* 頭 */
    ctx.fillStyle = '#63c774';
    ctx.beginPath();
    ctx.ellipse(20, -30, 14, 11, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    /* 嘴 */
    ctx.strokeStyle = 'rgba(45,32,60,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(15, -24);
    ctx.lineTo(30, -26);
    ctx.stroke();
    /* 眼睛（砲塔眼，瞄準時瞳孔朝前放大） */
    eye(24, -39, aim ? 8 : 7, aim ? 0.55 : 0.15);
    eye(11, -37, 5, 0.1);
    /* 吐舌頭 */
    if (firing) {
      const len = Math.sin(Math.PI * Math.min((e.st || 0) / 0.3, 1)) * 320;
      const mx = 31, my = -26;
      const tx = mx + len, ty = my + Math.sin(len * 0.02) * 6;
      ctx.strokeStyle = '#ff7aa2';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.quadraticCurveTo(mx + len * 0.55, my - 5, tx, ty);
      ctx.stroke();
      ctx.fillStyle = '#ff5c8a';
      ctx.beginPath();
      ctx.arc(tx, ty, 7, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (rest) { /* 休息時舌頭小露一下 */
      ctx.strokeStyle = '#ff7aa2';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(31, -26);
      ctx.lineTo(40, -23);
      ctx.stroke();
    }
    /* 瞄準警告 */
    if (aim) {
      ctx.save();
      ctx.translate(24 + Math.sin(t * 40) * 1.5, -60);
      ctx.fillStyle = '#ff4757';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, 0);
      ctx.restore();
    }
    ctx.restore();
  } else if (e.type === 'crab') {
    const hw = e.w / 2, hh = e.h;
    const dashing = (e.st || 0) <= 0;
    const wiggle = Math.sin(t * (dashing ? 24 : 10) + seed) * 3;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(e.dir || 1, 1);
    /* 腿 */
    ctx.strokeStyle = '#d9453a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const sgn of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const lx = sgn * hw * (0.45 + i * 0.24);
        ctx.beginPath();
        ctx.moveTo(lx, -hh * 0.3 + i * 3);
        ctx.lineTo(lx + sgn * 9, 0);
        ctx.lineTo(lx + sgn * 15 + (i === 1 ? wiggle : 0), 1);
        ctx.stroke();
      }
    }
    /* 大鉗：衝刺時高舉 */
    const clawY = dashing ? -hh * 0.95 + wiggle * 0.5 : -hh * 0.5;
    for (const sgn of [-1, 1]) {
      ctx.strokeStyle = OUT; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sgn * hw * 0.55, -hh * 0.4);
      ctx.lineTo(sgn * hw * 0.92, clawY + 6);
      ctx.stroke();
      ctx.fillStyle = '#ff8a5e';
      ctx.beginPath(); ctx.arc(sgn * hw * 0.98, clawY, dashing ? 12 : 9.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.beginPath(); /* 鉗口缺口 */
      ctx.moveTo(sgn * hw * 0.98, clawY - (dashing ? 12 : 9.5));
      ctx.lineTo(sgn * hw * 0.98, clawY - 3);
      ctx.stroke();
    }
    /* 身體 */
    ctx.fillStyle = '#ff6b5e';
    rr(ctx, -hw, -hh * 0.78, e.w, hh * 0.78, 15); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffb199';
    ctx.beginPath(); ctx.ellipse(0, -hh * 0.52, hw * 0.62, hh * 0.2, 0, 0, TAU); ctx.fill();
    /* 眼柄 */
    for (const sgn of [-1, 1]) {
      ctx.strokeStyle = OUT; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sgn * hw * 0.3, -hh * 0.72);
      ctx.lineTo(sgn * hw * 0.34, -hh * 1.02 + wiggle * 0.3);
      ctx.stroke();
    }
    eye(-hw * 0.34, -hh * 1.06, 6, 0);
    eye(hw * 0.34, -hh * 1.06, 6, 0);
    /* 嘴 */
    ctx.strokeStyle = OUT; ctx.lineWidth = 2.5;
    ctx.beginPath();
    if (dashing) { ctx.arc(0, -hh * 0.3, 7, Math.PI * 0.15, Math.PI * 0.85); }
    else { ctx.arc(0, -hh * 0.42, 6, Math.PI * 1.15, Math.PI * 1.85); }
    ctx.stroke();
    ctx.restore();
  } else if (e.type === 'boss') {
    /* 大金剛王：暗紫毛、奶油臉、香蕉皇冠 */
    const crouch = Math.max(0, Math.min(1, e.crouch || 0));
    const bob = Math.sin(t * 1.6) * 2;
    const bh = (e.h / 2) * (1 - crouch * 0.18);
    const bw = (e.w / 2) * (1 + crouch * 0.08);
    const enraged = (e.hp || 6) <= 3;
    const FUR = enraged ? '#8f3b63' : '#5a3b8f', FURD = enraged ? '#6e2b4c' : '#46307a', CREAM = '#ffe9d0';
    ctx.save();
    ctx.translate(cx, cy + bob);
    ctx.scale(e.dir || 1, 1);
    /* 招式前搖差異化：衝鋒係前傾壓低、躍擊深蹲蓄力、暈眩搖晃 */
    const bst = e.state || '';
    const lean = bst === 'charge' ? 0.3 : bst === 'chargePrep' ? 0.22 : bst === 'stun' ? 0.1 + Math.sin(t * 6) * 0.05 : 0;
    if (lean) ctx.rotate(lean);
    /* 腳 */
    ctx.fillStyle = FURD;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(sgn * bw * 0.48, -7, bw * 0.2, 9, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    /* 身體 */
    ctx.fillStyle = FUR;
    ctx.beginPath();
    ctx.ellipse(0, -bh * 0.55, bw * 0.74, bh * 0.52, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    /* 奶油肚 */
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.ellipse(0, -bh * 0.46, bw * 0.4, bh * 0.3, 0, 0, TAU);
    ctx.fill();
    /* 手臂：依招式前搖變化——躍擊往後甩、投椰前手高舉、衝鋒雙臂後擺 */
    for (const sgn of [-1, 1]) {
      ctx.save();
      ctx.translate(sgn * bw * 0.6, -bh * 0.82);
      let armA = 0.28 + Math.sin(t * 2.4) * 0.16 + crouch * 0.8;
      if (bst === 'jumpPrep') armA += 0.75;
      else if (bst === 'chargePrep' || bst === 'charge') armA += 1.05;
      else if (bst === 'throwPrep' && sgn === 1) armA = 2.35; /* 前手高舉椰子（local +x 為面向側） */
      else if (bst === 'stun') armA = 0.15;
      ctx.rotate(-sgn * armA);
      ctx.fillStyle = FUR;
      rr(ctx, -bw * 0.13, -5, bw * 0.26, bh * 0.7, bw * 0.13);
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.arc(0, bh * 0.7, bw * 0.15, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }
    if (bst === 'throwPrep') { /* 投椰前搖：掌心托著一顆椰子，玩家一看便知該往反方向躲 */
      const hx2 = bw * 0.66, hy2 = -bh * 1.62 + Math.sin(t * 7) * 2;
      ctx.fillStyle = '#8a5a2b';
      ctx.beginPath(); ctx.arc(hx2, hy2, bh * 0.17, 0, TAU); ctx.fill();
      ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(hx2 - bh * 0.05, hy2 - bh * 0.05, bh * 0.05, 0, TAU); ctx.fill();
    }
    /* 頭與臉 */
    const hy = -bh * 1.32;
    ctx.fillStyle = FUR;
    ctx.beginPath();
    ctx.ellipse(0, hy, bw * 0.52, bh * 0.36, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.ellipse(0, hy + bh * 0.06, bw * 0.38, bh * 0.27, 0, 0, TAU);
    ctx.fill();
    eye(-bw * 0.16, hy - bh * 0.02, bh * 0.085, 0.2);
    eye(bw * 0.16, hy - bh * 0.02, bh * 0.085, 0.2);
    if (enraged) { /* 憤怒眉：二階段心理壓迫感 */
      ctx.strokeStyle = 'rgba(45,32,60,0.9)';
      ctx.lineWidth = Math.max(3, bh * 0.055);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-bw * 0.3, hy - bh * 0.16);
      ctx.lineTo(-bw * 0.05, hy - bh * 0.09);
      ctx.moveTo(bw * 0.3, hy - bh * 0.16);
      ctx.lineTo(bw * 0.05, hy - bh * 0.09);
      ctx.stroke();
      ctx.save();
      ctx.translate(bw * 0.52, hy - bh * 0.42 + Math.sin(t * 9) * 2);
      ctx.fillStyle = '#ff4757';
      ctx.font = `bold ${Math.max(16, bh * 0.4)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('💢', 0, 0);
      ctx.restore();
    }
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * bw * 0.3, hy - bh * 0.18);
      ctx.lineTo(sgn * bw * 0.05, hy - bh * 0.08);
      ctx.stroke();
    }
    ctx.fillStyle = OUT;
    ctx.beginPath(); ctx.ellipse(-3.5, hy + bh * 0.09, 1.8, 2.4, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(3.5, hy + bh * 0.09, 1.8, 2.4, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2.6;
    if (crouch > 0.4) {
      ctx.fillStyle = '#7a2f4a';
      ctx.beginPath();
      ctx.ellipse(0, hy + bh * 0.18, bw * 0.13, bh * 0.05 + crouch * 3.5, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-bw * 0.13, hy + bh * 0.16);
      ctx.quadraticCurveTo(0, hy + bh * 0.22, bw * 0.13, hy + bh * 0.16);
      ctx.stroke();
    }
    /* 香蕉皇冠 */
    const ban = (bx, by, bs, rot) => {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(rot);
      ctx.fillStyle = '#ffd93d';
      ctx.beginPath();
      ctx.arc(0, -bs * 0.55, bs * 1.2, Math.PI * 0.2, Math.PI * 0.8);
      ctx.arc(0, -bs * 0.9, bs * 0.96, Math.PI * 0.8, Math.PI * 0.2, true);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#7a4a1f';
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(sgn * bs * 0.91, -bs * 0.07, bs * 0.18, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    };
    ban(-bw * 0.24, hy - bh * 0.34, 8, Math.PI - 0.45);
    ban(0, hy - bh * 0.4, 10, Math.PI);
    ban(bw * 0.24, hy - bh * 0.34, 8, Math.PI + 0.45);
    if (bst === 'stun') { /* 撞牆暈眩：星星在頭頂打轉，明確標示可踩頭的破綻窗口 */
      for (let i = 0; i < 3; i++) {
        const sa = t * 5 + i * (TAU / 3);
        starIcon(ctx, Math.cos(sa) * bw * 0.52, hy - bh * 0.52 + Math.sin(sa) * bh * 0.13, 8, '#ffd23f');
      }
    }
    ctx.restore();
  } else {
    /* 未知類型：保底小紫球 */
    const bob = Math.abs(Math.sin(t * 4)) * 4;
    ctx.save();
    ctx.translate(cx, cy - bob);
    ctx.fillStyle = '#a58ae0';
    ctx.beginPath();
    ctx.arc(0, -e.h / 2, Math.min(e.w, e.h) / 2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    eye(-e.w * 0.12, -e.h * 0.55, 4.5, 0.3);
    eye(e.w * 0.12, -e.h * 0.55, 4.5, 0.3);
    ctx.restore();
  }

  /* 受傷閃白 */
  if (e.flash > 0) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, e.flash)) * 0.85;
    ctx.fillStyle = '#ffffff';
    if (e.type === 'boss') {
      ctx.beginPath();
      ctx.ellipse(cx, cy - e.h * 0.55, e.w * 0.55, e.h * 0.55, 0, 0, TAU);
      ctx.fill();
    } else if (flying) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, e.w * 0.55, e.h * 0.55, 0, 0, TAU);
      ctx.fill();
    } else {
      rr(ctx, e.x - 2, e.y - e.h * 0.25, e.w + 4, e.h * 1.25, 10);
      ctx.fill();
    }
    ctx.restore();
  }
}

/* ----------------------------------------
   道具：banana / heart / star（中心點、上下浮動）
   ---------------------------------------- */
function drawItem(ctx, it, t) {
  const OUT = 'rgba(45,32,60,0.85)';
  const TAU = Math.PI * 2;
  const tt = it.t || 0;
  const sz = it.r || it.s || 12;
  const x = it.x, y = it.y + Math.sin(tt * 3) * 4;
  ctx.save();
  ctx.lineJoin = 'round';

  if (it.type === 'banana' || it.type === 'goldbanana') {
    const gold = it.type === 'goldbanana';
    if (gold) { /* 金香蕉：脈動光暈＋旋轉閃光，讓玩家遠遠就注意到 */
      const R = 30 + Math.sin(tt * 4) * 4;
      const glow = ctx.createRadialGradient(x, y, 2, x, y, R * 1.8);
      glow.addColorStop(0, 'rgba(255,214,64,0.55)');
      glow.addColorStop(1, 'rgba(255,214,64,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - R * 1.8, y - R * 1.8, R * 3.6, R * 3.6);
    }
    ctx.translate(x, y);
    ctx.rotate(Math.sin(tt * 2) * 0.25);
    ctx.fillStyle = gold ? '#ffb923' : '#ffd93d';
    ctx.beginPath();
    ctx.arc(0, -sz * 0.55, sz * 1.25, Math.PI * 0.2, Math.PI * 0.8);
    ctx.arc(0, -sz * 0.9, sz, Math.PI * 0.8, Math.PI * 0.2, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    /* 兩端深色 */
    ctx.fillStyle = '#7a4a1f';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(sgn * sz * 0.91, -sz * 0.07, sz * 0.17, 0, TAU);
      ctx.fill();
    }
    /* 高光 */
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -sz * 0.9, sz * 1.08, Math.PI * 0.38, Math.PI * 0.62);
    ctx.stroke();
    if (gold) { /* 金身＋小星星閃光 */
      ctx.strokeStyle = 'rgba(255,165,0,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -sz * 0.9, sz * 1.08, Math.PI * 0.38, Math.PI * 0.62);
      ctx.stroke();
      ctx.fillStyle = '#fff3b0';
      for (let i = 0; i < 3; i++) {
        const a = tt * 2.4 + i * TAU / 3, sx = Math.cos(a) * sz * 1.7, sy = -sz * 0.5 + Math.sin(a) * sz * 0.9;
        const s2 = Math.max(2, 5 * (0.5 + 0.5 * Math.sin(tt * 5 + i * 2)));
        ctx.beginPath();
        ctx.moveTo(sx, sy - s2); ctx.lineTo(sx + s2 * 0.35, sy - s2 * 0.35); ctx.lineTo(sx + s2, sy); ctx.lineTo(sx + s2 * 0.35, sy + s2 * 0.35);
        ctx.lineTo(sx, sy + s2); ctx.lineTo(sx - s2 * 0.35, sy + s2 * 0.35); ctx.lineTo(sx - s2, sy); ctx.lineTo(sx - s2 * 0.35, sy - s2 * 0.35);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (it.type === 'heart') {
    const pu = 1 + Math.sin(tt * 4) * 0.08;
    ctx.translate(x, y);
    ctx.scale(pu, pu);
    ctx.fillStyle = '#ff6b9d';
    ctx.beginPath();
    ctx.moveTo(0, sz);
    ctx.bezierCurveTo(-sz * 1.4, sz * 0.15, -sz * 1.15, -sz * 1.05, 0, -sz * 0.35);
    ctx.bezierCurveTo(sz * 1.15, -sz * 1.05, sz * 1.4, sz * 0.15, 0, sz);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(-sz * 0.36, -sz * 0.36, sz * 0.24, sz * 0.16, -0.6, 0, TAU);
    ctx.fill();
  } else if (it.type === 'barrel') {
    /* TNT 木桶：木板圓桶 + 紅色 TNT 標籤；點火後閃爍冒煙 */
    const lit = it.fuse != null;
    ctx.save();
    ctx.translate(x, y);
    if (lit) ctx.rotate(Math.sin(t * 40) * 0.035);
    /* 主體 */
    ctx.fillStyle = '#b07a45';
    rr(ctx, -21, -26, 42, 52, 9);
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    /* 垂直木板紋 */
    ctx.strokeStyle = 'rgba(90,55,25,0.5)';
    ctx.lineWidth = 2;
    for (const vx of [-10.5, 0, 10.5]) {
      ctx.beginPath();
      ctx.moveTo(vx, -24);
      ctx.lineTo(vx, 24);
      ctx.stroke();
    }
    /* 金屬箍 */
    ctx.fillStyle = '#5d4a68';
    ctx.fillRect(-21, -15, 42, 7);
    ctx.fillRect(-21, 12, 42, 7);
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 2;
    ctx.strokeRect(-21, -15, 42, 7);
    ctx.strokeRect(-21, 12, 42, 7);
    /* TNT 標籤 */
    ctx.fillStyle = lit ? (Math.sin(t * 30) > 0 ? '#ff4757' : '#ff6b81') : '#e63b3b';
    rr(ctx, -16, -7, 32, 15, 3);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TNT', 0, 4);
    /* 頂部引信 */
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.quadraticCurveTo(5, -34, 11, -33);
    ctx.stroke();
    if (lit) { /* 火花 */
      ctx.fillStyle = '#ffd23f';
      for (let i = 0; i < 3; i++) {
        const a2 = Math.sin(t * 37 + i * 2.1) * 9, b2 = -33 + Math.cos(t * 43 + i * 1.7) * 6;
        ctx.beginPath();
        ctx.arc(11 + a2 * 0.5, b2, 2.6, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  } else if (it.type === 'balloon') {
    /* 汽球：碰到就 pop，多彩色＋小繩子（不由 tt 的共同浮動外加搖擺） */
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(tt * 1.7) * 0.1);
    ctx.strokeStyle = OUT; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 16);
    ctx.quadraticCurveTo(4, 22, 0, 28); ctx.stroke();
    ctx.fillStyle = '#ff6b9d';
    ctx.beginPath(); ctx.ellipse(0, -4, 16, 19, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.moveTo(-4, 13); ctx.lineTo(4, 13); ctx.lineTo(0, 19); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(-6, -11, 4.5, 7, -0.4, 0, TAU); ctx.fill();
    ctx.restore();
  } else if (it.type === 'bigstar') {
    /* 幸運大星星：優先用形象表的星星貼圖，光暈＋脈動 */
    const pu = 1 + Math.sin(tt * 2.6) * 0.09;
    const R = 26 * pu;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, R * 2.6);
    glow.addColorStop(0, 'rgba(255,224,102,0.55)');
    glow.addColorStop(1, 'rgba(255,224,102,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - R * 2.6, y - R * 2.6, R * 5.2, R * 5.2);
    ctx.translate(x, y);
    ctx.rotate(Math.sin(tt * 1.4) * 0.16);
    const img = (typeof MonkeyArt !== 'undefined' && MonkeyArt.ready) ? MonkeyArt.get('propStar') : null;
    if (img) {
      const sc = (R * 2.6) / img.height;
      ctx.drawImage(img, -img.width * sc / 2, -img.height * sc / 2, img.width * sc, img.height * sc);
    } else {
      ctx.fillStyle = '#ffd93d';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 ? R * 0.47 : R;
        const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else {
    /* star：先畫 radial 光暈，再畫五角星 */
    const pu = 1 + Math.sin(tt * 3) * 0.1;
    const R = sz * pu;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, R * 2.2);
    glow.addColorStop(0, 'rgba(255,224,102,0.5)');
    glow.addColorStop(1, 'rgba(255,224,102,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - R * 2.2, y - R * 2.2, R * 4.4, R * 4.4);
    ctx.translate(x, y);
    ctx.rotate(Math.sin(tt * 1.6) * 0.3);
    ctx.fillStyle = '#ffd93d';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? R * 0.47 : R;
      const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.arc(-R * 0.16, -R * 0.14, R * 0.13, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/* ----------------------------------------
   過關旗：大星星隨 raised 升起、旗面飄動
   ---------------------------------------- */
function drawFlag(ctx, f, t, raised) {
  const OUT = 'rgba(45,32,60,0.85)';
  const TAU = Math.PI * 2;
  const r2 = Math.max(0, Math.min(1, raised || 0));
  const H = 120;
  const x = f.x, y = f.y;
  ctx.save();
  ctx.lineJoin = 'round';
  /* 旗桿與頂珠 */
  ctx.fillStyle = '#c9a15f';
  rr(ctx, x - 3.5, y - H, 7, H, 3.5);
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffd93d';
  ctx.beginPath();
  ctx.arc(x, y - H - 5, 6.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  /* 旗面（飄動） */
  const fw = 64, fh = 44;
  const fy = y - H + 4;
  const wv = Math.sin(t * 6) * 4;
  const wv2 = Math.sin(t * 6 + 1.2) * 4;
  ctx.fillStyle = '#ff6b9d';
  ctx.beginPath();
  ctx.moveTo(x + 3, fy);
  ctx.quadraticCurveTo(x + fw * 0.5, fy - 4 + wv, x + fw, fy + wv);
  ctx.lineTo(x + fw, fy + fh + wv2);
  ctx.quadraticCurveTo(x + fw * 0.5, fy + fh + 4 + wv2 * 0.5, x + 3, fy + fh);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 3;
  ctx.stroke();
  /* 大星星升起 */
  const sy = fy + fh - 8 - r2 * (fh - 22);
  const glow = ctx.createRadialGradient(x + fw * 0.5, sy, 2, x + fw * 0.5, sy, 26);
  glow.addColorStop(0, 'rgba(255,224,102,' + (0.35 + r2 * 0.35).toFixed(3) + ')');
  glow.addColorStop(1, 'rgba(255,224,102,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x + fw * 0.5 - 26, sy - 26, 52, 52);
  const R = 11 + r2 * 3;
  ctx.fillStyle = '#ffd93d';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5 + Math.sin(t * 3) * 0.08;
    const rad = i % 2 ? R * 0.47 : R;
    const px = x + fw * 0.5 + Math.cos(a) * rad, py = sy + Math.sin(a) * rad;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 3;
  ctx.stroke();
  /* 升到頂的小亮點 */
  if (r2 > 0.95) {
    ctx.fillStyle = '#ffffff';
    const sp = (t * 7) % 3;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + t * 2;
      ctx.beginPath();
      ctx.arc(x + fw * 0.5 + Math.cos(a) * (R + 7), sy + Math.sin(a) * (R + 7), 1.6 + sp * 0.5, 0, TAU);
      ctx.fill();
    }
  }
  /* 底座 */
  ctx.fillStyle = '#a9825a';
  ctx.beginPath();
  ctx.ellipse(x, y, 16, 5, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

/* ----------------------------------------
   粒子：alpha 依 life/maxLife 淡出
   ---------------------------------------- */
function drawSaw(ctx, sw, t) { /* 移動鋸片：虛線軌道 + 旋轉鋸齒 */
  const TAU2 = Math.PI * 2;
  const OUT = '#3a2b45';
  const dir = Math.cos(t * sw.speed + sw.phase) >= 0 ? 1 : -1;
  ctx.save();
  ctx.strokeStyle = 'rgba(70,50,80,0.5)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(sw.baseX - sw.amp, sw.y + sw.r + 4);
  ctx.lineTo(sw.baseX + sw.amp, sw.y + sw.r + 4);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.translate(sw.x, sw.y);
  ctx.rotate(t * 7 * dir);
  ctx.fillStyle = '#cfd6e4';
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  const teeth = 12;
  for (let i = 0; i < teeth; i++) {
    const a1 = (i / teeth) * TAU2, a2 = ((i + 0.5) / teeth) * TAU2, a3 = ((i + 1) / teeth) * TAU2;
    ctx.lineTo(Math.cos(a1) * sw.r, Math.sin(a1) * sw.r);
    ctx.lineTo(Math.cos(a2) * (sw.r + 7), Math.sin(a2) * (sw.r + 7));
    ctx.lineTo(Math.cos(a3) * sw.r, Math.sin(a3) * sw.r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#8f9bb3';
  ctx.beginPath();
  ctx.arc(0, 0, sw.r * 0.55, 0, TAU2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff5c7a';
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, TAU2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
function drawParticle(ctx, p) {
  const TAU = Math.PI * 2;
  const life = p.life == null ? 1 : p.life;
  const max = p.maxLife || 1;
  const a = Math.max(0, Math.min(1, life / max));
  const x = p.x, y = p.y;
  const size = p.size || 4;
  ctx.save();
  if (p.kind === 'dust') {
    ctx.globalAlpha = a * 0.55;
    ctx.fillStyle = p.color || '#e8e4f0';
    ctx.beginPath();
    ctx.arc(x, y, size * (1 + (1 - a) * 1.8), 0, TAU);
    ctx.fill();
  } else if (p.kind === 'spark') {
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color || '#ffe066';
    ctx.beginPath(); ctx.arc(x, y, size * (0.5 + a * 0.5), 0, TAU); ctx.fill();
    ctx.globalAlpha = a * 0.4;
    ctx.beginPath(); ctx.arc(x, y, size * (1.2 + a * 0.8), 0, TAU); ctx.fill();
  } else if (p.kind === 'pop') {
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color || '#ff6b9d';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.5, size * a), 0, TAU);
    ctx.fill();
    ctx.strokeStyle = p.color || '#ff6b9d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, size * (1.6 - a * 0.6) + 2, 0, TAU);
    ctx.stroke();
  } else if (p.kind === 'confetti') {
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.rotate(p.rot || 0);
    ctx.fillStyle = p.color || '#ff6b9d';
    ctx.fillRect(-size * 0.6, -size * 0.35, size * 1.2, size * 0.7);
  } else if (p.kind === 'leaf') {
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.rotate((p.rot || 0) + Math.sin(life * 6) * 0.6);
    ctx.fillStyle = p.color || '#5cc46a';
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 1.3, size * 0.6, 0, 0, TAU);
    ctx.fill();
  } else if (p.kind === 'firefly') {
    const tw = 0.5 + 0.5 * Math.sin(life * 18 + x);
    ctx.globalAlpha = a * (0.35 + tw * 0.65);
    const baseColor = p.color || '#7ee8fa';
    const r = size * 2.6;
    ctx.drawImage(getFireflySprite(baseColor), x - r, y - r, r * 2, r * 2);
    ctx.fillStyle = '#eaffff';
    ctx.beginPath();
    ctx.arc(x, y, size * 0.4, 0, TAU);
    ctx.fill();
  } else if (p.kind === 'wind') {
    ctx.globalAlpha = a * 0.7;
    ctx.fillStyle = p.color || '#ffffff';
    rr(ctx, x - size * 2.2, y - 1.6, size * 4.4 * (0.4 + a * 0.6), 3.2, 1.6);
    ctx.fill();
  } else if (p.kind === 'ember') {
    ctx.globalAlpha = a * (0.6 + 0.4 * Math.sin(life * 22));
    ctx.fillStyle = p.color || '#ff9f43';
    ctx.beginPath(); ctx.arc(x, y, size * (0.5 + a * 0.5), 0, TAU); ctx.fill();
    ctx.globalAlpha = a * 0.35;
    ctx.beginPath(); ctx.arc(x, y, size * 1.8, 0, TAU); ctx.fill();
  } else if (p.kind === 'rain') {
    ctx.globalAlpha = a * 0.85;
    ctx.strokeStyle = p.color || '#6fc3ff';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const vx = p.vx || 0, vy = p.vy || 0;
    const vl = Math.hypot(vx, vy) || 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - (vx / vl) * size * 2.2, y - (vy / vl) * size * 2.2);
    ctx.stroke();
  } else if (p.kind === 'chunk') { /* 碎磚塊片：旋轉的小磚塊 */
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.rotate(p.rot || 0);
    ctx.fillStyle = p.color || '#c96f4a';
    const s = p.size || 12;
    rr(ctx, -s / 2, -s / 3, s, s * 0.66, 2);
    ctx.fill();
    ctx.restore();
  } else if (p.kind === 'ghost') { /* 衝刺殘影：猴子剪影 */
    ctx.globalAlpha = a * 0.75;
    ctx.translate(x, y);
    ctx.scale(p.face || 1, 1);
    ctx.lineCap = 'round';
    ctx.strokeStyle = p.color || '#8fe3ff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(-13, 6, 9, 0.4, 3.6); /* 尾巴 */
    ctx.stroke();
    ctx.fillStyle = p.color || '#8fe3ff';
    ctx.beginPath();
    ctx.ellipse(0, 3, 14, 16, 0, 0, TAU); /* 身體 */
    ctx.fill();
    ctx.globalAlpha = a * 0.4;
    ctx.fillStyle = '#eafcff';
    ctx.beginPath();
    ctx.ellipse(3, 7, 8, 10, 0, 0, TAU); /* 肚子 */
    ctx.fill();
    ctx.globalAlpha = a * 0.75;
    ctx.fillStyle = p.color || '#8fe3ff';
    ctx.beginPath();
    ctx.arc(2, -17, 11, 0, TAU); /* 頭 */
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-10, -17, 5, 0, TAU); /* 耳朵 */
    ctx.fill();
    ctx.beginPath();
    ctx.arc(14, -17, 5, 0, TAU);
    ctx.fill();
  } else if (p.kind === 'butterfly') {
    const flap = Math.abs(Math.sin(life * 22));
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.rotate(Math.sin(life * 3 + x * 0.01) * 0.3);
    ctx.fillStyle = p.color || '#ff9ff3';
    ctx.beginPath(); ctx.ellipse(-size * 0.55, 0, size * 0.62, size * (0.3 + flap * 0.55), -0.5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(size * 0.55, 0, size * 0.62, size * (0.3 + flap * 0.55), 0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(60,45,70,0.9)';
    ctx.beginPath(); ctx.ellipse(0, 0, size * 0.16, size * 0.5, 0, 0, TAU); ctx.fill();
  } else {
    /* shock：擴散圓環 */
    const prog = 1 - a;
    ctx.globalAlpha = a * 0.9;
    ctx.strokeStyle = p.color || '#ffffff';
    ctx.lineWidth = 1.5 + a * 2.5;
    ctx.beginPath();
    ctx.arc(x, y, size * (0.25 + prog * 1.5), 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/* ----------------------------------------
   文字（內建中文粗體字級、可選深色描邊）
   ---------------------------------------- */
function text(ctx, str, x, y, size, fill, align, stroke) {
  ctx.save();
  ctx.font = 'bold ' + size + 'px "PingFang TC","Microsoft JhengHei",sans-serif';
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  if (stroke) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size / 7);
    ctx.strokeStyle = stroke;
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = fill;
  ctx.fillText(str, x, y);
  ctx.restore();
}

/* ----------------------------------------
   HUD 小圖示
   ---------------------------------------- */
function heartIcon(ctx, x, y, s, color) {
  const OUT = 'rgba(45,32,60,0.85)';
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = color || '#ff6b9d';
  ctx.beginPath();
  ctx.moveTo(x, y + s);
  ctx.bezierCurveTo(x - s * 1.4, y + s * 0.15, x - s * 1.15, y - s * 1.05, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 1.15, y - s * 1.05, x + s * 1.4, y + s * 0.15, x, y + s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = Math.max(2, s * 0.22);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.ellipse(x - s * 0.38, y - s * 0.38, s * 0.24, s * 0.16, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function bananaIcon(ctx, x, y, s) {
  const OUT = 'rgba(45,32,60,0.85)';
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#ffd93d';
  ctx.beginPath();
  ctx.arc(x, y - s * 0.55, s * 1.2, Math.PI * 0.2, Math.PI * 0.8);
  ctx.arc(x, y - s * 0.9, s * 0.96, Math.PI * 0.8, Math.PI * 0.2, true);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = Math.max(2, s * 0.22);
  ctx.stroke();
  ctx.fillStyle = '#7a4a1f';
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + sgn * s * 0.91, y - s * 0.07, s * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function starIcon(ctx, x, y, s, color) {
  const OUT = 'rgba(45,32,60,0.85)';
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = color || '#ffd93d';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? s * 0.47 : s;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = Math.max(2, s * 0.2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.arc(x - s * 0.16, y - s * 0.14, s * 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ----------------------------------------
   暗角
   ---------------------------------------- */
function drawVignette(ctx, alpha) {
  const a2 = alpha == null ? 0.35 : alpha;
  const cw = (ctx.canvas && ctx.canvas.width) || 800;
  const ch = (ctx.canvas && ctx.canvas.height) || 480;
  const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.36, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
  g.addColorStop(0, 'rgba(18,10,32,0)');
  g.addColorStop(1, 'rgba(18,10,32,' + a2 + ')');
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, cw, ch);
  ctx.restore();
}

/* ----------------------------------------
   藤蔓（可攀爬）：與 climb 幀內建藤蔓同風格的綠色藤條＋葉片
   ---------------------------------------- */
function drawVine(ctx, v, t) {
  const TAU2 = Math.PI * 2;
  const x = v.x, top = v.y1 - 14, bot = v.y2 + 14;
  const sway = Math.sin(t * 1.1 + x * 0.01) * 5;
  ctx.save();
  ctx.lineCap = 'round';
  /* 主藤（微彎） */
  ctx.strokeStyle = '#2f8f3e';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.quadraticCurveTo(x + sway, (top + bot) / 2, x + sway * 0.4, bot);
  ctx.stroke();
  ctx.strokeStyle = '#4cc25c';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.quadraticCurveTo(x + sway, (top + bot) / 2, x + sway * 0.4, bot);
  ctx.stroke();
  /* 節點葉片 */
  const n = Math.max(2, Math.round((bot - top) / 64));
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const ly = top + (bot - top) * k;
    const lx = x + sway * (1 - Math.abs(0.5 - k) * 2) * (1 - k * 0.6);
    for (const side of [-1, 1]) {
      const fl = Math.sin(t * 2 + i * 1.7 + (side > 0 ? 0 : 2.1)) * 0.16;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(side * (1.15 + fl));
      ctx.fillStyle = i % 2 ? '#57c95f' : '#3fae4e';
      ctx.beginPath();
      ctx.ellipse(13, 0, 13, 5.6, 0, 0, TAU2);
      ctx.fill();
      ctx.strokeStyle = '#1f7f45';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }
  /* 頂端嫩芽 */
  ctx.fillStyle = '#8ed081';
  ctx.beginPath();
  ctx.ellipse(x, top - 6, 7, 9, 0, 0, TAU2);
  ctx.fill();
  ctx.strokeStyle = '#1f7f45';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/* ----------------------------------------
   問號磚：用過變暗、被撞時向上彈跳
   ---------------------------------------- */
function drawQBlock(ctx, qb, t) {
  if (qb.gone) return;
  const x = qb.x, y = qb.y, w = qb.w, h = qb.h;
  const bump = qb.t > 0 ? Math.sin((1 - qb.t / 0.32) * Math.PI) * 10 : 0;
  ctx.save();
  ctx.translate(x, y - bump);
  if (qb.content === 'brick') { /* 可碎磚塊：紅磚錯縫紋 */
    ctx.fillStyle = '#c96f4a';
    rr(ctx, 0, 0, w, h, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(70,32,18,0.9)';
    ctx.lineWidth = 3.5;
    rr(ctx, 0, 0, w, h, 6); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,55,30,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, h / 3); ctx.lineTo(w, h / 3);
    ctx.moveTo(0, 2 * h / 3); ctx.lineTo(w, 2 * h / 3);
    ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h / 3);
    ctx.moveTo(w / 4, h / 3); ctx.lineTo(w / 4, 2 * h / 3);
    ctx.moveTo(3 * w / 4, h / 3); ctx.lineTo(3 * w / 4, 2 * h / 3);
    ctx.moveTo(w / 2, 2 * h / 3); ctx.lineTo(w / 2, h);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rr(ctx, 4, 4, w - 8, 9, 4); ctx.fill();
    if (qb.cache) { /* 藏寶磚：角落金色閃光 */
      const gl = (Math.sin(t * 4 + qb.x * 0.01) + 1) / 2;
      ctx.save();
      ctx.globalAlpha = 0.35 + gl * 0.65;
      ctx.fillStyle = '#ffd23f';
      const gx = w - 13, gy = 12, s = 4 + gl * 3;
      ctx.beginPath();
      ctx.moveTo(gx, gy - s); ctx.lineTo(gx + s * 0.35, gy - s * 0.35); ctx.lineTo(gx + s, gy); ctx.lineTo(gx + s * 0.35, gy + s * 0.35); ctx.lineTo(gx, gy + s); ctx.lineTo(gx - s * 0.35, gy + s * 0.35); ctx.lineTo(gx - s, gy); ctx.lineTo(gx - s * 0.35, gy - s * 0.35);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }
  ctx.fillStyle = qb.used ? '#b0883a' : '#f5b73f';
  rr(ctx, 0, 0, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,55,15,0.95)';
  ctx.lineWidth = 4;
  rr(ctx, 0, 0, w, h, 9);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  rr(ctx, 5, 5, w - 10, 12, 6);
  ctx.fill();
  /* 四角鉚釘 */
  ctx.fillStyle = 'rgba(90,55,15,0.8)';
  for (const [px, py] of [[9, 9], [w - 9, 9], [9, h - 9], [w - 9, h - 9]]) {
    ctx.beginPath(); ctx.arc(px, py, 3.4, 0, Math.PI * 2); ctx.fill();
  }
  if (!qb.used) {
    const pu = 1 + Math.sin(t * 3.4) * 0.06;
    ctx.save();
    ctx.translate(w / 2, h / 2 + 2);
    ctx.scale(pu, pu);
    ctx.fillStyle = '#fff8ea';
    ctx.font = 'bold 34px "PingFang TC","Microsoft JhengHei",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/* ----------------------------------------
   星星王座：石座＋星星凹槽；done 後星星發光歸位
   ---------------------------------------- */
function drawPedestal(ctx, pd, t) {
  const x = pd.x, y = pd.y;
  ctx.save();
  ctx.translate(x, y);
  /* 石座 */
  ctx.fillStyle = '#9aa3b8';
  rr(ctx, -30, -46, 60, 46, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(45,32,60,0.85)';
  ctx.lineWidth = 4;
  rr(ctx, -30, -46, 60, 46, 8);
  ctx.stroke();
  ctx.fillStyle = '#b8c1d4';
  rr(ctx, -38, -58, 76, 16, 7);
  ctx.fill();
  ctx.stroke();
  /* 凹槽裡的星星（歸位後旋轉發光） */
  const glow = ctx.createRadialGradient(0, -78, 2, 0, -78, pd.done ? 46 : 26);
  glow.addColorStop(0, pd.done ? 'rgba(255,224,102,0.75)' : 'rgba(255,224,102,0.22)');
  glow.addColorStop(1, 'rgba(255,224,102,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-50, -128, 100, 100);
  ctx.save();
  ctx.translate(0, -78 + Math.sin(t * 2.2) * 3);
  ctx.rotate(pd.done ? t * 0.8 : 0.12);
  ctx.fillStyle = pd.done ? '#ffd93d' : 'rgba(255,217,61,0.35)';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? 9 : 19;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(45,32,60,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}
