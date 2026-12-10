'use strict';
/* Round 31：和聲、立體聲像、共享混響與戰鬥／低血量動態混音（不讀取圖片） */
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, noFx } = require('./helpers');

function audioHarness(options = {}) {
  const h = createGame(), nodes = [], buffers = [];
  class Param {
    constructor(value = 0) { this.value = value; }
    setValueAtTime(value) { this.value = value; }
    exponentialRampToValueAtTime(value) { this.value = value; }
  }
  class Node {
    constructor(kind) { this.kind = kind; this.outputs = []; this.disconnected = false; nodes.push(this); }
    connect(dest) { this.outputs.push(dest); return dest; }
    disconnect() { this.disconnected = true; this.outputs = []; }
  }
  class MockAudioContext {
    constructor() {
      this.destination = new Node('destination'); this.sampleRate = 8000;
      this.currentTime = 1; this.state = 'running';
    }
    createGain() { const n = new Node('gain'); n.gain = new Param(1); return n; }
    createOscillator() {
      const n = new Node('oscillator'); n.frequency = new Param(440);
      n.start = () => { n.started = true; }; n.stop = () => { n.stopped = true; }; return n;
    }
    createBufferSource() {
      const n = new Node('bufferSource'); n.start = () => { n.started = true; }; n.stop = () => { n.stopped = true; }; return n;
    }
    createBiquadFilter() { const n = new Node('filter'); n.frequency = new Param(600); return n; }
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      const buffer = { numberOfChannels: channels, length, sampleRate, getChannelData: ch => data[ch] };
      buffers.push(buffer); return buffer;
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
  }
  if (options.pan !== false) MockAudioContext.prototype.createStereoPanner = function () {
    const n = new Node('panner'); n.pan = new Param(0); return n;
  };
  if (options.reverb !== false) MockAudioContext.prototype.createConvolver = function () { return new Node('convolver'); };
  h.context.AudioContext = MockAudioContext;
  h.context.setInterval = fn => { h.context.__audioSched = fn; return 1; };
  h.context.clearInterval = () => {};
  h.g('A.ensure()');
  return { h, g: h.g, nodes, buffers };
}

test('初始化只建立一組分軌與共享立體聲混響，dry/wet 無回授且遵守 mute bus', () => {
  const { h, g, nodes, buffers } = audioHarness();
  assert.equal(g('Object.keys(A.layers).join(",")'), 'melody,harmony,bass,drums,combat,danger');
  assert.equal(nodes.filter(n => n.kind === 'convolver').length, 1);
  assert.equal(buffers.length, 2, '一個共享噪音 + 一個共享 IR');
  assert.equal(g('A.reverb.buffer.numberOfChannels'), 2);
  assert.equal(g('A._impulse === A.reverb.buffer'), true);
  assert.equal(g('A.mgain.outputs.includes(A.master) && A.mgain.outputs.includes(A.mReverb)'), true);
  assert.equal(g('A.sgain.outputs.includes(A.master) && A.sgain.outputs.includes(A.sReverb)'), true);
  assert.equal(g('A.mReverb.outputs[0] === A.reverb && A.sReverb.outputs[0] === A.reverb'), true);
  assert.equal(g('A.reverb.outputs[0] === A.reverbGain && A.reverbGain.outputs[0] === A.master'), true);
  assert.equal(g('A.reverb.outputs.includes(A.reverb)'), false, '不得形成 feedback loop');
  const before = nodes.length;
  h.g('A.ensure()');
  assert.equal(nodes.length, before, '重複 ensure 不重建 graph');
  h.g('A.setMusic(false);A.setSfx(false)');
  assert.equal(g('A.mgain.gain.value'), 0);
  assert.equal(g('A.sgain.gain.value'), 0);
});

test('六主題都有三和弦進行，排程產生和聲頻率與獨立聲像', () => {
  const { g, nodes } = audioHarness();
  for (const name of ['jungle', 'cave', 'sky', 'night', 'beach', 'boss']) {
    assert.equal(g(`A._themes.${name}.chords.length`), 4, name);
    assert.ok(g(`A._themes.${name}.chords.every(c=>c.length===3 && c.every(Number.isFinite))`), name);
  }
  g('A.playTheme("jungle");A._t=A.ctx.currentTime;A._i=0;A._sched()');
  const oscillators = nodes.filter(n => n.kind === 'oscillator');
  assert.ok(oscillators.length >= 6, '首步應包含旋律、低音、三和弦與大鼓');
  assert.ok(oscillators.some(n => Math.abs(n.frequency.value - 440 * 2 ** ((60 - 69) / 12)) < 1e-8), 'C4 和聲根音');
  const pans = nodes.filter(n => n.kind === 'panner');
  assert.ok(pans.some(n => Math.abs(n.pan.value + 0.38) < 1e-9));
  assert.ok(pans.some(n => Math.abs(n.pan.value - 0.38) < 1e-9));
  assert.ok(g('A.layers.harmony') && pans.some(n => n.outputs.includes(g('A.layers.harmony'))), '和聲必須進 harmony bus');
});

