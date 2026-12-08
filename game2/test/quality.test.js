'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, noFx } = require('./helpers');

function advance(h, seconds, stop) {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) {
    h.Game.tick(1 / 60);
    if (stop?.()) return;
  }
}
function click(h, x, y) {
  h.Input.click.x = x; h.Input.click.y = y; h.Input.click.edge = true;
  h.Game.tick(1 / 60);
}
function fixture(stage = 0) {
  const h = createGame(), Game = h.reset(stage);
  noFx(Game);
  Game.enemies = []; Game.items = []; Game.projs = []; Game.parts = [];
  Game.lvl.checkpoints = []; Game.lvl.vines = []; Game.lvl.qblocks = []; Game.lvl.props = [];
  Game.lvl.plats = [{ x: 0, y: 460, w: 2400, h: 140, ground: true }];
  Object.assign(Game.player, { x: 200, y: 396, vx: 0, vy: 0, ground: true, standPlat: Game.lvl.plats[0] });
  return h;
}

test('Canvas 座標與所有觸控按鈕支援按下、放開、取消和邊緣清除', () => {
  const h = createGame();
  h.canvas.emit('pointerdown', { clientX: 480, clientY: 135 });
  assert.equal(h.g('[Input.click.x,Input.click.y,Input.click.edge].join()'), '480,135,true');
  h.touch('left'); h.touch('right', 'pointerdown', 2); h.touch('down', 'pointerdown', 3);
  assert.equal(h.g('Input.left && Input.right && Input.down && Input.leftEdge && Input.rightEdge'), true);
  h.touch('fire'); h.touch('dash'); h.touch('pause');
  assert.equal(h.g('Input.fire && Input.dash && Input.fireEdge && Input.dashEdge && Input.pauseEdge'), true);
  h.touch('jump');
  assert.equal(h.g('Input.jump && Input.jp'), true);
  h.touch('jump', 'pointerup');
  assert.equal(h.g('!Input.jump && Input.jr'), true);
  h.touch('left', 'pointercancel'); h.touch('right', 'pointerleave', 2); h.touch('down', 'pointerup', 3);
  assert.equal(h.g('Input.left || Input.right || Input.down'), false);
  h.Input.endFrame();
  assert.equal(h.g('Input.fireEdge || Input.dashEdge || Input.pauseEdge || Input.click.edge || Input.jr'), false);
  assert.equal(h.g('Input.fire && Input.dash'), true, 'held buttons survive edge cleanup');
  h.emit('blur');
  assert.equal(h.g('Input.fire || Input.dash'), false);
});

test('所有鍵盤別名、Enter、數字鍵與存檔例外都安全', () => {
  const h = createGame();
  for (const code of ['KeyA', 'KeyD', 'KeyS', 'KeyW', 'KeyJ', 'KeyK', 'Enter', 'Numpad1']) h.key(code);
  assert.equal(h.g('Input.left && Input.right && Input.down && Input.jump && Input.fire && Input.dash'), true);
  assert.equal(h.g('Input.digitEdge'), 1);
  for (const code of ['KeyA', 'KeyD', 'KeyS', 'KeyW', 'KeyJ', 'KeyK', 'Enter']) h.key(code, false);
  h.key('Escape'); h.key('Numpad3');
  assert.equal(h.g('Input.pauseEdge && Input.digitEdge === 3'), true);
  h.g('localStorage.getItem=()=>{throw new Error("denied")};localStorage.setItem=()=>{throw new Error("full")}');
  assert.doesNotThrow(() => h.g('Save.load();Save.save()'));
});

test('暫停選單可用滑鼠繼續、重新開始與回標題', () => {
  const h = fixture();
  h.Game.state = 'pause'; click(h, 480, 326);
  assert.equal(h.Game.state, 'play');
  h.Game.state = 'pause'; click(h, 480, 392);
  assert.equal(h.Game.irisDir, 1);
  advance(h, 1, () => h.Game.state === 'play' && h.Game.irisDir === 0);
  assert.equal(h.Game.state, 'play');
  h.Game.state = 'pause'; click(h, 480, 458);
  advance(h, 1, () => h.Game.state === 'title');
  assert.equal(h.Game.state, 'title');
  advance(h, 1, () => h.Game.irisDir === 0);
  click(h, 100, 100);
  advance(h, 1, () => h.Game.state === 'play');
  assert.equal(h.Game.state, 'play');
});

