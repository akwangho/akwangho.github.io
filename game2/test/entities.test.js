'use strict';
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

test('AABB 碰撞：地板、牆、天花板與單向平台', () => {
  const h = createGame(), g = h.g;
  g('floor=[{x:0,y:400,w:500,h:100}];body={x:50,y:320,w:40,h:60,vx:0,vy:200}');
  const landed = g('moveAndCollide(body,0.2,floor)');
  assert.equal(landed.ground, true); assert.equal(g('body.y'), 340); assert.equal(g('body.vy'), 0);
  g('wall={x:150,y:0,w:40,h:500};body={x:100,y:100,w:40,h:60,vx:300,vy:0}');
  assert.equal(g('moveAndCollide(body,0.2,[wall]).wall'), 1);
  assert.equal(g('body.x'), 110);
  g('ceil={x:0,y:100,w:500,h:30};body={x:50,y:140,w:40,h:60,vx:0,vy:-300}');
  assert.equal(g('moveAndCollide(body,0.2,[ceil]).ceil'), true);
  assert.equal(g('body.y'), 130);
  g('one=[{x:0,y:300,w:500,h:18,oneWay:true}];body={x:50,y:340,w:40,h:60,vx:0,vy:-200}');
  assert.equal(g('moveAndCollide(body,0.1,one).ceil'), false);
  g('body={x:50,y:220,w:40,h:60,vx:0,vy:300}');
  assert.equal(g('moveAndCollide(body,0.2,one).ground'), true);
  assert.equal(g('body.y'), 240);
});

test('groundAhead 偵測左右前緣', () => {
  const h = createGame(), g = h.g;
  g('gp=[{x:0,y:460,w:300,h:100}];ge={x:240,y:422,w:46,h:38,dir:1}');
  assert.equal(g('groundAhead(ge,gp)'), true);
  g('ge.x=280'); assert.equal(g('groundAhead(ge,gp)'), false);
  g('ge.x=20;ge.dir=-1'); assert.equal(g('groundAhead(ge,gp)'), true);
});

test('玩家能力由強化正確建構', () => {
  const h = createGame();
  const p = h.g(`makePlayer(10,20,{upg:['djump','spring','boots','feather']})`);
  assert.equal(p.maxJumps, 2); assert.equal(p.jumpV, h.g('PHYS.springJumpV'));
  assert.equal(p.maxSpeed, h.g('PHYS.boostSpeed')); assert.equal(p.feather, true);
  const base = h.g('makePlayer(0,0,{upg:[]})');
  assert.equal(base.maxJumps, 1); assert.equal(base.maxSpeed, h.g('PHYS.maxSpeed'));
});

test('一般跳、土狼時間、輸入緩衝與可變跳高', () => {
  const h = fixture(), g = h.g;
  h.Input.jp = true; h.Input.jump = true;
  g('updatePlayer(Game.player,1/60,Game)');
  assert.ok(g('Game.player.vy') < -700);
  assert.equal(g('Game.player.jumps'), 1);
  h.Input.jp = false; h.Input.jr = true;
  g('Game.player.vy=-700;updatePlayer(Game.player,1/60,Game)');
  assert.ok(g('Game.player.vy') >= -460);
  g('Object.assign(Game.player,{ground:false,coyote:0.08,buffer:0,jumps:0,vy:0,onVine:null})');
  h.Input.jr = false; h.Input.jp = true;
  g('updatePlayer(Game.player,1/60,Game)');
  assert.ok(g('Game.player.vy') < -700);
});

test('二段跳只在強化後允許，且次數有限', () => {
  const h = fixture();
  h.g('Game.run.upg=["djump"];Game.player=makePlayer(200,200,Game.run);Game.lvl.plats=[]');
  h.Input.jp = true; h.g('Game.player.coyote=0;updatePlayer(Game.player,1/60,Game)');
  assert.equal(h.g('Game.player.jumps'), 1);
  h.g('Input.endFrame();Input.jp=true;updatePlayer(Game.player,1/60,Game)');
  assert.equal(h.g('Game.player.jumps'), 2);
  h.g('Input.endFrame();Input.jp=true;updatePlayer(Game.player,1/60,Game)');
  assert.equal(h.g('Game.player.jumps'), 2);
});

