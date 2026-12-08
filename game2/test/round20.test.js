'use strict';
/* Round 20：踐踏衝擊清除投射物、星星無敵掉坑不扣心 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g("Game.lvl.plats = [{x:0,y:460,w:3000,h:40,ground:true,seed:1}]; Game.lvl.qblocks = []; Game.lvl.saws = []; Game.enemies = []; Game.items = []; Game.lvl.items = Game.items; Game.lvl.checkpoints = []; Game.projs = []; p = Game.player; Game.t = 0");
  return h;
}

test('踐踏衝擊：近身敵方投射物被掃除、火球與遠處投射物不受影響', () => {
  const h = reset();
  const p = h.Game.player;
  p.x = 300; p.y = 396; /* feet 460, cx 323 */
  h.g(`Game.projs = [
    { kind: 'nut', x: 360, y: 420, life: 2 },
    { kind: 'rain', x: 340, y: 380, life: 2 },
    { kind: 'fire', x: 330, y: 430, life: 2 },
    { kind: 'nut', x: 900, y: 420, life: 2 },
  ]; poundShock(Game, p);`);
  assert.equal(h.g('Game.projs[0].life'), 0, '近身橡實應被掃除');
  assert.equal(h.g('Game.projs[1].life'), 0, '近身雨滴應被掃除');
  assert.ok(h.g('Game.projs[2].life') > 0, '自己的火球不受影響');
  assert.ok(h.g('Game.projs[3].life') > 0, '遠處投射物不受影響');
});

test('星星無敵掉坑：不扣愛心並回到檢查點；無星星掉坑照常扣心', () => {
  const h = reset();
  const p = h.Game.player;
  const hearts0 = h.Game.run.hearts;
  p.x = 300; p.y = 820; p.vy = 0; p.starT = 3; p.inv = 0;
  const respawnX = h.Game.respawn.x;
  h.g('Game.updPlay(1/60)');
  assert.equal(h.Game.run.hearts, hearts0, '星星中掉坑不應扣心');
  assert.equal(p.x, respawnX, '應回到檢查點');
  /* 對照組 */
  const h2 = reset();
  const p2 = h2.Game.player;
  const hearts1 = h2.Game.run.hearts;
  p2.x = 300; p2.y = 820; p2.vy = 0; p2.starT = 0; p2.inv = 0;
  h2.g('Game.updPlay(1/60)');
  assert.equal(h2.Game.run.hearts, hearts1 - 1, '無星星掉坑應扣 1 心');
  assert.equal(p2.x, h2.Game.respawn.x);
});
