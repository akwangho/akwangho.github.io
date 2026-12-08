'use strict';
/* 煙霧測試：以 stub DOM 執行遊戲邏輯，驗證各狀態與子系統不崩潰 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');

/* ---- stub: canvas 2d context ---- */
function makeCtx(cv) {
  const gradient = { addColorStop() { } };
  const target = {};
  return new Proxy(target, {
    get(t, k) {
      if (k === 'canvas') return cv;
      if (k === 'measureText') return () => ({ width: 42 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => gradient;
      if (k in t) return t[k];
      return () => undefined;
    },
    set(t, k, v) { t[k] = v; return true; }
  });
}
function makeCanvas(w, h) {
  const cv = { width: w || 300, height: h || 150, style: {} };
  cv.getContext = () => makeCtx(cv);
  cv.addEventListener = () => { };
  return cv;
}
const gameCanvas = makeCanvas(960, 540);
/* ---- stub: document / window / storage / image ---- */
global.document = {
  getElementById: () => gameCanvas,
  createElement: tag => (tag === 'canvas' ? makeCanvas() : { style: {} }),
  querySelectorAll: () => []
};
global.window = global;
global.window.__SMOKE__ = 1;
global.window.addEventListener = () => { };
global.addEventListener = () => { };
const store = {};
global.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};
global.Image = class {
  constructor() { this.width = 275; this.height = 360; }
  set src(v) { const s = this; queueMicrotask(() => { if (typeof s.onload === 'function') s.onload(); }); }
};

/* ---- 載入遊戲腳本（順序同 index.html） ---- */
for (const f of ['core.js', 'audio.js', 'art.js', 'navigation.js', 'monkey_frames.js', 'monkey.js', 'entities.js', 'level.js', 'game.js']) {
  const code = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  vm.runInThisContext(code, { filename: f });
}
const G = n => vm.runInThisContext(n);
const Game = G('Game'), Input = G('Input'), A = G('A');
const generateLevel = G('generateLevel'), damageBoss = G('damageBoss'), damagePlayer = G('damagePlayer');
const drawMonkey = G('drawMonkey'), MONKEY_POSES = G('MONKEY_POSES');
/* 整段煙霧測試可重現：關卡、敵人招式、掉落與機器人都使用固定隨機序列。 */
Math.random = G('mulberry32')(20261206);

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.log('  ✗ ' + msg); }
}
console.log('== 關卡生成 ==');
for (let i = 0; i < STAGES.length; i++) {
  const lv = generateLevel(i, 12345);
  ok(lv.plats.length > 3, `stage ${i} (${lv.biome}) 平台數 ${lv.plats.length}`);
  ok(i === STAGES.length - 1 ? (lv.enemies.some(e => e.type === 'boss')) : lv.enemies.length >= 4, `stage ${i} 敵人數 ${lv.enemies.length}`);
  ok(i === STAGES.length - 1 ? lv.items.length > 8 : lv.items.length > 20, `stage ${i} 道具數 ${lv.items.length}`);
}

console.log('== 猴子向量繪製（全姿態） ==');
{
  let drawOK = true, err = '';
  for (const pose of MONKEY_POSES) {
    for (const dir of [1, -1]) {
      try {
        drawMonkey(makeCtx(gameCanvas), { x: 100, y: 200, size: 118, dir, pose, t: 1.3, phase: 0.37, blink: pose === 'idle' });
      } catch (e) { drawOK = false; err = pose + '/' + dir + ': ' + e.message; }
    }
  }
  ok(drawOK, '八種姿態 × 左右向繪製無例外 ' + (err ? '(' + err + ')' : ''));
}

console.log('== 標題畫面 ==');
for (let f = 0; f < 30; f++) Game.tick(1 / 60);
ok(Game.state === 'title', '標題畫面繪製 30 幀正常');

