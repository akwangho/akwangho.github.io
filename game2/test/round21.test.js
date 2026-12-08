'use strict';
/* Round 21：關卡計時只算遊玩時間（暫停不灌水）、星星剩餘時間條 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g("Game.lvl.plats = [{x:0,y:460,w:3000,h:40,ground:true,seed:1}]; Game.lvl.qblocks = []; Game.lvl.saws = []; Game.enemies = []; Game.items = []; Game.lvl.items = Game.items; Game.lvl.checkpoints = []; Game.projs = []; p = Game.player; Game.t = 9999; Game.hitstop = 0");
  return h;
}

test('關卡計時：暫停期間不累加、遊玩期間累加', () => {
  const h = reset();
  const g = h.g, p = h.Game.player;
  const pin = () => { p.x = 300; p.y = 396; p.vx = 0; p.vy = 0; p.inv = 0; p.starT = 0; };
  pin(); g('Game.updPlay(0.25)');
  pin(); g('Game.updPlay(0.25)');
  assert.equal(h.g('Game.run._stageElapsed'), 0.5);
  g("Game.state = 'pause'; Game.tick(1)");
  assert.equal(h.g('Game.run._stageElapsed'), 0.5, '暫停 1 秒不應灌進關卡時間');
  g("Game.state = 'play'");
  pin(); g('Game.updPlay(0.25)');
  assert.equal(h.g('Game.run._stageElapsed'), 0.75);
});

test('最佳時間與評級時間改用遊玩時間（與全域 t 無關）', () => {
  const h = reset();
  h.g("Game.run._stageElapsed = 12.34; Save.data.bestTimes = {}");
  assert.equal(h.g('Game.recordBestTime()'), true);
  assert.equal(h.g('Save.data.bestTimes[Game.run.stage]'), 12.3, '應記錄遊玩時間 12.3 而非 t 差值');
  h.g('Game.run._stageElapsed = 100');
  assert.equal(h.g('Game.computeGrade().time'), 100);
});

test('星星時間條：星星中與無星星時 drawHUD 都不炸', () => {
  const h = reset();
  h.g("p.starT = 3");
  h.g("Game.drawHUD(document.getElementById('game').getContext('2d'))");
  h.g("p.starT = 0");
  h.g("Game.drawHUD(document.getElementById('game').getContext('2d'))");
  assert.ok(true, '兩種狀態都成功繪製');
});
