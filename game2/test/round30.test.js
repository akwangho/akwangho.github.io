'use strict';
/* Round 30：距離步態、起跳／頂點／下落、落地與受傷動作狀態（不讀取圖片） */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, makeCtx, makeCanvas } = require('./helpers');

function reset() {
  const h = createGame();
  h.g('Game.startRun(); Game.beginStage(0)');
  h.Game.burst = () => {}; h.Game.float = () => {}; h.Game.shake = () => {}; h.Game.flash = () => {};
  h.g(`Game.enemies=[]; Game.lvl.vines=[]; Game.lvl.saws=[];
    Game.lvl.plats=[{x:0,y:460,w:2400,h:140,ground:true,seed:1}];
    Object.assign(Game.player,{x:100,y:396,vx:0,vy:0,ground:true,wasGround:true,idleT:0});`);
  return h;
}

test('跑步保留單一官方幀，四個程序關鍵姿態平滑循環且邊界連續', () => {
  const h = createGame(), g = h.g;
  assert.equal(g('POSE_FRAMES.run.length'), 1, '不混拼 side/run 造成身形脈衝');
  assert.equal(g('MONKEY_RUN_CLIP.length'), 4);
  const contact = g('monkeyKeyframed(0,MONKEY_RUN_CLIP)');
  const passing = g('monkeyKeyframed(0.25,MONKEY_RUN_CLIP)');
  assert.ok(passing.bob < contact.bob, '經過姿態應比接觸姿態抬高重心');
  assert.notEqual(contact.rot, passing.rot);
  const loop = g('monkeyKeyframed(1,MONKEY_RUN_CLIP)');
  for (const k of Object.keys(contact)) {
    assert.ok(Number.isFinite(passing[k]));
    assert.ok(Math.abs(loop[k] - contact[k]) < 1e-9, `${k} 循環邊界連續`);
  }
});

test('步態由地面實際位移驅動：滑行延續、空中凍結、撞牆不原地踏步', () => {
  const h = reset(), g = h.g;
  g('Input.right=true; for(let i=0;i<20;i++) updatePlayer(Game.player,1/60,Game)');
  assert.ok(g('Game.player.runT') > 0);
  const movingPhase = g('Game.player.runT');
  g('Input.right=false; updatePlayer(Game.player,1/60,Game)');
  assert.notEqual(g('Game.player.runT'), movingPhase, '鬆鍵後仍在滑行，步伐不重置');
  g('Game.player.ground=false;Game.player.wasGround=false;Game.player.y=300;Game.player.vy=-100');
  const airPhase = g('Game.player.runT');
  g('updatePlayer(Game.player,1/60,Game)');
  assert.equal(g('Game.player.runT'), airPhase, '空中不累積跑步相位');
  g(`Object.assign(Game.player,{x:100,y:396,vx:200,vy:0,ground:true,wasGround:true,runT:0.4});
    Game.lvl.plats.push({x:146,y:260,w:40,h:200,seed:2}); Input.right=true;
    updatePlayer(Game.player,1/60,Game)`);
  const wallPhase = g('Game.player.runT');
  g('updatePlayer(Game.player,1/60,Game)');
  assert.equal(g('Game.player.runT'), wallPhase, '持續推牆不應播放前進步伐');
  assert.equal(g('Game.player.vx'), 0, '牆碰撞規則維持不變');
});

test('速度階層與空中／落地／受傷優先序由純狀態解析', () => {
  const h = createGame(), g = h.g;
  h.context.p = { ground: true, vx: 100, vy: 0, maxSpeed: 280, runT: 0.375, idleT: 0, fireCd: 0 };
  assert.equal(g('resolvePlayerMotion(p).pose'), 'walk');
  assert.equal(g('resolvePlayerMotion(p).phase'), 0.375);
  g('p.vx=240');
  assert.equal(g('resolvePlayerMotion(p).pose'), 'run');
  g('p.landT=0.1');
  assert.equal(g('resolvePlayerMotion(p).pose'), 'crouch');
  g('p.landT=0;p.ground=false;p.vy=0;p.airT=0.2');
  assert.equal(g('resolvePlayerMotion(p).pose'), 'jump', '頂點使用安定的 jump 姿態');
  g('p.vy=300');
  assert.equal(g('resolvePlayerMotion(p).pose'), 'fall');
  g('p.hurtT=0.2');
  assert.equal(g('resolvePlayerMotion(p).pose'), 'hurt', '受傷不得被抱星或空中姿態覆蓋');
  assert.equal(g('resolvePlayerMotion(p,{carryStar:true}).pose'), 'hurt');
});

