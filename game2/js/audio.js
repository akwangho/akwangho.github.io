'use strict';
/* global Save */
/* ============================================================
   星星猴子大冒險 — 音效 & 音樂模組（零外部資源，全部由 Web Audio API 即時合成）
   - 載入時不碰 window / document / AudioContext（只讀 Save.data.muted）
   - 使用者第一次手勢互動呼叫 A.ensure() 之後才會建立音訊、開始發聲
   - 音樂：16 分音符步進音序器（lookahead 0.18s），16 步循環
   ============================================================ */
const AudioSys = {
  /* --- 核心節點（ensure() 時建立） --- */
  ctx: null,
  master: null,
  mgain: null,   /* 音樂增益 0.32 */
  sgain: null,   /* 音效增益 0.9 */
  layers: {},    /* melody/harmony/bass/drums/combat/danger 動態分軌 */
  reverb: null, mReverb: null, sReverb: null, reverbGain: null,
  listenerX: 480, _eventPan: null,
  _mix: { combat: 0, danger: 0, rage: 0 },
  _target: { combat: 0, danger: 0, rage: 0 },
  muted: (typeof Save !== 'undefined' && Save.data && Save.data.muted) || false,
  musicOn: (typeof Save !== 'undefined' && Save.data) ? (typeof Save.data.music === 'boolean' ? Save.data.music : !Save.data.muted) : true,
  sfxOn: (typeof Save !== 'undefined' && Save.data) ? (typeof Save.data.sfx === 'boolean' ? Save.data.sfx : !Save.data.muted) : true,

  /* --- 內部狀態 --- */
  _timer: 0,        /* 音樂排程器，只啟動一次 */
  _theme: null,     /* 當前樂曲設定 */
  _themeName: null, /* 當前樂曲名（同名不重啟） */
  _tempoMul: 1,     /* 速度倍率：越後面的關卡越快 */
  _i: 0,            /* 步進索引 */
  _t: 0,            /* 下一個音符的排程時間 */

  /* --- 樂曲資料：16 步旋律／低音 + 每四步一個三和弦（MIDI） --- */
  _themes: {
    jungle: { /* C–F–Am–G：明亮、適合開場 */
      bpm: 132, key: 'C', vol: 1, kick: true, pad: 'triangle',
      mel:  [72, 76, 79, 76, 81, 79, 76, 79, 72, 74, 76, 74, 79, -1, 76, -1],
      bass: [48, -1, 55, -1, 43, -1, 50, -1, 45, -1, 52, -1, 43, -1, 50, -1],
      chords: [[60, 64, 67], [57, 60, 65], [57, 60, 64], [55, 59, 62]]
    },
    cave: { /* Am–F–G–Em：柔和長音與較多空間 */
      bpm: 100, key: 'Am', vol: 0.65, pad: 'sine',
      mel:  [81, -1, -1, 79, -1, -1, 76, -1, 74, -1, -1, 76, -1, 79, -1, -1],
      bass: [45, -1, -1, -1, 41, -1, -1, -1, 43, -1, -1, -1, 40, -1, -1, -1],
      chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]]
    },
    sky: { /* F–Dm–Bb–C：開闊六聲部感 */
      bpm: 116, key: 'F', vol: 0.9, pad: 'sine',
      mel:  [77, 81, 79, -1, 81, 77, 74, -1, 74, 77, 79, -1, 72, 74, -1, 72],
      bass: [53, -1, -1, -1, 50, -1, -1, -1, 46, -1, -1, -1, 48, -1, -1, -1],
      chords: [[65, 69, 72], [62, 65, 69], [58, 62, 65], [60, 64, 67]]
    },
    night: { /* D–Bm–G–A：夜空緩慢和聲 */
      bpm: 96, key: 'D', vol: 0.8, pad: 'sine',
      mel:  [74, -1, 78, -1, 81, -1, 78, -1, 76, -1, 74, -1, 71, -1, 74, -1],
      bass: [50, -1, -1, -1, 45, -1, -1, -1, 47, -1, -1, -1, 43, -1, -1, -1],
      chords: [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]]
    },
    beach: { /* G–Em–C–D：假日感開放和弦 */
      bpm: 124, key: 'G', vol: 0.95, kick: true, pad: 'triangle',
      mel:  [79, 83, 86, 83, 88, 86, 83, 86, 79, 81, 83, 81, 86, -1, 83, -1],
      bass: [43, -1, 50, -1, 40, -1, 47, -1, 42, -1, 49, -1, 40, -1, 47, -1],
      chords: [[67, 71, 74], [64, 67, 71], [60, 64, 67], [62, 66, 69]]
    },
    boss: { /* Dm–Bb–Gm–A：小調與屬和弦壓迫感 */
      bpm: 150, key: 'Dm', vol: 1, kick: true, pad: 'sawtooth',
      mel:  [74, -1, 74, 77, -1, 74, -1, 72, 74, -1, 74, 77, 81, -1, 79, 76],
      bass: [38, 38, 50, 38, 41, 38, 50, 38, 38, 38, 50, 38, 43, 43, 45, 45],
      chords: [[62, 65, 69], [58, 62, 65], [55, 58, 62], [57, 61, 64]]
    }
  },

  /* --- 初始化（必須由使用者手勢呼叫） --- */
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;
      this.master.connect(this.ctx.destination);
      this.mgain = this.ctx.createGain();
      this.mgain.gain.value = this.musicOn ? 0.32 : 0;
      this.mgain.connect(this.master);
      this.sgain = this.ctx.createGain();
      this.sgain.gain.value = this.sfxOn ? 0.9 : 0;
      this.sgain.connect(this.master);
      this._setupLayers();
      this._setupReverb();
      /* 共用白噪音 Buffer：避免每次 _noise() 都新建 Buffer 造成 GC 尖峰 */
      this._noiseBuf = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate); /* 1 秒 */
      const nd = this._noiseBuf.getChannelData(0);
      for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      this._i = 0;
      this._t = this.ctx.currentTime + 0.06;
      if (!this._timer) this._timer = setInterval(() => this._sched(), 60);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },

  _setupLayers() {
    this.layers = {};
    for (const name of ['melody', 'harmony', 'bass', 'drums', 'combat', 'danger']) {
      const gain = this.ctx.createGain();
      gain.connect(this.mgain);
      this.layers[name] = gain;
    }
    this._applyMix();
  },

  _makeImpulse() { /* 單一立體聲 IR：早期反射 + 0.85 秒指數衰減，無外部音檔 */
    const c = this.ctx, length = Math.floor(c.sampleRate * 0.85);
    const buffer = c.createBuffer(2, length, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const decay = Math.pow(1 - i / length, 3.1);
        const attack = Math.min(1, i / 96);
        data[i] = (Math.random() * 2 - 1) * decay * attack * (i < 1200 ? 0.55 : 1);
      }
    }
    this._impulse = buffer;
    return buffer;
  },

  _setupReverb() { /* music/sfx 在各自 mute 增益之後送共用 Convolver，關閉時不會漏出濕聲 */
    const c = this.ctx;
    if (this.reverb || typeof c.createConvolver !== 'function') return;
    const convolver = c.createConvolver(), mSend = c.createGain(), sSend = c.createGain(), wet = c.createGain();
    convolver.buffer = this._makeImpulse();
    mSend.gain.value = 0.18; sSend.gain.value = 0.075; wet.gain.value = 0.34;
    this.mgain.connect(mSend); mSend.connect(convolver);
    this.sgain.connect(sSend); sSend.connect(convolver);
    convolver.connect(wet); wet.connect(this.master);
    this.reverb = convolver; this.mReverb = mSend; this.sReverb = sSend; this.reverbGain = wet;
  },

  _applyMix() {
    if (!this.layers.melody) return;
    const m = this._mix;
    this.layers.melody.gain.value = 0.84 - m.danger * 0.12;
    this.layers.harmony.gain.value = 0.42 + m.combat * 0.08;
    this.layers.bass.gain.value = 0.78;
    this.layers.drums.gain.value = 0.68 + m.combat * 0.15;
    this.layers.combat.gain.value = m.combat * (0.44 + m.rage * 0.20);
    this.layers.danger.gain.value = m.danger * 0.36;
  },

  setScene(scene = {}) { /* 只設目標，update() 平滑淡入淡出，不重新啟動主題或改變節拍 */
    const active = scene.active !== false;
    this._target.combat = active && (scene.combat || scene.boss) ? 1 : 0;
    this._target.danger = active && scene.lowHealth ? 1 : 0;
    this._target.rage = active && scene.enraged ? 1 : 0;
    if (Number.isFinite(scene.listenerX)) this.listenerX = scene.listenerX;
  },

  update(dt) {
    const k = 1 - Math.exp(-Math.max(0, dt || 0) * 4.5);
    for (const key of ['combat', 'danger', 'rage']) this._mix[key] = lerp(this._mix[key], this._target[key], k);
    this._applyMix();
  },

  panFor(x) { /* 世界座標→有限寬度聲像；避免極端單耳造成不適 */
    if (!Number.isFinite(x)) return 0;
    return clamp((x - this.listenerX) / 420, -1, 1) * 0.72;
  },

  at(x, fn, ...args) { /* 不改變既有音效 API；巢狀呼叫也會還原先前聲像 */
    if (typeof fn !== 'function') return undefined;
    const prev = this._eventPan;
    this._eventPan = this.panFor(x);
    try { return fn(...args); } finally { this._eventPan = prev; }
  },

  _saveFlags() {
    try {
      Save.data.muted = this.muted;
      Save.data.music = this.musicOn;
      Save.data.sfx = this.sfxOn;
      Save.save();
    } catch (e) { /* 忽略儲存失敗 */ }
  },

  _applyGains() {
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    if (this.mgain) this.mgain.gain.value = this.musicOn ? 0.32 : 0;
    if (this.sgain) this.sgain.gain.value = this.sfxOn ? 0.9 : 0;
  },

  toggleMute() {
    this.muted = !this.muted;
    this.musicOn = this.sfxOn = !this.muted; /* 喇叭鍵：全部靜音 / 全部恢復並存設定 */
    this._saveFlags();
    this._applyGains();
    return this.muted;
  },

  setMusic(on) {
    this.musicOn = !!on;
    if (this.musicOn) this.muted = false; /* 在暫停選單打開音樂時順便解除全靜音 */
    this._saveFlags();
    this._applyGains();
    return this.musicOn;
  },

  setSfx(on) {
    this.sfxOn = !!on;
    if (this.sfxOn) this.muted = false;
    this._saveFlags();
    this._applyGains();
    return this.sfxOn;
  },

  playTheme(name) {
    const th = this._themes[name];
    if (!th) return;
    if (this._themeName === name) return; /* 同名不重啟 */
    this._themeName = name;
    this._theme = th;
    this._i = 0;
    this._t = this.ctx ? this.ctx.currentTime + 0.06 : 0;
  },

  setTempo(m) { this._tempoMul = Math.max(0.7, Math.min(1.5, m || 1)); },

  stopMusic() {
    this._theme = null;
    this._themeName = null;
    this.setScene({ active: false });
    for (const key of ['combat', 'danger', 'rage']) this._mix[key] = 0;
    this._applyMix();
  },

  _m(m) { return 440 * Math.pow(2, (m - 69) / 12); },

  /* --- 音樂排程器：乾聲分軌、立體和聲與動態層共用同一 look-ahead --- */
  _sched() {
    if (!this.ctx) return;
    if (!this._theme || this.muted || !this.musicOn) { this._t = this.ctx.currentTime + 0.06; return; }
    const th = this._theme, vol = th.vol ?? 1;
    const step = 15 / (th.bpm * (this._tempoMul || 1)); /* 16 分音符長度 = 60/bpm/4 */
    const now = this.ctx.currentTime;
    if (this._t < now) this._t = now + 0.02; /* 分頁休眠後保護 */
    while (this._t < now + 0.18) {
      const i = this._i % 16;
      const dt = this._t - now;
      const chord = th.chords[Math.floor(i / 4) % th.chords.length];
      const m = th.mel[i];
      if (m >= 0) this._tone({ f: this._m(m), d: step * 0.9, type: 'square', v: 0.16 * vol, delay: dt, music: true, layer: 'melody', pan: 0.12 });
      const b = th.bass[i];
      if (b >= 0) this._tone({ f: this._m(b), d: step * 0.9, type: 'triangle', v: 0.27 * vol, delay: dt, music: true, layer: 'bass', pan: -0.10 });
      if (i % 4 === 0) { /* 三和弦錯開 12ms，減少合成器相位堆疊並形成左右寬度 */
        for (let n = 0; n < chord.length; n++) this._tone({
          f: this._m(chord[n]), d: step * 3.65, type: th.pad || 'triangle', v: 0.065 * vol,
          delay: dt + n * 0.012, music: true, layer: 'harmony', pan: (n - 1) * 0.38
        });
      }
      if (th.kick && i % 4 === 0) this._tone({ f: 140, f2: 45, d: 0.1, type: 'sine', v: 0.28, delay: dt, music: true, layer: 'drums' });
      if (i % 2 === 1) this._noise({ d: 0.035, v: 0.055 * vol, delay: dt, hp: 6500, music: true, layer: 'drums', pan: i % 4 === 1 ? -0.26 : 0.26 });
      if ((this._mix.combat > 0.02 || this._target.combat > 0) && i % 2 === 0) { /* 戰鬥 ostinato 永遠跟著原節拍 */
        this._tone({ f: this._m(chord[0] - 12), d: step * 0.62, type: th.key === 'Dm' ? 'sawtooth' : 'square', v: 0.09 * vol, delay: dt, music: true, layer: 'combat', pan: i % 4 === 0 ? -0.22 : 0.22 });
        if (i % 4 === 2) this._noise({ d: 0.045, v: 0.09, delay: dt, hp: 3200, music: true, layer: 'combat', pan: 0.18 });
      }
      if ((this._mix.danger > 0.02 || this._target.danger > 0) && i % 4 === 2) { /* 低血量：輕量小二度脈衝，旋律稍退讓而非突然換歌 */
        this._tone({ f: this._m(chord[0] + 13), d: step * 1.35, type: 'sine', v: 0.085, delay: dt, music: true, layer: 'danger' });
      }
      this._t += step;
      this._i++;
    }
  },

  _route(g, o, t0) { /* 分軌 dry path + 可選 StereoPanner；舊 Safari 無 panner 時保留單聲道 */
    const c = this.ctx, dest = o.music ? (this.layers[o.layer] || this.mgain) : this.sgain;
    const amount = clamp(Number.isFinite(o.pan) ? o.pan : (o.music ? 0 : (this._eventPan ?? 0)), -1, 1);
    if (amount !== 0 && typeof c.createStereoPanner === 'function') {
      const panner = c.createStereoPanner();
      panner.pan.setValueAtTime(amount, t0);
      g.connect(panner); panner.connect(dest);
      return panner;
    }
    g.connect(dest);
    return null;
  },

  _cleanup(source, nodes) { /* 結束後斷開短音效節點，長時間遊玩不堆積 graph */
    source.onended = () => {
      for (const node of nodes) if (node && typeof node.disconnect === 'function') {
        try { node.disconnect(); } catch (_) { /* 已斷線可忽略 */ }
      }
    };
  },

  /* --- 基礎音：attack/decay 指數包絡 --- */
  _tone(o) {
    if (!this.ctx || this.muted) return;
    if (o.music ? !this.musicOn : !this.sfxOn) return;
    const c = this.ctx;
    const t0 = c.currentTime + (o.delay || 0);
    const d = o.d ?? 0.1, v = o.v ?? 0.2;
    if (d <= 0 || v <= 0) return;
    const osc = c.createOscillator();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(Math.max(1, o.f), t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), t0 + d);
    const g = c.createGain();
    const atk = Math.min(0.008, d * 0.3);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    osc.connect(g);
    const panner = this._route(g, o, t0);
    this._cleanup(osc, [osc, g, panner]);
    osc.start(t0);
    osc.stop(t0 + d + 0.03);
  },

  /* --- 白噪音（打擊樂 / 噴射聲）--- */
  _noise(o) {
    if (!this.ctx || this.muted) return;
    if (o.music ? !this.musicOn : !this.sfxOn) return;
    const c = this.ctx;
    const t0 = c.currentTime + (o.delay || 0);
    const d = o.d ?? 0.1, v = o.v ?? 0.15;
    if (d <= 0 || v <= 0) return;
    const src = c.createBufferSource();
    src.buffer = this._noiseBuf || c.createBuffer(1, c.sampleRate, c.sampleRate); /* fallback */
    src.loop = true; /* 共用 1 秒 buffer，循環播放所需時長 */
    const f = c.createBiquadFilter();
    f.type = o.hp ? 'highpass' : 'lowpass';
    f.frequency.value = o.hp || (o.lp || 600);
    const g = c.createGain();
    g.gain.setValueAtTime(v, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    src.connect(f);
    f.connect(g);
    const panner = this._route(g, o, t0);
    this._cleanup(src, [src, f, g, panner]);
    src.start(t0);
    src.stop(t0 + d + 0.02);
  },

  /* --- 音效（可愛、偏「瑪利歐」感） --- */
  sfx: {
    click() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 880, f2: 660, d: 0.07, type: 'square', v: 0.15 });
    },
    jump() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 300, f2: 600, d: 0.12, type: 'square', v: 0.18 });
    },
    djump() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 500, f2: 900, d: 0.14, type: 'square', v: 0.18 });
    },
    grab() { /* 抓住藤蔓 */
      if (!this.ctx || this.muted) return;
      this._noise({ d: 0.09, v: 0.1, hp: 1400 });
      this._tone({ f: 420, f2: 560, d: 0.08, type: 'triangle', v: 0.12 });
    },
    bump() { /* 撞問號磚 */
      if (!this.ctx || this.muted) return;
      this._tone({ f: 240, f2: 130, d: 0.09, type: 'square', v: 0.18 });
    },
    deliver() { /* 星星歸位 */
      if (!this.ctx || this.muted) return;
      const seq = [659.25, 783.99, 987.77, 1318.5];
      for (let i = 0; i < seq.length; i++) {
        this._tone({ f: seq[i], d: i === seq.length - 1 ? 0.3 : 0.1, type: 'triangle', v: 0.16, delay: i * 0.09 });
      }
    },
    bounce() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 200, f2: 850, d: 0.2, type: 'square', v: 0.2 });
    },
    step() { /* 腳步聲：短促低通噪音 */
      if (!this.ctx || this.muted) return;
      this._noise({ d: 0.04, v: 0.07, lp: 800 });
    },
    land() { /* 落地：低沉 thud + 塵土噪音 */
      if (!this.ctx || this.muted) return;
      this._tone({ f: 110, f2: 50, d: 0.11, type: 'sine', v: 0.2 });
      this._noise({ d: 0.07, v: 0.12, lp: 600 });
    },
    tongue() { /* 變色龍吐舌 */
      if (!this.ctx || this.muted) return;
      this._tone({ f: 300, f2: 950, d: 0.09, type: 'square', v: 0.13 });
    },
    boom() { /* 木桶爆炸：低沉爆鳴 + 噪音衝擊 */
      if (!this.ctx || this.muted) return;
      this._tone({ f: 170, f2: 38, d: 0.45, type: 'sine', v: 0.5 });
      this._noise({ d: 0.4, v: 0.3, lp: 500 });
    },
    glide() { /* 貓頭鷹俯衝呼嘯 */
      if (!this.ctx || this.muted) return;
      this._noise({ d: 0.32, v: 0.12, hp: 900 });
    },
    coin(n) {
      if (!this.ctx || this.muted) return;
      const b = 880 * Math.pow(1.06, Math.min(n || 0, 12));
      this._tone({ f: b, d: 0.06, type: 'square', v: 0.16 });
      this._tone({ f: b * 1.335, d: 0.2, type: 'square', v: 0.16, delay: 0.06 }); /* B5→E6 感覺 */
    },
    stomp(m) { /* m：連擊越高音調越高 */
      if (!this.ctx || this.muted) return;
      const mm = m || 1;
      this._tone({ f: 400 * mm, f2: 120 * mm, d: 0.14, type: 'square', v: 0.2 });
      this._noise({ d: 0.08, v: 0.12 });
    },
    pound() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 150, f2: 45, d: 0.28, type: 'sine', v: 0.35 });
      this._noise({ d: 0.18, v: 0.22, lp: 700 });
    },
    pop() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 700, f2: 1400, d: 0.1, type: 'sine', v: 0.22 });
      this._noise({ d: 0.05, v: 0.12, hp: 1500 });
    },
    snap() {
      if (!this.ctx || this.muted) return;
      this._noise({ d: 0.06, v: 0.16, hp: 2500 });
      this._tone({ f: 1800, f2: 900, d: 0.05, type: 'square', v: 0.07 });
    },
    buzz() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 230, f2: 150, d: 0.2, type: 'sawtooth', v: 0.09 });
    },
    hurt() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 300, f2: 90, d: 0.25, type: 'sawtooth', v: 0.2 });
    },
    heart() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 659.25, d: 0.1, type: 'triangle', v: 0.2 });  /* E5 */
      this._tone({ f: 880, d: 0.18, type: 'triangle', v: 0.2, delay: 0.1 }); /* A5 */
    },
    thump() { /* 低血量心跳：兩下低音砰砰 */
      if (!this.ctx || this.muted) return;
      this._tone({ f: 58, d: 0.1, type: 'sine', v: 0.5 });
      this._tone({ f: 50, d: 0.1, type: 'sine', v: 0.4, delay: 0.16 });
    },
    power() {
      if (!this.ctx || this.muted) return;
      const seq = [523.25, 659.25, 783.99, 1046.5]; /* C5 E5 G5 C6 */
      for (let i = 0; i < seq.length; i++) {
        this._tone({ f: seq[i], d: i === seq.length - 1 ? 0.22 : 0.09, type: 'square', v: 0.14, delay: i * 0.08 });
      }
    },
    shoot() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 700, f2: 200, d: 0.12, type: 'square', v: 0.15 });
      this._noise({ d: 0.06, v: 0.12, hp: 1200 });
    },
    dash() {
      if (!this.ctx || this.muted) return;
      this._noise({ d: 0.18, v: 0.18, hp: 900 }); /* whoosh */
    },
    shieldHit() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 1200, d: 0.08, type: 'square', v: 0.15 });
      this._tone({ f: 900, d: 0.16, type: 'square', v: 0.12, delay: 0.03 });
    },
    flag() {
      if (!this.ctx || this.muted) return;
      const seq = [523.25, 659.25, 783.99, 1046.5, 1318.5]; /* C5 E5 G5 C6 E6 */
      for (let i = 0; i < seq.length; i++) {
        this._tone({ f: seq[i], d: i === seq.length - 1 ? 0.35 : 0.11, type: 'square', v: 0.15, delay: i * 0.1 });
      }
    },
    checkpoint() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 660, d: 0.08, type: 'square', v: 0.15 });
      this._tone({ f: 990, d: 0.15, type: 'square', v: 0.15, delay: 0.09 });
    },
    bossHit() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 200, f2: 60, d: 0.2, type: 'sawtooth', v: 0.22 });
      this._noise({ d: 0.12, v: 0.15 });
    },
    bossRoar() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 120, f2: 70, d: 0.5, type: 'sawtooth', v: 0.25 });
    },
    win() {
      if (!this.ctx || this.muted) return;
      const seq = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]; /* 6 音上行，播一次 */
      for (let i = 0; i < seq.length; i++) {
        this._tone({ f: seq[i], d: i === seq.length - 1 ? 0.45 : 0.12, type: 'square', v: 0.15, delay: i * 0.13 });
      }
    },
    over() {
      if (!this.ctx || this.muted) return;
      const seq = [659.25, 523.25, 440, 349.23]; /* E5 C5 A4 F4 緩慢下行 */
      for (let i = 0; i < seq.length; i++) {
        this._tone({ f: seq[i], d: 0.3, type: 'triangle', v: 0.2, delay: i * 0.32 });
      }
    },
    select() {
      if (!this.ctx || this.muted) return;
      this._tone({ f: 660, f2: 990, d: 0.09, type: 'square', v: 0.15 });
    }
  }
};

const A = AudioSys;
/* 讓 sfx 內的 this 指向 AudioSys：A.sfx.jump()、解構後呼叫都可用 */
for (const k in A.sfx) {
  if (Object.prototype.hasOwnProperty.call(A.sfx, k)) A.sfx[k] = A.sfx[k].bind(A);
}
