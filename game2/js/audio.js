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

  /* --- 樂曲資料：{bpm, mel:[16 個 midi 或 -1 為休止], bass:[16], key} --- */
  _themes: {
    jungle: { /* C 大調五聲，輕快開心 */
      bpm: 132, key: 'C', vol: 1, kick: true,
      mel:  [72, 76, 79, 76, 81, 79, 76, 79, 72, 74, 76, 74, 79, -1, 76, -1],
      bass: [48, -1, 55, -1, 43, -1, 50, -1, 45, -1, 52, -1, 43, -1, 50, -1]
    },
    cave: { /* A 小調五聲，神秘、音量更柔 */
      bpm: 100, key: 'Am', vol: 0.65,
      mel:  [81, -1, -1, 79, -1, -1, 76, -1, 74, -1, -1, 76, -1, 79, -1, -1],
      bass: [45, -1, -1, -1, 41, -1, -1, -1, 43, -1, -1, -1, 40, -1, -1, -1]
    },
    sky: { /* F 大調加 6 音（D），夢幻 */
      bpm: 116, key: 'F', vol: 0.9,
      mel:  [77, 81, 79, -1, 81, 77, 74, -1, 74, 77, 79, -1, 72, 74, -1, 72],
      bass: [53, -1, -1, -1, 50, -1, -1, -1, 46, -1, -1, -1, 48, -1, -1, -1]
    },
    night: { /* D 大調，夜空緩慢的夢幻旋律 */
      bpm: 96, key: 'D', vol: 0.8,
      mel:  [74, -1, 78, -1, 81, -1, 78, -1, 76, -1, 74, -1, 71, -1, 74, -1],
      bass: [50, -1, -1, -1, 45, -1, -1, -1, 47, -1, -1, -1, 43, -1, -1, -1]
    },
    beach: { /* G 大調，海浪輕快的沙灘假日風（原本缺主題，整關誤播上一關音樂） */
      bpm: 124, key: 'G', vol: 0.95, kick: true,
      mel:  [79, 83, 86, 83, 88, 86, 83, 86, 79, 81, 83, 81, 86, -1, 83, -1],
      bass: [43, -1, 50, -1, 40, -1, 47, -1, 42, -1, 49, -1, 40, -1, 47, -1]
    },
    boss: { /* D 小調，緊張，bass 每步都打（唯一 boss 主題） */
      bpm: 150, key: 'Dm', vol: 1, kick: true,
      mel:  [74, -1, 74, 77, -1, 74, -1, 72, 74, -1, 74, 77, 81, -1, 79, 76],
      bass: [38, 38, 50, 38, 41, 38, 50, 38, 38, 38, 50, 38, 43, 43, 45, 45]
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
  },

  _m(m) { return 440 * Math.pow(2, (m - 69) / 12); },

  /* --- 音樂排程器：lookahead 0.18 秒的 16 分音符步進音序器 --- */
  _sched() {
    if (!this.ctx) return;
    if (!this._theme || this.muted || !this.musicOn) { this._t = this.ctx.currentTime + 0.06; return; }
    const th = this._theme;
    const step = 15 / (th.bpm * (this._tempoMul || 1)); /* 16 分音符長度 = 60/bpm/4 */
    const now = this.ctx.currentTime;
    if (this._t < now) this._t = now + 0.02; /* 分頁休眠後保護 */
    while (this._t < now + 0.18) {
      const i = this._i % 16;
      const dt = this._t - now;
      const m = th.mel[i];                   /* 旋律：square */
      if (m >= 0) this._tone({ f: this._m(m), d: step * 0.9, type: 'square', v: 0.16 * (th.vol || 1), delay: dt, music: true });
      const b = th.bass[i];                  /* 貝斯：triangle */
      if (b >= 0) this._tone({ f: this._m(b), d: step * 0.9, type: 'triangle', v: 0.3 * (th.vol || 1), delay: dt, music: true });
      if (th.kick && i % 4 === 0) this._tone({ f: 140, f2: 45, d: 0.1, type: 'sine', v: 0.3, delay: dt, music: true }); /* 大鼓 */
      if (i % 2 === 1) this._noise({ d: 0.035, v: 0.06 * (th.vol || 1), delay: dt, hp: 6500, music: true }); /* 弱拍 hat */
      this._t += step;
      this._i++;
    }
  },

  /* --- 基礎音：attack/decay 指數包絡 --- */
  _tone(o) {
    if (!this.ctx || this.muted) return;
    if (o.music ? !this.musicOn : !this.sfxOn) return;
    const c = this.ctx;
    const t0 = c.currentTime + (o.delay || 0);
    const d = o.d || 0.1;
    const v = o.v || 0.2;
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
    g.connect(o.music ? this.mgain : this.sgain);
    osc.start(t0);
    osc.stop(t0 + d + 0.03);
  },

  /* --- 白噪音（打擊樂 / 噴射聲）--- */
  _noise(o) {
    if (!this.ctx || this.muted) return;
    if (o.music ? !this.musicOn : !this.sfxOn) return;
    const c = this.ctx;
    const t0 = c.currentTime + (o.delay || 0);
    const d = o.d || 0.1;
    const src = c.createBufferSource();
    src.buffer = this._noiseBuf || c.createBuffer(1, c.sampleRate, c.sampleRate); /* fallback */
    src.loop = true; /* 共用 1 秒 buffer，循環播放所需時長 */
    const f = c.createBiquadFilter();
    f.type = o.hp ? 'highpass' : 'lowpass';
    f.frequency.value = o.hp || (o.lp || 600);
    const g = c.createGain();
    g.gain.setValueAtTime(o.v || 0.15, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    src.connect(f);
    f.connect(g);
    g.connect(o.music ? this.mgain : this.sgain);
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
