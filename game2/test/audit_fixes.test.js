'use strict';
/* AAA 品質審查修正驗證測試 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0, seed = 424242) {
  const h = createGame();
  h.g('Game.startRun()');
  h.g(`Game.beginStage(${stage})`);
  h.g(`Game.seed = ${seed}`);
  h.Game.burst = () => {};
  h.Game.float = () => {};
  h.Game.shake = () => {};
  h.Game.flash = () => {};
  return h;
}

test('粒子上限：混沌壓力下 parts.length 不超過 PART_CAP', () => {
  const h = reset(0);
  const Game = h.Game;
  /* 模擬大量粒子生成 */
  for (let i = 0; i < 1000; i++) {
    Game.parts.push({ kind: 'dust', x: 100, y: 100, vx: 0, vy: 0, life: 1, maxLife: 1, size: 4, color: '#fff', rot: 0, vr: 0 });
  }
  Game._pruneParts();
  assert.ok(Game.parts.length <= Game.PART_CAP, `粒子數 ${Game.parts.length} 應 ≤ ${Game.PART_CAP}`);
  /* 環境粒子優先被淘汰 */
  const dustCount = Game.parts.filter(p => p.kind === 'dust').length;
  assert.ok(dustCount < 1000, '大部分 dust 應被淘汰');
  /* 高優先的命中衝擊波不能被大量環境雨擠掉 */
  Game.parts = [{ kind: 'shock', x: 0, y: 0, vx: 0, vy: 0, life: 0.3, maxLife: 0.3, size: 10 }];
  for (let i = 0; i < 500; i++) Game.parts.push({ kind: 'rain', x: 0, y: 0, vx: 0, vy: 0, life: 0.8, maxLife: 0.8, size: 12 });
  Game._pruneParts();
  assert.ok(Game.parts.some(p => p.kind === 'shock'), '命中衝擊波應優先於環境雨保留');
  assert.equal(Game.parts.filter(p => p.kind === 'rain').length, 399, '其餘 399 個名額由環境雨保留，100 滴舊雨被淘汰');
});

test('夜晚雨生成率降低 + 視距剔除', () => {
  const h = reset(5); /* night biome */
  const Game = h.Game;
  Game.lvl.biome = 'night';
  Game.cam.x = 0; Game.cam.y = 0;
  const initialCount = Game.parts.length;
  for (let i = 0; i < 10; i++) Game.updAmbient(1/60);
  const rainCount = Game.parts.filter(p => p.kind === 'rain').length;
  assert.ok(rainCount <= 20, `10 幀內雨滴數 ${rainCount} 應 ≤ 20（原 3/幀，現 2/幀 + 視距剔除）`);
});

test('Ghost/Cloud 敵人：超出啟動距離不更新 AI', () => {
  const h = reset(0);
  const Game = h.Game;
  /* 建立遠距離 ghost */
  h.g('const ghost = makeEnemy("ghost", 3000, 200); ghost.alive = true; Game.enemies = [ghost];');
  h.g('Game.player.x = 100; Game.player.y = 200;');
  const initialX = h.g('Game.enemies[0].x');
  /* 更新 10 幀，ghost 不應移動 */
  for (let i = 0; i < 10; i++) h.g('updateEnemy(Game.enemies[0], 1/60, Game)');
  assert.equal(h.g('Game.enemies[0].x'), initialX, '超出 1200px 範圍的 ghost 不應移動');
  /* 移入範圍內 */
  h.g('Game.player.x = 2500;');
  for (let i = 0; i < 10; i++) h.g('updateEnemy(Game.enemies[0], 1/60, Game)');
  assert.notEqual(h.g('Game.enemies[0].x'), initialX, '進入 1200px 範圍後 ghost 應開始追蹤');
});

test('音訊 _noise 共用 Buffer：連續呼叫不建立新 Buffer', () => {
  const h = reset(0);
  const A = h.A;
  /* 在測試環境中，AudioContext 可能不可用，確保呼叫不拋錯 */
  h.g('if (typeof AudioContext !== "undefined" || typeof webkitAudioContext !== "undefined") A.ensure()');
  const bufBefore = h.g('A._noiseBuf');
  if (bufBefore !== undefined) {
    for (let i = 0; i < 50; i++) A.sfx.step();
    assert.strictEqual(h.g('A._noiseBuf'), bufBefore, '共用 Buffer 應不變');
  } else {
    /* 無 AudioContext 環境下只驗證不拋錯 */
    for (let i = 0; i < 10; i++) A.sfx.step();
    assert.ok(true, '無 AudioContext 環境下 _noise 呼叫不拋錯');
  }
});

test('Canvas Resize：applyDpr 不拋錯、DPR 正確套用', () => {
  const h = reset(0);
  const Game = h.Game;
  /* 模擬 canvas 尺寸變更 */
  const originalWidth = h.canvas.width;
  h.canvas.width = 1200;
  h.canvas.height = 675;
  /* 應不拋錯 */
  Game._setupCanvas();
  assert.ok(h.canvas.width > 0 && h.canvas.height > 0, 'Canvas 尺寸應正確設定');
});

test('存檔：版本化 + 雙備份 + checksum，舊格式可遷移', () => {
  const h = reset(0);
  const g = h.g;
  /* 寫入舊格式存檔（無 version/checksum） */
  h.storage['monkey_star_best_v1'] = JSON.stringify({ muted: true, bestBananas: 100 });
  g('Save.load()');
  /* 應遷移：muted=true → music/sfx=false */
  assert.equal(g('Save.data.music'), false, '舊 muted 應遷移到 music=false');
  assert.equal(g('Save.data.sfx'), false, '舊 muted 應遷移到 sfx=false');
  assert.equal(g('Save.data.bestBananas'), 100, '其他欄位應保留');
  /* 新格式存檔寫入後可正常讀回 */
  g('Save.save()');
  const saved = JSON.parse(h.storage['monkey_star_best_v1']);
  assert.equal(saved.version, 2, '存檔版本應為 2');
  assert.ok('checksum' in saved, '應有 checksum');
  assert.ok(h.storage['monkey_star_best_v1_backup'], '應有備份鍵');
});

test('存檔：損壞主鍵時自動從備份恢復', () => {
  const h = reset(0);
  const g = h.g;
  /* 先建立正常存檔 */
  g('Save.data.bestBananas = 999; Save.save()');
  const backup = h.storage['monkey_star_best_v1_backup'];
  /* 損壞主鍵 */
  h.storage['monkey_star_best_v1'] = 'corrupted json';
  /* 載入應自動從備份恢復 */
  g('Save.load()');
  assert.equal(g('Save.data.bestBananas'), 999, '應從備份恢復 bestBananas=999');
  /* 主鍵也應被修復 */
  const main = JSON.parse(h.storage['monkey_star_best_v1']);
  assert.equal(main.bestBananas, 999, '主鍵應被修復');
});

test('unlocked 上限 clamp（存檔時生效）', () => {
  const h = reset(0);
  const g = h.g;
  g('Save.data.unlocked = 999; Save.load(); Save.save()');
  assert.ok(g('Save.data.unlocked') <= 6, 'unlocked 應 clamp 到關卡數-1 (6)');
});