test('Game Over 與勝利畫面的滑鼠重玩和回標題路徑', () => {
  for (const state of ['over', 'win']) {
    let h = fixture(state === 'win' ? 3 : 0);
    h.Game.state = state; h.Game.overT = 2; h.Game.winT = 2;
    click(h, 480, state === 'over' ? 356 : 416);
    advance(h, 1, () => h.Game.state === 'play');
    assert.equal(h.Game.state, 'play', `${state} retry`);
    h = fixture(state === 'win' ? 3 : 0);
    h.Game.state = state; h.Game.overT = 2; h.Game.winT = 2;
    click(h, 480, state === 'over' ? 422 : 482);
    advance(h, 1, () => h.Game.state === 'title');
    assert.equal(h.Game.state, 'title', `${state} title`);
  }
});

test('強化卡點擊、無效選擇與靜音按鈕邊界', () => {
  const h = fixture();
  h.Game.openUpgrade();
  h.Game.upgChoices = [{ id: 'djump', icon: '', name: '', desc: '' }, { id: 'fire', icon: '', name: '', desc: '' }, { id: 'dash', icon: '', name: '', desc: '' }];
  h.Game.chooseUpgrade(99);
  assert.equal(h.Game.state, 'upgrade');
  click(h, 480, 270);
  assert.equal(h.Game.state, 'clear');
  assert.equal(h.g('Game.run.upg.includes("fire")'), true);
  const muted = h.A.muted;
  h.Game.state = 'play'; click(h, 926, 30);
  assert.equal(h.A.muted, !muted);
});

test('五個生物群系、所有遊戲狀態、HUD 與投射物都能繪製', () => {
  const h = createGame();
  h.g('Math.random=()=>0'); /* 覆蓋環境粒子分支並讓測試可重現 */
  for (let stage = 0; stage < 5; stage++) {
    h.Game.startRun(); h.Game.seed = 1234; h.Game.beginStage(stage);
    h.Game.run.carryStar = true; h.Game.camElevated = true; h.Game.airStomps = 3;
    h.Game.run.upg = ['djump', 'fire']; h.Game.bannerT = 2.2;
    h.Game.updAmbient(1 / 60);
    assert.doesNotThrow(() => h.Game.draw());
  }
  h.Game.openUpgrade();
  for (const state of ['play', 'pause', 'clear', 'upgrade', 'over', 'win', 'dying']) {
    h.Game.state = state; h.Game.clearT = 1; h.Game.overT = 1; h.Game.winT = 1;
    assert.doesNotThrow(() => h.Game.draw(), state);
  }
  for (const kind of ['fire', 'nut', 'rain', 'gwave']) {
    h.g(`Game.drawProj(CTX,{kind:'${kind}',x:100,y:100,vx:20,vy:0,rot:0})`);
  }
  h.Game.state = 'title';
  h.Game.parts = [
    { kind: 'banana-float', x: 20, y: 500, vx: 0, vy: -20, life: 2, maxLife: 2, size: 10, color: '#fff', rot: 0, vr: 0 },
    { kind: 'butterfly', x: 900, y: 200, vx: -20, vy: 0, life: 2, maxLife: 2, size: 6, color: '#fff', rot: 0, vr: 0 }
  ];
  assert.doesNotThrow(() => h.Game.draw());
});