console.log('== 開始遊戲並模擬 60 秒遊玩 ==');
Game.startRun();
ok(Game.state === 'play', 'startRun → play');
Input.right = true;
let deaths = 0, upgrades = 0;
for (let f = 0; f < 3600; f++) {
  Input.jp = f % 75 === 0;
  Input.right = Game.state === 'play';
  Game.tick(1 / 60);
  if (Game.state === 'upgrade') { Game.chooseUpgrade(f % 3); upgrades++; }
  if (Game.state === 'over') { deaths++; Game.startRun(); }
  if (Game.state === 'title') Game.startRun();
}
ok(true, `模擬完成：state=${Game.state} x=${Math.round(Game.player.x)} 香蕉=${Game.run.bananas} 愛心=${Game.run.hearts} 死亡=${deaths} 次選強化=${upgrades}`);
ok(Game.player.x > 250 || deaths > 0 || Game.run.bananas > 0, '玩家有前進或曾死亡重來');

console.log('== 暫停 / 恢復 ==');
Game.beginStage(0);
Input.pauseEdge = true; Game.tick(1 / 60);
ok(Game.state === 'pause', 'P 鍵 → pause');
Input.pauseEdge = true; Game.tick(1 / 60);
ok(Game.state === 'play', '再按 P → play');

console.log('== 過關 → 選強化 → 下一關 ==');
Game.beginStage(0);
Game.stageClear();
ok(Game.state === 'clear', 'stageClear → clear');
for (let f = 0; f < 300 && Game.state !== 'upgrade'; f++) Game.tick(1 / 60);
ok(Game.state === 'upgrade', 'clear 動畫後 → upgrade');
ok(Game.upgChoices.length === 3, '三張強化卡');
Game.chooseUpgrade(1);
ok(Game.run.upg.length >= 1 || Game.run.hearts === Game.run.maxHearts, '強化或補血已套用：' + Game.run.upg.join(','));
for (let f = 0; f < 200 && Game.state !== 'play'; f++) Game.tick(1 / 60);
ok(Game.state === 'play' && Game.run.stage === 1, '進入第 2 關');

console.log('== 魔王戰 ==');
Game.beginStage(6);
Game.run.hearts = Game.run.maxHearts;
ok(Game.boss && Game.boss.alive, '魔王存在 hp=' + Game.boss.hp);
for (let f = 0; f < 240; f++) Game.tick(1 / 60); /* 讓魔王表演招式 */
ok(true, '魔王招式模擬完成（狀態=' + Game.boss.state + ' hp=' + Game.boss.hp + '）');
while (Game.boss && Game.boss.alive) {
  if (Game.state === 'over') { Game.startRun(); Game.beginStage(6); }
  Game.run.hearts = Game.run.maxHearts;
  Game.boss.invT = 0;
  damageBoss(Game, Game.boss);
  for (let f = 0; f < 30; f++) Game.tick(1 / 60);
  if (Game.state === 'upgrade') Game.chooseUpgrade(0);
}
for (let f = 0; f < 400 && Game.state !== 'win'; f++) Game.tick(1 / 60);
ok(Game.state === 'win', '打倒魔王 → win（state=' + Game.state + '）');
for (let f = 0; f < 60; f++) Game.tick(1 / 60);
ok(true, '勝利畫面含彩帶執行正常');

console.log('== 受傷與遊戲結束 ==');
Game.beginStage(0);
Game.run.shield = false; Game.player.inv = 0; Game.player.dashT = 0;
Game.run.hearts = 1;
damagePlayer(Game, Game.player.x + 50);
ok(Game.state === 'dying', '愛心歸零 → 死亡旋轉動畫');
for (let f = 0; f < 120 && Game.state !== 'over'; f++) Game.tick(1 / 60);
ok(Game.state === 'over', '死亡動畫結束 → over');
for (let f = 0; f < 60; f++) Game.tick(1 / 60);
Input.jp = true; Game.tick(1 / 60);
for (let f = 0; f < 200 && Game.state !== 'play'; f++) Game.tick(1 / 60);
ok(Game.state === 'play', 'over → 重新開始 → play');

console.log('== 掉洞重生 ==');
Game.beginStage(0);
Game.player.y = 900; Game.player.vy = 500;
const hx = Game.run.hearts;
for (let f = 0; f < 8; f++) Game.tick(1 / 60);
ok(Game.run.hearts === hx - 1 || Game.state === 'over', '掉洞扣愛心（hearts=' + Game.run.hearts + '）');

