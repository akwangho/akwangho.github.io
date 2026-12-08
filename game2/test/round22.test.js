'use strict';
/* Round 22：全程時間只算遊玩時間、每 100 香蕉兌換 1 愛心 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g("Game.lvl.plats = [{x:0,y:460,w:3000,h:40,ground:true,seed:1}]; Game.lvl.qblocks = []; Game.lvl.saws = []; Game.lvl.props = []; Game.enemies = []; Game.items = []; Game.lvl.items = Game.items; Game.lvl.checkpoints = []; Game.projs = []; p = Game.player; Game.t = 99999; Game.hitstop = 0");
  return h;
}

test('全程時間：只算遊玩時間，暫停不灌水；winRun 用累計值寫最佳時間', () => {
  const h = reset();
  const g = h.g, p = h.Game.player;
  const pin = () => { p.x = 300; p.y = 396; p.vx = 0; p.vy = 0; p.inv = 0; p.starT = 0; };
  pin(); g('Game.updPlay(0.25)');
  g("Game.state = 'pause'; Game.tick(2)");
  assert.equal(h.g('Game.run._runElapsed'), 0.25, '暫停不應灌進全程時間');
  g("Game.state = 'play'; Game.run._runElapsed = 500; Save.data.bestTime = 0; Game.winRun()");
  assert.equal(h.g('Game.run.totalTime'), 500);
  assert.equal(h.g('Save.data.bestTime'), 500);
});

test('每100香蕉兌心：扣100加愛心、不重複觸發；滿血改退25', () => {
  const h = reset();
  const g = h.g, p = h.Game.player;
  g('Game.run.bananas = 100; Game.run.hearts = 3');
  pin(h); g('Game.updPlay(1/60)');
  assert.equal(h.g('Game.run.hearts'), 4, '應加 1 愛心');
  assert.equal(h.g('Game.run.bananas'), 0, '應扣 100 香蕉');
  assert.equal(h.g('Game.run._banSpent'), 100);
  pin(h); g('Game.updPlay(1/60)');
  assert.equal(h.g('Game.run.hearts'), 4, '不應重複兌換');
  assert.equal(h.g('Game.computeGrade().bananas'), 100, '評級香蕉數應含已兌換的 100');
  /* 滿血：再賺 250 → 兌 2 次退 50，錢包 250-200+50=100 */
  g('Game.run.hearts = Game.run.maxHearts; Game.run.bananas = 250');
  pin(h); g('Game.updPlay(1/60)');
  assert.equal(h.g('Game.run.hearts'), h.Game.run.maxHearts);
  assert.equal(h.g('Game.run.bananas'), 100, '滿血兩次兌換各退 25');
  function pin(hh) { const pp = hh.Game.player; pp.x = 300; pp.y = 396; pp.vx = 0; pp.vy = 0; pp.inv = 0; pp.starT = 0; }
});

test('winRun 最佳香蕉含已兌換總額', () => {
  const h = reset();
  h.g('Save.data.bestBananas = 0; Game.run.bananas = 10; Game.run._banSpent = 100; Game.run._runElapsed = 60; Game.winRun()');
  assert.equal(h.g('Save.data.bestBananas'), 110);
});
