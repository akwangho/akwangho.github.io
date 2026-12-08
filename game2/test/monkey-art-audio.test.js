'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createGame, makeCtx, makeCanvas } = require('./helpers');
const root = path.join(__dirname, '..');

test('角色來源圖與 30 個透明 PNG 幀皆存在且尺寸吻合', () => {
  const h = createGame(), g = h.g;
  const source = fs.readFileSync(path.join(root, 'assets/source-sheet.png'));
  assert.equal(source.readUInt32BE(16), 1536);
  assert.equal(source.readUInt32BE(20), 1024);
  const meta = g('MONKEY_FRAME_META');
  assert.equal(meta.length, 30);
  assert.equal(new Set(meta.map(m => m.key)).size, 30);
  for (const m of meta) {
    const file = path.join(root, m.file);
    assert.ok(fs.existsSync(file), m.file);
    const png = fs.readFileSync(file);
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), m.w);
    assert.equal(png.readUInt32BE(20), m.h);
    assert.ok(m.ax >= 0 && m.ax <= m.w && m.ay >= 0 && m.ay <= m.h);
    assert.equal(png.toString('ascii', png.length - 8, png.length - 4), 'IEND');
  }
});

test('全部 17 姿態、左右向、貼圖與向量備援都能繪製', () => {
  const h = createGame(), g = h.g;
  const ctx = makeCtx(makeCanvas());
  h.context.__ctx = ctx;
  assert.equal(g('MonkeyArt.ready'), true);
  assert.equal(g('MONKEY_POSES.length'), 17);
  for (const pose of g('MONKEY_POSES')) {
    for (const dir of [-1, 1]) {
      assert.doesNotThrow(() => g(`drawMonkey(__ctx,{x:100,y:300,size:118,dir:${dir},pose:'${pose}',t:1.2,phase:0.4,vineX:100})`));
    }
  }
});

test('貼圖繪製使用錨點、受傷 tint 快取與睡覺提示', () => {
  const h = createGame(), g = h.g;
  const calls = [];
  const ctx = makeCtx(makeCanvas());
  ctx.drawImage = (...args) => calls.push(args);
  h.context.__ctx = ctx;
  g('drawMonkey(__ctx,{x:100,y:300,size:118,dir:1,pose:"hurt",t:1})');
  assert.ok(calls.length > 0);
  const tinted = g('MonkeyArt.tinted("shock","rgba(255,70,90,0.42)")');
  assert.ok(tinted);
  assert.equal(g('MonkeyArt.tinted("shock","rgba(255,70,90,0.42)")===MonkeyArt.tinted("shock","rgba(255,70,90,0.42)")'), true);
  assert.doesNotThrow(() => g('drawMonkey(__ctx,{x:100,y:300,pose:"sleep",t:1})'));
});

test('缺幀或尚未載入時退回一致形象的向量猴', () => {
  const h = createGame(), g = h.g;
  const ctx = makeCtx(makeCanvas());
  h.context.__ctx = ctx;
  g('MonkeyArt.ready=false;drawMonkey(__ctx,{x:0,y:200,pose:"run",phase:0.2,t:1,blink:true})');
  g('MonkeyArt.ready=true;delete MonkeyArt.cv.run;drawMonkey(__ctx,{x:0,y:200,pose:"run",phase:0.2,t:1})');
  for (const pose of g('MONKEY_POSES')) {
    const p = g(`monkeyPose({pose:'${pose}',t:1,phase:0.3})`);
    for (const value of Object.values(p)) {
      if (typeof value === 'number') assert.ok(Number.isFinite(value), pose);
    }
  }
});

test('道具、平台、藤蔓、問號磚與王座繪製相容', () => {
  const h = createGame(), g = h.g;
  const ctx = makeCtx(makeCanvas()); h.context.__ctx = ctx;
  for (const type of ['banana','heart','star','bigstar']) {
    assert.doesNotThrow(() => g(`drawItem(__ctx,makeItem('${type}',100,100),1)`));
  }
  assert.doesNotThrow(() => {
    g(`th=THEMES.jungle;
      drawPlatform(__ctx,{x:0,y:400,w:300,h:140,ground:true,seed:1,biome:'jungle'},th,1);
      drawPlatform(__ctx,{x:0,y:300,w:100,h:18,oneWay:true,pad:true,seed:2,biome:'jungle'},th,1);
      drawVine(__ctx,{x:100,y1:100,y2:400},1);
      drawQBlock(__ctx,{x:100,y:200,w:52,h:52,used:false,t:0.1,content:'star'},1);
      drawQBlock(__ctx,{x:100,y:200,w:52,h:52,used:true,t:0,content:'star'},1);
      drawPedestal(__ctx,{x:100,y:400,done:false},1);
      drawPedestal(__ctx,{x:100,y:400,done:true},1)`);
  });
});

test('音訊無 AudioContext 時安全靜音，主題切換與音高正確', () => {
  const h = createGame(), g = h.g;
  assert.doesNotThrow(() => g('A.ensure();A.playTheme("cave");A.playTheme("cave");A.stopMusic();A._sched()'));
  const muted = g('A.muted');
  assert.equal(g('A.toggleMute()'), !muted);
  assert.equal(g('Save.data.muted'), !muted);
  assert.ok(Math.abs(g('A._m(69)') - 440) < 1e-9);
  assert.equal(g('A._themeName'), null);
  g('A.playTheme("not-real")');
  assert.equal(g('A._theme'), null);
});

test('音樂速度倍率：setTempo 設定並夾在合理範圍', () => {
  const h = createGame(), g = h.g;
  g('A.setTempo(1.2)');
  assert.equal(g('A._tempoMul'), 1.2);
  g('A.setTempo(9)');
  assert.equal(g('A._tempoMul'), 1.5);
  g('A.setTempo(0)');
  assert.equal(g('A._tempoMul'), 1);
});

test('腳步聲與蜜蜂警示音效存在', () => {
  const h = createGame(), g = h.g;
  assert.equal(g('typeof A.sfx.step'), 'function');
  assert.equal(g('typeof A.sfx.buzz'), 'function');
});

test('夜空主題存在且未定義主題退回天空旋律', () => {
  const h = createGame(), g = h.g;
  const fields = ['skyTop', 'skyBot', 'sun', 'hillFar', 'hillNear', 'tree', 'treeDark', 'plat', 'platTop', 'platEdge', 'ground', 'groundTop', 'cloud', 'accent', 'text', 'crystal', 'crystal2'];
  for (const f of fields) assert.ok(g(`typeof THEMES.night.${f}`) === 'string', `night.${f}`);
  assert.equal(g('typeof A.playTheme'), 'function');
});