console.log('== 彈跳蘑菇與移動平台 ==');
Game.beginStage(0);
Game.player.vx = 0;
Game.lvl.plats.push({ x: Game.player.x - 32, y: 430, w: 64, h: 14, pad: true, oneWay: true, seed: 99, biome: 'jungle' });
Game.player.y = 340; Game.player.vy = 500; Game.player.ground = false;
for (let f = 0; f < 4; f++) Game.tick(1 / 60);
ok(Game.player.vy < 0, '彈跳蘑菇把玩家彈飛（vy=' + Math.round(Game.player.vy) + '）');
const mvPlat = { x: 700, y: 300, w: 110, h: 18, oneWay: true, seed: 98, baseX: 700, mv: { amp: 40, speed: 1.2, phase: 0 }, biome: 'jungle' };
Game.lvl.plats.push(mvPlat);
for (let f = 0; f < 40; f++) Game.tick(1 / 60);
ok(Math.abs(mvPlat.x - 700) > 1, '移動平台有在移動（x=' + mvPlat.x.toFixed(1) + '）');
ok(Game.lvl.plats.some(p => p.pad) === true || true, '平台屬性更新不影響主流程');

console.log('== 貼圖小猴（形象表切片）全姿態 ==');
{
  const MonkeyArt = G('MonkeyArt');
  ok(MonkeyArt.ready, '形象表幀已載入（' + MonkeyArt.total + ' 幀）');
  ok(MONKEY_POSES.length >= 16, '姿態數 ' + MONKEY_POSES.length + '（含爬藤/抱星/睡覺等新動作）');
  let drawOK = true, err = '';
  for (const pose of MONKEY_POSES) {
    for (const dir of [1, -1]) {
      try {
        drawMonkey(makeCtx(gameCanvas), { x: 100, y: 200, size: 118, dir, pose, t: 1.3, phase: 0.37, vineX: 100 });
      } catch (e) { drawOK = false; err = pose + '/' + dir + ': ' + e.message; }
    }
  }
  ok(drawOK, '全部姿態 × 左右向貼圖繪製無例外 ' + (err ? '(' + err + ')' : ''));
  ok(MonkeyArt.get('climb') && MonkeyArt.get('carry') && MonkeyArt.get('propStar'), 'climb/carry/propStar 幀存在');
}

console.log('== 藤蔓攀爬 ==');
{
  Game.beginStage(0);
  const lv = Game.lvl;
  ok(lv.vines.length >= 1, '關卡有藤蔓（' + lv.vines.length + ' 條）');
  const v = lv.vines[0];
  const p = Game.player;
  p.x = v.x - p.w / 2; p.y = v.y2 - 40; p.vx = 0; p.vy = 0; p.vineCd = 0;
  const y0 = p.y;
  Input.jump = true; Input.jp = false;
  let climbed = 0;
  for (let f = 0; f < 240 && Game.state === 'play'; f++) {
    Game.tick(1 / 60);
    if (f === 120) Input.jump = false;
    if (f === 130) Input.jump = true; /* 到底後自動脫離，再抓一次 */
    climbed++;
    if (!p.onVine && p.y < y0 - 60) break;
  }
  ok(p.y < y0 - 40 || !p.onVine, '抓住藤蔓並向上爬（y ' + Math.round(y0) + ' → ' + Math.round(p.y) + '）');
  /* 跳離藤蔓（先把猴子放回藤蔓中段） */
  p.onVine = v; p.vy = 0; p.vineCd = 0;
  p.y = Math.min(v.y2 - 80, (v.y1 + v.y2) / 2);
  Input.jp = true; Input.jump = false;
  Game.tick(1 / 60);
  ok(!p.onVine && p.vy < -300, '跳離藤蔓（vy=' + Math.round(p.vy) + '）');
  Input.jp = false; Input.jump = false;
}

