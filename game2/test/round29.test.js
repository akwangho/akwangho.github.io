'use strict';
/* Round 29：擊殺殘姿、魔王受擊、預告鎖定、有效升級與手把 UI */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame();
  h.g(`Game.startRun(); Game.beginStage(${stage})`);
  h.Game.burst = () => {}; h.Game.float = () => {}; h.Game.shake = () => {}; h.Game.flash = () => {};
  return h;
}

test('一般敵人擊殺立即結算，殘姿 0.24 秒彈出後移除且不重複獎勵', () => {
  const h = reset(), g = h.g;
  g('const foe = makeEnemy("snail", 400, 420); Game.enemies=[foe]; Game.player.x=500; Game.player.y=400');
  g('killEnemy(Game, foe)');
  assert.equal(g('foe.alive'), false);
  assert.equal(g('Game.run.kills'), 1);
  assert.ok(Math.abs(g('foe.deadT') - 0.24) < 1e-9);
  const x0 = g('foe.x'), y0 = g('foe.y');
  assert.equal(g('updateEnemyCorpse(foe,0.1)'), true);
  assert.ok(g('foe.x') < x0, '玩家在右側，殘姿應向左彈出');
  assert.notEqual(g('foe.y'), y0);
  assert.equal(g('updateEnemyCorpse(foe,0.2)'), false);
  assert.equal(g('foe.deadT'), 0);
  g('killEnemy(Game,foe)');
  assert.equal(g('Game.run.kills'), 1, '重複擊殺不再給獎勵或重設殘姿');
});

test('魔王受擊 squash 計時衰減，無敵與血量規則不變', () => {
  const h = reset(6), g = h.g;
  g('Game.boss.invT=0; Game.boss.state="wait"; Game.boss.st=0');
  g('damageBoss(Game,Game.boss)');
  assert.equal(g('Game.boss.hp'), 5);
  assert.ok(Math.abs(g('Game.boss.hitT') - 0.14) < 1e-9);
  g('updateBoss(Game.boss,0.05,Game)');
  assert.ok(Math.abs(g('Game.boss.hitT') - 0.09) < 1e-9);
});

test('變色龍瞄準期間鎖定方向，玩家繞背不再無預警轉向', () => {
  const h = reset(), g = h.g;
  g('const ce=makeEnemy("chameleon",500,418); ce.state="aim"; ce.dir=1; ce.st=0; Game.enemies=[ce]; Game.player.x=200; Game.player.y=396');
  g('updateEnemy(ce,1/60,Game)');
  assert.equal(g('ce.dir'), 1);
  g('for(let i=0;i<30;i++) updateEnemy(ce,1/60,Game)');
  assert.equal(g('ce.dir'), 1, '進入吐舌後仍遵守預告方向');
});

test('蜜蜂在預告開始鎖定俯衝向量，繞背後仍沿原方向衝刺', () => {
  const h = reset(), g = h.g;
  g('const bee=makeEnemy("bee",500,220); bee.mode=""; bee.cd=0; Game.enemies=[bee]; Game.player.x=650; Game.player.y=260');
  g('updateEnemy(bee,1/60,Game)');
  assert.equal(g('bee.mode'), 'aim');
  const vx = g('bee.dvx'), vy = g('bee.dvy'), dir = g('bee.dir');
  g('Game.player.x=200; for(let i=0;i<35;i++) updateEnemy(bee,1/60,Game)');
  assert.equal(g('bee.mode'), 'dive');
  assert.equal(g('bee.dvx'), vx);
  assert.equal(g('bee.dvy'), vy);
  assert.equal(g('bee.dir'), dir);
});

test('升級池排除無衝刺的腰帶與已有三段跳的二段跳', () => {
  const h = reset(), g = h.g;
  g('Game.run.upg=[]; Game.openUpgrade()');
  assert.ok(h.Game.upgChoices.every(u => u.id !== 'wind'), '沒有 dash 時不應出現 wind');
  g('Game.run.upg=["tjump"]; Game.openUpgrade()');
  assert.ok(h.Game.upgChoices.every(u => u.id !== 'djump'), '已有 tjump 時不應出現 djump');
  assert.equal(h.Game.upgChoices.length, 3);
});

function padHarness() {
  const h = reset();
  const pad = { buttons: Array.from({ length: 16 }, () => ({ pressed: false })), axes: [0, 0] };
  h.context.navigator = { getGamepads: () => [pad] };
  h.g('Input._padLeft=false;Input._padRight=false;Input._padRestart=false');
  return { h, pad };
}

test('手把方向邊緣可選卡，持續壓住不會每幀連跳', () => {
  const { h, pad } = padHarness(), g = h.g;
  g('Game.state="upgrade";Game.irisDir=0;Game.upgSel=0;Game.upgChoices=[{id:"djump"},{id:"fire"},{id:"dash"}]');
  pad.buttons[15].pressed = true;
  h.Input.pollPad();
  assert.equal(h.Input.rightEdge, true);
  h.g('Game.updUpgrade(1/60)');
  assert.equal(h.Game.upgSel, 1);
  h.Input.endFrame();
  h.Input.pollPad();
  assert.equal(h.Input.rightEdge, false, '持續壓住不應重複產生邊緣');
  pad.buttons[15].pressed = false; pad.buttons[14].pressed = true;
  h.Input.pollPad();
  assert.equal(h.Input.leftEdge, true);
  h.g('Game.updUpgrade(1/60)');
  assert.equal(h.Game.upgSel, 0);
});

test('手把 Y 產生單次重開邊緣，放開後才能再按', () => {
  const { h, pad } = padHarness();
  pad.buttons[3].pressed = true;
  h.Input.pollPad();
  assert.equal(h.Input.restartEdge, true);
  h.Input.endFrame(); h.Input.pollPad();
  assert.equal(h.Input.restartEdge, false);
  h.Input.endFrame(); h.Input.pollPad();
  assert.equal(h.Input.restartEdge, false, '持續壓住不能連發');
  pad.buttons[3].pressed = false; h.Input.pollPad();
  pad.buttons[3].pressed = true; h.Input.pollPad();
  assert.equal(h.Input.restartEdge, true);
});

test('勝利與結算隱藏世界教學浮字，回到遊玩時恢復', () => {
  const h = reset(6), g = h.g;
  g('Game.lvl.hints=[{x:500,y:260,txt:"背景教學浮字"}];Game.iris=0;Game.irisDir=0;window.__hintDraws=0');
  g('CTX.fillText=(str)=>{if(String(str).includes("背景教學浮字"))window.__hintDraws++}');
  g('Game.state="win";Game.winT=1;Game.draw()');
  assert.equal(g('window.__hintDraws'), 0);
  g('Game.state="over";Game.overT=1;Game.draw()');
  assert.equal(g('window.__hintDraws'), 0);
  g('Game.state="play";Game.draw()');
  assert.equal(g('window.__hintDraws'), 1);
});
