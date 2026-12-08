'use strict';
/* Round 17：C 鍵不再衝刺、踐踏側撞、連踩彈跳成長 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g("Game.lvl.plats = [{x:0,y:460,w:3000,h:40,ground:true,seed:1}]; Game.lvl.qblocks = []; Game.lvl.saws = []; Game.enemies = []; Game.items = []; Game.lvl.items = Game.items; Game.lvl.checkpoints = []; Game.projs = []; p = Game.player; Game.t = 0; Game.airStomps = 0");
  return h;
}
function placePlayer(h, x, y) {
  const p = h.Game.player;
  p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.inv = 0; p.dashT = 0; p.starT = 0; p.pounded = false;
  return p;
}

test('C 鍵只截圖不衝刺；K 鍵衝刺邊緣正常', () => {
  const h = reset();
  h.g('Input.reset()');
  h.key('KeyC');
  assert.equal(h.g('Input.dash'), false, '按 C 不應衝刺');
  assert.equal(h.g('Input.dashEdge'), false, '按 C 不應觸發衝刺邊緣');
  h.key('KeyK');
  assert.equal(h.g('Input.dash'), true);
  assert.equal(h.g('Input.dashEdge'), true, '按 K 應觸發衝刺');
  h.key('KeyK', false);
  assert.equal(h.g('Input.dash'), false);
});

test('踐踏側撞：空中踐踏撞到敵人側面也消滅，一般側撞則扣血', () => {
  const h = reset();
  const p = placePlayer(h, 470, 396); /* feet 460，對蝸牛 (500,422) 為側撞高度 */
  p.vy = 1000; p.pounded = true;
  h.g("victim = makeEnemy('snail', 500, 422); Game.enemies.push(victim)");
  const hearts = h.g('Game.run.hearts');
  h.g('Game.touchEnemies()');
  assert.equal(h.g('victim.alive'), false, '踐踏側撞應消滅敵人');
  assert.equal(h.g('Game.run.hearts'), hearts, '不應扣血');
  /* 對照組：同位置非踐踏側撞扣血 */
  const h2 = reset();
  const p2 = placePlayer(h2, 470, 396);
  p2.vy = 1000; p2.pounded = false;
  h2.g("victim2 = makeEnemy('snail', 500, 422); Game.enemies.push(victim2)");
  const hearts2 = h2.g('Game.run.hearts');
  h2.g('Game.touchEnemies()');
  assert.equal(h2.g('victim2.alive'), true, '非踐踏側撞敵人存活');
  assert.ok(h2.g('Game.run.hearts') < hearts2, '非踐踏側撞應扣血');
});

test('連踩彈跳成長：空中連擊第二次起彈跳逐次增強', () => {
  const h = reset();
  h.g('Input.jump = false');
  const p = placePlayer(h, 300, 375);
  p.vy = 300;
  h.g("s1 = makeEnemy('snail', 300, 422); Game.enemies.push(s1)");
  h.g('Game.touchEnemies()');
  const vy1 = h.Game.player.vy;
  assert.ok(vy1 < 0, `第一次踩頭應彈起（vy=${vy1}）`);
  assert.equal(h.Game.airStomps, 1);
  /* 第二隻：airStomps=1 時彈跳應更強 */
  placePlayer(h, 600, 375);
  h.Game.player.vy = 300;
  h.g("s2 = makeEnemy('snail', 600, 422); Game.enemies.push(s2)");
  h.g('Game.touchEnemies()');
  const vy2 = h.Game.player.vy;
  assert.ok(vy2 < vy1, `第二次彈跳應更強：${vy2} < ${vy1}`);
});