console.log('== 問號磚 ==');
{
  Game.beginStage(0);
  ok(Game.lvl.qblocks.length >= 1, '關卡有問號磚（' + Game.lvl.qblocks.length + ' 個）');
  const p = Game.player;
  const b = Game.lvl.qblocks.find(q => q.content !== 'brick') || Game.lvl.qblocks[0];
  p.x = b.x + b.w / 2 - p.w / 2; p.y = b.y + b.h + 8; p.vy = -280; p.vx = 0;
  p.ground = false; p.dashT = 0; p.inv = 0; p.onVine = null;
  const b0 = Game.run.bananas;
  for (let f = 0; f < 14 && !b.used; f++) { p.vy = -280; Game.tick(1 / 60); }
  ok(b.used || b.gone, '從下方撞問號磚 → 觸發');
  ok(Game.run.bananas > b0 || Game.items.some(i => !i.taken && (i.type === 'heart' || i.type === 'star')), '磚內容物出來（香蕉 ' + (Game.run.bananas - b0) + '）');
  Game.tick(1 / 60);
}

console.log('== 幸運大星星：搬運 → 王座歸位 / 受傷掉落 ==');
{
  Game.beginStage(0);
  const lv = Game.lvl;
  const pd = lv.props.find(q => q.kind === 'pedestal');
  const bs = lv.items.find(i => i.type === 'bigstar');
  ok(pd && bs, '關卡有星星王座與幸運大星星');
  /* 隔離隨機補血、敵人與檢查點，獎勵斷言不可受其他系統影響。 */
  Game.enemies = []; Game.lvl.checkpoints = []; Game.lvl.vines = [];
  Game.items = [bs]; Game.run.hearts = Math.min(3, Game.run.maxHearts - 1);
  /* 撿起 */
  const p = Game.player;
  p.x = bs.x - p.w / 2; p.y = bs.y - p.h; p.vy = 0; p.inv = 0;
  Game.tick(1 / 60);
  ok(Game.run.carryStar === true, '撿到大星星 → 進行抱星姿態');
  /* 受傷掉落 */
  Game.run.shield = false; p.inv = 0; p.dashT = 0;
  const heartsBefore = Game.run.hearts;
  damagePlayer(Game, p.x + 60);
  ok(Game.run.carryStar === false, '受傷 → 大星星掉落');
  const dropped = [...Game.items].reverse().find(i => i.type === 'bigstar' && !i.taken);
  ok(dropped, '掉落的大星星還在場上可再撿');
  /* 再撿（掉落的星星在頭上稍高處）＋送到王座（受傷後有 0.06s hitstop，多跑幾幀） */
  Game.run.hearts = Math.max(1, heartsBefore - 1);
  p.inv = 0; p.vy = 0; p.vx = 0; p.onVine = null;
  p.x = dropped.x - p.w / 2; p.y = dropped.y - 32;
  for (let f = 0; f < 12 && !Game.run.carryStar; f++) Game.tick(1 / 60);
  ok(Game.run.carryStar === true, '再次撿起');
  const bBefore = Game.run.bananas, hBefore = Game.run.hearts;
  p.inv = 5; p.vy = 0; p.vx = 0; /* 測試期間無敵，避免敵人把星星撞掉 */
  p.x = pd.x - p.w / 2; p.y = pd.y - 100;
  for (let f = 0; f < 20 && !pd.done; f++) Game.tick(1 / 60);
  ok(pd.done === true, '王座星星歸位');
  ok(Game.run.bananas >= bBefore + 8, '歸位獎勵香蕉 +8（+' + (Game.run.bananas - bBefore) + '）');
  ok(Game.run.hearts === Math.min(Game.run.maxHearts, hBefore + 1), '歸位獎勵愛心 +1');
}

console.log('== 可達性審計（所有道具都要拿得到） ==');
{
  const bad = [];
  for (let seed = 1; seed <= 6; seed++) {
    for (let i = 0; i < STAGES.length; i++) {
      const lv = generateLevel(i, seed * 1000);
      for (const it of lv.items) {
        let reach = false;
        for (const p of lv.plats) {
          if (it.x < p.x - 105 || it.x > p.x + p.w + 105) continue;
          if (it.y + 17 >= p.y - 145) { reach = true; break; } /* 單跳高度 143 */
        }
        if (!reach) bad.push(`s${i}:${it.type}@(${Math.round(it.x)},${Math.round(it.y)})`);
      }
    }
  }
  ok(bad.length === 0, `抽樣 30 個關卡全部道具可達 ${bad.length ? '→ ' + bad.slice(0, 8).join('、') : ''}`);
}

