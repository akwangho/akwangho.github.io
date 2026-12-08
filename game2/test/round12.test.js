'use strict';
/* Round 12：敵人搭移動平台、衝刺撞碎投射物、火球戳汽球、低血量心跳、新手提示 */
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

test('移動平台載送敵人（垂直）：蝸牛跟著升降梯浮動', () => {
  const h = reset();
  h.g("Game.lvl.plats.push({x:600,y:300,w:160,h:24,seed:5,baseY:300,mv:{axis:'y',amp:60,speed:1.1,phase:0}})");
  h.g("en = makeEnemy('snail', 660, 262); en.y = 300 - en.h; en.standPlat = Game.lvl.plats[1]; Game.enemies = [en]");
  const en = h.g('en'); const plat = h.g('Game.lvl.plats[1]');
  let maxDev = 0, minY = 1e9, maxY = -1e9;
  for (let i = 0; i < 180; i++) {
    h.g('Game.t += 1/60; Game.updPlats(1/60); updateEnemy(en, 1/60, Game)');
    minY = Math.min(minY, plat.y); maxY = Math.max(maxY, plat.y);
    if (i > 30) maxDev = Math.max(maxDev, Math.abs(en.y + en.h - plat.y));
  }
  assert.ok(maxY - minY > 60, `平台應有上下浮動（範圍 ${maxY - minY}）`);
  assert.ok(maxDev < 12, `蝸牛腳底應跟隨平台（maxDev=${maxDev.toFixed(1)}）`);
});

test('移動平台載送敵人（水平）：蝸牛不會被平台甩下', () => {
  const h = reset();
  h.g("Game.lvl.plats.push({x:600,y:300,w:200,h:24,seed:5,baseX:600,mv:{amp:80,speed:1.0,phase:0}})");
  h.g("en = makeEnemy('snail', 690, 262); en.y = 300 - en.h; en.standPlat = Game.lvl.plats[1]; Game.enemies = [en]");
  const en = h.g('en'); const plat = h.g('Game.lvl.plats[1]');
  let out = 0;
  for (let i = 0; i < 180; i++) {
    h.g('Game.t += 1/60; Game.updPlats(1/60); updateEnemy(en, 1/60, Game)');
    if (i > 30) {
      const c = en.x + en.w / 2;
      if (c < plat.x - 30 || c > plat.x + plat.w + 30) out++;
    }
  }
  assert.ok(out < 10, `蝸牛應大致留在平台上（出界幀數=${out}）`);
});

test('衝刺撞碎投射物：橡實、雨滴、魔王波在衝刺中被撞碎且不扣血', () => {
  const h = reset();
  const p = placePlayer(h, 300, 396);
  p.dashT = 0.5;
  const hearts = h.g('Game.run.hearts');
  h.g("pr = { kind: 'nut', x: p.x + 10, y: p.y + 20, vx: 0, vy: 0, w: 26, h: 26, t: 0, life: 2, rot: 0 }");
  h.g('updateProj(pr, 1/60, Game)');
  assert.ok(h.g('pr.life') <= 0, '橡實應被衝刺撞碎');
  h.g("pr = { kind: 'rain', x: p.x + 10, y: p.y + 10, vy: 400, w: 14, h: 20, t: 0, life: 2 }");
  h.g('updateProj(pr, 1/60, Game)');
  assert.ok(h.g('pr.life') <= 0, '雨滴應被衝刺撞碎');
  h.g("pr = { kind: 'gwave', x: p.x + 5, y: p.y + 20, vx: 200, vy: 0, w: 28, h: 40, t: 0, life: 2, hit: false }");
  h.g('updateProj(pr, 1/60, Game)');
  assert.ok(h.g('pr.life') <= 0, '魔王波應被衝刺撞碎');
  assert.equal(h.g('Game.run.hearts'), hearts, '衝刺撞碎投射物不應扣血');
});

test('火球戳汽球：火球碰到汽球會戳破並換香蕉', () => {
  const h = reset();
  placePlayer(h, 200, 396);
  const before = h.g('Game.run.bananas');
  h.g("Game.items.push(makeItem('balloon', 650, 410))");
  h.g("pr = { kind: 'fire', x: 540, y: 400, vx: 520, vy: 0, w: 20, h: 20, t: 0, life: 2 }");
  for (let i = 0; i < 30; i++) h.g('updateProj(pr, 1/60, Game)');
  assert.ok(h.g('Game.run.bananas') >= before + 3, '應獲得 +3 香蕉');
  assert.equal(h.g('Game.items[0].taken'), true, '汽球應被戳破');
});

test('低血量心跳：剩 1 顆心時週期性播放 thump，2 顆心時不播', () => {
  const h = reset();
  placePlayer(h, 300, 396);
  assert.equal(h.g('typeof A.sfx.thump'), 'function');
  const p = h.Game.player;
  p.inv = 5; /* 避免 updPlay 過程中受傷改變 hearts */
  h.g('__hb = 0; A.sfx.thump = () => { __hb++; }');
  h.g('Game.run.hearts = 2');
  for (let i = 0; i < 20; i++) h.g('Game.updPlay(1/60)');
  assert.equal(h.g('__hb'), 0, '2 顆心時不應有心跳');
  h.g('Game.run.hearts = 1; Game._hbT = 0; __hb = 0');
  for (let i = 0; i < 60; i++) h.g('Game.updPlay(1/60)');
  assert.ok(h.g('__hb') >= 1, `1 顆心時應有心跳（實際 ${h.g('__hb')}）`);
});

test('新手提示：第一關有磚塊與星星提示（多數種子）', () => {
  const h = reset();
  let brickHint = 0, starHint = 0, withBrick = 0, withStar = 0;
  for (let s = 0; s < 20; s++) {
    const lv = h.g(`generateLevel(0, ${7700 + s * 53})`);
    if (lv.qblocks.some(q => q.content === 'brick')) withBrick++;
    if ((lv.items || []).some(it => it.type === 'star')) withStar++;
    if (lv.hints.some(t => t.txt.includes('都會碎'))) brickHint++;
    if (lv.hints.some(t => t.txt.includes('無敵衝刺'))) starHint++;
  }
  assert.ok(withBrick >= 5, `樣本應有磚塊關（${withBrick}/20）`);
  assert.equal(brickHint, withBrick, '有磚塊的關卡都應有磚塊提示');
  assert.equal(starHint, withStar, '有星星的關卡都應有星星提示');
});
