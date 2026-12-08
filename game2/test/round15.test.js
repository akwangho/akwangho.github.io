'use strict';
/* Round 15：捕蝴蝶、敵方投射物誤傷、踐踏衝擊波連鎖頂磚、檢查點速度對比 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g("Game.lvl.plats = [{x:0,y:460,w:3000,h:40,ground:true,seed:1}]; Game.lvl.qblocks = []; Game.lvl.saws = []; Game.enemies = []; Game.items = []; Game.lvl.items = Game.items; Game.lvl.checkpoints = []; p = Game.player; Game.t = 0");
  return h;
}
function placePlayer(h, x, y) {
  const p = h.Game.player;
  p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.ground = true; p.inv = 0; p.dashT = 0; p.starT = 0;
  return p;
}

test('捕蝴蝶：碰到蝴蝶 +1 香蕉並消失，遠處的不會被抓', () => {
  const h = reset();
  placePlayer(h, 300, 396);
  h.g("Game.parts.push({kind:'butterfly', x:325, y:425, vx:0, vy:0, life:5, maxLife:6, size:6, color:'#ff9ff3', rot:0, vr:0})");
  h.g("Game.parts.push({kind:'butterfly', x:1200, y:120, vx:0, vy:0, life:5, maxLife:6, size:6, color:'#ff9ff3', rot:0, vr:0})");
  const b = h.g('Game.run.bananas');
  h.g('Game.updFx(1/60)');
  assert.equal(h.g('Game.run.bananas') - b, 1, '碰到的蝴蝶應 +1');
  const left = h.Game.parts.filter(pt => pt.kind === 'butterfly').length;
  assert.equal(left, 1, '遠處蝴蝶應保留');
});

test('誤傷：橡實打中其他敵人、雨滴打中下方敵人、魔王波打中小弟', () => {
  const h = reset();
  const p = placePlayer(h, 300, 396);
  p.inv = 5; /* 避免橡實先傷玩家（本測試玩家在遠處，不會重疊） */
  /* 橡實 */
  h.g("victim = makeEnemy('snail', 500, 422); Game.enemies.push(victim); other = makeEnemy('squirrel', 500, 400)");
  h.g("pr = {kind:'nut', x:510, y:430, vx:0, vy:0, w:26, h:26, t:0, life:2, rot:0, owner: other}");
  h.g('updateProj(pr, 1/60, Game)');
  assert.equal(h.g('victim.alive'), false, '橡實應誤傷蝸牛');
  /* 橡實不傷發射者 */
  h.g("selfE = makeEnemy('snail', 700, 422); Game.enemies.push(selfE)");
  h.g("pr = {kind:'nut', x:710, y:430, vx:0, vy:0, w:26, h:26, t:0, life:2, rot:0, owner: selfE}");
  const b = h.g('Game.run.bananas');
  h.g('updateProj(pr, 1/60, Game)');
  assert.equal(h.g('selfE.alive'), true, '橡實不應打中發射者自己');
  /* 雨滴 */
  h.g("victim2 = makeEnemy('snail', 900, 422); Game.enemies.push(victim2)");
  h.g("pr = {kind:'rain', x:910, y:430, vy:200, w:10, h:22, t:0, life:2}");
  h.g('updateProj(pr, 1/60, Game)');
  assert.equal(h.g('victim2.alive'), false, '雨滴應誤傷下方敵人');
  /* 魔王波 */
  h.g("victim3 = makeEnemy('snail', 1100, 422); Game.enemies.push(victim3)");
  h.g("pr = {kind:'gwave', x:1110, y:425, vx:200, vy:0, w:28, h:40, t:0, life:2, hit:false}");
  h.g('updateProj(pr, 1/60, Game)');
  assert.equal(h.g('victim3.alive'), false, '魔王波應打中自己的小弟');
});

test('踐踏衝擊波連鎖：附近紅磚碎裂、問號磚頂出，遠處不受影響', () => {
  const h = reset();
  placePlayer(h, 100, 396);
  h.g(`
    function addBlock2(content, x, y) {
      const qb = { x, y, w: 52, h: 52, content, used: false, gone: false, t: 0, seed: 9 };
      Game.lvl.qblocks.push(qb);
      Game.lvl.plats.push({ x, y, w: 52, h: 52, seed: 9, qb });
      return qb;
    }
    brick1 = addBlock2('brick', 140, 332);
    ques1 = addBlock2('banana', 180, 332);
    far1 = addBlock2('brick', 1500, 332);
  `);
  const b = h.g('Game.run.bananas');
  h.g('poundShock(Game, p)');
  assert.equal(h.g('brick1.gone'), true, '附近紅磚應碎裂');
  assert.equal(h.g('ques1.used'), true, '附近問號磚應被頂開');
  assert.equal(h.g('Game.run.bananas') - b, 3, '問號磚香蕉內容應入袋');
  assert.ok(!h.g('far1.gone'), '遠處磚塊不應受影響');
});

test('檢查點速度對比：領先／落後最佳時間時浮字正確', () => {
  const h = reset();
  const floats = [];
  h.Game.float = (x, y, txt) => floats.push(txt);
  placePlayer(h, 1100, 396);
  h.g('Game.lvl.checkpoints = [{x:1000, y:460, on:false}]; Game.lvl.goal = {x:4000, y:460}');
  h.g('Save.data.bestTimes[Game.run.stage] = 200; Game.t = 100; Game.run._stageT0 = 60'); /* 用時40s，進度25%配速50s → 領先 */
  h.g('Game.updGoal()');
  const pace1 = floats.find(t => t.includes('最佳'));
  assert.ok(pace1 && pace1.includes('領先'), `應顯示領先（floats=${JSON.stringify(floats)}）`);
  /* 落後情境 */
  const h2 = reset();
  const floats2 = [];
  h2.Game.float = (x, y, txt) => floats2.push(txt);
  placePlayer(h2, 1100, 396);
  h2.g('Game.lvl.checkpoints = [{x:1000, y:460, on:false}]; Game.lvl.goal = {x:4000, y:460}');
  h2.g('Save.data.bestTimes[Game.run.stage] = 200; Game.t = 100; Game.run._stageT0 = 30'); /* 用時70s > 配速50s → 落後 */
  h2.g('Game.updGoal()');
  const pace2 = floats2.find(t => t.includes('最佳'));
  assert.ok(pace2 && pace2.includes('落後'), `應顯示落後（floats=${JSON.stringify(floats2)}）`);
});
