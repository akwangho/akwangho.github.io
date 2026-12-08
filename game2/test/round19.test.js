'use strict';
/* Round 19：滑行殼撞碎磚塊、踐踏落彈簧超級彈跳 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g("Game.lvl.plats = [{x:0,y:460,w:3000,h:40,ground:true,seed:1}]; Game.items = []; Game.lvl.items = Game.items; Game.lvl.checkpoints = []; Game.projs = []; p = Game.player; Game.t = 0");
  return h;
}

test('滑行龜殼撞到紅磚：磚塊碎裂、問號磚不受影響', () => {
  const h = reset();
  /* 紅磚在地面上再往右一點，殼從左滑向它 */
  h.g(`brickB = {x:212, y:408, w:52, h:52, content:'brick', cache:false, used:false, gone:false, t:0, seed:9, };
    qPlat = {x:212, y:408, w:52, h:52, seed:9, qb:brickB}; brickB.plat = qPlat;
    qbPlatList = [qPlat];
    Game.lvl.plats.push(qPlat);
    Game.lvl.qblocks = [brickB];
    questionB = {x:400, y:408, w:52, h:52, content:'banana', cache:false, used:false, gone:false, t:0, seed:9};
    qPlat2 = {x:400, y:408, w:52, h:52, seed:9, qb:questionB}; questionB.plat = qPlat2;
    Game.lvl.plats.push(qPlat2); Game.lvl.qblocks.push(questionB);
    shell = makeEnemy('turtle', 120, 418); shell.shell = true; shell.slide = true; shell.dir = 1; shell.st = 5; shell.vy = 0; shell.vx = 0;
    Game.enemies = [shell];`);
  const gone = h.g(`(() => { for (let i = 0; i < 120 && !brickB.gone; i++) updateEnemy(shell, 1/60, Game); return brickB.gone; })()`);
  assert.equal(gone, true, '滑行殼應撞碎紅磚');
  assert.equal(h.g('questionB.gone'), false, '問號磚不被殼撞碎');
  assert.equal(h.g('questionB.used'), false, '問號磚不被殼頂開');
});

test('踐踏落彈簧：超級彈跳 vy=-1600；一般落下 -1180', () => {
  const h = reset();
  h.g(`padPlat = {x:200, y:452, w:44, h:8, seed:1, pad:true}; Game.lvl.plats.push(padPlat);`);
  const p = h.Game.player;
  const drop = (vy0, pounded) => {
    p.x = 200; p.y = 360; p.vx = 0; p.vy = vy0; p.pounded = pounded; p.ground = false; p.inv = 0;
    /* 多幀落下直到彈起為止 */
    return h.g(`(() => { let lastVy = 0; for (let i = 0; i < 40; i++) { updatePlayer(p, 1/60, Game); lastVy = p.vy; if (lastVy < -100) break; } return lastVy; })()`);
  };
  const vy1 = drop(700, false);
  assert.ok(vy1 < -1000, `一般彈簧應彈起（vy=${vy1}）`);
  const vy2 = drop(1000, true);
  assert.ok(vy2 < vy1 - 200, `踐踏彈簧應明顯更強：${vy2} < ${vy1}`);
});
