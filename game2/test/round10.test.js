'use strict';
/* Round 10：問號磚實體化（可站/頭撞/側撞）、可碎磚塊、踐踏碎磚與頂開問號磚 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset(stage = 0) {
  const h = createGame(); const g = h.g, Game = h.Game;
  g('Game.startRun()'); g(`Game.beginStage(${stage})`);
  Game.burst = () => {}; Game.float = () => {}; Game.shake = () => {}; Game.flash = () => {};
  g('Game.lvl.plats = [{x:0,y:460,w:3000,h:40,ground:true,seed:1}]; Game.lvl.qblocks = []; Game.lvl.saws = []; Game.enemies = []; Game.items = []; p = Game.player');
  return h;
}
function addBlock(h, content, x, y) {
  return h.g(`(() => { const qb = { x: ${x}, y: ${y}, w: 52, h: 52, used: false, t: 0, content: '${content}' };
    Game.lvl.qblocks.push(qb);
    const pl = { x: ${x}, y: ${y}, w: 52, h: 52, seed: 9, qb };
    Game.lvl.plats.push(pl);
    return qb; })()`);
}
function place(h, x, y) {
  const p = h.Game.player;
  p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.ground = false; p.pounded = false; p.inv = 0; p.dashT = 0;
  return p;
}
function frames(h, n) { for (let i = 0; i < n; i++) h.g('updatePlayer(p, 1/60, Game)'); }

test('問號磚實體：從上方落下能站上去', () => {
  const h = reset();
  const qb = addBlock(h, 'banana', 600, 332);
  const p = place(h, 603, 200);
  frames(h, 70);
  assert.equal(p.ground, true, '應站在問號磚上');
  assert.ok(Math.abs(p.y + p.h - qb.y) < 2, `腳底應貼磚頂，feet=${p.y + p.h} qbTop=${qb.y}`);
  assert.equal(qb.used, false, '站上去不應被頂開');
});

test('問號磚實體：側面撞上會被擋下', () => {
  const h = reset();
  const qb = addBlock(h, 'banana', 600, 396);
  const p = place(h, 470, 396);
  p.ground = true;
  h.g('Input.right = true');
  let maxRight = 0;
  for (let i = 0; i < 60; i++) { h.g('updatePlayer(p, 1/60, Game)'); maxRight = Math.max(maxRight, p.x + p.w); }
  assert.ok(maxRight <= qb.x + 2, `玩家不應穿透磚側，maxRight=${maxRight} qbX=${qb.x}`);
});

test('頭撞問號磚：跳起撞到下緣會頂出香蕉', () => {
  const h = reset();
  const qb = addBlock(h, 'banana', 600, 332);
  const p = place(h, 603, 396);
  p.ground = true;
  const before = h.g('Game.run.bananas');
  h.g('Input.jp = true');
  frames(h, 1);
  h.g('Input.jp = false');
  for (let i = 0; i < 40 && !qb.used; i++) h.g('updatePlayer(p, 1/60, Game)');
  assert.equal(qb.used, true, '頭撞後問號磚應被頂開');
  assert.ok(h.g('Game.run.bananas') >= before + 3, '應獲得 +3 香蕉');
});

test('頭撞磚塊：從下方撞會碎裂並移除碰撞', () => {
  const h = reset();
  const qb = addBlock(h, 'brick', 600, 332);
  const p = place(h, 603, 396);
  p.ground = true;
  h.g('Input.jp = true');
  frames(h, 1);
  h.g('Input.jp = false');
  for (let i = 0; i < 40 && !qb.gone; i++) h.g('updatePlayer(p, 1/60, Game)');
  assert.equal(qb.gone, true, '磚塊應被撞碎');
  assert.equal(h.g('Game.lvl.plats.some(pl => pl.qb === Game.lvl.qblocks[0])'), false, '碎磚平台應移除');
  assert.ok(h.Game.parts.some(pt => pt.kind === 'chunk'), '應噴出磚塊碎片粒子');
});

test('踐踏碎磚：空中按 ↓ 落在磚塊上會壓碎並落下', () => {
  const h = reset();
  const qb = addBlock(h, 'brick', 600, 332);
  const p = place(h, 600, 140);
  h.g('Input.down = true');
  frames(h, 60);
  assert.equal(qb.gone, true, '踐踏應壓碎磚塊');
  assert.ok(p.y > qb.y, `壓碎後應繼續下落，y=${p.y}`);
  assert.ok(p.pounded === false || p.ground, '踐踏應已結算');
});

test('踐踏問號磚：空中按 ↓ 落在問號磚上會頂出內容', () => {
  const h = reset();
  const qb = addBlock(h, 'banana', 600, 332);
  const p = place(h, 600, 140);
  const before = h.g('Game.run.bananas');
  h.g('Input.down = true');
  frames(h, 60);
  assert.equal(qb.used, true, '踐踏問號磚應被頂開');
  assert.ok(h.g('Game.run.bananas') >= before + 3, '應獲得 +3 香蕉');
  assert.equal(qb.gone, undefined, '問號磚不應被壓碎（仍可站）');
});

test('生成：磚塊隨機出現且磚塊平台為實體', () => {
  const h = reset();
  let brickLevels = 0;
  for (let s = 0; s < 12; s++) {
    const lv = h.g(`generateLevel(0, ${9100 + s * 37})`);
    if (lv.qblocks.some(q => q.content === 'brick')) brickLevels++;
    for (const pl of lv.plats) {
      if (pl.qb) assert.ok(!pl.oneWay, '問號磚/磚塊平台應為實體（非 oneWay）');
    }
  }
  assert.ok(brickLevels >= 2, `12 種子中應有 ≥2 關出現磚塊，實際 ${brickLevels}`);
});
