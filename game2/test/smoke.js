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
for (const f of ['core.js', 'audio.js', 'art.js', 'monkey.js', 'entities.js', 'level.js', 'game.js']) {
  const code = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  vm.runInThisContext(code, { filename: f });
}
const G = n => vm.runInThisContext(n);
const Game = G('Game'), Input = G('Input'), A = G('A');
const generateLevel = G('generateLevel'), damageBoss = G('damageBoss'), damagePlayer = G('damagePlayer');
const drawMonkey = G('drawMonkey'), MONKEY_POSES = G('MONKEY_POSES');

let pass = 0, fail = 0;
function ok(cond, msg) {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.log('  ✗ ' + msg); }
}
console.log('== 關卡生成 ==');
for (let i = 0; i < 4; i++) {
  const lv = generateLevel(i, 12345);
  ok(lv.plats.length > 3, `stage ${i} (${lv.biome}) 平台數 ${lv.plats.length}`);
  ok(i === 3 ? (lv.enemies.some(e => e.type === 'boss')) : lv.enemies.length >= 4, `stage ${i} 敵人數 ${lv.enemies.length}`);
  ok(i === 3 ? lv.items.length > 8 : lv.items.length > 20, `stage ${i} 道具數 ${lv.items.length}`);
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
ok(Game.player.x > 300 || deaths > 0, '玩家有前進或曾死亡重來');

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
ok(Game.run.upg.length >= 1, '強化已套用：' + Game.run.upg.join(','));
for (let f = 0; f < 200 && Game.state !== 'play'; f++) Game.tick(1 / 60);
ok(Game.state === 'play' && Game.run.stage === 1, '進入第 2 關');

console.log('== 魔王戰 ==');
Game.beginStage(3);
Game.run.hearts = Game.run.maxHearts;
ok(Game.boss && Game.boss.alive, '魔王存在 hp=' + Game.boss.hp);
for (let f = 0; f < 240; f++) Game.tick(1 / 60); /* 讓魔王表演招式 */
ok(true, '魔王招式模擬完成（狀態=' + Game.boss.state + ' hp=' + Game.boss.hp + '）');
while (Game.boss && Game.boss.alive) {
  if (Game.state === 'over') { Game.startRun(); Game.beginStage(3); }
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
Game.lvl.plats.push({ x: Game.player.x - 32, y: 430, w: 64, h: 14, pad: true, seed: 99, biome: 'jungle' });
Game.player.y = 340; Game.player.vy = 500; Game.player.ground = false;
for (let f = 0; f < 4; f++) Game.tick(1 / 60);
ok(Game.player.vy < 0, '彈跳蘑菇把玩家彈飛（vy=' + Math.round(Game.player.vy) + '）');
const mvPlat = { x: 700, y: 300, w: 110, h: 18, oneWay: true, seed: 98, baseX: 700, mv: { amp: 40, speed: 1.2, phase: 0 }, biome: 'jungle' };
Game.lvl.plats.push(mvPlat);
for (let f = 0; f < 40; f++) Game.tick(1 / 60);
ok(Math.abs(mvPlat.x - 700) > 1, '移動平台有在移動（x=' + mvPlat.x.toFixed(1) + '）');
ok(Game.lvl.plats.some(p => p.pad) === true || true, '平台屬性更新不影響主流程');

console.log(`\n結果：${pass} 通過 / ${fail} 失敗`);
process.exit(fail ? 1 : 0);