test('戰鬥／低血量／狂暴分軌平滑改變，停止音樂立即歸零且不改主題節拍', () => {
  const { g } = audioHarness();
  g('A.setScene({combat:true,lowHealth:true,enraged:true});for(let i=0;i<120;i++)A.update(1/60)');
  assert.ok(g('A._mix.combat') > 0.99);
  assert.ok(g('A._mix.danger') > 0.99);
  assert.ok(g('A._mix.rage') > 0.99);
  assert.ok(Math.abs(g('A.layers.combat.gain.value') - 0.64) < 0.001);
  assert.ok(Math.abs(g('A.layers.danger.gain.value') - 0.36) < 0.001);
  assert.ok(g('A.layers.melody.gain.value') < 0.84, '低血量時旋律稍退讓');
  g('A.playTheme("jungle");A._t=A.ctx.currentTime;A._i=2;A._sched()');
  assert.ok(g('A._i') > 2, '動態音符沿用原排程器');
  g('A.stopMusic()');
  for (const name of ['combat', 'danger', 'rage']) assert.equal(g(`A._mix.${name}`), 0);
  assert.equal(g('A.layers.combat.gain.value'), 0);
  assert.equal(g('A.layers.danger.gain.value'), 0);
});

test('世界音效依來源左右定位，噪音共用 Buffer 且節點結束後清理', () => {
  const { h, g, nodes } = audioHarness();
  g('A.listenerX=500');
  assert.equal(g('A.panFor(500)'), 0);
  assert.ok(g('A.panFor(80)') < 0);
  assert.ok(g('A.panFor(920)') > 0);
  assert.ok(Math.abs(g('A.panFor(99999)') - 0.72) < 1e-9, '聲像寬度封頂');
  g('A.at(80,A.sfx.boom);A.at(920,A.sfx.boom)');
  const pans = nodes.filter(n => n.kind === 'panner');
  assert.ok(pans.some(n => n.pan.value < 0));
  assert.ok(pans.some(n => n.pan.value > 0));
  assert.equal(g('A._eventPan'), null, '事件結束後不得污染後續音效');
  g('for(let i=0;i<8;i++)A.sfx.step()');
  const sources = nodes.filter(n => n.kind === 'bufferSource');
  assert.ok(sources.length >= 8);
  assert.ok(sources.every(n => n.buffer === g('A._noiseBuf')));
  assert.ok(sources.every(n => n.stopped));
  const osc = nodes.find(n => n.kind === 'oscillator');
  osc.onended();
  assert.equal(osc.disconnected, true);
});

test('缺少 StereoPanner 與 Convolver 時保留 dry path，零音量不建立聲音節點', () => {
  const { g, nodes } = audioHarness({ pan: false, reverb: false });
  assert.equal(g('A.reverb'), null);
  const before = nodes.length;
  g('A._tone({f:440,d:0,v:0.2});A._noise({d:0.1,v:0})');
  assert.equal(nodes.length, before, '零長度／零音量早退');
  g('A.at(100,A.sfx.boom)');
  assert.ok(nodes.length > before);
  assert.equal(nodes.filter(n => n.kind === 'panner').length, 0);
  assert.equal(nodes.filter(n => n.kind === 'convolver').length, 0);
});

test('遊戲導演依近敵、低血量與魔王階段更新目標，遠離後恢復探索', () => {
  const { h, g } = audioHarness();
  noFx(h.Game);
  g('Game.startRun();Game.beginStage(0);Game.enemies=[];Game.lvl.saws=[];Game.lvl.vines=[];Game.state="play"');
  g('Game.run.hearts=5;Game.updPlay(1/60)');
  assert.equal(g('A._target.combat'), 0);
  assert.equal(g('A._target.danger'), 0);
  g('const foe=makeEnemy("snail",Game.player.x+300,Game.player.y);Game.enemies=[foe];Game.run.hearts=1;Game.updPlay(1/60)');
  assert.equal(g('A._target.combat'), 1);
  assert.equal(g('A._target.danger'), 1);
  g('foe.alive=false;Game.run.hearts=5;Game.updPlay(1/60)');
  assert.equal(g('A._target.combat'), 0);
  assert.equal(g('A._target.danger'), 0);
  g('Game.beginStage(6);Game.boss.hp=3;Game.run.hearts=5;Game.updPlay(1/60)');
  assert.equal(g('A._target.combat'), 1);
  assert.equal(g('A._target.rage'), 1);
});

test('音樂與音效開關不讓共享混響繞過增益，恢復後數值正確', () => {
  const { g, nodes } = audioHarness();
  g('A.setMusic(false);A.setSfx(false)');
  const before = nodes.length;
  g('A._tone({f:440,music:true,layer:"melody"});A._noise({d:0.1});');
  assert.equal(nodes.length, before);
  assert.equal(g('A.mgain.gain.value'), 0);
  assert.equal(g('A.sgain.gain.value'), 0);
  g('A.setMusic(true);A.setSfx(true)');
  assert.equal(g('A.mgain.gain.value'), 0.32);
  assert.equal(g('A.sgain.gain.value'), 0.9);
});
