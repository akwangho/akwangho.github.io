'use strict';
/* Round 18：衝刺冷卻提示不炸繪製、累積單關通關數 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g("p = Game.player; Game.t = 0");
  return h;
}

test('累積單關通關數：每次結算評級 +1', () => {
  const h = reset();
  h.g('Save.data.totalClears = 0');
  h.g('Game.recordGrade()');
  assert.equal(h.g('Save.data.totalClears'), 1);
  h.g('Game.recordGrade()');
  assert.equal(h.g('Save.data.totalClears'), 2, '第二次結算再 +1');
});

test('衝刺冷卻提示：擁有衝刺時 drawHUD 不炸（就緒與冷卻中）', () => {
  const h = reset();
  h.g("Game.run.upg.push('dash'); p.dashCd = 0");
  h.g("Game.drawHUD(document.getElementById('game').getContext('2d'))"); /* 就緒 */
  h.g("p.dashCd = 0.9");
  h.g("Game.drawHUD(document.getElementById('game').getContext('2d'))"); /* 冷卻中 */
  h.g("Game.run.upg.push('wind'); p.dashCd = 0.2");
  h.g("Game.drawHUD(document.getElementById('game').getContext('2d'))"); /* 疾風腰帶 */
  assert.ok(true, '三種衝刺狀態都成功繪製');
});
