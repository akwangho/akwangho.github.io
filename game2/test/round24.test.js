'use strict';
/* Round 24：衝刺說明鍵位修正、勝利畫面七關評級一覽、香蕉總額含已兌換 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  return h;
}

/* 記錄 fillText 的假 ctx（Proxy 吞掉所有繪圖呼叫） */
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

test('疾風衝刺說明寫正確鍵位（Shift/K，非 C）', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', 'game.js'), 'utf8');
  assert.ok(src.includes("desc: '按 Shift 或 K 衝刺（短暫無敵）'"));
  assert.ok(!src.includes('按 C 衝刺'), '不應再有舊鍵位說明');
});

test('勝利畫面：香蕉含已兌換總額、七關評級都畫出', () => {
  const h = reset();
  h.g("Game.run.bananas = 5; Game.run._banSpent = 100; Game.run.stars = 3; Game.run.kills = 40; Game.run.totalTime = 600; Game.winT = 1; Save.data.bestGrades = {0:'S',1:'A',2:'B',3:'C',4:'S',5:'A',6:'B'}");
  const { ctx, texts } = captureCtx();
  h.g('__ctx = null');
  h.Game.drawWin(ctx);
  assert.ok(texts.some(t => t.includes('🍌 105')), '香蕉總額應為 5+100=105，實際：' + texts.join('|'));
  for (const gr of ['S', 'A', 'B', 'C']) assert.ok(texts.includes(gr), `評級 ${gr} 應出現`);
});

test('結算畫面：收集香蕉數含已兌換總額', () => {
  const h = reset();
  h.g("Game.run.bananas = 5; Game.run._banSpent = 100; Game.run.stars = 1; Game.run.kills = 2; Game.run._runElapsed = 30; Game.overT = 1");
  const { ctx, texts } = captureCtx();
  h.Game.drawOver(ctx);
  assert.ok(texts.some(t => t.includes('105 根香蕉')), '應顯示 105 根香蕉，實際：' + texts.join('|'));
});
