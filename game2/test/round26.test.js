'use strict';
/* Round 26：R 鍵重開本關、魔王登場咆哮、連踩 streak HUD */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  return h;
}

function captureCtx() {
  const texts = [];
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(t, p) {
      if (p === 'measureText') return () => ({ width: 10 });
      if (p === 'createLinearGradient' || p === 'createRadialGradient') return () => grad;
      return (...a) => { if (p === 'fillText') texts.push(String(a[0])); };
    },
    set() { return true; },
  });
  return { ctx, texts };
}

test('暫停時按 R 重開本關（回復快照）', () => {
  const h = reset(1);
  h.g("Game.run.hearts = 1; Game.run.bananas = 40; Game.state = 'pause'");
  h.Input.restartEdge = true;
  h.g('Game.updPause(1/60)');
  assert.equal(h.g('Game.irisDir'), 1, '應啟動轉場重開');
  for (let i = 0; i < 80; i++) h.g('Game.updPause(0.05)');
  assert.equal(h.g('Game.state'), 'play');
  assert.equal(h.g('Game.run.hearts'), 5);
  assert.equal(h.g('Game.run.bananas'), 0);
});

test('進入魔王關播放登場咆哮', () => {
  const h = reset(0);
  let roars = 0;
  h.A.sfx.bossRoar = () => { roars++; };
  h.g('Game.beginStage(6)');
  assert.equal(roars, 1);
  h.g('Game.beginStage(0)');
  assert.equal(roars, 1, '非魔王關不應咆哮');
});

test('空中連踩達 2 次顯示連擊 HUD，未達不顯示', () => {
  const h = reset();
  h.g('Game.airStomps = 3');
  let cap = captureCtx();
  h.Game.drawHUD(cap.ctx);
  assert.ok(cap.texts.some(t => t.includes('連擊 x3')), '應顯示連擊 x3，實際：' + cap.texts.join('|'));
  h.g('Game.airStomps = 1');
  cap = captureCtx();
  h.Game.drawHUD(cap.ctx);
  assert.ok(!cap.texts.some(t => t.includes('連擊 x')), '未達 2 次不應顯示');
});

test('魔王關 HUD 不畫關名標籤（避免與血條疊字），一般關照常顯示', () => {
  const h = reset();
  let cap = captureCtx();
  h.Game.drawHUD(cap.ctx);
  assert.ok(cap.texts.some(t => t.includes('第 1 關')), '一般關應顯示關名，實際：' + cap.texts.join('|'));
  h.g('Game.beginStage(6); Game.bannerT = 0');
  cap = captureCtx();
  h.Game.drawHUD(cap.ctx);
  assert.ok(!cap.texts.some(t => t.includes('最終關')), '魔王關不應畫關名標籤');
  assert.ok(cap.texts.some(t => t.includes('香蕉大王')), '應顯示魔王血條標籤');
});