test('火球、衝刺與羽毛下落', () => {
  const h = fixture();
  h.g('Game.run.upg=["fire","dash","feather"];Game.player=makePlayer(200,200,Game.run)');
  h.Input.fireEdge = true; h.Input.dashEdge = true;
  h.g('updatePlayer(Game.player,1/60,Game)');
  assert.equal(h.g('Game.projs.length'), 1);
  assert.ok(h.g('Game.player.dashT') > 0);
  assert.equal(h.g('Game.player.vx'), 640);
  h.g('Game.player.dashT=0;Game.player.vy=100;Game.player.ground=false;Input.dashEdge=false;Input.fireEdge=false;Input.jump=true;updatePlayer(Game.player,1/60,Game)');
  const featherVy = h.g('Game.player.vy');
  h.g('Game.player.feather=false;Game.player.vy=100;updatePlayer(Game.player,1/60,Game)');
  assert.ok(h.g('Game.player.vy') > featherVy);
});

test('藤蔓爬上、爬下與跳離', () => {
  const h = fixture(), g = h.g;
  g('v={x:300,y1:150,y2:450};Game.lvl.vines=[v];Game.player.onVine=v;Game.player.x=280;Game.player.y=300;Game.player.ground=false');
  h.Input.jump = true;
  g('y0=Game.player.y;updatePlayer(Game.player,0.1,Game)');
  assert.ok(g('Game.player.y') < g('y0'));
  h.Input.jump = false; h.Input.down = true;
  g('y0=Game.player.y;updatePlayer(Game.player,0.1,Game)');
  assert.ok(g('Game.player.y') > g('y0'));
  h.Input.down = false; h.Input.jp = true;
  g('updatePlayer(Game.player,1/60,Game)');
  assert.equal(g('Game.player.onVine'), null);
  assert.ok(g('Game.player.vy') < -500);
});

test('靠近藤蔓需在空中且按住跳或下才抓住', () => {
  const h = fixture(), g = h.g;
  g('v={x:223,y1:100,y2:460};Game.lvl.vines=[v];Object.assign(Game.player,{x:200,y:300,ground:false,onVine:null,vineCd:0,dashT:0})');
  h.Input.jump = true;
  g('updatePlayer(Game.player,1/60,Game)');
  assert.ok(g('Game.player.onVine') !== null);
});

test('彈跳蘑菇與移動平台載送', () => {
  const h = fixture(), g = h.g;
  g('pad={x:170,y:430,w:100,h:14,oneWay:true,pad:true};Game.lvl.plats=[pad];Object.assign(Game.player,{x:200,y:350,vy:600,ground:false,onVine:null,dashT:0})');
  g('updatePlayer(Game.player,0.1,Game)');
  assert.ok(g('Game.player.vy') < -1000);
  g('mv={x:170,y:460,w:150,h:18,oneWay:true,mv:true,mvDelta:12};Game.lvl.plats=[mv];Object.assign(Game.player,{x:200,y:390,vy:100,ground:false,vx:0,onVine:null,dashT:0})');
  g('x0=Game.player.x;updatePlayer(Game.player,0.1,Game)');
  assert.ok(g('Game.player.x') >= g('x0') + 12);
});

test('問號磚三種內容各只能觸發一次', () => {
  for (const content of ['banana', 'heart', 'star']) {
    const h = fixture(), g = h.g;
    g(`qb={x:180,y:280,w:52,h:52,used:false,t:0,content:'${content}'};Game.lvl.qblocks=[qb];Object.assign(Game.player,{x:190,y:325,vy:-300,vx:0,ground:false,onVine:null,dashT:0})`);
    const before = g('Game.run.bananas');
    g('bumpQBlocks(Game.player,Game)');
    assert.equal(g('qb.used'), true);
    if (content === 'banana') assert.equal(g('Game.run.bananas'), before + 3);
    else assert.equal(g(`Game.items.some(i=>i.type==='${content}')`), true);
    const count = g('Game.items.length');
    g('bumpQBlocks(Game.player,Game)');
    assert.equal(g('Game.items.length'), count);
  }
});

test('受傷：無敵、護盾、抱星掉落與死亡', () => {
  const h = fixture(), g = h.g;
  g('Game.run.shield=true;Game.run.carryStar=true;Game.player.inv=0');
  assert.equal(g('damagePlayer(Game,400)'), false);
  assert.equal(g('Game.run.shield'), false);
  assert.equal(g('Game.run.carryStar'), true);
  g('Game.player.inv=0;Game.player.dashT=0');
  const hearts = g('Game.run.hearts');
  assert.equal(g('damagePlayer(Game,400)'), true);
  assert.equal(g('Game.run.hearts'), hearts - 1);
  assert.equal(g('Game.run.carryStar'), false);
  assert.equal(g('Game.items.some(i=>i.type==="bigstar")'), true);
  assert.equal(g('damagePlayer(Game,400)'), false, 'invulnerability');
  g('Game.player.inv=0;Game.run.hearts=1;damagePlayer(Game,400)');
  assert.equal(g('Game.state'), 'dying');
});

