'use strict';
/* Round 27：魔王血條去雙繪、狂暴衝鋒＋撞牆暈眩、魔王關死亡重開本關、beach 主題補完 */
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

test('魔王血條同幀只畫一次（香蕉大王標籤不重複）', () => {
  const h = reset(6);
  h.g('Game.bannerT = 0');
  const cap = captureCtx();
  h.Game.drawHUD(cap.ctx);
  const n = cap.texts.filter(t => t.includes('香蕉大王')).length;
  assert.equal(n, 1, '血條標籤應只出現一次，實際 ' + n + ' 次：' + cap.texts.join('|'));
});

test('狂暴階段出現衝鋒招式，撞牆後暈眩並回到等待', () => {
  const h = reset(6);
  const boss = () => h.g('Game.boss');
  h.g(`Game.boss.hp = 3; Game.boss.state = 'wait'; Game.boss.st = 0;`);
  h.g('Game.player.x = Game.lvl.arenaL + 20; Game.player.y = Game.lvl.groundY - Game.player.h;');
  h.g(`Game.boss.x = Game.lvl.arenaL + 520; Game.boss.y = Game.lvl.groundY - Game.boss.h;`);
  /* 強制 wait 立即選招，直到抽到衝鋒前搖 */
  let seenPrep = false;
  for (let i = 0; i < 400 && !seenPrep; i++) {
    if (boss().state === 'wait') h.g('Game.boss.st = 99');
    h.g('updateBoss(Game.boss, 1/60, Game)');
    if (boss().state === 'chargePrep') seenPrep = true;
  }
  assert.ok(seenPrep, '狂暴階段應在有限步內抽到衝鋒前搖（狀態=' + boss().state + '）');
  /* 前搖結束進入衝鋒 */
  let charged = false;
  for (let i = 0; i < 60 && !charged; i++) {
    h.g('updateBoss(Game.boss, 1/60, Game)');
    if (boss().state === 'charge') charged = true;
  }
  assert.ok(charged, '衝鋒前搖後應進入 charge');
  /* 固定衝鋒起點，避免前面隨機抽招的跳躍把魔王先帶到牆邊 */
  h.g(`Game.boss.x = Game.lvl.arenaL + 520; Game.boss.state = 'charge'; Game.boss.st = 0;
       Game.boss.chargeDir = -1; Game.boss.dir = -1; Game.boss.vx = -560;`);
  /* 方向鎖定：把玩家移到反方向，衝鋒方向不應改變 */
  const vx0 = boss().vx;
  h.g('Game.player.x = Game.lvl.arenaR - 120;');
  for (let i = 0; i < 5; i++) h.g('updateBoss(Game.boss, 1/60, Game)');
  assert.equal(Math.sign(boss().vx), Math.sign(vx0), '衝鋒中方向應鎖定，不追蹤玩家');
  assert.equal(boss().dir, boss().chargeDir, '身體面向也應鎖定，避免倒著衝鋒');
  /* 繼續衝鋒 → 撞牆暈眩 */
  let stunned = false;
  for (let i = 0; i < 300 && !stunned; i++) {
    h.g('updateBoss(Game.boss, 1/60, Game)');
    if (boss().state === 'stun') stunned = true;
  }
  assert.ok(stunned, '衝鋒撞牆後應進入 stun 暈眩');
  for (let i = 0; i < 90; i++) h.g('updateBoss(Game.boss, 1/60, Game)');
  assert.equal(boss().state, 'wait', '暈眩結束應回到 wait');
});

test('衝鋒只在狂暴階段出現（一般階段不抽衝鋒）', () => {
  const h = reset(6);
  h.g(`Game.boss.hp = 6; Game.boss.state = 'wait'; Game.boss.st = 0;`);
  let sawCharge = false;
  for (let i = 0; i < 240; i++) {
    if (h.g('Game.boss.state') === 'wait') h.g('Game.boss.st = 99');
    h.g('updateBoss(Game.boss, 1/60, Game)');
    const s = h.g('Game.boss.state');
    if (s === 'chargePrep' || s === 'charge') sawCharge = true;
  }
  assert.equal(sawCharge, false, '血量大於 3 時不應出現衝鋒');
});

test('暈眩中側碰魔王不扣血，恢復後側碰照常扣血', () => {
  const h = reset(6);
  h.g(`Game.run.hearts = 3; Game.boss.state = 'stun'; Game.boss.st = 0.1;
       Game.player.inv = 0; Game.player.starT = 0; Game.player.dashT = 0; Game.player.vy = 0;
       Game.player.x = Game.boss.x - Game.player.w + 10; Game.player.y = Game.boss.y + 10;`);
  h.g('Game.touchEnemies()');
  assert.equal(h.g('Game.run.hearts'), 3, '暈眩中側碰不應扣血');
  h.g(`Game.boss.state = 'wait'; Game.player.inv = 0;`);
  h.g('Game.touchEnemies()');
  assert.equal(h.g('Game.run.hearts'), 2, '非暈眩時側碰應扣血（對照組）');
});

test('魔王關死亡後按 R 只重開本關（升級保留、血量回復）', () => {
  const h = reset(6);
  h.g(`Game.run.upg.push('djump'); Game.run.hearts = 1; Game.run.bananas = 77;
       Game.state = 'over'; Game.overT = 1;`);
  h.Input.restartEdge = true;
  h.g('Game.updOver(1/60)');
  assert.notEqual(h.g('Game.irisDir'), 0, '應啟動轉場重開本關');
  for (let i = 0; i < 80; i++) h.g('Game.updOver(0.05)');
  assert.equal(h.g('Game.state'), 'play');
  assert.equal(h.g('Game.run.stage'), 6, '仍在魔王關');
  assert.equal(h.g('Game.run.hearts'), 5, '愛心回復到本關開始時快照');
  assert.ok(h.g("Game.run.upg.includes('djump')"), '已選升級應保留');
  assert.ok(h.g('Game.boss && Game.boss.alive && Game.boss.hp === Game.boss.maxHp'), '魔王血量應滿血重生');
});

test('一般關死亡後按 R 不重開本關（restartEdge 無作用）', () => {
  const h = reset(0);
  h.g(`Game.state = 'over'; Game.overT = 1;`);
  h.Input.restartEdge = true;
  h.g('Game.updOver(1/60)');
  assert.equal(h.g('Game.irisDir'), 0, '一般關卡死亡畫面不應因 R 重開');
});

test('六種 biome 皆有音樂主題，boss 主題唯一且為進行曲速度', () => {
  const h = createGame();
  for (const b of ['jungle', 'cave', 'sky', 'night', 'beach', 'boss']) {
    assert.ok(h.g(`!!A._themes['${b}']`), `biome ${b} 應有音樂主題`);
  }
  assert.equal(h.g('A._themes.boss.bpm'), 150);
});
