'use strict';
/* Round 13：金色稀有敵人、無傷通關獎勵、撞頂火花、敵人出場縮放 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g("Game.lvl.plats = [{x:0,y:460,w:3000,h:40,ground:true,seed:1}]; Game.lvl.qblocks = []; Game.lvl.saws = []; Game.enemies = []; Game.items = []; Game.lvl.items = Game.items; p = Game.player; Game.t = 0");
  return h;
}
function placePlayer(h, x, y) {
  const p = h.Game.player;
  p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.ground = true; p.inv = 0; p.dashT = 0; p.starT = 0;
  return p;
}

test('金色稀有敵人：生成時偶爾出現，且只有地面敵人、非魔王', () => {
  const h = reset();
  let golden = 0, badGolden = 0;
  for (const st of [0, 5]) for (let s = 0; s < 30; s++) {
    const lv = h.g(`generateLevel(${st}, ${3100 + s * 101})`);
    for (const e of lv.enemies) {
      if (e.golden) { golden++; if (e.fly || e.type === 'boss') badGolden++; }
    }
  }
  assert.ok(golden >= 1, `種子應至少有 1 隻金色敵人（實際 ${golden}）`);
  assert.equal(badGolden, 0, '飛行敵人與魔王不應變金色');
});

test('金色敵人擊殺獎勵：普通 +2，金色 +7', () => {
  const h = reset();
  const e1 = h.g("(() => { const e = makeEnemy('snail', 500, 422); Game.enemies.push(e); return e; })()");
  let b = h.g('Game.run.bananas');
  h.g('killEnemy(Game, Game.enemies[0])');
  assert.equal(h.g('Game.run.bananas') - b, 2, '普通敵人 +2');
  const e2 = h.g("(() => { const e = makeEnemy('snail', 700, 422); e.golden = true; Game.enemies.push(e); return e; })()");
  b = h.g('Game.run.bananas');
  h.g('killEnemy(Game, Game.enemies[1])');
  assert.equal(h.g('Game.run.bananas') - b, 7, '金色敵人 +7（2 + 額外 5）');
});

test('無傷通關獎勵：recordGrade 時 +15 香蕉且只發一次', () => {
  const h = reset(0);
  placePlayer(h, 300, 396);
  h.g('Game.run._stageHurt = false');
  const b = h.g('Game.run.bananas');
  h.g('Game.recordGrade()');
  assert.equal(h.g('Game.run.bananas') - b, 15, '無傷應 +15');
  assert.equal(h.g('Game.clearGrade.bonus'), 15);
  h.g('Game.recordGrade()');
  assert.equal(h.g('Game.run.bananas') - b, 15, '重複呼叫不應重複發獎');
  const h2 = reset(0);
  h2.g('Game.run._stageHurt = true');
  const b2 = h2.g('Game.run.bananas');
  h2.g('Game.recordGrade()');
  assert.equal(h2.g('Game.run.bananas') - b2, 0, '受傷通關無獎勵');
});

test('撞頂火花：用力跳起來撞天花板會噴出金色星火', () => {
  const h = reset();
  const bursts = [];
  h.Game.burst = (x, y, n, c, k) => bursts.push({ x, y, n, c, k });
  h.g("Game.lvl.plats.push({x:600,y:310,w:220,h:24,seed:3})");
  const p = placePlayer(h, 650, 396);
  h.g('Input.jp = true');
  h.g('updatePlayer(p, 1/60, Game)');
  h.g('Input.jp = false');
  for (let i = 0; i < 40; i++) h.g('updatePlayer(p, 1/60, Game)');
  const bonk = bursts.find(b => b.c === '#ffd23f');
  assert.ok(bonk, `應有撞頂星火（bursts=${JSON.stringify(bursts.slice(0, 3))}）`);
  assert.ok(Math.abs(bonk.y - 334) < 30, `火花位置應在天花板下緣附近（y=${bonk.y}）`);
});

test('敵人出場縮放：spawnScale 由 0 放大到 1，老敵人（未計時）視為全尺寸', () => {
  const h = reset();
  h.g("en = makeEnemy('snail', 500, 422); Game.enemies.push(en)");
  const e = h.g('en');
  assert.equal(h.g('spawnScale(en)'), 1, '隨機敵人 age=null 應為全尺寸');
  e.age = 0;
  assert.equal(h.g('spawnScale(en)'), 0);
  e.age = 0.125;
  assert.equal(h.g('spawnScale(en)'), 0.5);
  e.age = 0.3;
  assert.equal(h.g('spawnScale(en)'), 1);
  /* updPlay 會逐幀累積 age */
  h.g("en2 = makeEnemy('snail', 900, 422); Game.enemies.push(en2)");
  const e2 = h.g('en2');
  const p = placePlayer(h, 300, 396);
  p.inv = 5;
  for (let i = 0; i < 15; i++) h.g('Game.updPlay(1/60)');
  assert.ok(e2.age > 0.15, `age 應累積（實際 ${e2.age}）`);
});
