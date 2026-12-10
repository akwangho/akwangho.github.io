'use strict';
/* 星星猴子大冒險 — core.js：常數、數學工具、亂數、存檔、輸入 */
const W = 960, H = 540, TAU = Math.PI * 2;
const MONKEY_TURN_DURATION = 0.18; /* 真實背面幀轉向；僅演出時間，不延遲輸入 */
const MONKEY_TAKEOFF_DURATION = 0.075; /* 起跳前 75ms 的壓縮→伸展貼圖過場，物理立即起跳 */
const MONKEY_HURT_DURATION = 0.36; /* 受傷動作獨立於 1.6 秒無敵時間 */
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const irand = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const chance = p => Math.random() < p;
const pick = arr => arr[(Math.random() * arr.length) | 0];
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
/* 可重現亂數（關卡生成用） */
function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
/* ---- 進度存檔（最佳紀錄）---- */
const Save = {
  key: 'monkey_star_best_v1',
  backupKey: 'monkey_star_best_v1_backup',
  version: 2,
  data: { bestBananas: 0, bestStars: 0, wins: 0, unlocked: 0, bestGrades: {}, bestTimes: {}, bestTime: 0, muted: false, music: true, sfx: true, shake: true, flash: true, totalClears: 0 },
  _checksum(d) { /* 簡單 checksum：關鍵欄位加總 */
    const keys = ['bestBananas', 'bestStars', 'wins', 'unlocked', 'bestTime', 'totalClears'];
    return keys.reduce((s, k) => s + (Number.isFinite(d[k]) ? d[k] : 0), 0) | 0;
  },
  load() {
    try {
      /* 嘗試主鍵 */
      let d = JSON.parse(localStorage.getItem(this.key));
      if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('invalid main');
      if (d.version === this.version) { /* 新版本：驗證 checksum */
        if (!this._validate(d)) throw new Error('checksum fail');
      }
      this._migrate(d);
      return;
    } catch (e1) {
      try {
        /* 嘗試備份鍵 */
        let d = JSON.parse(localStorage.getItem(this.backupKey));
        if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error('invalid backup');
        if (d.version === this.version) {
          if (!this._validate(d)) throw new Error('backup checksum fail');
        }
        this._migrate(d);
        this.save(); /* 修復主鍵 */
        return;
      } catch (e2) { /* 兩者都失敗：使用預設值 */ }
    }
  },
  _validate(d) {
    if (d.version !== this.version) return false;
    return d.checksum === this._checksum(d);
  },
  _migrate(d) {
    for (const k of ['bestBananas', 'bestStars', 'wins', 'unlocked', 'bestTime', 'totalClears']) {
      if (Number.isFinite(d[k]) && d[k] >= 0) this.data[k] = Math.floor(d[k]);
    }
    if (d.bestGrades && typeof d.bestGrades === 'object' && !Array.isArray(d.bestGrades)) {
      const bg = {};
      for (const [k, v] of Object.entries(d.bestGrades)) {
        const ki = parseInt(k, 10);
        if (Number.isFinite(ki) && ki >= 0 && ['S', 'A', 'B', 'C'].includes(v)) bg[ki] = v;
      }
      this.data.bestGrades = bg;
    }
    if (d.bestTimes && typeof d.bestTimes === 'object' && !Array.isArray(d.bestTimes)) {
      const bt = {};
      for (const [k, v] of Object.entries(d.bestTimes)) {
        const ki = parseInt(k, 10);
        if (Number.isFinite(ki) && ki >= 0 && Number.isFinite(v) && v > 0) bt[ki] = v;
      }
      this.data.bestTimes = bt;
    }
    if (typeof d.muted === 'boolean') this.data.muted = d.muted;
    for (const k of ['music', 'sfx']) {
      if (typeof d[k] === 'boolean') this.data[k] = d[k];
      else if (typeof d.muted === 'boolean') this.data[k] = !d.muted;
    }
    for (const k of ['shake', 'flash']) {
      if (typeof d[k] === 'boolean') this.data[k] = d[k];
    }
    /* unlocked 上限 clamp：core 先於 level 載入時，在首次 save 再處理 */
    if (typeof STAGES !== 'undefined') this.data.unlocked = Math.min(this.data.unlocked, STAGES.length - 1);
  },
  save() {
    try {
      if (typeof STAGES !== 'undefined') this.data.unlocked = Math.min(this.data.unlocked, STAGES.length - 1);
      const d = { ...this.data, version: this.version, checksum: this._checksum(this.data) };
      localStorage.setItem(this.key, JSON.stringify(d));
      localStorage.setItem(this.backupKey, JSON.stringify(d)); /* 雙備份 */
    } catch (e) { /* 忽略儲存失敗（隱私模式、配額滿） */ }
  }
};
Save.load();
/* ---- 輸入（鍵盤 + 觸控按鈕 + 滑鼠點擊） ---- */
const Input = {
  left: false, right: false, down: false, jump: false, fire: false, dash: false,
  jp: false, jr: false,            // 跳躍按下/放開（單幀邊緣）
  fireEdge: false, dashEdge: false, digitEdge: 0,
  leftEdge: false, rightEdge: false,
  pauseEdge: false, muteEdge: false,
  click: { x: 0, y: 0, edge: false },
  init(cv) {
    const jumpKeys = ['Space', 'ArrowUp', 'KeyW'];
    window.addEventListener('keydown', e => {
      if (jumpKeys.includes(e.code) || e.code.startsWith('Arrow')) e.preventDefault();
      if (typeof A !== 'undefined') A.ensure(); /* 必須在手勢事件內啟動音訊（Safari 限制） */
      if (e.repeat) return;
      switch (e.code) {
        case 'ArrowLeft': case 'KeyA': this.left = true; this._kbLeft = true; this.leftEdge = true; break;
        case 'ArrowRight': case 'KeyD': this.right = true; this._kbRight = true; this.rightEdge = true; break;
        case 'ArrowDown': case 'KeyS': this.down = true; this._kbDown = true; break;
        case 'Space': case 'ArrowUp': case 'KeyW': this.jump = true; this._kbJump = true; this.jp = true; break;
        case 'KeyX': case 'KeyJ': this.fire = true; this._kbFire = true; this.fireEdge = true; break;
        case 'KeyK': case 'ShiftLeft': this.dash = true; this._kbDash = true; this.dashEdge = true; break; /* C 鍵保留給截圖 */
        case 'KeyP': case 'Escape': this.pauseEdge = true; break;
        case 'KeyR': this.restartEdge = true; break; /* 暫停時重開本關 */
        case 'KeyM': this.muteEdge = true; break;
        case 'Enter': this.jump = true; this._kbJump = true; this.jp = true; break;
        case 'Digit1': case 'Numpad1': this.digitEdge = 1; break;
        case 'Digit2': case 'Numpad2': this.digitEdge = 2; break;
        case 'Digit3': case 'Numpad3': this.digitEdge = 3; break;
      }
    });
    window.addEventListener('keyup', e => {
      switch (e.code) {
        case 'ArrowLeft': case 'KeyA': this.left = false; this._kbLeft = false; break;
        case 'ArrowRight': case 'KeyD': this.right = false; this._kbRight = false; break;
        case 'ArrowDown': case 'KeyS': this.down = false; this._kbDown = false; break;
        case 'Space': case 'ArrowUp': case 'KeyW': case 'Enter': this.jump = false; this._kbJump = false; this.jr = true; break;
        case 'KeyX': case 'KeyJ': this.fire = false; this._kbFire = false; break;
        case 'KeyK': case 'ShiftLeft': this.dash = false; this._kbDash = false; break;
      }
    });
    window.addEventListener('blur', () => this.reset());
    const pos = e => {
      const r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
    };
    cv.addEventListener('pointerdown', e => {
      if (typeof A !== 'undefined') A.ensure();
      const p = pos(e);
      this.click.x = p.x; this.click.y = p.y; this.click.edge = true;
    });
    document.querySelectorAll('.tbtn').forEach(b => {
      const k = b.dataset.k;
      const on = e => {
        e.preventDefault();
        if (b.setPointerCapture && e.pointerId !== undefined) {
          try { b.setPointerCapture(e.pointerId); } catch (_) { /* 舊瀏覽器無需捕捉 */ }
        }
        if (typeof A !== 'undefined') A.ensure();
        if (k === 'jump') { this.jump = true; this._kbJump = true; this.jp = true; }
        else if (k === 'pause') { this.pauseEdge = true; }
        else {
          this[k] = true;
          this['_kb' + k[0].toUpperCase() + k.slice(1)] = true;
          if (k === 'fire') this.fireEdge = true;
          if (k === 'dash') this.dashEdge = true;
          if (k === 'left') this.leftEdge = true;
          if (k === 'right') this.rightEdge = true;
        }
      };
      const off = e => { e.preventDefault(); this[k] = false; this['_kb' + k[0].toUpperCase() + k.slice(1)] = false; if (k === 'jump') this.jr = true; };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointercancel', off);
      b.addEventListener('pointerleave', off);
    });
  },
  reset() {
    this.left = this.right = this.down = this.jump = this.fire = this.dash = false;
    this.jp = this.jr = this.fireEdge = this.dashEdge = this.restartEdge = false;
    this.leftEdge = this.rightEdge = this.pauseEdge = this.muteEdge = false;
    this.click.edge = false; this.digitEdge = 0;
    this._kbLeft = this._kbRight = this._kbDown = this._kbJump = this._kbFire = this._kbDash = false;
  },
  pollPad() { /* 手把：A=跳/確認、B=衝刺、X=火球、Y=重開本關、方向=移動/選卡、Start=暫停 */
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    let gp = null;
    for (const g2 of navigator.getGamepads()) { if (g2) { gp = g2; break; } }
    if (!gp) return;
    const b = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const padLeft = b(14) || ax < -0.45, padRight = b(15) || ax > 0.45;
    /* UI 也需要方向「按下邊緣」；持續方向與邊緣分開，避免選卡每幀連跳 */
    if (padLeft && !this._padLeft) this.leftEdge = true;
    if (padRight && !this._padRight) this.rightEdge = true;
    this._padLeft = padLeft; this._padRight = padRight;
    /* 持續型欄位 = 鍵盤/觸控來源(_kb*) 或 手把，任一放開都不會黏住 */
    this.left = !!this._kbLeft || padLeft;
    this.right = !!this._kbRight || padRight;
    this.down = !!this._kbDown || b(13) || ay > 0.6;
    const jump = b(0) || b(7);
    if (jump && !this._padJump) this.jp = true;
    if (!jump && this._padJump) this.jr = true;
    this._padJump = jump;
    this.jump = !!this._kbJump || jump;
    this.fire = !!this._kbFire || b(2);
    this.dash = !!this._kbDash || b(1);
    if (b(2) && !this._padFire) this.fireEdge = true;
    this._padFire = b(2);
    if (b(1) && !this._padDash) this.dashEdge = true;
    this._padDash = b(1);
    if (b(9) && !this._padPause) this.pauseEdge = true;
    this._padPause = b(9);
    if (b(3) && !this._padRestart) this.restartEdge = true; /* Y：暫停／魔王結算重開本關 */
    this._padRestart = b(3);
  },
  endFrame() {
    this.jp = false; this.jr = false; this.fireEdge = false; this.dashEdge = false;
    this.leftEdge = this.rightEdge = false;
    this.pauseEdge = false; this.muteEdge = false; this.restartEdge = false; this.click.edge = false; this.digitEdge = 0;
    this.pollPad(); /* 清除後再輪詢手把：本幀的新邊緣留給下一幀使用 */
  }
};
const CV = document.getElementById('game');
const CTX = CV.getContext('2d');
