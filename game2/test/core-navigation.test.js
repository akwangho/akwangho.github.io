'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame } = require('./helpers');

test('數學工具處理邊界、亂數可重現', () => {
  const h = createGame(), g = h.g;
  assert.equal(g('clamp(4, 5, 9)'), 5);
  assert.equal(g('clamp(12, 5, 9)'), 9);
  assert.equal(g('clamp(7, 5, 9)'), 7);
  assert.equal(g('lerp(10, 20, 0.25)'), 12.5);
  assert.equal(g('overlap({x:0,y:0,w:10,h:10},{x:9,y:9,w:4,h:4})'), true);
  assert.equal(g('overlap({x:0,y:0,w:10,h:10},{x:10,y:0,w:4,h:4})'), false);
  assert.equal(g('dist2(0,0,3,4)'), 25);
  const a = g('[mulberry32(123)(), mulberry32(123)(), mulberry32(123)()]');
  const b = g('[mulberry32(123)(), mulberry32(123)(), mulberry32(123)()]');
  assert.deepEqual(a, b);
  assert.ok(a.every(n => n >= 0 && n < 1));
});

test('存檔合併有效欄位、忽略壞資料並可保存', () => {
  const h = createGame();
  h.storage.monkey_star_best_v1 = JSON.stringify({ wins: 7, bestStars: 4 });
  h.g('Save.load()');
  assert.equal(h.g('Save.data.wins'), 7);
  assert.equal(h.g('Save.data.bestStars'), 4);
  h.g('Save.data.bestBananas = 99; Save.save()');
  assert.equal(JSON.parse(h.storage.monkey_star_best_v1).bestBananas, 99);
  h.storage.monkey_star_best_v1 = '{broken';
  assert.doesNotThrow(() => h.g('Save.load()'));
  assert.equal(h.g('Save.data.bestBananas'), 99);
  h.storage.monkey_star_best_v1 = JSON.stringify({ wins: -8, bestStars: '900', bestBananas: 12.9, muted: 'yes', unknown: 42 });
  h.g('Save.load()');
  assert.equal(h.g('Save.data.wins'), 7, 'negative scores are rejected');
  assert.equal(h.g('Save.data.bestStars'), 4, 'wrong types are rejected');
  assert.equal(h.g('Save.data.bestBananas'), 12, 'valid scores are normalized to integers');
  assert.equal(h.g('Save.data.muted'), false, 'mute only accepts booleans');
  assert.equal(h.g('Save.data.unknown'), undefined, 'unknown fields are not copied');
});

test('鍵盤輸入含邊緣、放開、重複鍵與 blur reset', () => {
  const h = createGame();
  h.key('ArrowLeft'); h.key('ArrowRight'); h.key('ArrowDown'); h.key('Space');
  assert.equal(h.g('[Input.left,Input.right,Input.down,Input.jump,Input.jp].every(Boolean)'), true);
  h.emit('keydown', { code: 'Space', repeat: true });
  h.key('KeyX'); h.key('ShiftLeft'); h.key('Digit2'); h.key('KeyP'); h.key('KeyM');
  assert.equal(h.g('[Input.fireEdge,Input.dashEdge,Input.digitEdge,Input.pauseEdge,Input.muteEdge].join()'), 'true,true,2,true,true');
  h.g('Input.endFrame()');
  assert.equal(h.g('[Input.jp,Input.fireEdge,Input.dashEdge,Input.digitEdge,Input.pauseEdge,Input.muteEdge].join()'), 'false,false,false,0,false,false');
  assert.equal(h.g('Input.jump'), true);
  h.key('Space', false); h.key('ArrowLeft', false); h.key('ArrowRight', false); h.key('ArrowDown', false);
  assert.equal(h.g('Input.jr'), true);
  h.emit('blur');
  assert.equal(h.g('[Input.left,Input.right,Input.down,Input.jump,Input.fire,Input.dash,Input.jr].some(Boolean)'), false);
});

test('站立表面支援 standPlat 快取與最近平台', () => {
  const h = createGame(), g = h.g;
  g('testPlats=[{x:0,y:460,w:300,h:100},{x:350,y:300,w:200,h:20}]');
  g('testP={x:370,y:236,w:46,h:64,ground:true,standPlat:null}');
  assert.equal(g('standingPlatform(testP,testPlats).y'), 300);
  g('testP.standPlat=testPlats[1]');
  assert.equal(g('standingPlatform(testP,testPlats)===testPlats[1]'), true);
  g('testP.x=10;testP.y=410');
  assert.equal(g('standingPlatform(testP,testPlats)===null'), true);
});

test('缺口預警區分無底洞、安全地面與相鄰平台', () => {
  const h = createGame(), g = h.g;
  g(`edgePlats=[{x:0,y:240,w:300,h:20},{x:430,y:280,w:180,h:20}];
    edgeP={x:230,y:176,w:46,h:64,vx:100,face:1,ground:true,standPlat:edgePlats[0]}`);
  assert.equal(g('getEdgeAlert(edgeP,edgePlats,1).danger'), true);
  assert.equal(g('getEdgeAlert(edgeP,edgePlats,1).gap'), 130);
  g('edgePlats.push({x:290,y:460,w:150,h:100})');
  assert.equal(g('getEdgeAlert(edgeP,edgePlats,1).danger'), false);
  assert.equal(g('getEdgeAlert(edgeP,edgePlats,1).safeLanding.y'), 460);
  g('edgePlats.push({x:300,y:240,w:40,h:20})');
  assert.equal(g('getEdgeAlert(edgeP,edgePlats,1)'), null);
  g('edgeP.ground=false');
  assert.equal(g('getEdgeAlert(edgeP,edgePlats,1)'), null);
});

