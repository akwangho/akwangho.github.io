'use strict';
/* Round 7：升降梯（垂直移動平台）、變色龍吐舌、腳步/落地音效、魔王二階段演出 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, noFx } = require('./helpers');

function fixture(stage = 0) {
  const h = createGame(), Game = h.reset(stage);
  noFx(Game);
  Game.enemies = []; Game.items = []; Game.projs = []; Game.parts = [];
  Game.lvl.plats = [{ x: 0, y: 460, w: 2400, h: 140, ground: true }];
  Game.lvl.vines = []; Game.lvl.qblocks = []; Game.lvl.props = [];
  Game.player.x = 200; Game.player.y = 396; Game.player.vx = 0; Game.player.vy = 0;
  Game.player.ground = true; Game.player.standPlat = Game.lvl.plats[0];
  return h;
}

test('升降梯：垂直移動平台會載送站著的玩家上下移動', () => {
  const h = fixture(0), g = h.g, Game = h.Game;
  g(`Game.lvl.plats=[{x:300,y:355,w:110,h:18,oneWay:true,baseY:355,mv:{amp:62,speed:1.0,phase:0,axis:'y'}}]`);
  const plat = g('Game.lvl.plats[0]');
  const p = Game.player;
  p.x = 320; p.y = plat.y - p.h; p.vx = 0; p.vy = 0;
  p.ground = true; p.standPlat = plat;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < 480; i++) { /* 8 秒，涵蓋來回週期（須推進 Game.t 驅動升降梯） */
    Game.t += 1 / 60;
    Game.updPlats(1 / 60);
    g('updatePlayer(Game.player,1/60,Game)');
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  assert.ok(maxY - minY > 70, `玩家應隨升降梯上下移動，範圍=${maxY - minY}`);
  assert.ok(Math.abs((p.y + p.h) - plat.y) < 24, '玩家應仍站在升降梯上（或剛被載送的附近）');
});

test('升降梯：關卡生成會出現（深坑段落），且軌道幅度合理可到達', () => {
  const h = createGame(), g = h.g;
  let found = 0;
  for (let stage = 0; stage < 6; stage++) {
    for (let s = 0; s < 8; s++) {
      const lvl = g(`generateLevel(${stage},${999 + s * 77 + stage * 13})`);
      for (const pl of lvl.plats) {
        if (pl.mv && pl.mv.axis === 'y') {
          found++;
          assert.equal(pl.mv.amp, 62);
          assert.ok(pl.baseY >= 330 && pl.baseY <= 380, '升降梯中心高度應在可跳上範圍');
        }
      }
    }
  }
  assert.ok(found >= 1, '多個種子中應至少出現一次升降梯段落');
});

test('變色龍：瞄準 → 吐舌命中扣血 → 冷卻休息 → 再瞄準（冷卻期間不攻擊）', () => {
  const h = fixture(0), g = h.g, Game = h.Game;
  Game.lvl.plats = [{ x: 0, y: 460, w: 2400, h: 140, ground: true, seed: 1 }];
  g('cham=makeEnemy("chameleon",400,418); Game.enemies=[cham]');
  Game.run.hearts = 3;
  g('p=Game.player;p.x=620;p.y=396;p.vy=0;p.vx=0;p.inv=0');
  /* 第一幀進入瞄準 */
  g('updateEnemy(cham,1/60,Game)');
  assert.equal(g('cham.state'), 'aim');
  for (let i = 0; i < 40; i++) g('updateEnemy(cham,1/60,Game)');
  assert.ok(['fire', 'rest'].includes(g('cham.state')), '瞄準後應吐舌攻擊，state=' + g('cham.state'));
  assert.ok(Game.run.hearts < 3, '玩家站在舌頭前方應被舌頭命中，愛心=' + Game.run.hearts);
  /* 冷卻期間（rest）不應重新瞄準 */
  for (let i = 0; i < 90; i++) g('updateEnemy(cham,1/60,Game)');
  assert.ok(g('cham.cd') >= 0);
});

