'use strict';
/* Round 9：貼牆滑落與蹬牆跳、三段跳升級、移動鋸片、衝刺殘影、連擊踩踏音調 */
const { test } = require('node:test');
const assert = require('node:assert');
const { createGame } = require('./helpers');

function reset(stage) { const h = createGame(); h.g('Game.startRun()'); h.g(`Game.beginStage(${stage})`); return h; }
function noFx(Game) { Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {}; }

function fixture(h, extraPlat) {
  const { g, Game } = h;
  noFx(Game);
  const plats = '[{ x: 0, y: 460, w: 2600, h: 40, ground: true, seed: 1 }' + (extraPlat ? ', ' + extraPlat : '') + ']';
  g(`Game.lvl.plats = ${plats}`);
  g('Game.enemies = []; Game.items = []; Game.lvl.saws = []; p = Game.player');
  const p = Game.player;
  p.x = 200; p.y = 396; p.vx = 0; p.vy = 0; p.ground = true; p.inv = 0; p.invT = 0; p.dashT = 0; p.wallSide = 0;
  return p;
}

test('貼牆滑落：壓著牆面方向下滑時速度封頂；蹬牆跳向外彈出', () => {
  const h = reset(0); const { g, Game } = h;
  const p = fixture(h, '{ x: 800, y: 150, w: 40, h: 310, seed: 9 }');
  p.x = 700; p.y = 150; p.ground = false;
  g('Input.right = true');
  let sawWall = false, maxVyLate = -1, wallFrames = 0;
  for (let i = 0; i < 90; i++) {
    g('updatePlayer(p, 1/60, Game)');
    if (p.wallSide === 1) sawWall = true;
    wallFrames = (p.wallSide === 1 && !p.ground) ? wallFrames + 1 : 0;
    if (wallFrames >= 4) maxVyLate = Math.max(maxVyLate, p.vy);
    if (wallFrames >= 12) break; /* 已穩定貼牆滑落，趁還沒滑到地面測蹬牆跳 */
  }
  assert.ok(sawWall, '應貼到右側牆面（wallSide=1）');
  assert.ok(maxVyLate > 0 && maxVyLate <= 230, `貼牆滑落速度應封頂，實際 ${maxVyLate}`);
  g('Input.jp = true');
  g('updatePlayer(p, 1/60, Game)');
  g('Input.jp = false; Input.right = false');
  assert.ok(p.vy < -300, `蹬牆跳應向上彈，vy=${p.vy}`);
  assert.ok(p.vx < -200, `蹬牆跳應向外（左）彈，vx=${p.vx}`);
  assert.strictEqual(p.face, -1, '蹬牆跳後應面向外側');
});

test('三段跳升級：tjump 讓 maxJumps = 3', () => {
  const h = reset(0); const { g } = h;
  assert.strictEqual(g('makePlayer(0, 0, Game.run).maxJumps'), 1);
  g("Game.run.upg.push('djump')");
  assert.strictEqual(g('makePlayer(0, 0, Game.run).maxJumps'), 2);
  g("Game.run.upg.push('tjump')");
  assert.strictEqual(g('makePlayer(0, 0, Game.run).maxJumps'), 3);
});

test('三段跳：空中可連跳三次、第三跳後耗盡', () => {
  const h = reset(0); const { g, Game } = h;
  const p = fixture(h);
  g("Game.run.upg.push('tjump')");
  p.maxJumps = 3;
  p.x = 300; p.y = 200; p.vy = 0; p.ground = false; p.coyote = 0; p.jumps = 0; p.wasGround = false;
  let ok = 0;
  for (let k = 0; k < 3; k++) {
    g('Input.jp = true');
    g('updatePlayer(p, 1/60, Game)');
    g('Input.jp = false');
    if (p.vy < -200) ok++;
    p.vy = 0; /* 固定每跳都從靜止測起 */
    for (let i = 0; i < 5; i++) g('updatePlayer(p, 1/60, Game)');
    p.x = 300; p.y = 200;
  }
  assert.strictEqual(ok, 3, `應成功空中連跳 3 次，實際 ${ok}`);
  assert.strictEqual(p.jumps, 3);
  g('Input.jp = true');
  g('updatePlayer(p, 1/60, Game)');
  g('Input.jp = false');
  assert.ok(p.vy >= 0 || p.jumps === 3, '跳躍次數耗盡後不應再跳');
});

test('鋸片：會沿軌道移動且碰到會受傷', () => {
  const h = reset(0); const { g, Game } = h;
  const p = fixture(h);
  g('Game.lvl.saws = [{ x: 600, y: 436, baseX: 600, amp: 80, speed: 1.2, phase: 0, r: 22 }]');
  g('Game.t = 0');
  p.x = 577; p.y = 396; p.vx = 0; p.vy = 0;
  const before = g('Game.run.hearts');
  for (let i = 0; i < 3; i++) g('Game.updPlay(1/60)');
  const after = g('Game.run.hearts');
  assert.strictEqual(after, before - 1, '站在鋸片位置應扣一顆愛心');
  p.x = 100; p.inv = 0; p.invT = 0;
  g('Game.hitstop = 0; Game.t += 1.3'); /* damagePlayer 的 hitstop 會讓 updPlay 前幾幀提前返回 */
  g('Game.updPlay(1/60)');
  const sx = g('Game.lvl.saws[0].x');
  assert.ok(Math.abs(sx - 600) > 20, `鋸片應已移動，x=${sx}`);
});

test('鋸片：各關隨機生成於寬地面', () => {
  const h = createGame(); const { g } = h;
  let found = 0;
  for (let st = 0; st < 6; st++) for (let s = 0; s < 12; s++) {
    const saws = g(`generateLevel(${st}, ${9100 + st * 100 + s}).saws`);
    if (saws && saws.length) { found++; assert.ok(saws[0].amp >= 60 && saws[0].r === 22); }
  }
  assert.ok(found >= 3, `跨關隨機種子應多次出現鋸片，實際 ${found}`);
});

test('衝刺殘影：dash 時產生 ghost 粒子', () => {
  const h = reset(0); const { g, Game } = h;
  const p = fixture(h);
  g("Game.run.upg.push('dash')");
  Game.parts = [];
  g('Input.dashEdge = true');
  g('updatePlayer(p, 1/60, Game)');
  g('Input.dashEdge = false');
  assert.ok(p.dashT > 0, '應進入衝刺狀態');
  for (let i = 0; i < 3; i++) g('updatePlayer(p, 1/60, Game)');
  assert.ok(Game.parts.some(pt => pt.kind === 'ghost'), '衝刺應留下 ghost 殘影');
});

test('連擊踩踏：stomp 音調隨 airStomps 上升', () => {
  const h = reset(0); const { g, Game } = h;
  const p = fixture(h);
  g('snail = makeEnemy("snail", 640, 428)');
  Game.enemies = [h.context.snail];
  g('__pm = -1; A.sfx.stomp = function (m) { __pm = m; }');
  g('Game.airStomps = 3');
  p.x = 644; p.y = 378; p.vy = 300; p.invT = 0;
  g('Game.touchEnemies()');
  const m = g('__pm');
  assert.ok(m > 1.3, `連擊踩踏音調倍率應 >1.3，實際 ${m}`);
});