test('擊殺敵人給分且不可重複計算', () => {
  const h = fixture(), g = h.g;
  g('e=makeEnemy("snail",200,400);Game.enemies=[e]');
  g('killEnemy(Game,e)');
  assert.equal(g('Game.run.kills'), 1); assert.equal(g('Game.run.bananas'), 2);
  g('killEnemy(Game,e)'); assert.equal(g('Game.run.kills'), 1);
});

test('地面、飛行與特殊敵人更新不脫離合理範圍', () => {
  const h = fixture(), g = h.g;
  for (const type of ['snail', 'spiky', 'frog', 'bee', 'bat', 'ghost', 'cloud']) {
    g(`e=makeEnemy('${type}',500,${['bee','bat','cloud'].includes(type) ? 200 : 400});Game.player.x=450;Game.player.y=396`);
    assert.doesNotThrow(() => g('for(let i=0;i<180;i++)updateEnemy(e,1/60,Game)'));
    assert.ok(Number.isFinite(g('e.x')) && Number.isFinite(g('e.y')), type);
    assert.equal(g('e.alive'), true);
  }
  assert.ok(g('makeEnemy("cloud",0,0).dropT') > 0);
});

test('魔王招式、二階段、無敵與死亡流程', () => {
  const h = fixture(6), g = h.g;
  g('e=Game.boss;e.state="jumpPrep";e.st=1;e.crouch=0;updateBoss(e,1/60,Game)');
  assert.equal(g('e.state'), 'jump'); assert.ok(g('e.vy') < 0);
  g('e.y=Game.lvl.groundY-e.h-2;e.vy=100;updateBoss(e,1/60,Game)');
  assert.equal(g('e.state'), 'land'); assert.ok(g('Game.projs.some(p=>p.kind==="gwave")'));
  g('e.state="throwPrep";e.st=1;e.hp=2;updateBoss(e,1/60,Game)');
  assert.ok(g('Game.projs.filter(p=>p.kind==="nut").length') >= 3);
  for (let hp = 2; hp > 0; hp--) {
    g('e.invT=0'); assert.equal(g('damageBoss(Game,e)'), true);
  }
  assert.equal(g('e.alive'), false); assert.equal(g('Game.state'), 'clear');
  assert.equal(g('damageBoss(Game,e)'), false);
});

test('投射物碰撞、重力、命中與生命週期', () => {
  const h = fixture(), g = h.g;
  g('e=makeEnemy("snail",300,400);Game.enemies=[e];pr={kind:"fire",x:290,y:400,vx:100,vy:0,w:20,h:20,life:1,t:0}');
  assert.equal(g('updateProj(pr,0.1,Game)'), false); assert.equal(g('e.alive'), false);
  g('pr={kind:"rain",x:200,y:450,vx:0,vy:330,w:10,h:22,life:3,t:0}');
  assert.equal(g('updateProj(pr,0.1,Game)'), false);
  g('pr={kind:"nut",x:200,y:300,vx:0,vy:0,w:26,h:26,life:3,t:0,rot:0}');
  assert.equal(g('updateProj(pr,0.1,Game)'), true); assert.ok(g('pr.vy') > 0);
  g('pr={kind:"gwave",x:200,y:396,vx:0,vy:0,w:28,h:64,life:1,t:0}');
  const hearts = g('Game.run.hearts'); g('Game.player.inv=0;updateProj(pr,1/60,Game)');
  assert.equal(g('Game.run.hearts'), hearts - 1); assert.equal(g('pr.hit'), true);
  g('pr={kind:"rain",x:0,y:0,vx:0,vy:0,w:1,h:1,life:0.001,t:0}');
  assert.equal(g('updateProj(pr,1/60,Game)'), false);
});

test('大地踐踏：空中按 ↓ 加速下砸，落地衝擊波擊殺附近敵人', () => {
  const h = fixture(), g = h.g;
  g('e1=makeEnemy("snail",240,422);Game.enemies=[e1]');
  g('Object.assign(Game.player,{x:200,y:180,vy:0,vx:0,ground:false,standPlat:null})');
  h.Input.down = true;
  g('updatePlayer(Game.player,1/60,Game)');
  assert.equal(g('Game.player.pounded'), true);
  assert.ok(g('Game.player.vy') > 800, '踐踏速度應遠大於一般下墜');
  h.Input.down = false;
  for (let i = 0; i < 40 && g('e1.alive'); i++) g('updatePlayer(Game.player,1/60,Game)');
  assert.equal(g('e1.alive'), false, '落地衝擊波應擊殺 150px 內的敵人');
  assert.equal(g('Game.player.pounded'), false, '落地後踐踏狀態應清除');
});

