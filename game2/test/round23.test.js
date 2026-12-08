'use strict';
/* Round 23：擊殺回復衝刺、魔王專屬配樂、結算畫面統計 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g("Game.lvl.plats = [{x:0,y:460,w:3000,h:40,ground:true,seed:1}]; Game.lvl.qblocks = []; Game.lvl.saws = []; Game.enemies = []; Game.items = []; Game.lvl.items = Game.items; Game.lvl.checkpoints = []; Game.projs = []; p = Game.player; Game.hitstop = 0");
  return h;
}

test('擊殺敵人立即回復衝刺冷卻', () => {
  const h = reset();
  h.g("e1 = makeEnemy('snail', 300, 400); Game.enemies = [e1]; p.dashCd = 0.9; killEnemy(Game, e1)");
  assert.equal(h.g('e1.alive'), false);
  assert.equal(h.Game.player.dashCd, 0, '擊殺後衝刺應立即可用');
});

test('魔王關播放 boss 主題，暫停恢復後不切換', () => {
  const h = reset(6);
  assert.ok(h.g('Game.lvl.boss'), '第 7 關應是魔王關');
  assert.equal(h.g("A._themeName"), 'boss');
  h.g("Game.state = 'pause'");
  h.Input.pauseEdge = true;
  h.g('Game.updPause(1/60)');
  assert.equal(h.g('Game.state'), 'play');
  assert.equal(h.g("A._themeName"), 'boss', '解除暫停後應繼續 boss 主題');
});

test('結算畫面 drawOver 不炸（顯示擊殺與用時）', () => {
  const h = reset();
  h.g("Game.run.kills = 17; Game.run._runElapsed = 125; Game.overT = 1; Game.drawOver(document.getElementById('game').getContext('2d'))");
  assert.ok(true, 'drawOver 成功繪製');
});