test('高台鏡頭保留下方地面 82px，且往下看增加可視範圍', () => {
  const h = createGame(), g = h.g;
  g(`camLvl={len:3000,groundY:460,plats:[{x:300,y:148,w:300,h:20},{x:0,y:460,w:3000,h:140}]};
    camP={x:400,y:84,w:46,h:64,vx:0,face:1,ground:true,standPlat:camLvl.plats[0]}`);
  const normal = g('getCameraTarget(camP,camLvl,false,148,0)');
  assert.equal(normal.elevated, true);
  const groundScreen = 460 - normal.y;
  assert.ok(groundScreen <= 458 && groundScreen >= 440, `ground screen ${groundScreen}`);
  assert.ok(normal.y <= 20);
  const down = g('getCameraTarget(camP,camLvl,true,148,0)');
  assert.ok(down.y > normal.y + 80);
  assert.equal(g('getCameraTarget(camP,camLvl,false,148,0).y'), normal.y);
});

test('例行跳躍不改垂直目標，長距離下落才跟隨', () => {
  const h = createGame(), g = h.g;
  g(`jumpLvl={len:2000,groundY:460,plats:[{x:0,y:460,w:2000,h:140}]};
    jumpP={x:200,y:300,w:46,h:64,vx:0,face:1,ground:false,standPlat:null}`);
  const air = g('getCameraTarget(jumpP,jumpLvl,false,460,0)');
  assert.equal(air.y, 0);
  g('jumpP.y=700');
  const fall = g('getCameraTarget(jumpP,jumpLvl,false,460,0)');
  assert.ok(fall.y > 0);
});

test('水平鏡頭不依賴 face，速度前瞻有上限', () => {
  const h = createGame(), g = h.g;
  g(`faceLvl={len:3000,groundY:460,plats:[{x:0,y:460,w:3000,h:140}]};
    faceP={x:1000,y:396,w:46,h:64,vx:0,face:-1,ground:true,standPlat:faceLvl.plats[0]}`);
  const leftFace = g('getCameraTarget(faceP,faceLvl,false,460,0).x');
  g('faceP.face=1');
  assert.equal(g('getCameraTarget(faceP,faceLvl,false,460,0).x'), leftFace);
  const ahead = g('getCameraTarget(faceP,faceLvl,false,460,10000).x');
  assert.equal(ahead - leftFace, g('NAV.maxLookAhead'));
});

test('最近安全表面會夾在平台範圍並排除太窄或太低平台', () => {
  const h = createGame(), g = h.g;
  const result = g(`nearestSurfaceX([{x:0,y:460,w:300,h:100},{x:400,y:300,w:40,h:20},{x:600,y:800,w:300,h:20}],1000,40)`);
  assert.equal(result.x, 260);
  assert.equal(result.y, 460);
  assert.equal(h.g('nearestSurfaceX([],100)'), null);
});

test('Game.updCam 平滑方向切換與震動衰減', () => {
  const h = createGame(); h.reset();
  const g = h.g;
  g('Game.player.x=1000;Game.player.y=396;Game.player.ground=true;Game.player.standPlat=Game.lvl.plats.find(p=>p.ground);Game.cam.x=500;Game.cam.y=0');
  g('Game.player.face=1;Game.player.vx=0;Game.updCam(1/60);Game.cam.x=getCameraTarget(Game.player,Game.lvl,false,Game.cam.floorY,Game.cam.lookAhead).x');
  const x1 = g('Game.cam.x');
  g('Game.player.face=-1;Game.updCam(1/60)');
  assert.equal(g('Game.cam.x'), x1);
  g('Game.shake(6,0.2);Game.updCam(1/60)');
  assert.ok(g('Math.abs(Game.cam.sx)+Math.abs(Game.cam.sy)') > 0);
  g('for(let i=0;i<30;i++)Game.updCam(1/60)');
  assert.equal(g('[Game.cam.sx,Game.cam.sy,Game.cam.shakeMag].join()'), '0,0,0');
});

test('往下看採時間平滑，keydown 不讓鏡頭目標瞬移', () => {
  const h = createGame(); h.reset();
  const g = h.g;
  g(`Game.lvl.groundY=460;Game.lvl.plats=[{x:0,y:170,w:800,h:430},{x:0,y:460,w:2400,h:140,ground:true}];
    Object.assign(Game.player,{x:300,y:106,vx:0,vy:0,ground:true,standPlat:Game.lvl.plats[0]});
    Game.cam.floorY=170;Game.cam.y=0;Game.cam.look=0;Game.cam.lookAhead=0;Input.down=true`);
  g('Game.updCam(1/60)');
  const firstLook = g('Game.cam.look');
  assert.ok(firstLook > 0 && firstLook < 0.1, `first look=${firstLook}`);
  assert.ok(g('Game.cam.y') < 2, 'first-frame vertical movement stays small');
  g('for(let i=0;i<180;i++)Game.updCam(1/60)');
  assert.ok(g('Game.cam.look') > 0.99);
  const target = g('getCameraTarget(Game.player,Game.lvl,Game.cam.look,Game.cam.floorY,Game.cam.lookAhead).y');
  assert.ok(Math.abs(g('Game.cam.y') - target) < 1);
  g('Input.down=false;for(let i=0;i<90;i++)Game.updCam(1/60)');
  assert.ok(g('Game.cam.look') < 0.01);
});
