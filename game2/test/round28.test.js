'use strict';
/* Round 28：主角轉向過場、速度感煞車、貼圖眨眼與螢火蟲光暈快取 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

function reset() {
  const h = createGame();
  h.g('Game.startRun(); Game.beginStage(0)');
  h.Game.burst = () => {}; h.Game.float = () => {}; h.Game.shake = () => {}; h.Game.flash = () => {};
  return h;
}

test('轉向使用真實背面幀，不再經過零寬紙片狀態', () => {
  const h = createGame(), g = h.g;
  const at = q => g(`monkeyTurnFrame({dir:1,pose:'run',turnT:MONKEY_TURN_DURATION*${1 - q}})`);
  assert.equal(at(0).key, 'side');
  assert.equal(at(0).dir, -1);
  assert.equal(at(0).q, 0);
  assert.equal(at(0.25).key, 'back2');
  assert.equal(at(0.25).dir, -1, '前段仍為舊方向的四分之三背面');
  assert.equal(at(0.5).key, 'back3');
  assert.equal(at(0.75).key, 'back2');
  assert.equal(at(0.75).dir, 1, '後段換成新方向的四分之三背面');
  assert.equal(at(0.9).key, 'side');
  assert.equal(at(0.9).dir, 1);
  assert.equal(at(1), null, '過場結束回到原本姿態');
  assert.equal(g('monkeyTurnFrame({dir:1,pose:"jump",turnT:0.1})'), null, '空中姿態不套用站立背面幀');
});

test('玩家反向輸入觸發一次 0.18 秒背面幀轉向，持續同方向不重置', () => {
  const h = reset(), g = h.g;
  g('Game.player.face = 1; Game.player.turnT = 0; Input.right = false; Input.left = true');
  g('updatePlayer(Game.player, 1/60, Game)');
  assert.equal(g('Game.player.face'), -1, '操控方向立即生效');
  assert.ok(g('Game.player.turnT') > 0.17, '觸發轉向動畫');
  const t0 = g('Game.player.turnT');
  g('updatePlayer(Game.player, 1/60, Game)');
  assert.ok(g('Game.player.turnT') < t0, '同方向持續移動只倒數、不重新觸發');
});

test('煞車姿態依速度增加後仰與壓低幅度', () => {
  const h = createGame(), g = h.g;
  const slow = g('POSE_DYN.skid(0,0,{speed:80})');
  const fast = g('POSE_DYN.skid(0,0,{speed:320})');
  assert.ok(fast.rot < slow.rot, '高速煞車後仰更大');
  assert.ok(fast.lean < slow.lean, '高速煞車前傾補償更大');
  assert.ok(fast.squash > slow.squash, '高速煞車壓低更明顯');
});

test('貼圖 idle 眨眼覆蓋雙眼，未眨眼不額外繪製', () => {
  const h = createGame(), g = h.g;
  const ops = [];
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(t, p) {
      if (p === 'measureText') return () => ({ width: 10 });
      if (p === 'createLinearGradient' || p === 'createRadialGradient' || p === 'createPattern') return () => gradient;
      return (...a) => { ops.push(p); };
    },
    set() { return true; }
  });
  h.context.__ctx = ctx;
  g('drawMonkeySprite(__ctx,{x:100,y:300,size:118,dir:1,pose:"idle",t:0,blink:true})');
  assert.ok(ops.filter(x => x === 'ellipse').length >= 2, 'idle1 應覆蓋兩個眼眶');
  assert.ok(ops.filter(x => x === 'arc').length >= 2, '應畫出兩道閉眼弧線');
  ops.length = 0;
  g('drawMonkeySprite(__ctx,{x:100,y:300,size:118,dir:1,pose:"idle",t:0,blink:false})');
  assert.equal(ops.filter(x => x === 'ellipse').length, 0, '未眨眼不應畫眼眶');
});

test('螢火蟲光暈快取同色共用、可重定位繪製', () => {
  const h = createGame(), g = h.g;
  assert.equal(g('getFireflySprite("#7ee8fa")===getFireflySprite("#7ee8fa")'), true);
  assert.notEqual(g('getFireflySprite("#7ee8fa")===getFireflySprite("#c8ffb0")'), true);
  const calls = [];
  const ctx = new Proxy({}, {
    get(t, p) { return (...a) => { if (p === 'drawImage') calls.push(a); }; },
    set() { return true; }
  });
  h.context.__ctx = ctx;
  g('drawParticle(__ctx,{kind:"firefly",x:120,y:80,vx:0,vy:0,life:2,maxLife:4,size:5,color:"#7ee8fa"})');
  g('drawParticle(__ctx,{kind:"firefly",x:500,y:260,vx:0,vy:0,life:2,maxLife:4,size:5,color:"#7ee8fa"})');
  assert.equal(calls.length, 2);
  assert.equal(calls[0][1], 107, '第一隻光暈中心 x=120');
  assert.equal(calls[1][1], 487, '第二隻光暈中心 x=500（Gradient 不再誤鎖首隻座標）');
});