test('起跳、頂點與快速下落有不同動態，跳躍物理仍在輸入當幀生效', () => {
  const h = reset(), g = h.g;
  const takeoff = g('POSE_DYN.jump(0,0,{airT:0,vy:-810})');
  const apex = g('POSE_DYN.jump(0,0,{airT:0.3,vy:0})');
  assert.ok(takeoff.stretch > apex.stretch, '起跳強調伸展');
  assert.ok(apex.lean > takeoff.lean, '頂點身體回正');
  const slowFall = g('POSE_DYN.fall(0,0,{vy:100})');
  const fastFall = g('POSE_DYN.fall(0,0,{vy:900})');
  assert.ok(fastFall.lean > slowFall.lean);
  g('Input.jp=true; updatePlayer(Game.player,1/60,Game)');
  assert.ok(g('Game.player.vy') < 0, '不得為了動畫延遲跳躍');
  assert.equal(g('Game.player.landT'), 0);
  assert.equal(g('resolvePlayerMotion(Game.player).pose'), 'jump');
});

test('軟／重落地分別觸發 0.10／0.16 秒過場，結束自動回復', () => {
  const h = reset(), g = h.g;
  g('Object.assign(Game.player,{ground:false,wasGround:false,vy:200});updatePlayer(Game.player,1/60,Game)');
  assert.ok(Math.abs(g('Game.player.landT') - 0.10) < 1e-9);
  g('Object.assign(Game.player,{ground:false,wasGround:false,vy:700,landT:0});updatePlayer(Game.player,1/60,Game)');
  assert.ok(Math.abs(g('Game.player.landT') - 0.16) < 1e-9);
  assert.equal(g('resolvePlayerMotion(Game.player).pose'), 'crouch');
  g('Input.reset();for(let i=0;i<11;i++) updatePlayer(Game.player,1/60,Game)');
  assert.equal(g('Game.player.landT'), 0);
  assert.equal(g('resolvePlayerMotion(Game.player).pose'), 'idle');
});

test('受傷動作與無敵／重生解耦，既有傷害與無敵數值不變', () => {
  const h = reset(), g = h.g;
  const hearts = g('Game.run.hearts');
  g('damagePlayer(Game,Game.player.x+100)');
  assert.equal(g('Game.run.hearts'), hearts - 1);
  assert.equal(g('Game.player.inv'), 1.6);
  assert.ok(Math.abs(g('Game.player.hurtT') - g('MONKEY_HURT_DURATION')) < 1e-9);
  assert.equal(g('resolvePlayerMotion(Game.player).pose'), 'hurt');
  g('Object.assign(Game.player,{hurtT:0,inv:2,ground:true,vx:0,vy:0,idleT:0})');
  assert.equal(g('resolvePlayerMotion(Game.player).pose'), 'idle', '重生 inv=2 不再誤播 hurt');
});

test('新動態維持官方腳底錨點，貼圖與向量備援皆有限且可繪製', () => {
  const h = createGame(), g = h.g;
  const calls = [], ctx = makeCtx(makeCanvas());
  ctx.drawImage = (...args) => calls.push(args);
  h.context.__ctx = ctx;
  g('drawMonkeySprite(__ctx,{x:100,y:460,size:118,dir:1,pose:"crouch",landT:0.12,t:0})');
  const args = calls.at(-1), meta = g('MONKEY_FRAME_META.find(m=>m.key==="crouch")');
  assert.equal(args.at(-2), -meta.ax);
  assert.equal(args.at(-1), -meta.ay);
  for (const pose of ['walk', 'run', 'jump', 'fall', 'crouch', 'hurt']) {
    const values = g(`monkeyPose({pose:'${pose}',phase:0.25,t:1,airT:0.1,vy:200,landT:0.1,hurtT:0.2})`);
    for (const value of Object.values(values)) if (typeof value === 'number') assert.ok(Number.isFinite(value), pose);
  }
});