test('疾風腰帶：衝刺時間更長、冷卻更短', () => {
  const h = fixture(), g = h.g;
  g('Game.run.upg=["dash"]');
  h.Input.dashEdge = true;
  g('updatePlayer(Game.player,1/60,Game)');
  const baseT = g('Game.player.dashT'), baseCd = g('Game.player.dashCd');
  assert.ok(baseT > 0.1 && baseT < 0.19, `一般衝刺約 0.18 秒，實際 ${baseT}`);
  g('Game.run.upg=["dash","wind"];Game.player.dashT=0;Game.player.dashCd=0');
  h.Input.dashEdge = true;
  g('updatePlayer(Game.player,1/60,Game)');
  assert.ok(g('Game.player.dashT') > baseT + 0.04, '腰帶衝刺應更久');
  assert.ok(g('Game.player.dashCd') < baseCd, '腰帶冷卻應更短');
});

test('螃蟹：平時慢走、計時歸零後橫行衝刺，可被踩死', () => {
  const h = fixture(), g = h.g;
  g('c=makeEnemy("crab",400,424);Game.enemies=[c]');
  assert.equal(g('c.stompable'), true);
  const x0 = g('c.x');
  g('c.st=5;updateEnemy(c,0.1,Game)');
  const walkDx = Math.abs(g('c.x') - x0);
  assert.ok(walkDx > 0 && walkDx < 12, `慢走速度應低於衝刺，實際 ${walkDx}`);
  g('c.st=0.01;c.dir=1');
  const x1 = g('c.x');
  g('updateEnemy(c,0.1,Game);updateEnemy(c,0.1,Game)');
  assert.ok(Math.abs(g('c.x') - x1) > 20, '衝刺階段應明顯加速');
  g('Object.assign(Game.player,{x:c.x+2,y:c.y-50,vy:300,vx:0,inv:0,dashT:0});Game.touchEnemies()');
  assert.equal(g('c.alive'), false, '螃蟹應可被踩死');
});

test('蹲下：站著按住 ↓ 顯示 crouch 姿態，放開回復 idle', () => {
  const h = fixture(), g = h.g;
  g('__pose=null;drawMonkey=(c,o)=>{__pose=o.pose};Object.assign(Game.player,{vx:0,vy:0,ground:true,onVine:null,inv:0,fireCd:0,idleT:0,dashT:0})');
  g('Input.down=true;Game.drawPlayer(CTX)');
  assert.equal(g('__pose'), 'crouch');
  g('Input.down=false;Game.drawPlayer(CTX)');
  assert.equal(g('__pose'), 'idle');
});

test('螃蟹衝刺前發出鉗子聲（snap）', () => {
  const h = fixture(), g = h.g;
  g('__snaps=0;A.sfx.snap=()=>{__snaps++};c=makeEnemy("crab",400,424);Game.enemies=[c];c.st=0.01;c.dir=1;updateEnemy(c,0.1,Game)');
  assert.equal(g('__snaps'), 1, '進入衝刺瞬間應播放 snap');
  g('updateEnemy(c,0.1,Game)');
  assert.equal(g('__snaps'), 1, '衝刺中不應重複播放');
});

test('奔跑揚塵：地面快速奔跑時在腳邊產生 dust 粒子', () => {
  const h = fixture(0), g = h.g;
  noFx(h.Game);
  g('p=Game.player;p.x=200;p.y=300;p.vx=0;p.vy=0');
  g('Input.right=true');
  for (let i = 0; i < 60; i++) g('updatePlayer(p,1/60,Game)');
  g('Input.right=false');
  const dust = g('Game.parts.filter(q=>q.kind==="dust").length');
  assert.ok(dust > 0, '奔跑時應揚起塵土');
});

test('二段跳前空翻：flipT 在二段跳時觸發並隨時間歸零', () => {
  const h = fixture(), g = h.g;
  g('Game.run.upg=["djump"];Game.player=makePlayer(200,200,Game.run);Game.lvl.plats=[]');
  h.Input.jp = true;
  g('Game.player.coyote=0;updatePlayer(Game.player,1/60,Game)');
  assert.equal(g('Game.player.jumps'), 1);
  g('Input.endFrame();Input.jp=true;updatePlayer(Game.player,1/60,Game)');
  assert.equal(g('Game.player.jumps'), 2);
  assert.ok(g('Game.player.flipT') > 0, '二段跳應觸發前空翻計時');
  for (let i = 0; i < 30; i++) g('Game.player.flipT>0 && updatePlayer(Game.player,1/60,Game)');
  assert.equal(g('Game.player.flipT'), 0);
});

