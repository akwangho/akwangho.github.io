'use strict';
/* Round 25：暫停選單「重開本關」（回復關卡起點狀態）、鎖定關卡點擊回饋 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  return h;
}

test('重開本關：回復關卡開始時的愛心/香蕉/星星/擊殺，佈局不變', () => {
  const h = reset(2);
  const sigBefore = h.g("Game.lvl.qblocks.map(q=>q.x+','+q.y).join('|')");
  h.g("Game.run.hearts = 2; Game.run.bananas = 70; Game.run._banSpent = 100; Game.run._banLives = 1; Game.run.stars = 1; Game.run.kills = 9; Game.state = 'pause'; Game.restartStage()");
  for (let i = 0; i < 80; i++) h.g('Game.updPause(0.05)');
  const g = h.g;
  assert.equal(g('Game.state'), 'play');
  assert.equal(g('Game.run.hearts'), 5, '愛心應回到關卡開始時');
  assert.equal(g('Game.run.bananas'), 0);
  assert.equal(g('Game.run._banSpent'), 0);
  assert.equal(g('Game.run._banLives'), 0);
  assert.equal(g('Game.run.stars'), 0);
  assert.equal(g('Game.run.kills'), 0);
  assert.equal(g("Game.lvl.qblocks.map(q=>q.x+','+q.y).join('|')"), sigBefore, '同 seed 佈局應不變');
});

test('重開本關後 _stageElapsed 歸零、本關快照重新對齊', () => {
  const h = reset(1);
  h.g("Game.run._stageElapsed = 55; Game.run.bananas = 30; Game.state = 'pause'; Game.restartStage()");
  for (let i = 0; i < 80; i++) h.g('Game.updPause(0.05)');
  assert.equal(h.g('Game.run._stageElapsed'), 0);
  assert.equal(h.g('Game.run._stageBan0'), 0, '快照應為回復後的值');
});

test('點擊鎖定的關卡：搖晃回應且不開始冒險', () => {
  const h = reset();
  h.g("Game.state = 'title'; Save.data.unlocked = 0");
  let shakes = 0;
  h.Game.shake = () => { shakes++; };
  h.Input.click = { x: 390, y: 475, edge: true }; /* 第 4 關（鎖定）按鈕中心 */
  h.g('Game.updTitle(1/60)');
  assert.ok(shakes >= 1, '應觸發搖晃回應');
  assert.equal(h.g('Game.state'), 'title', '不應誤觸開始遊戲');
  assert.equal(h.g('Game.irisDir'), 0, '不應啟動轉場');
});

test('暫停畫面 drawPause 不炸且含「重開本關」', () => {
  const h = reset();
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
  h.Game.drawPause(ctx);
  assert.ok(texts.some(t => t.includes('重開本關')), '暫停選單應有重開本關，實際：' + texts.join('|'));
});
