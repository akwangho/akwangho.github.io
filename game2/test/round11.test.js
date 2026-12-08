'use strict';
/* Round 11：頂磚殺敵、火球碎磚、星星無敵衝刺、魔王狂暴音樂加速 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g("Game.lvl.plats = [{x:0,y:460,w:3000,h:40,ground:true,seed:1}]; Game.lvl.qblocks = []; Game.lvl.saws = []; Game.enemies = []; Game.items = []; Game.lvl.items = Game.items; p = Game.player");
  return h;
}
function addBlock(h, content, x, y) {
  return h.g(`(() => { const qb = { x: ${x}, y: ${y}, w: 52, h: 52, used: false, t: 0, content: '${content}' };
    Game.lvl.qblocks.push(qb);
    Game.lvl.plats.push({ x: ${x}, y: ${y}, w: 52, h: 52, seed: 9, qb });
    return qb; })()`);
}
function placeOnBlock(h, qb) {
  const e = h.g(`(() => { const en = makeEnemy('snail', ${qb.x + 8}, 0); en.y = ${qb.y} - en.h; Game.enemies.push(en); return en; })()`);
  return e;
}
function jump(h, x, y) {
  const p = h.Game.player;
  p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.ground = true; p.inv = 0; p.dashT = 0; p.starT = 0;
  h.g('Input.jp = true');
  h.g('updatePlayer(p, 1/60, Game)');
  h.g('Input.jp = false');
  return p;
}
function frames(h, n) { for (let i = 0; i < n; i++) h.g('updatePlayer(p, 1/60, Game)'); }

test('頂磚殺敵：頭撞問號磚時，站磚上的蝸牛被震死', () => {
  const h = reset();
  const qb = addBlock(h, 'banana', 600, 332);
  const en = placeOnBlock(h, qb);
  jump(h, 603, 396);
  for (let i = 0; i < 40 && qb.used; i++) h.g('updatePlayer(p, 1/60, Game)');
  frames(h, 5);
  assert.equal(qb.used, true);
  assert.equal(en.alive, false, '磚上的敵人應被頂磚震死');
});

test('頂磚殺敵：頭撞磚塊時敵人被震死且磚塊碎裂', () => {
  const h = reset();
  const qb = addBlock(h, 'brick', 600, 332);
  const en = placeOnBlock(h, qb);
  jump(h, 603, 396);
  for (let i = 0; i < 40 && !qb.gone; i++) h.g('updatePlayer(p, 1/60, Game)');
  frames(h, 5);
  assert.equal(qb.gone, true);
  assert.equal(en.alive, false, '磚上的敵人應被震死');
});

test('遠處敵人不受頂磚影響：站在地面上的敵人不會死', () => {
  const h = reset();
  const qb = addBlock(h, 'banana', 600, 332);
  const en = h.g("(() => { const e2 = makeEnemy('snail', 900, 0); e2.y = 460 - e2.h; Game.enemies.push(e2); return e2; })()");
  jump(h, 603, 396);
  for (let i = 0; i < 40 && !qb.used; i++) h.g('updatePlayer(p, 1/60, Game)');
  assert.equal(en.alive, true, '地面上的敵人應活著');
});

test('火球碎磚：火球打中磚塊會把它擊碎', () => {
  const h = reset();
  const qb = addBlock(h, 'brick', 600, 380);
  h.g("pr = { kind: 'fire', x: 540, y: 400, vx: 520, vy: 0, w: 20, h: 20, t: 0, life: 2 }");
  for (let i = 0; i < 30 && !qb.gone; i++) h.g('updateProj(pr, 1/60, Game)');
  assert.equal(qb.gone, true, '火球應擊碎磚塊');
});

test('星星無敵：撿到星星獲得 starT 並會倒數', () => {
  const h = reset();
  const p = h.Game.player;
  p.x = 300; p.y = 396; p.vx = 0; p.vy = 0; p.inv = 0; p.starT = 0;
  h.g("Game.items.push(makeItem('star', p.x + p.w / 2, p.y + p.h / 2))");
  h.g('Game.updItems(1/60)');
  assert.ok(p.starT > 5, `撿到星星 starT 應接近 6，實際 ${p.starT}`);
  frames(h, 30);
  assert.ok(p.starT < 5.8, `starT 應隨時間倒數，實際 ${p.starT}`);
});

test('星星無敵：碰到敵人直接消滅且自己不受傷', () => {
  const h = reset();
  const p = h.Game.player;
  p.x = 300; p.y = 396; p.vx = 0; p.vy = 0; p.inv = 0; p.starT = 5; p.dashT = 0;
  const en = h.g("(() => { const e2 = makeEnemy('snail', 315, 420); Game.enemies.push(e2); return e2; })()");
  const hearts = h.g('Game.run.hearts');
  h.g('Game.touchEnemies()');
  assert.equal(en.alive, false, '星星狀態碰到蝸牛應消滅它');
  assert.equal(h.g('Game.run.hearts'), hearts, '自己不應受傷');
  assert.equal(h.g('damagePlayer(Game, p.x)'), false, '無敵中 damagePlayer 應被擋下');
  assert.equal(h.g('Game.run.hearts'), hearts);
});

test('魔王狂暴：血量降到 3 時音樂加速', () => {
  const h = reset(5);
  const before = h.g('A._tempoMul');
  const boss = h.g("(() => { const b = makeEnemy('boss', 800, 200); Game.enemies.push(b); return b; })()");
  boss.hp = 4;
  h.g('Game.enemies = [bossRef]'.replace('bossRef', 'Game.enemies[Game.enemies.length - 1]'));
  h.g('damageBoss(Game, Game.enemies[Game.enemies.length - 1])');
  assert.equal(boss.hp, 3);
  assert.ok(h.g('A._tempoMul') > before, `狂暴後 tempo 應上升，before=${before} now=${h.g('A._tempoMul')}`);
});