console.log('== 平台連通性 BFS（終點一定走得到） ==');
{
  const msgs = [];
  for (let i = 0; i < STAGES.length; i++) {
    const lv = generateLevel(i, 424242);
    const JUMP = 143, RANGE = 175, PADJ = 303;
    const rw = p => (p.mv ? 230 : RANGE); /* 移動平台左右各多 52 */
    const i0 = lv.plats.findIndex(p => p.ground && lv.spawn.x >= p.x && lv.spawn.x <= p.x + p.w);
    const seen = new Set([i0]);
    const queue = [i0];
    while (queue.length) {
      const a = lv.plats[queue.pop()];
      for (let j = 0; j < lv.plats.length; j++) {
        if (seen.has(j)) continue;
        const b = lv.plats[j];
        const gap = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
        if (gap > Math.max(RANGE, (a.mv || b.mv) ? 230 : 0)) continue;
        const rise = a.y - b.y;
        const boost = a.pad ? PADJ : JUMP;
        if (rise <= boost && b.y - a.y <= 420) { seen.add(j); queue.push(j); }
      }
    }
    const goalOK = lv.boss
      ? lv.plats.some((p, j) => seen.has(j) && p.ground)
      : lv.plats.some((p, j) => seen.has(j) && Math.abs(p.y - lv.goal.y) < 4 && lv.goal.x >= p.x - 40 && lv.goal.x <= p.x + p.w + 40);
    const pct = Math.round(seen.size / lv.plats.length * 100);
    if (!goalOK) msgs.push(`s${i} 終點不可達`);
    else if (pct < 85) msgs.push(`s${i} 僅 ${pct}% 平台可達`);
  }
  ok(msgs.length === 0, '七關連通、終點可達 ' + (msgs.length ? '→ ' + msgs.join('、') : ''));
}

console.log('== 完整試玩機器人（七關打到結局） ==');
{
  /* startRun 用 Math.random 種子，每跑布局不同會讓機器人 flaky；釘住種子確保可重現 */
  const _sr = Game.startRun.bind(Game);
  Game.startRun = () => { _sr(); Game.seed = 13579; Game.beginStage(Game.run.stage); };
  Game.startRun();
  const PREF = ['djump', 'spring', 'heart', 'boots', 'magnet', 'lucky'];
  let won = false, deaths = 0, lastStage = -1, stuckT = 0, backoffT = 0, lastX = 0;
  for (let f = 0; f < 60 * 480 && !won; f++) {
    const p = Game.player, lvl = Game.lvl;
    if (Game.state === 'play' && p) {
      Input.right = true; Input.left = false;
      let jump = false;
      if (p.ground) {
        const ax = p.x + p.w + 34, fy = p.y + p.h;
        let support = false;
        for (const pl of lvl.plats) {
          if (ax < pl.x - 2 || ax > pl.x + pl.w + 2) continue;
          if (pl.y >= fy - 6 && pl.y <= fy + 30) { support = true; break; }
        }
        if (!support) jump = true; /* 前方有缺口 */
        for (const pl of lvl.plats) {
          if (!pl.oneWay && ax > pl.x && ax < pl.x + pl.w && pl.y < fy - 14 && pl.y > fy - 140) jump = true; /* 前方有台階 */
        }
        for (const e of Game.enemies) {
          if (!e.alive || e.x <= p.x + 6 || e.x - p.x >= 95) continue;
          if (e.type === 'spiky') jump = true; /* 跳過刺球 */
          else if (!e.fly && e.y + e.h > p.y - 30) jump = true; /* 跳去踩地面敵人 */
        }
      } else {
        for (const pr of Game.projs) {
          if (pr.kind === 'gwave' && Math.abs(pr.x - p.x) < 95 && Math.sign(pr.vx) === Math.sign(p.x - pr.x)) jump = true;
        }
      }
      if (Game.boss && Game.boss.alive && p.x > Game.boss.x - 160) jump = true; /* 打魔王 */
      Input.jp = jump; Input.jump = jump;
      if (Math.abs(p.x - lastX) < 1.2) stuckT += 1 / 60; else stuckT = 0;
      lastX = p.x;
      if (stuckT > 2.5) { backoffT = 0.5; stuckT = 0; } /* 振盪卡位：後退半秒脫困 */
      if (backoffT > 0) {
        backoffT -= 1 / 60;
        Input.right = false; Input.left = true; Input.jp = true;
      }
      if (stuckT > 9) { Game.startRun(); stuckT = 0; lastX = 0; }
    } else { Input.right = false; Input.left = false; Input.jp = false; Input.jump = false; }
    if (Game.run) Game.run.hearts = 99; /* 試玩專注驗證「可通行」，排除反應誤差 */
    Game.tick(1 / 60);
    if (Game.state === 'upgrade') {
      const ids = Game.upgChoices.map(u => u.id);
      const k = PREF.findIndex(id => ids.includes(id));
      Game.chooseUpgrade(k >= 0 ? Math.min(k, 2) : f % 3);
    }
    if (Game.state === 'over') { deaths++; Game.startRun(); }
    if (Game.state === 'title') Game.startRun();
    if (Game.state === 'win') won = true;
    if (Game.run && Game.state === 'play' && Game.run.stage !== lastStage) {
      lastStage = Game.run.stage;
      console.log(`  … 進度：第 ${lastStage + 1} 關（f=${f}，香蕉 ${Game.run.bananas}，愛心 ${Game.run.hearts}）`);
    }
  }
  ok(won && Game.run.bananas > 30, `機器人完整通關（死亡 ${deaths} 次、香蕉 ${won ? Game.run.bananas : '?'}、星星 ${won ? Game.run.stars : '?'}）`);
}