test('跑步腳步聲：地面快速奔跑時規律播放 step', () => {
  const h = fixture(0), g = h.g;
  noFx(h.Game);
  g('__steps=0;A.sfx.step=()=>{__steps++}');
  g('p=Game.player;p.x=200;p.y=300;p.vx=0;p.vy=0');
  g('Input.right=true');
  for (let i = 0; i < 90; i++) g('updatePlayer(p,1/60,Game)');
  g('Input.right=false');
  assert.ok(g('__steps') >= 3, '奔跑應播放多次腳步聲，實際 ' + g('__steps'));
});

test('蜜蜂俯衝：玩家靠近時蓄勢 0.45 秒後朝玩家俯衝，之後恢復巡邏', () => {
  const h = fixture(0), g = h.g;
  noFx(h.Game);
  g('__bz=0;A.sfx.buzz=()=>{__bz++}');
  g('Game.player.x=500;Game.player.y=300;Game.player.vx=0;Game.player.vy=0');
  g('bee=makeEnemy("bee",380,300)');
  for (let i = 0; i < 12; i++) g('updateEnemy(bee,1/60,Game)');
  assert.equal(g('bee.mode'), 'aim');
  assert.ok(g('__bz') >= 1, '蓄勢應播放警示嗡嗡聲');
  for (let i = 0; i < 30; i++) g('updateEnemy(bee,1/60,Game)');
  assert.equal(g('bee.mode'), 'dive');
  assert.ok(g('bee.vx') > 200, '俯衝應朝右邊的玩家加速，vx=' + g('bee.vx'));
  g('Game.player.x=2500'); /* 玩家離開：俯衝結束後應回到巡邏 */
  for (let i = 0; i < 60; i++) g('updateEnemy(bee,1/60,Game)');
  assert.equal(g('bee.mode'), '');
});

test('烏龜：踩成殼 → 再踩踢飛滑行撞死敵人 → 靜止殼可安全觸碰', () => {
  const h = fixture(0), g = h.g;
  noFx(h.Game);
  g('Game.lvl.plats=[{x:0,y:460,w:1200,h:140,ground:true,seed:1}]');
  g('t=makeEnemy("turtle",400,418); s=makeEnemy("snail",520,422); Game.enemies=[t,s]');
  g('p=Game.player;p.x=410;p.y=380;p.vy=300;p.vx=0'); /* 從上方踩 */
  g('Game.touchEnemies()');
  assert.equal(g('t.shell'), true, '踩一下應縮成殼');
  assert.equal(g('t.slide'), false);
  assert.equal(g('t.alive'), true, '變殼不應死亡');
  /* 靜止殼：從側邊碰到不扣血 */
  g('p.x=380;p.y=418;p.vy=0;Game.run.hearts=3;Game.touchEnemies()');
  assert.equal(g('Game.run.hearts'), 3, '靜止殼側碰不應扣血');
  /* 再踩踢飛：朝右滑行 */
  g('p.x=395;p.y=380;p.vy=300;Game.touchEnemies()');
  assert.equal(g('t.slide'), true, '再踩應踢飛滑行');
  assert.equal(g('t.dir'), 1);
  for (let i = 0; i < 40; i++) g('updateEnemy(t,1/60,Game)');
  assert.equal(g('s.alive'), false, '滑行殼應撞死前方敵人');
});

test('遊戲手把：A 鍵邊緣轉成 jp、方向轉成移動輸入，無手把時不影響', () => {
  const h = createGame(), g = h.g;
  g('Input.endFrame()'); /* 無 navigator.getGamepads 不應拋錯 */
  g('__btns=Array.from({length:16},()=>({pressed:false}));__pad={axes:[0,0],buttons:__btns};navigator={getGamepads:()=>[__pad]}');
  g('__btns[0].pressed=true;Input.endFrame()');
  assert.equal(g('Input.jp'), true, '按下 A 應產生跳躍邊緣');
  assert.equal(g('Input.jump'), true);
  g('Input.endFrame()');
  assert.equal(g('Input.jp'), false, '持續按住不應重複觸發邊緣');
  g('__btns[0].pressed=false;Input.endFrame()');
  assert.equal(g('Input.jr'), true, '放開 A 應產生跳躍放開邊緣');
  g('__pad.axes[0]=0.9;Input.endFrame()');
  assert.equal(g('Input.right'), true, '右搖桿應轉成向右');
});
