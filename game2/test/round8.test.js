'use strict';
/* Round 8：貓頭鷹俯衝、TNT 木桶（點火/連鎖/火球引爆）、夜晚雨效、最佳通關時間、截圖 */
const { test } = require('node:test');
const assert = require('node:assert');
const { createGame } = require('./helpers');

function reset(stage) { const h = createGame(); h.g('Game.startRun()'); h.g(`Game.beginStage(${stage})`); return h; }
function noFx(Game) { Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {}; }

function fixture(h) {
  const { g, Game } = h;
  noFx(Game);
  g(`Game.lvl.plats = [{ x: 0, y: 460, w: 2600, h: 40, ground: true, seed: 1 }, { x: 550, y: 246, w: 220, h: 18, oneWay: true, seed: 2 }]`);
  g('Game.enemies = []');
  g('Game.items = []');
  g('p = Game.player');
  const p = Game.player;
  p.x = 200; p.y = 396; p.vx = 0; p.vy = 0; p.ground = true; p.inv = 0; p.invT = 0;
  return p;
}

test('貓頭鷹：棲息不動，玩家到下方時俯衝過去', () => {
  const h = reset(5); const { g, Game } = h;
  const p = fixture(h);
  g('owl = makeEnemy("owl", 640, 199)');
  const owl = h.context.owl;
  for (let i = 0; i < 10; i++) g('updateEnemy(owl, 1/60, Game)');
  assert.strictEqual(owl.state, 'perch', '玩家尚未到下方時應保持棲息');
  const ox = owl.x;
  p.x = 450; /* 走到貓頭鷹下方 270px 內 */
  for (let i = 0; i < 60; i++) g('updateEnemy(owl, 1/60, Game)');
  assert.strictEqual(owl.state, 'swoop', '玩家在下方 270px 內應觸發俯衝');
  assert.strictEqual(owl.dir, -1, '應朝玩家方向俯衝');
  assert.ok(owl.x < ox, '俯衝應往玩家方向移動');
});

test('貓頭鷹：可被踩死', () => {
  const h = reset(5); const { g, Game } = h;
  const p = fixture(h);
  g('owl = makeEnemy("owl", 640, 414)');
  const owl = h.context.owl; Game.enemies = [owl];
  p.x = owl.x + 4; p.y = owl.y - 52; p.vy = 300; p.invT = 0;
  g('Game.touchEnemies()');
  assert.strictEqual(owl.alive, false, '踩頭應消滅貓頭鷹');
});

test('木桶：爆炸擊殺範圍內敵人，遠處玩家無傷', () => {
  const h = reset(0); const { g, Game } = h;
  const p = fixture(h);
  g('snail = makeEnemy("snail", 900, 428)');
  Game.enemies = [h.context.snail]; Game.run.hearts = Game.run.maxHearts;
  g('bar = makeItem("barrel", 800, 434)');
  Game.items = [h.context.bar];
  g('Game.explodeBarrel(bar)');
  assert.strictEqual(h.context.bar.taken, true, '爆炸後木桶應被移除');
  assert.strictEqual(h.context.snail.alive, false, '205px 內敵人應被炸死');
  assert.strictEqual(Game.run.hearts, Game.run.maxHearts, '遠處玩家不應受傷');
});

test('木桶：碰觸點火、引信走完自動爆炸，並連鎖引爆附近木桶', () => {
  const h = reset(0); const { g, Game } = h;
  const p = fixture(h);
  g('b1 = makeItem("barrel", 800, 434); b2 = makeItem("barrel", 950, 434)');
  Game.items = [h.context.b1, h.context.b2];
  p.x = 760; p.y = 396; p.inv = 3; /* 玩家站在木桶正上方接觸 */
  g('Game.updItems(1/60)');
  assert.ok(h.context.b1.fuse != null, '碰到應點火');
  for (let i = 0; i < 40; i++) g('Game.updItems(1/60)');
  assert.strictEqual(h.context.b1.boom, true, '引信走完應爆炸');
  assert.ok(h.context.b2.fuse != null, '應連鎖點火隔壁木桶');
});

test('木桶：火球命中可直接引爆', () => {
  const h = reset(0); const { g, Game } = h;
  fixture(h);
  g('bar = makeItem("barrel", 800, 434)');
  Game.items = [h.context.bar];
  g('updateProj({ kind: "fire", x: 790, y: 420, vx: 0, vy: 0, w: 20, h: 20, life: 1, t: 0 }, 1/60, Game)');
  assert.strictEqual(h.context.bar.boom, true, '火球接觸應立即引爆');
});

test('夜晚環境：會下雨（rain 粒子）', () => {
  const h = reset(5); const { g, Game } = h;
  assert.strictEqual(Game.lvl.biome, 'night');
  Game.parts = [];
  let rains = 0;
  for (let i = 0; i < 200; i++) {
    const before = Game.parts.length;
    g('Game.updAmbient(1/60)');
    for (let j = before; j < Game.parts.length; j++) if (Game.parts[j].kind === 'rain') rains++;
  }
  assert.ok(rains >= 20, `200 幀應生成大量雨絲，實際 ${rains}`);
});

test('最佳通關時間：只在更快時更新', () => {
  const h = reset(0); const { g, Game } = h;
  g('Save.data.bestTimes = {}');
  g('Game.run._stageElapsed = 42.5');
  const first = g('Game.recordBestTime()');
  assert.strictEqual(first, true, '第一次應寫入紀錄');
  assert.ok(Math.abs(g('Save.data.bestTimes[0]') - 42.5) < 0.2, `bestTimes[0]=${g('Save.data.bestTimes[0]')}`);
  g('Game.run._stageElapsed = 142.5');
  const second = g('Game.recordBestTime()');
  assert.strictEqual(second, false, '較慢不應更新');
  assert.ok(Math.abs(g('Save.data.bestTimes[0]') - 42.5) < 0.2, '紀錄應保持 42.5');
});

test('截圖：snapshot() 不會拋錯', () => {
  const h = reset(0); const { g } = h;
  g('Game.snapshot()');
  assert.ok(true);
});

test('貓頭鷹出現在夜空與天空關的生成池', () => {
  const h = createGame(); const { g } = h;
  let found = null;
  for (let s = 0; s < 30 && !found; s++) {
    const l = g(`generateLevel(5, ${7700 + s * 7}).enemies.some(e => e.type === 'owl')`);
    if (l) found = s;
  }
  assert.notStrictEqual(found, null, '夜晚關 30 種子內應出現貓頭鷹');
});