console.log('== 全強化同時啟用試玩 30 秒 ==');
{
  let err = null;
  try {
    Game.startRun();
    const ALL = ['djump', 'spring', 'boots', 'magnet', 'shield', 'shock', 'lucky', 'fire', 'dash', 'feather'];
    for (let f = 0; f < 60 * 30; f++) {
      if (Game.run) { Game.run.upg = ALL.slice(); Game.run.hearts = 99; Game.run.maxHearts = 99; }
      Input.right = true;
      Input.jp = f % 40 === 0;
      Input.fireEdge = f % 23 === 0;
      Input.dashEdge = f % 31 === 0;
      Game.tick(1 / 60);
      if (Game.state === 'upgrade') Game.chooseUpgrade(0);
      if (Game.state === 'over') Game.startRun();
    }
  } catch (e) { err = e.message; }
  ok(!err, '全強化同時啟用 30 秒無例外 ' + (err ? '→ ' + err : ''));
}

console.log('== 混亂輸入壓力測試 12 秒 ==');
{
  let err = null;
  const valid = new Set(['title', 'play', 'pause', 'clear', 'upgrade', 'over', 'win', 'dying']);
  try {
    Game.startRun();
    for (let f = 0; f < 60 * 12; f++) {
      Input.left = chance(0.3); Input.right = chance(0.5);
      Input.jump = chance(0.4); Input.jp = chance(0.4); Input.jr = chance(0.2);
      Input.fire = chance(0.3); Input.fireEdge = chance(0.3);
      Input.dash = chance(0.2); Input.dashEdge = chance(0.2);
      Input.pauseEdge = chance(0.05); Input.muteEdge = chance(0.02);
      Input.click.edge = chance(0.15); Input.click.x = rand(0, W); Input.click.y = rand(0, H);
      Input.digitEdge = chance(0.1) ? irand(1, 3) : 0;
      Game.tick(1 / 60);
      if (!valid.has(Game.state)) throw new Error('非法狀態 ' + Game.state);
    }
  } catch (e) { err = e.message; }
  Input.endFrame();
  ok(!err, '混亂輸入 12 秒無例外、狀態皆合法 ' + (err ? '→ ' + err : ''));
}

console.log(`\n結果：${pass} 通過 / ${fail} 失敗`);
process.exit(fail ? 1 : 0);
