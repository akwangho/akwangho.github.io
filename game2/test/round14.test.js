'use strict';
/* Round 14：手把輸入不黏滯、星星無敵撞碎投射物 */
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

test('手把輸入不黏滯：放開方向與跳躍鍵後欄位正確清除', () => {
  const h = reset();
  h.g("__pad = { buttons: Array.from({length: 16}, () => ({pressed: false})), axes: [0, 0] }");
  h.g("Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [__pad] }, configurable: true })");
  h.g('Input.reset()');
  /* 按下左方向 */
  h.g('__pad.buttons[14].pressed = true; Input.pollPad()');
  assert.equal(h.g('Input.left'), true, '手把左按應為 true');
  h.g('__pad.buttons[14].pressed = false; Input.pollPad()');
  assert.equal(h.g('Input.left'), false, '手把左放開應為 false（不黏滯）');
  /* 搖桿右推 */
  h.g('__pad.axes[0] = 0.9; Input.pollPad()');
  assert.equal(h.g('Input.right'), true, '搖桿右推應為 true');
  h.g('__pad.axes[0] = 0; Input.pollPad()');
  assert.equal(h.g('Input.right'), false, '搖桿回中應為 false');
  /* 跳躍邊緣：按下 → jp；持續按住不重複 jp；放開 → jr 且 jump 清除 */
  h.g('__pad.buttons[0].pressed = true; Input.pollPad()');
  assert.equal(h.g('Input.jp'), true, '跳躍按下應觸發 jp');
  h.g('Input.endFrame()');
  assert.equal(h.g('Input.jp'), false, '持續按住不應重複 jp');
  assert.equal(h.g('Input.jump'), true, '持續按住 jump 應維持 true');
  h.g('__pad.buttons[0].pressed = false; Input.endFrame()');
  assert.equal(h.g('Input.jr'), true, '跳躍放開應觸發 jr');
  assert.equal(h.g('Input.jump'), false, '跳躍放開後 jump 應清除（不黏滯）');
  /* 鍵盤來源不受手把放開影響 */
  h.g('Input._kbLeft = true; Input.pollPad()');
  assert.equal(h.g('Input.left'), true, '鍵盤左按（_kbLeft）應維持左移');
  h.g('Input._kbLeft = false; Input.pollPad()');
  assert.equal(h.g('Input.left'), false);
});

test('星星無敵撞碎投射物：橡實、魔王波在星星狀態被撞碎且不扣血', () => {
  const h = reset();
  const p = h.Game.player;
  p.x = 300; p.y = 396; p.vx = 0; p.vy = 0; p.ground = true; p.inv = 0; p.dashT = 0; p.starT = 5;
  const hearts = h.g('Game.run.hearts');
  h.g("pr = { kind: 'nut', x: p.x + 10, y: p.y + 20, vx: 0, vy: 0, w: 26, h: 26, t: 0, life: 2, rot: 0 }");
  h.g('updateProj(pr, 1/60, Game)');
  assert.ok(h.g('pr.life') <= 0, '星星狀態應撞碎橡實');
  h.g("pr = { kind: 'gwave', x: p.x + 5, y: p.y + 20, vx: 200, vy: 0, w: 28, h: 40, t: 0, life: 2, hit: false }");
  h.g('updateProj(pr, 1/60, Game)');
  assert.ok(h.g('pr.life') <= 0, '星星狀態應撞碎魔王波');
  h.g("pr = { kind: 'rain', x: p.x + 10, y: p.y + 10, vy: 400, w: 14, h: 20, t: 0, life: 2 }");
  h.g('updateProj(pr, 1/60, Game)');
  assert.ok(h.g('pr.life') <= 0, '星星狀態應撞碎雨滴');
  assert.equal(h.g('Game.run.hearts'), hearts, '不應扣血');
});
