'use strict';
/* Round 16：藏寶磚、衝刺撞擊、按住連發、破紀錄標記 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g("Game.lvl.plats = [{x:0,y:460,w:3000,h:40,ground:true,seed:1}]; Game.lvl.qblocks = []; Game.lvl.saws = []; Game.enemies = []; Game.items = []; Game.lvl.items = Game.items; Game.lvl.checkpoints = []; Game.projs = []; p = Game.player; Game.t = 0");
  return h;
}
function placePlayer(h, x, y) {
  const p = h.Game.player;
  p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.ground = true; p.inv = 0; p.dashT = 0; p.starT = 0;
  return p;
}

test('藏寶磚生成：部份磚塊帶 cache 旗標且都是磚塊內容', () => {
  const h = reset();
  /* VM 內統計（host 物件跨界不傳遞過來）：全部關卡 × 多種子 */
  const stats = h.g(`(() => { let c = 0, b = 0, tq = 0; for (let st = 0; st < 7; st++) for (let s = 0; s < 12; s++) { const l = generateLevel(st, 4200 + st * 1000 + s * 71); tq += l.qblocks.length; for (const q of l.qblocks) if (q.cache) { c++; if (q.content !== 'brick') b++; } } return c + '/' + b + '/' + tq; })()`);
  const [c, b, tq] = String(stats).split('/').map(Number);
  assert.ok(tq > 50, `應掃過足夠磚塊（${stats}）`);
  assert.ok(c >= 3, `藏寶磚應出現多次（${stats}）`);
  assert.equal(b, 0, '藏寶磚內容必須是 brick');
});

test('藏寶磚碎裂 +5 香蕉，一般磚塊不給', () => {
  const h = reset();
  h.g(`
    function addB(cache, x) {
      const qb = { x, y: 332, w: 52, h: 52, content: 'brick', cache, used: false, gone: false, t: 0, seed: 9 };
      Game.lvl.qblocks.push(qb);
      Game.lvl.plats.push({ x, y: 332, w: 52, h: 52, seed: 9, qb });
      return qb;
    }
    cacheB = addB(true, 300); plainB = addB(false, 500);
  `);
  const b = h.g('Game.run.bananas');
  h.g('breakBlock(Game, plainB)');
  assert.equal(h.g('Game.run.bananas') - b, 0, '一般磚塊不給香蕉');
  h.g('breakBlock(Game, cacheB)');
  assert.equal(h.g('Game.run.bananas') - b, 5, '藏寶磚應 +5');
  assert.equal(h.g('cacheB.gone'), true);
});

test('衝刺撞擊：衝刺側撞消滅敵人、魔王扣血，不扣玩家愛心', () => {
  const h = reset();
  placePlayer(h, 470, 430);
  h.Game.player.dashT = 0.3; h.Game.player.vy = 0;
  h.g("victim = makeEnemy('snail', 500, 422); Game.enemies.push(victim)");
  const hearts = h.g('Game.run.hearts');
  h.g('Game.touchEnemies()');
  assert.equal(h.g('victim.alive'), false, '衝刺側撞應消滅蝸牛');
  assert.equal(h.g('Game.run.hearts'), hearts, '不應扣血');
  /* 魔王 */
  const h2 = reset(5);
  placePlayer(h2, 470, 380);
  h2.Game.player.dashT = 0.3; h2.Game.player.vy = 0;
  h2.g("bossE = makeEnemy('boss', 500, 340); bossE.hp = 6; Game.enemies.push(bossE)");
  h2.g('Game.touchEnemies()');
  assert.equal(h2.g('bossE.hp'), 5, '衝刺撞魔王應扣 1 血');
});

test('按住連發：fireEdge 消失後持續按住仍可發射第二發', () => {
  const h = reset();
  placePlayer(h, 300, 396);
  h.g("Game.run.upg.push('fire'); Input.fire = true; Input.fireEdge = false; Input.jump = false");
  h.g('updatePlayer(p, 1/60, Game)');
  const n1 = h.Game.projs.filter(pr => pr.kind === 'fire').length;
  assert.equal(n1, 1, '按住應發射第一發');
  h.g('p.fireCd = 0; updatePlayer(p, 1/60, Game)');
  const n2 = h.Game.projs.filter(pr => pr.kind === 'fire').length;
  assert.equal(n2, 2, '冷卻結束後按住應發射第二發');
  h.g('Input.fire = false');
});

test('破紀錄標記：新紀錄寫入 _newBest，非紀錄時清除', () => {
  const h = reset();
  h.g('Game.run._stageElapsed = 50; Game.recordBestTime()');
  assert.equal(h.g('Game._newBest'), 50, '第一次通關應標記新紀錄');
  h.g('Game.run._stageElapsed = 60; Game.recordBestTime()');
  assert.equal(h.g('Game._newBest'), 0, '比紀錄慢不應標記');
  h.g('Game.run._stageElapsed = 40; Game.recordBestTime()');
  assert.equal(h.g('Game._newBest'), 40, '破紀錄應重新標記');
});