test('粒子更新涵蓋環境、衝擊波與到期清理', () => {
  const h = fixture();
  const kinds = ['leaf', 'confetti', 'firefly', 'butterfly', 'dust', 'shock'];
  h.Game.parts = kinds.map(kind => ({ kind, x: 100, y: 100, vx: 1, vy: 1, life: 0.2, maxLife: 0.2, size: 4, color: '#fff', rot: 0, vr: 1 }));
  h.Game.texts = [{ x: 0, y: 10, txt: 'ok', life: 0.01, maxLife: 1 }];
  h.Game.updFx(0.1);
  assert.equal(h.Game.parts.length, kinds.length);
  assert.equal(h.Game.texts.length, 0);
  h.Game.updFx(0.2);
  assert.equal(h.Game.parts.length, 0);
});

test('踩擊、連擊衝擊波、刺球傷害與魔王無敵反彈', () => {
  const h = fixture(), g = h.g;
  g(`Game.run.upg=['shock'];e1=makeEnemy('snail',200,400);e2=makeEnemy('frog',250,400);Game.enemies=[e1,e2];
    Object.assign(Game.player,{x:205,y:345,vy:300,vx:0,inv:0});Game.touchEnemies()`);
  assert.equal(g('e1.alive || e2.alive'), false);
  assert.equal(g('Game.run.bananas'), 4, '兩次擊殺各 +2；衝擊波擊殺不額外算空中連擊');
  assert.ok(g('Game.player.vy') < 0);
  g(`e=makeEnemy('spiky',200,400);Game.enemies=[e];Object.assign(Game.player,{x:200,y:396,vy:0,inv:0,dashT:0});hearts=Game.run.hearts;Game.touchEnemies()`);
  assert.equal(g('Game.run.hearts'), g('hearts') - 1);
  const b = fixture(4);
  b.g(`e=Game.boss;Game.enemies=[e];e.invT=1;hp=e.hp;Object.assign(Game.player,{x:e.x+20,y:e.y-54,vy:300,vx:0,inv:0});Game.touchEnemies()`);
  assert.equal(b.g('e.hp'), b.g('hp'));
  assert.ok(b.g('Game.player.vy') < 0);
});

test('掉洞重生會放下大星星、重置攀爬並保留可再撿任務物', () => {
  const h = fixture(), g = h.g;
  g(`Game.run.carryStar=true;Game.run.hearts=3;Game.player.onVine={x:1,y1:1,y2:2};Game.player.y=900;Game.player.vy=0;
    Game.respawn={x:200,y:460};Game.lvl.goal=null;Game.updPlay(1/60)`);
  assert.equal(g('Game.run.hearts'), 2);
  assert.equal(g('Game.run.carryStar'), false);
  assert.equal(g('Game.player.onVine'), null);
  assert.equal(g('Game.player.y+Game.player.h'), 460);
  assert.equal(g('Game.items.filter(i=>i.type==="bigstar"&&!i.taken).length'), 1);
});

test('滿血王座、滿血檢查點、平台動畫與轉場重入不會重複獎勵', () => {
  const h = fixture(), g = h.g;
  g(`pd={kind:'pedestal',x:223,y:460,done:false};Game.lvl.props=[pd];Game.run.carryStar=true;Game.run.hearts=Game.run.maxHearts;
    Game.player.x=200;Game.player.y=360;Game.updItems(1/60)`);
  assert.equal(g('pd.done && !Game.run.carryStar'), true);
  assert.equal(g('Game.run.hearts'), g('Game.run.maxHearts'));
  g(`cp={x:100,y:460,on:false};Game.lvl.checkpoints=[cp];Game.updGoal();Game.updGoal()`);
  assert.equal(g('Game.run.hearts'), g('Game.run.maxHearts'));
  g(`mv={x:100,y:300,w:100,h:18,baseX:100,padT:0.1,mv:{amp:30,speed:1,phase:0}};qb={t:0.1};Game.lvl.plats=[mv];Game.lvl.qblocks=[qb];Game.updPlats(0.05)`);
  assert.ok(Number.isFinite(g('mv.x')));
  assert.ok(g('mv.padT') < 0.1 && g('qb.t') < 0.1);
  h.Game.irisDir = 1; const cb = () => { throw new Error('must not replace'); }; h.Game.irisCb = cb;
  h.Game.irisTo(() => {});
  assert.equal(h.Game.irisCb, cb);
});