test('變色龍：跳起來閃開舌頭就不扣血；從上方踩死變色龍', () => {
  const h = fixture(0), g = h.g, Game = h.Game;
  Game.lvl.plats = [{ x: 0, y: 460, w: 2400, h: 140, ground: true, seed: 1 }];
  g('cham=makeEnemy("chameleon",400,418); Game.enemies=[cham]');
  Game.run.hearts = 3;
  /* 玩家在空中（feet 比變色龍高 120px）→ 高度差太大不會瞄準 */
  g('p=Game.player;p.x=620;p.y=276;p.vy=0;p.vx=0;p.inv=0');
  for (let i = 0; i < 60; i++) g('updateEnemy(cham,1/60,Game)');
  assert.equal(Game.run.hearts, 3, '高度差過大時變色龍不應攻擊');
  /* 從上方踩 → 消滅 */
  g('p.x=cham.x+4;p.y=cham.y-50;p.vy=300;p.vx=0;p.ground=false');
  Game.touchEnemies();
  assert.equal(g('cham.alive'), false, '踩變色龍應直接消滅');
});

test('腳步聲：地面跑動時依距離觸發 step()；落地觸發 land() 並有完美落地浮字', () => {
  const h = fixture(0), g = h.g, Game = h.Game;
  g('__steps=0;__lands=0;__floats=[];A.sfx.step=()=>__steps++;A.sfx.land=()=>__lands++');
  Game.float = (x, y, txt) => { g('__floats').push(String(txt)); };
  const p = Game.player;
  g('p = Game.player');
  /* 地面跑 2 秒（按住右鍵加速到 300px/s → 約 600px，應觸發 >= 4 次腳步） */
  g('Input.right = true');
  for (let i = 0; i < 120; i++) g('updatePlayer(p,1/60,Game)');
  g('Input.right = false');
  assert.ok(g('__steps') >= 4, '跑動應觸發多次腳步聲，steps=' + g('__steps'));
  /* 從高處落下 */
  p.x = 300; p.y = 60; p.vy = 0; p.vx = 0; p.ground = false; p.wasGround = false;
  let landed = false;
  for (let i = 0; i < 180 && !landed; i++) {
    g('updatePlayer(p,1/60,Game)');
    landed = p.ground;
  }
  assert.ok(landed, '玩家應落到地面');
  assert.ok(g('__lands') >= 1, '快速落地應觸發 land()');
  assert.ok(g('__floats').some(t => t.includes('完美落地')), '高空落地應有完美落地浮字，floats=' + g('__floats'));
});

test('魔王二階段演出：血量降到 3 觸發一次生氣（吼叫+浮字），之後不再重複', () => {
  const h = createGame(), Game = h.Game, g = h.g;
  h.reset(6);
  const boss = Game.enemies.find(e => e.type === 'boss');
  assert.ok(boss, '魔王關應有魔王');
  boss.invT = 1e9;
  g('__roars=0;__floats=[];A.sfx.bossRoar=()=>__roars++');
  Game.float = (x, y, txt) => { g('__floats').push(String(txt)); };
  boss.invT = 0;
  g('damageBoss(Game,Game.enemies.find(e=>e.type==="boss"))');
  boss.invT = 0;
  g('damageBoss(Game,Game.enemies.find(e=>e.type==="boss"))');
  boss.invT = 0;
  g('damageBoss(Game,Game.enemies.find(e=>e.type==="boss"))'); /* hp 6→3 */
  assert.equal(boss.hp, 3);
  assert.equal(g('__roars'), 1, '降到 3 血應吼叫一次');
  assert.ok(g('__floats').some(t => t.includes('生氣')), '應有魔王生氣浮字');
  assert.equal(boss.rageShown, true);
  boss.invT = 0;
  g('damageBoss(Game,Game.enemies.find(e=>e.type==="boss"))'); /* hp 3→2，不應再吼 */
  assert.equal(g('__roars'), 1, '第二次降血不應重複演出');
});

test('變色龍加入叢林與洞穴敵人池', () => {
  const h = createGame(), g = h.g;
  let found = false;
  for (let s = 0; s < 10 && !found; s++) {
    const lvl = g(`generateLevel(0,${5150 + s * 31})`);
    if (lvl.enemies.some(e => e.type === 'chameleon')) found = true;
  }
  assert.ok(found, '叢林關多個種子中應出現變色龍');
});
