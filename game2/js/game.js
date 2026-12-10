'use strict';
/* 星星猴子大冒險 — game.js：主迴圈、狀態機、相機、HUD 與各種畫面 */
const UPGRADES = [
  { id: 'djump', icon: '🌀', name: '二段跳', desc: '空中可以再跳一次！' },
  { id: 'tjump', icon: '🦘', name: '三段跳', desc: '空中可以連續跳三次！' },
  { id: 'spring', icon: '👟', name: '彈簧鞋', desc: '跳躍高度大大提升！' },
  { id: 'boots', icon: '💨', name: '疾風之靴', desc: '跑得更快更靈活！' },
  { id: 'magnet', icon: '🧲', name: '香蕉磁鐵', desc: '香蕉與星星會自動飛過來' },
  { id: 'heart', icon: '❤️', name: '愛心背包', desc: '愛心上限 +1 並補滿' },
  { id: 'shield', icon: '🛡️', name: '星星護盾', desc: '每關開始自動有護盾' },
  { id: 'shock', icon: '📢', name: '踩擊波', desc: '踩敵人時發出衝擊波' },
  { id: 'lucky', icon: '🍀', name: '幸運香蕉', desc: '香蕉分數變成兩倍！' },
  { id: 'fire', icon: '🔥', name: '火球術', desc: '按 X 發射火球攻擊' },
  { id: 'dash', icon: '⚡', name: '疾風衝刺', desc: '按 Shift 或 K 衝刺（短暫無敵）' },
  { id: 'wind', icon: '🎀', name: '疾風腰帶', desc: '衝刺更久、冷卻更快！' },
  { id: 'feather', icon: '🪶', name: '羽毛帽', desc: '空中更好控制、緩降' }
];
/* 主角 locomotion 的純狀態選擇：只決定演出，不改變碰撞、輸入或能力數值。 */
function resolvePlayerMotion(p, opts = {}) {
  const speed = Math.abs(p.vx || 0);
  let pose = 'idle';
  if (opts.state === 'dying') pose = 'dead';
  else if (opts.state === 'clear' || opts.state === 'upgrade') pose = 'win';
  else if (p.onVine) pose = 'climb';
  else if ((p.hurtT || 0) > 0) pose = 'hurt';
  else if (!p.ground) {
    /* 上升與頂點共用官方 jump 幀，POSE_DYN 再依 airT/vy 區分起跳與滯空。 */
    pose = p.vy < -40 || Math.abs(p.vy) <= 150 ? 'jump' : 'fall';
  } else if ((p.landT || 0) > 0) pose = 'crouch';
  else if (speed > 130 && ((opts.inputLeft && p.vx > 60) || (opts.inputRight && p.vx < -60))) pose = 'skid';
  else if (opts.inputDown && speed <= 30) pose = 'crouch';
  else if (speed > 30) pose = speed > p.maxSpeed * 0.72 ? 'run' : 'walk';
  else if (p.idleT > 9) pose = 'sleep';
  else if (p.idleT > 4) pose = 'sit';
  /* 抱星與發射保留原優先級，且絕不覆蓋受傷、死亡或爬藤。 */
  if (opts.carryStar && pose !== 'hurt' && pose !== 'dead' && !p.onVine) {
    pose = p.ground && speed > 30 ? 'carryWalk' : 'carry';
  }
  if (p.fireCd > 0.24 && (pose === 'idle' || pose === 'walk' || pose === 'run')) pose = 'shoot';
  return { pose, phase: p.runT || 0, turnT: p.ground && !(p.landT > 0) && !(p.hurtT > 0) ? p.turnT : 0 };
}
const Game = {
  state: 'title', /* title|play|pause|clear|upgrade|over|win */
  run: null, lvl: null, player: null, boss: null, bossWin: false,
  enemies: [], items: [], projs: [], parts: [], texts: [],
  bg: null, cam: { x: 0, y: 0, shakeT: 0, shakeDur: 0, shakeMag: 0, shakePhase: 0, sx: 0, sy: 0, lookAhead: 0, look: 0, floorY: GROUND_Y },
  t: 0, hitstop: 0, flashCol: '#ffffff', flashA: 0,
  iris: 0, irisDir: 0, irisCb: null,
  banner: '', bannerT: 0, upgChoices: [], upgSel: 0,
  titleT: 0, clearT: 0, overT: 0, winT: 0, comboT: 0, comboN: 0,
  seed: (Math.random() * 1e9) | 0, _last: 0,
  muteBtn: { x: 926, y: 30 },
  /* ---------- 啟動 ---------- */
  init() {
    Input.init(CV);
    this.bg = buildBackground('jungle'); /* 標題畫面背景 */
    this._setupCanvas(); /* DPR + Resize 監聽 */
    MonkeyArt.load(); /* 載入官方形象表切割幀（載入完成前用向量小猴備援） */
    /* 切到背景分頁或視窗失去焦點時自動暫停，避免回到遊戲時被敵人偷襲 */
    try {
      if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('visibilitychange', () => { if (document.hidden) this.autoPause(); });
      }
      if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('blur', () => this.autoPause());
      if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('keydown', e => { /* 按 C 把目前畫面存成 PNG 截圖 */
          if ((e.key === 'c' || e.key === 'C') && (this.state === 'play' || this.state === 'pause')) this.snapshot();
        });
      }
    } catch (e) { /* 測試環境沒有這些事件也無所謂 */ }
    if (!window.__SMOKE__) requestAnimationFrame(ts => this.frame(ts));
  },
  _setupCanvas() {
    const applyDpr = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      /* backing store 永遠對應 960×540 邏輯座標；CSS 縮放不得改變遊戲座標系 */
      CV.width = Math.round(W * dpr);
      CV.height = Math.round(H * dpr);
      CTX.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (this.bg && this.bg.fg) this.bg.fg._period = 900; /* 觸發前景重繪 */
    };
    applyDpr();
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => applyDpr());
      this._ro.observe(CV);
    } else if (typeof window !== 'undefined') {
      window.addEventListener('resize', applyDpr);
    }
  },
  frame(ts) {
    if (!this._last) this._last = ts;
    const dt = Math.min((ts - this._last) / 1000, 1 / 20);
    this._last = ts;
    this.tick(dt);
    requestAnimationFrame(t => this.frame(t));
  },
  tick(dt) {
    this.t += dt;
    if (Input.muteEdge) A.toggleMute();
    if (Input.click.edge && dist2(Input.click.x, Input.click.y, this.muteBtn.x, this.muteBtn.y) < 26 * 26) {
      A.ensure(); A.toggleMute(); Input.click.edge = false;
    }
    this.flashA = Math.max(0, this.flashA - dt * 2.2);
    switch (this.state) {
      case 'title': this.updTitle(dt); break;
      case 'play': this.updPlay(dt); break;
      case 'dying': this.updDying(dt); break;
      case 'pause': this.updPause(dt); break;
      case 'clear': this.updClear(dt); break;
      case 'upgrade': this.updUpgrade(dt); break;
      case 'over': this.updOver(dt); break;
      case 'win': this.updWin(dt); break;
    }
    this.draw();
    Input.endFrame();
  },
  /* ---------- 特效輔助 ---------- */
  /* 粒子上限：防止長時間遊玩記憶體/效能失控 */
  PART_CAP: 400,
  _pruneParts() {
    if (this.parts.length <= Game.PART_CAP) return;
    /* 依優先序淘汰：環境粒子優先、再按剩餘壽命短者 */
    const prio = { rain: 0, firefly: 0, leaf: 1, wind: 1, ember: 1, butterfly: 2, dust: 3, spark: 3, pop: 4, chunk: 4, confetti: 5, shock: 5, 'banana-float': 6 };
    this.parts.sort((a, b) => (prio[b.kind] ?? 3) - (prio[a.kind] ?? 3) || b.life - a.life); /* 高優先、壽命長者保留 */
    this.parts.length = this.PART_CAP;
  },
  burst(x, y, n, color, kind) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), s = rand(50, kind === 'pop' ? 270 : 170);
      this.parts.push({
        kind, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 70,
        life: kind === 'dust' ? 0.45 : 0.6, maxLife: kind === 'dust' ? 0.45 : 0.6,
        size: rand(4, kind === 'pop' ? 10 : 7), color, rot: rand(0, TAU), vr: rand(-9, 9)
      });
    }
    this._pruneParts();
  },
  confetti(n) {
    for (let i = 0; i < n; i++) {
      this.parts.push({
        kind: 'confetti', x: this.cam.x + rand(0, W), y: this.cam.y - 20,
        vx: rand(-60, 60), vy: rand(40, 160), life: rand(1.5, 2.8), maxLife: 2.8,
        size: rand(5, 9), color: pick(['#ff5e7a', '#ffd23f', '#7ee8fa', '#8cff9e', '#b18cff', '#ff9f43']),
        rot: rand(0, TAU), vr: rand(-10, 10)
      });
    }
  },
  float(x, y, txt, color) {
    if (!txt) return;
    this.texts.push({ x, y, txt, color, life: 0.95, maxLife: 0.95 });
  },
  shake(mag, dur) {
    if (Save.data.shake === false) return; /* 暫停選單的「震動」開關 */
    this.cam.shakeMag = Math.max(this.cam.shakeMag, mag);
    this.cam.shakeT = Math.max(this.cam.shakeT, dur);
    this.cam.shakeDur = Math.max(this.cam.shakeDur, dur);
  },
  flash(col, a) {
    if (Save.data.flash === false) return; /* 暫停選單的「閃光」開關 */
    this.flashCol = col; this.flashA = Math.max(this.flashA, a);
  },
  autoPause() {
    if (this.state !== 'play' || this.irisDir !== 0) return false;
    this.state = 'pause';
    if (typeof A !== 'undefined') A.stopMusic();
    return true;
  },
  toggleSetting(kind) {
    if (kind === 'music') { A.sfx.click(); A.setMusic(!A.musicOn); }
    else if (kind === 'sfx') { A.setSfx(!A.sfxOn); if (A.sfxOn) A.sfx.click(); }
    else if (kind === 'shake' || kind === 'flash') {
      A.sfx.click();
      Save.data[kind] = !(Save.data[kind] !== false);
      Save.save();
    }
    return kind === 'music' ? A.musicOn : kind === 'sfx' ? A.sfxOn : Save.data[kind] !== false;
  },
  irisTo(cb) { if (this.irisDir === 1) return; this.irisDir = 1; this.irisCb = cb; },
  updIris(dt) {
    if (this.irisDir === 1) {
      this.iris = Math.min(1, this.iris + dt * 2.8);
      if (this.iris >= 1) {
        this.irisDir = -1;
        if (this.irisCb) { const cb = this.irisCb; this.irisCb = null; cb(); }
      }
    } else if (this.irisDir === -1) {
      this.iris = Math.max(0, this.iris - dt * 2.2);
      if (this.iris <= 0) this.irisDir = 0;
    }
  },
  /* ---------- 執行週期 ---------- */
  startRun() {
    this.run = { stage: 0, upg: [], hearts: 5, maxHearts: 5, bananas: 0, stars: 0, kills: 0, shield: false, carryStar: false, _runElapsed: 0, _banSpent: 0, _banLives: 0 };
    this.seed = (Math.random() * 1e9) | 0;
    this.beginStage(0);
  },
  startAt(i) { /* 選關：已解鎖關卡直接開局 */
    this.startRun();
    if (i > 0) this.beginStage(i);
  },
  fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  },
  computeGrade() { /* 通關評級：無傷 + 夠快 + 有撿星星 */
    const r = this.run || {};
    const bananas = Math.max(0, (r.bananas || 0) + (r._banSpent || 0) - (r._stageBan0 || 0) - (r._stageBanSpent0 || 0)); /* 含已兌換香蕉 */
    const stars = Math.max(0, (r.stars || 0) - (r._stageStar0 || 0));
    const time = Math.max(0, r._stageElapsed || 0);
    const noHurt = !r._stageHurt;
    let grade = 'C';
    if (noHurt && stars >= 1 && time < 170) grade = 'S';
    else if ((noHurt && time < 230) || (stars >= 1 && time < 200)) grade = 'A';
    else if (time < 300 || stars >= 1) grade = 'B';
    return { grade, bananas, stars, time, noHurt };
  },
  recordGrade() { /* 結算評級並存入每關最佳（只增不減） */
    const g = this.computeGrade();
    this.clearGrade = g;
    if (g.noHurt && !this.run._flawlessPaid) { /* 無傷通關獎勵 */
      this.run._flawlessPaid = true;
      this.run.bananas += 15;
      g.bonus = 15;
      this.float(this.player.x + 23, this.player.y - 64, '無傷通關 +15🍌', '#ffd23f');
    }
    const order = { S: 3, A: 2, B: 1, C: 0 };
    const cur = Save.data.bestGrades[this.run.stage];
    if (cur === undefined || (order[g.grade] || 0) > (order[cur] || 0)) {
      Save.data.bestGrades[this.run.stage] = g.grade;
      Save.save();
    }
    Save.data.totalClears = (Save.data.totalClears || 0) + 1; /* 累積通關數（跨局合計） */
    Save.save();
    return g;
  },
  beginStage(i) {
    this.run.stage = i;
    this.run.carryStar = false; /* 換關時大星星不帶走 */
    this.lvl = generateLevel(i, this.seed);
    for (const pl of this.lvl.plats) pl.biome = this.lvl.biome;
    this.bg = buildBackground(this.lvl.biome);
    this.enemies = this.lvl.enemies;
    this.items = this.lvl.items;
    this.projs = []; this.parts = []; this.texts = [];
    this.player = makePlayer(this.lvl.spawn.x, this.lvl.spawn.y, this.run);
    const spawnSurface = nearestSurfaceX(this.lvl.plats, this.lvl.spawn.x, 24)
      || { x: this.lvl.spawn.x, y: this.lvl.groundY || GROUND_Y };
    this.respawn = { x: spawnSurface.x, y: spawnSurface.y };
    this.cam.x = 0; this.cam.y = 0; this.cam.shakeT = 0; this.cam.shakeDur = 0; this.cam.shakeMag = 0;
    this.cam.shakePhase = 0; this.cam.lookAhead = 0; this.cam.look = 0; this.cam.floorY = this.lvl.groundY || GROUND_Y;
    this.cam.sx = 0; this.cam.sy = 0; this.edgeAlert = null; this.camElevated = false;
    this.hitstop = 0; this.flashA = 0; this.comboN = 0; this.projs = [];
    this.iris = 0; this.irisDir = 0; this.irisCb = null; this.airStomps = 0;
    this.boss = this.lvl.boss ? this.enemies.find(e => e.type === 'boss') : null;
    if (this.lvl.boss) A.sfx.bossRoar(); /* 魔王登場咆哮 */
    this.bossWin = false;
    if (this.run.upg.includes('shield')) this.run.shield = true;
    this.banner = this.lvl.name; this.bannerT = 2.4;
    this.run._stageBan0 = this.run.bananas; this.run._stageBanSpent0 = this.run._banSpent || 0; this.run._stageStar0 = this.run.stars;
    this.run._stageHearts0 = this.run.hearts; this.run._stageKills0 = this.run.kills || 0; this.run._stageBanLives0 = this.run._banLives || 0;
    this.run._stageElapsed = 0; this.run._stageHurt = false; this.run._flawlessPaid = false;
    if (i > Save.data.unlocked) { Save.data.unlocked = i; Save.save(); }
    A.setTempo(1 + i * 0.05); /* 越後面的關卡音樂越快 */
    this.state = 'play';
    A.playTheme(this.lvl.boss ? 'boss' : this.lvl.biome);
  },
  restartStage() { /* 暫停選單「重開本關」：回復本關開始時的愛心/香蕉/星星/擊殺，重新生成本關（同 seed 同佈局） */
    const r = this.run;
    r.hearts = r._stageHearts0 ?? r.hearts;
    r.bananas = r._stageBan0 ?? r.bananas;
    r._banSpent = r._stageBanSpent0 || 0;
    r._banLives = r._stageBanLives0 || 0;
    r.stars = r._stageStar0 ?? r.stars;
    r.kills = r._stageKills0 ?? 0;
    const st = r.stage;
    this.irisTo(() => this.beginStage(st));
  },
  applyUpgrade(id) {
    const r = this.run;
    if (id === 'heart') { r.maxHearts++; r.hearts = r.maxHearts; }
    else if (id === 'heal') { r.hearts = r.maxHearts; }
    else if (!r.upg.includes(id)) r.upg.push(id);
  },
  openUpgrade() {
    const owned = this.run.upg;
    const pool = UPGRADES.filter(u => !owned.includes(u.id)
      && (u.id !== 'wind' || owned.includes('dash')) /* 腰帶需要先有衝刺，避免整輪無效卡 */
      && (u.id !== 'djump' || !owned.includes('tjump'))); /* 三段跳已包含二段跳效果 */
    for (let i = pool.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    this.upgChoices = pool.slice(0, 3);
    while (this.upgChoices.length < 3) this.upgChoices.push({ id: 'heal', icon: '💗', name: '愛心補給', desc: '把愛心全部補滿！' });
    this.upgSel = 0;
    this.state = 'upgrade';
  },
  chooseUpgrade(i) {
    const u = this.upgChoices[i];
    if (!u) return;
    this.applyUpgrade(u.id);
    A.sfx.select();
    this.clearT = 0; /* 防止殘留的 clearT 立刻再次觸發 openUpgrade */
    this.irisTo(() => this.beginStage(this.run.stage + 1));
    this.state = 'clear';
  },
  recordBestTime() { /* 每關最佳通關時間（越快越好，只更新紀錄） */
    const sec = Math.round((this.run._stageElapsed || 0) * 10) / 10;
    const idx = this.run.stage;
    if (!Save.data.bestTimes) Save.data.bestTimes = {};
    const prev = Save.data.bestTimes[idx];
    this._newBest = 0;
    if (sec > 0 && (!prev || sec < prev)) {
      this._newBest = sec;
      Save.data.bestTimes[idx] = sec;
      Save.save();
      this.float(this.player.x + 23, this.player.y - 78, '⏱ 新紀錄！' + this.fmtTime(sec), '#7ee8fa');
      return true;
    }
    return false;
  },
  snapshot() { /* C 鍵截圖：匯出目前畫布為 PNG */
    try {
      if (!CV || !CV.toBlob) return;
      CV.toBlob(blob => {
        if (!blob) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'monkey-star-' + Date.now() + '.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }, 'image/png');
    } catch (e) { /* 截圖失敗不影響遊戲 */ }
  },
  stageClear() {
    this.state = 'clear'; this.clearT = 0;
    this.recordGrade();
    this.recordBestTime();
    A.stopMusic(); A.sfx.flag();
    this.confetti(60);
    this.float(this.player.x + 23, this.player.y - 30, '過關！', '#ffd23f');
  },
  onBossDead() {
    if (this.state !== 'play') return; /* 與玩家死亡同幀時不搶狀態 */
    this.bossWin = true; this.state = 'clear'; this.clearT = 0;
    this.recordGrade();
    this.recordBestTime();
    A.stopMusic(); A.sfx.win();
    this.confetti(120); this.shake(8, 0.5);
    if (this.boss) this.burst(this.boss.x + 75, this.boss.y + 60, 30, '#ffd23f', 'pop');
  },
  startDying() {
    if (this.state !== 'play') return;
    this.state = 'dying'; this.deadT = 0;
    const p = this.player;
    p.deadRot = 0; p.vy = -540; p.vx = 0;
    A.stopMusic(); A.sfx.over();
    this.shake(6, 0.4);
    this.flash('#ffffff', 0.25);
  },
  updDying(dt) {
    this.deadT += dt;
    const p = this.player;
    p.deadRot = (p.deadRot || 0) + dt * 7.5;
    p.vy += 1750 * dt; p.y += p.vy * dt;
    this.updFx(dt);
    this.updIris(dt);
    if (this.deadT > 1.25) this.onPlayerDead();
  },
  onPlayerDead() {
    this.state = 'over'; this.overT = 0;
    const d = Save.data;
    d.bestBananas = Math.max(d.bestBananas, this.run.bananas);
    d.bestStars = Math.max(d.bestStars, this.run.stars);
    Save.save();
  },
  winRun() {
    this.state = 'win'; this.winT = 0;
    A.playTheme('sky'); /* 勝利畫面的柔和音樂 */
    const d = Save.data;
    d.wins++; d.bestBananas = Math.max(d.bestBananas, this.run.bananas + (this.run._banSpent || 0));
    d.bestStars = Math.max(d.bestStars, this.run.stars);
    const total = Math.max(0, this.run._runElapsed || 0);
    this.run.totalTime = total;
    if (!d.bestTime || total < d.bestTime) d.bestTime = Math.floor(total);
    Save.save();
  },
/* ---------- 狀態更新：標題 / 暫停 / 選強化 / 過關 / 結束 / 勝利 ---------- */
  updTitle(dt) {
    this.titleT += dt;
    if (chance(0.05)) {
      this.parts.push({
        kind: 'banana-float', x: rand(0, W), y: H + 20, vx: rand(-20, 20), vy: rand(-70, -40),
        life: 4, maxLife: 4, size: rand(10, 16), color: '#ffd23f', rot: rand(0, TAU), vr: rand(-2, 2)
      });
    }
    if (chance(0.02)) {
      this.parts.push({ kind: 'butterfly', x: W + 10, y: rand(90, 380), vx: rand(-75, -45), vy: rand(-12, 12), life: rand(5, 8), maxLife: 8, size: rand(5, 8), color: pick(['#ff9ff3', '#feca57', '#7ed6df']), rot: 0, vr: 0 });
    }
    this.parts = this.parts.filter(p => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; return p.life > 0; });
    if (this.irisDir !== 0) { this.updIris(dt); return; }
    if (Input.digitEdge && Input.digitEdge - 1 <= Save.data.unlocked && Input.digitEdge - 1 < STAGES.length) {
      const si = Input.digitEdge - 1;
      A.ensure(); A.sfx.click();
      this.irisTo(() => this.startAt(si));
      this.updIris(dt); return;
    }
    if (Input.click.edge) {
      for (let i = 0; i < STAGES.length; i++) {
        const bx = W / 2 - 90 + (i - (STAGES.length - 1) / 2) * 56;
        if (i <= Save.data.unlocked && this.btnHit(Input.click, bx - 24, 458, 48, 34)) {
          A.ensure(); A.sfx.click();
          this.irisTo(() => this.startAt(i));
          this.updIris(dt); return;
        }
        if (i > Save.data.unlocked && this.btnHit(Input.click, bx - 24, 458, 48, 34)) {
          A.sfx.bump(); this.shake(5, 0.25); this.updIris(dt); return; /* 鎖定的關卡：搖晃回應，不要誤觸「開始冒險」 */
        }
      }
    }
    if (Input.jp || Input.click.edge || Input.fireEdge || Input.dashEdge) {
      A.ensure();
      if (!A._themeName) A.playTheme('jungle'); /* 標題音樂，與第一關無縫接續 */
      A.sfx.click();
      this.irisTo(() => this.startRun());
    }
    this.updIris(dt);
  },
  updPause(dt) {
    this.updIris(dt);
    if (this.state !== 'pause') return; /* 轉場回呼已切換狀態 */
    if (this.irisDir !== 0) return;
    if (Input.pauseEdge) { this.state = 'play'; A.playTheme(this.lvl.boss ? 'boss' : this.lvl.biome); return; }
    if (Input.restartEdge) { A.sfx.click(); this.restartStage(); return; }
    if (!Input.click.edge) return;
    const c = Input.click;
    if (this.btnHit(c, W / 2 - 110, 224, 220, 42)) { this.state = 'play'; A.sfx.click(); A.playTheme(this.lvl.boss ? 'boss' : this.lvl.biome); }
    else if (this.btnHit(c, W / 2 - 110, 268, 220, 42)) { A.sfx.click(); this.restartStage(); }
    else if (this.btnHit(c, W / 2 - 110, 312, 220, 42)) { A.sfx.click(); this.irisTo(() => this.startRun()); }
    else if (this.btnHit(c, W / 2 - 110, 356, 220, 42)) { A.sfx.click(); this.irisTo(() => { this.state = 'title'; this.bg = buildBackground('jungle'); }); }
    else if (this.btnHit(c, W / 2 - 205, 408, 190, 38)) this.toggleSetting('music');
    else if (this.btnHit(c, W / 2 + 15, 408, 190, 38)) this.toggleSetting('sfx');
    else if (this.btnHit(c, W / 2 - 205, 450, 190, 38)) this.toggleSetting('shake');
    else if (this.btnHit(c, W / 2 + 15, 450, 190, 38)) this.toggleSetting('flash');
  },
  updClear(dt) {
    this.clearT += dt;
    this.updFx(dt);
    if (chance(0.12)) this.confetti(3);
    this.updIris(dt);
    if (this.state !== 'clear') return; /* 轉場回呼已切換狀態（避免落到下一個觸發） */
    if (this.irisDir !== 0) return;
    if (this.bossWin) {
      if (this.clearT > 2.4) this.irisTo(() => this.winRun());
    } else if (this.clearT > 1.8) {
      this.irisTo(() => this.openUpgrade());
    }
  },
  updUpgrade(dt) {
    this.updIris(dt);
    if (this.irisDir !== 0) return;
    if (Input.leftEdge && this.upgSel > 0) { this.upgSel--; A.sfx.click(); }
    if (Input.rightEdge && this.upgSel < Math.min(2, this.upgChoices.length - 1)) { this.upgSel++; A.sfx.click(); }
    if (Input.digitEdge) { this.chooseUpgrade(Input.digitEdge - 1); return; }
    if (Input.jp) { this.chooseUpgrade(this.upgSel); return; }
    if (Input.click.edge) {
      for (let i = 0; i < 3; i++) {
        if (this.btnHit(Input.click, W / 2 + (i - 1) * 268 - 105, H / 2 - 135, 210, 270)) {
          this.chooseUpgrade(i);
          return;
        }
      }
    }
  },
  updOver(dt) {
    this.overT += dt;
    this.updFx(dt);
    this.updIris(dt);
    if (this.state !== 'over') return; /* 轉場回呼已切換狀態 */
    if (this.irisDir !== 0 || this.overT < 0.6) return;
    const bossRetry = !!(this.lvl && this.lvl.boss); /* 魔王關死亡可只重打本關，不必重打前六關 */
    const yRun = bossRetry ? 396 : 330, yTitle = bossRetry ? 462 : 396;
    if (bossRetry && Input.restartEdge) { /* R 鍵：重開本關（沿用本關開始時的快照，升級保留） */
      A.sfx.click();
      this.restartStage();
    } else if (Input.jp || (Input.click.edge && this.btnHit(Input.click, W / 2 - 110, yRun, 220, 52))) {
      A.sfx.click();
      this.irisTo(() => this.startRun());
    } else if (bossRetry && Input.click.edge && this.btnHit(Input.click, W / 2 - 110, 330, 220, 52)) {
      A.sfx.click();
      this.restartStage();
    } else if (Input.click.edge && this.btnHit(Input.click, W / 2 - 110, yTitle, 220, 52)) {
      A.sfx.click();
      this.irisTo(() => { this.state = 'title'; this.bg = buildBackground('jungle'); });
    }
  },
  updWin(dt) {
    this.winT += dt;
    this.updFx(dt);
    if (chance(0.25)) this.confetti(4);
    this.updIris(dt);
    if (this.state !== 'win') return; /* 轉場回呼已切換狀態 */
    if (this.irisDir !== 0 || this.winT < 1) return;
    if (Input.jp || (Input.click.edge && this.btnHit(Input.click, W / 2 - 110, 390, 220, 52))) {
      A.sfx.click();
      this.irisTo(() => this.startRun());
    } else if (Input.click.edge && this.btnHit(Input.click, W / 2 - 110, 456, 220, 52)) {
      A.sfx.click();
      this.irisTo(() => { this.state = 'title'; this.bg = buildBackground('jungle'); });
    }
  },
  btnHit(c, x, y, w, h) {
    return c.x > x && c.x < x + w && c.y > y && c.y < y + h;
  },
/* ---------- 遊玩更新 ---------- */
  updPlay(dt) {
    if (this.hitstop > 0) { this.hitstop -= dt; this.updIris(dt); return; }
    if (Input.pauseEdge && this.irisDir === 0) { this.state = 'pause'; A.stopMusic(); return; }
    const p = this.player;
    this.run._stageElapsed = (this.run._stageElapsed || 0) + dt; /* 關卡計時只算遊玩時間（暫停/選強化不灌水） */
    this.run._runElapsed = (this.run._runElapsed || 0) + dt; /* 全程時間同理只算遊玩時間 */
    this.updPlats(dt);
    updatePlayer(p, dt, this);
    if (p.ground) this.airStomps = 0;
    this.updCam(dt);
    for (const e of this.enemies) {
      if (e.alive) { e.age = (e.age || 0) + dt; updateEnemy(e, dt, this); }
      else updateEnemyCorpse(e, dt); /* 擊殺後短暫殘姿，不再憑空消失 */
    }
    this.touchEnemies();
    /* 音訊導演：近敵／魔王與低血量只調整分軌目標，AudioSys 負責平滑混音。 */
    const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
    let combat = false;
    for (const e of this.enemies) {
      if (e.alive && dist2(pcx, pcy, e.x + e.w / 2, e.y + e.h / 2) < 520 * 520) { combat = true; break; }
    }
    const bossActive = !!(this.boss && this.boss.alive);
    A.setScene({
      combat, boss: bossActive, enraged: bossActive && this.boss.hp <= 3,
      lowHealth: this.run.hearts === 1, listenerX: this.cam.x + W / 2
    });
    A.update(dt);
    this.projs = this.projs.filter(pr => updateProj(pr, dt, this));
    for (const sw of this.lvl.saws || []) { /* 鋸片沿地面來回滑動，碰到受傷 */
      sw.x = sw.baseX + Math.sin(this.t * sw.speed + sw.phase) * sw.amp;
      const scx = this.player.x + this.player.w / 2, scy = this.player.y + this.player.h / 2;
      if (Math.hypot(scx - sw.x, scy - sw.y) < sw.r + 24) damagePlayer(this, sw.x);
    }
    this.updItems(dt);
    this.updGoal();
    this.updFx(dt);
    if (this.run && this.run.hearts === 1) { /* 只剩 1 顆心：心跳聲提醒 */
      this._hbT = (this._hbT || 0) - dt;
      if (this._hbT <= 0) { this._hbT = 0.85; A.sfx.thump(); }
    }
    this.updAmbient(dt);
    this.updIris(dt);
    this.bannerT -= dt;
    if (p.y > 780) { /* 掉進洞裡：扣 1 愛心並回到檢查點（星星無敵中不扣心） */
      if ((p.starT || 0) > 0) {
        this.float(p.x + 23, p.y, '星星保護你！⭐', '#ffd23f');
      } else {
        this.run.hearts--;
        this.run._stageHurt = true;
        A.sfx.hurt(); this.flash('#ff5e7a', 0.3); this.shake(8, 0.3);
        if (this.run.hearts <= 0) { this.startDying(); return; }
        this.float(p.x + 23, p.y, '小心缺口！', '#7ee8fa');
      }
      p.x = this.respawn.x; p.y = this.respawn.y - p.h;
      p.vx = 0; p.vy = 0; p.inv = 2; p.dashT = 0; p.onVine = null;
      p.hurtT = 0; p.landT = 0; /* 重生只閃爍，不誤播受傷或落地動作 */
      this.cam.floorY = this.respawn.y; this.cam.lookAhead = 0;
      if (this.run.carryStar) {
        this.run.carryStar = false;
        this.items.push(makeItem('bigstar', p.x + p.w / 2, p.y - 10));
      }
      this.burst(p.x + 23, p.y + 32, 10, '#7ee8fa', 'spark');
    }
  },
  touchEnemies() {
    const p = this.player;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const eb = { x: e.x + 4, y: e.y + 4, w: Math.max(8, e.w - 8), h: Math.max(8, e.h - 6) };
      if (!overlap(p, eb)) continue;
      if (p.starT > 0) { /* 星星無敵：碰到就消滅（魔王扣 1 血） */
        if (e.type === 'boss') damageBoss(this, e);
        else killEnemy(this, e);
        continue;
      }
      const stomping = p.vy > 120 && ((p.y + p.h) - e.y < e.h * 0.62 || p.pounded); /* 踐踏中側撞也算踩頭 */
      if (p.dashT > 0 && !stomping) { /* 衝刺撞擊：衝刺中側面撞倒敵人（魔王扣 1 血） */
        if (e.type === 'boss') damageBoss(this, e);
        else killEnemy(this, e);
        continue;
      }
      const bounce = (Input.jump ? -PHYS.stompBounceHold : -PHYS.stompBounce) * (1 + Math.min(this.airStomps || 0, 4) * 0.08); /* 連擊越高彈越高 */
      if (e.type === 'boss') {
        if (e.state === 'stun' && !stomping) { /* 撞牆暈眩中：側碰不扣血，讓玩家安心繞到頭頂踩頭 */
          continue;
        }
        if (stomping) {
          const hit = damageBoss(this, e);
          /* 即使魔王在無敵時間內，踩頭也要彈起，避免卡在身上被判定受傷 */
          if (hit || e.invT > 0) {
            p.vy = bounce;
            p.ground = false;
          }
        } else damagePlayer(this, e.x + e.w / 2);
        continue;
      }
      if (e.type === 'turtle') {
        /* 烏龜：踩一下變殼、再踩踢飛滑行；靜止殼碰到不扣血，滑行殼會撞到玩家 */
        if (stomping) {
          p.vy = bounce;
          p.ground = false; p.squash = 0.1;
          const kickDir = (p.x + p.w / 2 < e.x + e.w / 2) ? 1 : -1;
          if (!e.shell) {
            e.shell = true; e.slide = false; e.st = 0; e.vx = 0;
            A.sfx.stomp(1 + (this.airStomps || 0) * 0.14); /* 連擊越高、踩踏音越高 */
            this.float(e.x + e.w / 2, e.y - 30, '縮成殼了！再踩一次踢飛！', '#7ee8a3');
          } else if (!e.slide) {
            e.slide = true; e.st = 6; e.dir = kickDir;
            A.sfx.pop();
            this.float(e.x + e.w / 2, e.y - 34, '踢飛！', '#7ee8fa');
          } else {
            e.dir = -e.dir; e.st = 6;
            A.sfx.pop();
          }
          this.burst(e.x + e.w / 2, e.y + e.h, 5, '#ffffff', 'dust');
        } else if (!e.shell || e.slide) {
          damagePlayer(this, e.x + e.w / 2);
        }
        continue;
      }
      if (e.type === 'penguin') {
        /* 企鵝：滑行/助跑時踩下去會滑倒暈眩（側邊碰到會受傷）；散步或累了踩下去直接消滅 */
        if (stomping) {
          p.vy = bounce;
          p.ground = false; p.squash = 0.1;
          if (e.state === 'slide' || e.state === 'wind') {
            e.state = 'dizzy'; e.st = 1.4; e.vx = 0;
            A.sfx.stomp(1 + (this.airStomps || 0) * 0.14); /* 連擊越高、踩踏音越高 */
            this.float(e.x + e.w / 2, e.y - 30, '滑倒了！🐧💫', '#7ee8fa');
            this.burst(e.x + e.w / 2, e.y + e.h, 6, '#ffffff', 'dust');
          } else {
            killEnemy(this, e);
            this.airStomps = (this.airStomps || 0) + 1;
            this.hitstop = Math.max(this.hitstop, 0.045);
            this.shake(5, 0.18);
          }
        } else if (e.state !== 'tired' && e.state !== 'dizzy') {
          damagePlayer(this, e.x + e.w / 2);
        }
        continue;
      }
      if (stomping && e.stompable) {
        killEnemy(this, e);
        this.airStomps = (this.airStomps || 0) + 1;
        if (this.airStomps >= 2) {
          const bonus = this.airStomps;
          this.run.bananas += bonus;
          this.float(e.x + e.w / 2, e.y - 34, `連擊 x${this.airStomps}！+${bonus}`, '#ff9f43');
        }
        p.vy = bounce;
        p.ground = false; p.squash = 0.1;
        this.hitstop = Math.max(this.hitstop, 0.045);
        this.shake(5, 0.18);
        if (this.run.upg.includes('shock')) {
          const sx = e.x + e.w / 2, sy = e.y + e.h / 2;
          this.parts.push({ kind: 'shock', x: sx, y: sy, vx: 0, vy: 0, life: 0.35, maxLife: 0.35, size: 10, color: '#ffd23f', rot: 0, vr: 0 });
          for (const e2 of this.enemies) {
            if (e2.alive && e2 !== e && dist2(e2.x + e2.w / 2, e2.y + e2.h / 2, sx, sy) < 155 * 155) killEnemy(this, e2);
          }
        }
      } else {
        damagePlayer(this, e.x + e.w / 2);
      }
    }
  },
  explodeBarrel(it) { /* TNT 木桶爆炸：範圍擊殺敵人、連鎖引爆、誤傷玩家 */
    if (!it || it.boom) return;
    it.boom = true; it.taken = true;
    const cx = it.x, cy = it.y - 8;
    A.at(cx, A.sfx.boom);
    this.shake(12, 0.4);
    this.flash('#ffb03a', 0.3);
    this.burst(cx, cy, 22, '#ff9f43', 'pop');
    this.burst(cx, cy, 14, '#ffd23f', 'spark');
    this.burst(cx, cy + 16, 12, '#b9a68f', 'dust');
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const ex = e.x + e.w / 2, ey = e.y + e.h / 2;
      if (Math.hypot(ex - cx, ey - cy) < 205) {
        if (e.type === 'boss') damageBoss(this, e);
        else killEnemy(this, e);
      }
    }
    for (const o of this.items) { /* 連鎖：附近的木桶馬上跟著引爆 */
      if (o.type === 'barrel' && o !== it && !o.taken && !o.boom && Math.hypot(o.x - cx, o.y - cy) < 230) {
        o.fuse = Math.min(o.fuse == null ? 9 : o.fuse, 0.18);
      }
    }
    const p = this.player;
    if (Math.hypot(p.x + p.w / 2 - cx, p.y + p.h / 2 - cy) < 135) damagePlayer(this, cx);
  },
  updItems(dt) {
    const p = this.player, pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
    const magnet = this.run.upg.includes('magnet');
    for (const it of this.items) {
      if (it.taken) continue;
      if (it.type === 'barrel') { /* 木桶：碰到點火（0.45 秒引信），之後爆炸 */
        it.t += dt;
        if (it.fuse != null) {
          it.fuse -= dt;
          if (it.fuse <= 0) this.explodeBarrel(it);
        } else if (overlap(p, { x: it.x - 23, y: it.y - 27, w: 46, h: 54 })) {
          it.fuse = 0.45;
          A.sfx.pop();
          this.float(it.x, it.y - 44, '點火了！快跑！💥', '#ff9f43');
        }
        continue;
      }
      it.t += dt;
      if (magnet && (it.type === 'banana' || it.type === 'goldbanana' || it.type === 'star')) {
        const d2v = dist2(it.x, it.y, pcx, pcy);
        if (d2v < 190 * 190) {
          const d = Math.sqrt(d2v) || 1;
          it.x += (pcx - it.x) / d * 360 * dt;
          it.y += (pcy - it.y) / d * 360 * dt;
        }
      }
      const half = it.type === 'bigstar' ? 30 : 17; /* 大星星視覺較大，拾取半徑跟著放大 */
      const r = { x: it.x - half, y: it.y - half, w: half * 2, h: half * 2 };
      if (!overlap(p, r)) continue;
      it.taken = true;
      if (it.type === 'banana') {
        const v = this.run.upg.includes('lucky') ? 2 : 1;
        this.run.bananas += v;
        this.comboT = 0.8; this.comboN++;
        A.sfx.coin(this.comboN);
        this.float(it.x, it.y - 14, '+' + v, '#ffd23f');
        this.burst(it.x, it.y, 5, '#ffd23f', 'spark');
      } else if (it.type === 'goldbanana') {
        /* 金香蕉：稀有獎勵，價值 5 隻（幸運香蕉加倍變 10 隻） */
        const v = this.run.upg.includes('lucky') ? 10 : 5;
        this.run.bananas += v;
        this.comboT = 0.8; this.comboN++;
        A.sfx.power();
        this.flash('#ffe066', 0.18);
        this.float(it.x, it.y - 16, '金香蕉！+' + v, '#ffe066');
        this.burst(it.x, it.y, 14, '#ffe066', 'spark');
      } else if (it.type === 'heart') {
        if (this.run.hearts < this.run.maxHearts) { this.run.hearts++; this.float(it.x, it.y - 14, '愛心 +1', '#ff7eb0'); }
        else { this.run.bananas += 5; this.float(it.x, it.y - 14, '+5 香蕉', '#ff7eb0'); }
        A.sfx.heart(); this.burst(it.x, it.y, 10, '#ff7eb0', 'spark');
      } else if (it.type === 'star') {
        this.run.stars++;
        this.player.starT = 6; /* 星星無敵 6 秒：碰到敵人直接消滅 */
        A.sfx.power(); this.flash('#ffd23f', 0.22);
        this.float(it.x, it.y - 16, '星星！無敵衝刺！⭐', '#ffd23f');
        this.burst(it.x, it.y, 16, '#ffd23f', 'pop');
      } else if (it.type === 'balloon') {
        /* 汽球：戳破換香蕉（幸運香蕉加倍） */
        const v = this.run.upg.includes('lucky') ? 6 : 3;
        this.run.bananas += v;
        A.sfx.pop();
        this.float(it.x, it.y - 18, '啪！+' + v, '#ff6b9d');
        this.burst(it.x, it.y, 10, '#ff6b9d', 'pop');
      } else if (it.type === 'bigstar') {
        /* 幸運大星星：抱起來（官方「抱星」姿態），搬到王座換獎勵 */
        this.run.carryStar = true;
        A.sfx.power(); this.flash('#ffd23f', 0.18);
        this.float(it.x, it.y - 22, '抱到幸運大星星！', '#ffd23f');
        this.burst(it.x, it.y, 14, '#ffd23f', 'pop');
      }
    }
    { /* 每累積 100 香蕉兌換 1 愛心（滿血改退 25 香蕉）；_banSpent 保留評級/最佳紀錄的總 earned 計算 */
      const earned = this.run.bananas + (this.run._banSpent || 0);
      const due = Math.floor(earned / 100) - (this.run._banLives || 0);
      if (due > 0) {
        this.run._banLives = (this.run._banLives || 0) + due;
        this.run._banSpent = (this.run._banSpent || 0) + 100 * due;
        this.run.bananas -= 100 * due;
        for (let i = 0; i < due; i++) {
          if (this.run.hearts < this.run.maxHearts) { this.run.hearts++; this.float(p.x + 23, p.y - 30, '🍌100！愛心 +1', '#ff7eb0'); }
          else { this.run.bananas += 25; this.float(p.x + 23, p.y - 30, '🍌100！+25 香蕉（滿血）', '#ffd23f'); }
        }
        A.sfx.heart(); this.burst(p.x + 23, p.y + 20, 14, '#ff7eb0', 'spark');
      }
    }
    /* 星星王座：抱著大星星靠近就歸位 */
    if (this.run.carryStar) {
      for (const pd of this.lvl.props) {
        if (pd.kind !== 'pedestal' || pd.done) continue;
        if (Math.abs(pcx - pd.x) < 62 && Math.abs(pcy - (pd.y - 70)) < 110) {
          pd.done = true;
          this.run.carryStar = false;
          this.run.bananas += 8;
          if (this.run.hearts < this.run.maxHearts) this.run.hearts++;
          A.sfx.deliver();
          this.flash('#ffd23f', 0.25);
          this.shake(3, 0.2);
          this.confetti(24);
          this.float(pd.x, pd.y - 150, '星星歸位！香蕉 +8 愛心 +1', '#ffd23f');
          this.burst(pd.x, pd.y - 90, 18, '#ffd23f', 'pop');
        }
      }
    }
    this.comboT -= dt;
    if (this.comboT <= 0) this.comboN = 0;
  },
  updGoal() {
    if (this.state !== 'play') return;
    for (const cp of this.lvl.checkpoints) {
      if (!cp.on && this.player.x > cp.x) {
        cp.on = true;
        this.respawn = { x: cp.x, y: cp.y };
        A.sfx.checkpoint();
        if (this.run.hearts < this.run.maxHearts) {
          this.run.hearts++;
          A.sfx.heart();
          this.float(cp.x + 6, cp.y - 168, '愛心 +1', '#ff7eb0');
          this.burst(cp.x, cp.y - 90, 8, '#ff7eb0', 'spark');
        }
        this.float(cp.x, cp.y - 130, '檢查點！', '#7ee8fa');
        this.burst(cp.x, cp.y - 60, 10, '#7ee8fa', 'spark');
        { /* 速度對比：用時 vs 最佳總時間按關卡進度推算 */
          const bt = Save.data.bestTimes ? Save.data.bestTimes[this.run.stage] : 0;
          const goalX = this.lvl.goal ? this.lvl.goal.x : 0;
          if (bt > 0 && goalX > 0) {
            const elapsed = this.run._stageElapsed || 0;
            const pace = bt * Math.min(1, Math.max(0, cp.x / goalX));
            const diff = elapsed - pace;
            this.float(cp.x, cp.y - 196, (diff <= 0 ? '🟢 領先最佳 ' : '🔴 落後最佳 ') + Math.abs(diff).toFixed(1) + 's', diff <= 0 ? '#7dff9a' : '#ff8f8f');
          }
        }
      }
    }
    const g = this.lvl.goal;
    if (!g) return;
    if (Math.abs(this.player.x + this.player.w / 2 - g.x) < 42 && this.player.y + this.player.h > g.y - 220) {
      this.stageClear();
    }
  },
  updFx(dt) {
    const caught = [];
    this.parts = this.parts.filter(pt => {
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.rot += (pt.vr || 0) * dt;
      if (pt.kind === 'leaf') pt.vx = Math.sin(pt.life * 5) * 44;
      else if (pt.kind === 'confetti') pt.vy = Math.min(pt.vy + 480 * dt, 320);
      else if (pt.kind === 'chunk') pt.vy += 950 * dt; /* 碎磚塊受重力掉落 */
      else if (pt.kind === 'firefly') {
        pt.vx = clamp(pt.vx + rand(-50, 50) * dt, -32, 32);
        pt.vy = clamp(pt.vy + rand(-50, 50) * dt, -32, 32);
      } else if (pt.kind === 'butterfly') {
        pt.vx = clamp(pt.vx + rand(-60, 60) * dt, -110, -40);
        pt.vy = clamp(pt.vy + rand(-70, 70) * dt, -40, 40);
        pt.y += Math.sin(pt.life * 7) * 12 * dt;
        if (this.state === 'play' && this.player) { /* 抓蝴蝶：碰到就 +1 香蕉 */
          const dx = pt.x - (this.player.x + this.player.w / 2), dy = pt.y - (this.player.y + this.player.h / 2);
          if (dx * dx + dy * dy < 46 * 46) { caught.push(pt); return false; }
        }
      } else if (pt.kind === 'dust') pt.vy += 70 * dt;
      else if (pt.kind === 'shock') { pt.vx = 0; pt.vy = 0; }
      return pt.life > 0;
    });
    for (const pt of caught) {
      this.run.bananas += 1;
      this.float(pt.x, pt.y - 18, '+1 🦋', '#ff9ff3');
      this.burst(pt.x, pt.y, 8, '#ff9ff3', 'pop');
      A.sfx.coin(1);
    }
    this._pruneParts(); /* 所有直接 push 的來源（環境/魔王/投射物）都受同一預算限制 */
    this.texts = this.texts.filter(tx => { tx.life -= dt; tx.y -= 42 * dt; return tx.life > 0; });
  },
  updAmbient(dt) {
    const b = this.lvl.biome, cx = this.cam.x, cy = this.cam.y;
    if (b === 'jungle' && chance(0.05)) {
      this.parts.push({ kind: 'leaf', x: cx + rand(0, W), y: cy - 16, vx: rand(-30, -10), vy: rand(40, 80), life: 5, maxLife: 5, size: rand(6, 10), color: pick(['#8ed081', '#63c56f', '#b5e3a8']), rot: rand(0, TAU), vr: rand(-3, 3) });
    } else if (b === 'jungle' && chance(0.035)) {
      this.parts.push({ kind: 'butterfly', x: cx + W + 10, y: cy + rand(80, H - 140), vx: rand(-95, -60), vy: rand(-14, 14), life: rand(4, 6), maxLife: 6, size: rand(5, 8), color: pick(['#ff9ff3', '#feca57', '#7ed6df']), rot: 0, vr: 0 });
    } else if (b === 'cave' && chance(0.09)) {
      this.parts.push({ kind: 'firefly', x: cx + rand(0, W), y: cy + rand(60, H - 60), vx: rand(-30, 30), vy: rand(-30, 30), life: rand(2.5, 4), maxLife: 4, size: rand(3, 5), color: '#7ee8fa', rot: 0, vr: 0 });
    } else if (b === 'sky' && chance(0.06)) {
      this.parts.push({ kind: 'wind', x: cx + W + 30, y: cy + rand(30, H - 80), vx: rand(-420, -300), vy: 0, life: 1.6, maxLife: 1.6, size: rand(40, 90), color: 'rgba(255,255,255,0.8)', rot: 0, vr: 0 });
    } else if (b === 'night' && chance(0.15)) { /* 夜晚雨勢：斜落雨絲（降低生成率 + 視距剔除） */
      for (let i = 0; i < 2; i++) { /* 3→2 滴/幀，視野外不生成 */
        const rx = cx + rand(-40, W + 40);
        if (rx < cx - 100 || rx > cx + W + 100) continue; /* 視距剔除 */
        this.parts.push({ kind: 'rain', x: rx, y: cy - 16, vx: -150, vy: rand(760, 880), life: 0.85, maxLife: 0.85, size: rand(12, 20), color: 'rgba(190,220,255,0.85)', rot: 0, vr: 0 });
      }
    } else if (b === 'night' && chance(0.05)) { /* 夜晚螢火蟲 */
      this.parts.push({ kind: 'firefly', x: cx + rand(0, W), y: cy + rand(60, H - 60), vx: rand(-26, 26), vy: rand(-26, 26), life: rand(2.5, 4), maxLife: 4, size: rand(3, 5), color: '#c8ffb0', rot: 0, vr: 0 });
    } else if (b === 'boss' && chance(0.12)) {
      this.parts.push({ kind: 'ember', x: cx + rand(0, W), y: cy + H + 10, vx: rand(-16, 16), vy: rand(-90, -50), life: rand(1.5, 3), maxLife: 3, size: rand(3, 6), color: pick(['#ff9f43', '#ff7a3d', '#ffd23f']), rot: 0, vr: 0 });
    }
  },
  updCam(dt) {
    const p = this.player;
    if (p.ground) this.cam.floorY = p.y + p.h;
    /* 速度前瞻獨立平滑；按相反方向不會讓目標瞬移 2 個身位。 */
    const aheadTarget = clamp(p.vx * 0.24, -NAV.maxLookAhead, NAV.maxLookAhead);
    this.cam.lookAhead = lerp(this.cam.lookAhead, aheadTarget, 1 - Math.exp(-dt * 2.6));
    /* 往下看也採獨立平滑，不在 keydown 當幀把垂直目標跳動 86px。 */
    this.cam.look = lerp(this.cam.look, Input.down ? 1 : 0, 1 - Math.exp(-dt * 5.2));
    const target = getCameraTarget(p, this.lvl, this.cam.look, this.cam.floorY, this.cam.lookAhead);
    this.edgeAlert = target.edge;
    this.camElevated = target.elevated;
    this.cam.x = lerp(this.cam.x, target.x, 1 - Math.exp(-dt * 4.4));
    this.cam.y = lerp(this.cam.y, target.y, 1 - Math.exp(-dt * 3.4));
    if (this.cam.shakeT > 0) {
      this.cam.shakeT = Math.max(0, this.cam.shakeT - dt);
      this.cam.shakePhase += dt * 39;
      const fade = this.cam.shakeDur > 0 ? clamp(this.cam.shakeT / this.cam.shakeDur, 0, 1) : 0;
      this.cam.sx = Math.sin(this.cam.shakePhase * 1.7) * this.cam.shakeMag * fade;
      this.cam.sy = Math.cos(this.cam.shakePhase * 2.1) * this.cam.shakeMag * 0.55 * fade;
      if (this.cam.shakeT <= 0) { this.cam.shakeMag = 0; this.cam.shakeDur = 0; this.cam.sx = 0; this.cam.sy = 0; }
    }
  },
  updPlats(dt) {
    for (const pl of this.lvl.plats) {
      if (pl.mv) {
        if (pl.mv.axis === 'y') { /* 升降梯：垂直來回 */
          const ny = pl.baseY + Math.sin(this.t * pl.mv.speed + pl.mv.phase) * pl.mv.amp;
          pl.mvDeltaY = ny - pl.y;
          pl.y = ny;
        } else {
          const nx = pl.baseX + Math.sin(this.t * pl.mv.speed + pl.mv.phase) * pl.mv.amp;
          pl.mvDelta = nx - pl.x;
          pl.x = nx;
        }
      }
      if (pl.padT > 0) pl.padT -= dt;
    }
    for (const qb of this.lvl.qblocks) if (qb.t > 0) qb.t -= dt;
  },
/* ---------- 繪製 ---------- */
  draw() {
    const c = CTX;
    if (this.state === 'title') this.drawTitle(c);
    else {
      this.drawWorld(c);
      if (this.state !== 'over' && this.state !== 'win') this.drawHUD(c);
    }
    if (this.state === 'pause') this.drawPause(c);
    if (this.state === 'clear') this.drawClear(c);
    if (this.state === 'upgrade') this.drawUpgrade(c);
    if (this.state === 'over') this.drawOver(c);
    if (this.state === 'win') this.drawWin(c);
    if (this.state === 'play' && this.run.hearts === 1) { /* 只剩一顆愛心：紅色警示脈衝 */
      const grd = c.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.85);
      const pul = 0.16 + Math.sin(this.t * 4.5) * 0.07;
      grd.addColorStop(0, 'rgba(255,40,60,0)');
      grd.addColorStop(1, `rgba(255,40,60,${pul})`);
      c.fillStyle = grd;
      c.fillRect(0, 0, W, H);
    }
    if (this.flashA > 0) {
      c.save(); c.globalAlpha = this.flashA; c.fillStyle = this.flashCol;
      c.fillRect(0, 0, W, H); c.restore();
    }
    drawVignette(c, 0.16);
    /* 低血量紅色脈衝只在上方統一繪製一次，避免透明度疊加過強 */
    if (this.iris > 0) {
      c.save();
      c.fillStyle = '#0b0d14';
      c.beginPath();
      c.rect(0, 0, W, H);
      c.arc(W / 2, H / 2, Math.max(0, (Math.hypot(W, H) / 2 + 60) * (1 - this.iris)), 0, TAU);
      c.fill('evenodd');
      c.restore();
    }
    text(c, A.muted ? '🔇' : '🔊', this.muteBtn.x, this.muteBtn.y, 22, '#ffffff');
  },
  /* 地面投影：幫忙判斷落點（找腳下最近的站立面，距離越遠影子越小越淡） */
  surfaceBelow(x, feetY) {
    let best = null;
    for (const p of this.lvl.plats) {
      if (p.pad) continue;
      if (x < p.x || x > p.x + p.w) continue;
      const d = p.y - feetY;
      if (d < -6 || d > 280) continue;
      if (!best || d < best.d) best = { y: p.y, d };
    }
    return best;
  },
  drawShadows(c) {
    const shadow = (cx, feetY, w) => {
      const s = this.surfaceBelow(cx, feetY);
      if (!s) return;
      const shrink = clamp(1 - s.d / 320, 0.45, 1);
      c.save();
      c.globalAlpha = clamp(0.30 - s.d / 900, 0.06, 0.3);
      c.fillStyle = '#1d1430';
      c.beginPath();
      c.ellipse(cx, s.y + 4, w * 0.52 * shrink + 4, 7 * shrink + 2, 0, 0, TAU);
      c.fill();
      c.restore();
    };
    const p = this.player;
    if (p && this.state !== 'title') shadow(p.x + p.w / 2, p.y + p.h, p.w);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.x + e.w < this.cam.x - 90 || e.x > this.cam.x + W + 90) continue;
      shadow(e.x + e.w / 2, e.y + e.h, e.w);
    }
  },
  drawEdgeCue(c) {
    const a = this.edgeAlert;
    if (!a || this.state !== 'play') return;
    const pulse = 0.82 + Math.sin(this.t * 7) * 0.18;
    c.save();
    c.globalAlpha = pulse;
    if (!a.danger) {
      /* 有安全地面時只提示可下降，不使用危險紅色。 */
      text(c, '↓', a.x - a.dir * 18, a.y - 22, 30, '#7ee8fa');
      c.restore();
      return;
    }
    const color = '#ffcf4a';
    c.strokeStyle = color; c.fillStyle = color; c.lineWidth = 4;
    c.beginPath(); c.moveTo(a.x, a.y - 5); c.lineTo(a.x - a.dir * 16, a.y - 22); c.stroke();
    c.beginPath();
    c.moveTo(a.x - a.dir * 16, a.y - 70);
    c.lineTo(a.x - a.dir * 34, a.y - 38);
    c.lineTo(a.x + a.dir * 2, a.y - 38);
    c.closePath(); c.fill();
    text(c, '!', a.x - a.dir * 16, a.y - 43, 25, '#503615');
    if (a.distance < 150) {
      text(c, '前方缺口・跳！', a.x - a.dir * 78, a.y - 88, 20, '#fff3b0');
      if (a.landing) {
        const endX = a.dir > 0 ? a.landing.x + 22 : a.landing.x + a.landing.w - 22;
        c.strokeStyle = 'rgba(255,243,176,0.72)'; c.lineWidth = 3;
        c.setLineDash([5, 8]); c.beginPath();
        c.moveTo(a.x, a.y - 10);
        c.quadraticCurveTo((a.x + endX) / 2, Math.min(a.y, a.landing.y) - 105, endX, a.landing.y - 8);
        c.stroke(); c.setLineDash([]);
      }
    }
    c.restore();
  },
  drawWorld(c) {
    const th = this.lvl.theme;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.skyTop); g.addColorStop(1, th.skyBot);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (th.sun) {
      c.save(); c.fillStyle = th.sun; c.globalAlpha = 0.9;
      c.beginPath(); c.arc(W - 130 - this.cam.x * 0.03, 100 - this.cam.y * 0.05, 44, 0, TAU); c.fill();
      c.restore();
      if (this.lvl.biome === 'jungle' || this.lvl.biome === 'sky') {
        c.save();
        c.translate(W - 130 - this.cam.x * 0.03, 100 - this.cam.y * 0.05);
        c.rotate(this.t * 0.06);
        c.fillStyle = 'rgba(255,246,196,0.14)';
        for (let i = 0; i < 9; i++) {
          c.rotate(TAU / 9);
          c.beginPath(); c.moveTo(0, 0); c.lineTo(620, -40); c.lineTo(620, 40); c.closePath(); c.fill();
        }
        c.restore();
      }
    }
    for (const L of this.bg.layers) {
      const per = L.cv._period || W;
      const drift = L.fx <= 0.2 ? this.t * 5 : 0; /* 遠景雲層自體慢漂 */
      const ox = -(((this.cam.x * L.fx) + drift) % per);
      /* by＝圖層底部錨點：地面線落在地平位置而非貼齊畫面上方 */
      const oy = Math.round((L.by !== undefined ? L.by - L.cv.height : 0) - this.cam.y * L.fx * 0.35);
      for (let x = ox - per; x < W; x += per) c.drawImage(L.cv, Math.round(x), oy);
      /* 底部延伸：把最下行拉到畫面下緣，消除圖層與天空之間的硬接縫 */
      const botY = oy + L.cv.height - 1;
      if (botY < H) {
        for (let x = ox - per; x < W; x += per) {
          c.drawImage(L.cv, 0, L.cv.height - 1, L.cv.width, 1, Math.round(x), botY, per, H - botY);
        }
      }
    }
    c.save();
    c.translate(-Math.round(this.cam.x + this.cam.sx), -Math.round(this.cam.y + this.cam.sy));
    for (const d of this.lvl.decos) drawDeco(c, d, th, this.t);
    for (const v of this.lvl.vines || []) drawVine(c, v, this.t);
    for (const pd of this.lvl.props || []) if (pd.kind === 'pedestal') drawPedestal(c, pd, this.t);
    for (const p of this.lvl.plats) {
      if (p.x + p.w < this.cam.x - 60 || p.x > this.cam.x + W + 60) continue;
      if (p.pipe) continue; /* 水管由 deco 圖案繪製，不畫土塊 */
      drawPlatform(c, p, th, this.t);
    }
    if (this.lvl.saws) for (const sw of this.lvl.saws) drawSaw(c, sw, this.t);
    this.drawShadows(c);
    this.drawEdgeCue(c);
    for (const cp of this.lvl.checkpoints) drawFlag(c, { x: cp.x, y: cp.y }, this.t, cp.on ? 1 : 0.12);
    if (this.lvl.goal) drawFlag(c, { x: this.lvl.goal.x, y: this.lvl.goal.y }, this.t, 1);
    if (this.state !== 'over' && this.state !== 'win') for (const h of this.lvl.hints) {
      c.save(); c.globalAlpha = 0.92;
      text(c, h.txt, h.x, h.y + Math.sin(this.t * 2 + h.x) * 4, 24, '#ffffff');
      c.restore();
    }
    for (const it of this.items) {
      if (it.taken || it.x < this.cam.x - 40 || it.x > this.cam.x + W + 40) continue;
      drawItem(c, it, this.t);
    }
    for (const qb of this.lvl.qblocks || []) {
      if (qb.x + qb.w < this.cam.x - 60 || qb.x > this.cam.x + W + 60) continue;
      drawQBlock(c, qb, this.t);
    }
    for (const e of this.enemies) {
      const dead = !e.alive && e.deadT > 0;
      if ((!e.alive && !dead) || e.x + e.w < this.cam.x - 90 || e.x > this.cam.x + W + 90) continue;
      if (e.invT > 0 && Math.floor(this.t * 16) % 2 === 0) continue;
      const ss = spawnScale(e), hitK = e.type === 'boss' ? clamp((e.hitT || 0) / 0.14, 0, 1) : 0;
      if (ss < 1 || e.golden || dead || hitK > 0) {
        c.save();
        if (e.golden) c.filter = 'sepia(0.9) saturate(2.6) hue-rotate(-12deg)';
        if (ss < 1) { c.translate(e.x + e.w / 2, e.y + e.h); c.scale(ss, ss); c.translate(-(e.x + e.w / 2), -(e.y + e.h)); }
        if (dead) { /* 0.24 秒：向外彈出、壓扁，最後 0.1 秒淡出；邏輯碰撞早已移除 */
          const q = clamp(1 - e.deadT / (e.deadMax || 0.24), 0, 1);
          const ex = e.x + e.w / 2, ey = e.y + e.h;
          c.globalAlpha = clamp(e.deadT / 0.1, 0, 1);
          c.translate(ex, ey); c.rotate((e.deadDir || 1) * q * 0.18);
          c.scale(1 + q * 0.28, Math.max(0.12, 1 - q * 0.88));
          c.translate(-ex, -ey);
        }
        if (hitK > 0) { /* 魔王受擊 0.14 秒 squash，與白閃/hitstop 分層 */
          const ex = e.x + e.w / 2, ey = e.y + e.h / 2;
          c.translate(ex, ey); c.scale(1 + hitK * 0.1, 1 - hitK * 0.12); c.translate(-ex, -ey);
        }
      }
      drawEnemy(c, e, this.t);
      if (ss < 1 || e.golden || dead || hitK > 0) { c.filter = 'none'; c.restore(); }
      if (e.alive && e.type === 'boss' && e.hp <= 3) {
        c.save();
        c.globalAlpha = 0.25 + Math.sin(this.t * 8) * 0.12;
        c.strokeStyle = '#ff5e6c'; c.lineWidth = 5;
        c.beginPath(); c.arc(e.x + e.w / 2, e.y + e.h / 2, e.w * 0.62, 0, TAU); c.stroke();
        c.restore();
      }
    }
    for (const pr of this.projs) this.drawProj(c, pr);
    this.drawPlayer(c);
    for (const pt of this.parts) drawParticle(c, pt);
    for (const tx of this.texts) {
      c.save(); c.globalAlpha = clamp(tx.life / 0.4, 0, 1);
      text(c, tx.txt, tx.x, tx.y, 24, tx.color);
      c.restore();
    }
    c.restore();
    /* 前景視差剪影（景深） */
    if (this.bg.fg) {
      const per = this.bg.fg._period || W;
      const ox = -((this.cam.x * 1.26) % per);
      c.save();
      c.globalAlpha = 0.42;
      for (let x2 = ox - per; x2 < W; x2 += per) c.drawImage(this.bg.fg, Math.round(x2), Math.round(-this.cam.y * 0.12));
      c.restore();
    }
    /* 洞窟動態光源：以玩家為中心的光圈 */
    if (this.lvl.biome === 'cave') {
      const px = clamp(this.player.x + this.player.w / 2 - this.cam.x, 0, W);
      const py = clamp(this.player.y + this.player.h / 2 - this.cam.y, 0, H);
      const g2 = c.createRadialGradient(px, py, 80, px, py, 430);
      g2.addColorStop(0, 'rgba(6,9,22,0)');
      g2.addColorStop(1, 'rgba(6,9,22,0.6)');
      c.fillStyle = g2;
      c.fillRect(0, 0, W, H);
    }
  },
  drawProj(c, pr) {
    c.save();
    if (pr.kind === 'fire') {
      c.fillStyle = '#ff9f43';
      c.beginPath(); c.arc(pr.x + 10, pr.y + 10, 11, 0, TAU); c.fill();
      c.fillStyle = '#ffd23f';
      c.beginPath(); c.arc(pr.x + 10 - pr.vx * 0.01, pr.y + 10, 6, 0, TAU); c.fill();
    } else if (pr.kind === 'nut') {
      c.translate(pr.x + 13, pr.y + 13); c.rotate(pr.rot);
      c.fillStyle = '#8d5a3a'; c.beginPath(); c.arc(0, 0, 12, 0, TAU); c.fill();
      c.strokeStyle = '#6b3f27'; c.lineWidth = 3;
      c.beginPath(); c.arc(0, 0, 12, 0, TAU); c.stroke();
    } else if (pr.kind === 'rain') {
      c.fillStyle = '#74b9ff';
      c.beginPath(); c.ellipse(pr.x, pr.y + 10, 4, 10, 0, 0, TAU); c.fill();
    } else if (pr.kind === 'gwave') {
      c.fillStyle = 'rgba(203,183,232,0.9)';
      c.beginPath(); c.arc(pr.x + 14, pr.y + 40, 18, Math.PI, 0); c.fill();
    }
    c.restore();
  },
  drawPlayer(c) {
    const p = this.player;
    const cx = p.x + p.w / 2, bottom = p.y + p.h;
    let gy = null;
    for (const pl of this.lvl.plats) {
      if (cx > pl.x && cx < pl.x + pl.w && pl.y >= bottom - 6) {
        if (gy === null || pl.y < gy) gy = pl.y;
      }
    }
    if (gy !== null && gy - bottom < 220) {
      const k = 1 - (gy - bottom) / 220;
      c.save(); c.globalAlpha = 0.28 * k; c.fillStyle = '#000';
      c.beginPath(); c.ellipse(cx, gy + 6, 16 + 16 * k, 7, 0, 0, TAU); c.fill();
      c.restore();
    }
    const blink = p.inv > 0 && Math.floor(this.t * 18) % 2 === 0 && p.dashT <= 0;
    if (!blink) {
      const motion = resolvePlayerMotion(p, {
        state: this.state, carryStar: this.run.carryStar,
        inputLeft: Input.left, inputRight: Input.right, inputDown: Input.down
      });
      const pose = motion.pose, phase = motion.phase;
      if (p.starT > 0) { c.save(); c.filter = 'hue-rotate(' + ((this.t * 420) % 360).toFixed(0) + 'deg)'; } /* 無敵星星彩虹色 */
      drawMonkey(c, {
        x: cx, y: bottom, size: 118, dir: p.face,
        pose, phase, t: this.t, speed: p.vx, turnT: motion.turnT,
        airT: p.airT, vy: p.vy, landT: p.landT, hurtT: p.hurtT,
        vineX: pose === 'climb' && p.onVine ? p.onVine.x : undefined,
        squash: p.squash * 2, stretch: p.stretch * 1.6,
        rot: this.state === 'dying' ? (p.deadRot || 0)
          : (p.flipT > 0 ? (1 - p.flipT / 0.3) * TAU * (p.face || 1)
          : (p.ground && Math.abs(p.vx) <= 30 ? 0 : clamp(p.vx / 1600, -0.14, 0.14))),
        blink: ((this.t + 0.6) % 3.6) < 0.13
      });
      if (p.starT > 0) { c.filter = 'none'; c.restore(); }
    }
    if (this.run.shield) {
      c.save();
      c.globalAlpha = 0.2 + Math.sin(this.t * 5) * 0.08;
      c.strokeStyle = '#7ee8fa'; c.lineWidth = 4;
      c.beginPath(); c.arc(cx, p.y + p.h / 2, 48, 0, TAU); c.stroke();
      c.restore();
    }
  },
/* ---------- HUD 與畫面 ---------- */
  drawHUD(c) {
    /* 小猴心情頭貼（形象表頭像幀）：滿血大笑、受傷驚訝 */
    if (MonkeyArt.ready) {
      const frac = this.run.hearts / this.run.maxHearts;
      const hk = this.run.hearts >= this.run.maxHearts ? 'headCheer' : frac >= 0.5 ? 'headSmile' : 'headShock';
      const hm = MonkeyArt.meta(hk), hi = MonkeyArt.get(hk);
      if (hm && hi) {
        const hs = 40 / hm.h;
        c.save();
        c.globalAlpha = 0.95;
        c.drawImage(hi, 16, 16, hm.w * hs, hm.h * hs);
        c.restore();
      }
    }
    for (let i = 0; i < this.run.maxHearts; i++) {
      heartIcon(c, 74 + i * 32, 36, 12, i < this.run.hearts ? '#ff5e7a' : 'rgba(255,255,255,0.28)');
    }
    if (this.run.shield) starIcon(c, 44 + this.run.maxHearts * 32, 36, 11, '#7ee8fa');
    bananaIcon(c, 36, 76, 11);
    text(c, '× ' + this.run.bananas, 56, 82, 24, '#ffffff', 'left');
    starIcon(c, 196, 76, 11, '#ffd23f');
    text(c, '× ' + this.run.stars, 216, 82, 24, '#ffffff', 'left');
    { /* 計時器：附上本關最佳紀錄 */
      const bt = Save.data.bestTimes ? Save.data.bestTimes[this.run.stage] : 0;
      text(c, '⏱ ' + this.fmtTime(this.run._stageElapsed || 0) + (bt ? '（最佳 ' + this.fmtTime(bt) + '）' : ''), 300, 82, 22, '#ffffff', 'left');
    }
    if (this.run.upg.includes('dash')) { /* 衝刺冷卻提示 */
      const maxCd = this.run.upg.includes('wind') ? 0.45 : 0.9;
      const frac = clamp(1 - (this.player.dashCd || 0) / maxCd, 0, 1);
      const ready = frac >= 1;
      c.save();
      c.fillStyle = 'rgba(10,18,30,0.5)'; rr(c, 300, 94, 64, 12, 6); c.fill();
      c.fillStyle = ready ? '#7ee8fa' : 'rgba(126,232,250,0.45)'; rr(c, 302, 97, Math.max(0, 60 * frac), 6, 3); c.fill();
      text(c, ready ? '💨衝刺就緒' : '💨衝刺冷卻', 372, 105, 14, ready ? '#7ee8fa' : 'rgba(255,255,255,0.65)', 'left');
      c.restore();
    }
    if ((this.player.starT || 0) > 0) { /* 星星剩餘時間條 */
      const sfrac = clamp(this.player.starT / 6, 0, 1);
      rr(c, 52, 100, 90, 12, 6); c.fillStyle = 'rgba(10,18,30,0.5)'; c.fill();
      rr(c, 54, 103, Math.max(0, 86 * sfrac), 6, 3); c.fillStyle = '#ffd23f'; c.fill();
      text(c, '⭐星星', 150, 111, 14, '#ffd23f', 'left');
    }
    if (this.run.carryStar) { /* 抱星任務提示 */
      const pu = 1 + Math.sin(this.t * 5) * 0.08;
      c.save();
      c.translate(52, 120);
      c.scale(pu, pu);
      drawItem(c, { type: 'star', x: 0, y: 0, t: this.t }, this.t);
      c.restore();
      text(c, '把大星星搬到星星王座！', 72, 126, 20, '#ffd23f', 'left');
    }
    if (this.camElevated && !Input.down && this.state === 'play') {
      c.save();
      c.fillStyle = 'rgba(10,18,30,0.55)'; rr(c, W / 2 - 92, H - 45, 184, 30, 15); c.fill();
      text(c, '按住 ↓ 查看下方地面', W / 2, H - 23, 17, '#d9f6ff');
      c.restore();
    }
    if (this.airStomps >= 2) {
      const s2 = 1 + Math.sin(this.t * 10) * 0.06;
      c.save(); c.translate(W / 2, 96); c.scale(s2, s2);
      text(c, `連擊 x${this.airStomps}！`, 0, 0, 30, '#ff9f43');
      c.restore();
    }
    if (!this.boss) text(c, this.lvl.name, W / 2, 36, 24, '#ffffff'); /* 魔王關改由血條標示，避免頂部疊字（血條只畫一條，見下方進度條區塊） */
    if (!this.lvl.boss && this.lvl.goal) { /* 關卡進度條 */
      const bw = 300, bx = W / 2 - bw / 2, by = 50;
      c.fillStyle = 'rgba(10,12,24,0.35)';
      rr(c, bx, by, bw, 8, 4); c.fill();
      const frac = clamp(this.player.x / this.lvl.goal.x, 0, 1);
      c.fillStyle = '#ffd23f';
      rr(c, bx, by, Math.max(8, bw * frac), 8, 4); c.fill();
      starIcon(c, bx + bw * frac, by + 4, 8, '#ffd23f');
    }
    if (this.boss && this.boss.alive) {
      const bw = 320, bx = W / 2 - bw / 2, by = 58;
      c.fillStyle = 'rgba(10,8,20,0.5)'; rr(c, bx, by, bw, 14, 7); c.fill();
      const frac = Math.max(0, this.boss.hp / this.boss.maxHp);
      if (frac > 0) { c.fillStyle = '#ff5e7a'; rr(c, bx, by, Math.max(14, bw * frac), 14, 7); c.fill(); }
      text(c, '🍌 香蕉大王', W / 2, by - 10, 20, '#ffd23f');
    }
    if (this.bannerT > 0) {
      const a = clamp(this.bannerT > 2 ? (2.4 - this.bannerT) * 2.5 : (this.bannerT < 0.6 ? this.bannerT / 0.6 : 1), 0, 1);
      c.save(); c.globalAlpha = a;
      c.fillStyle = 'rgba(10,12,24,0.55)';
      c.fillRect(0, H / 2 - 96, W, 124);
      text(c, this.banner, W / 2, H / 2 - 28, 42, '#ffd23f');
      text(c, '出發！', W / 2, H / 2 + 12, 24, '#ffffff');
      c.restore();
    }
  },
  drawBtn(c, label, x, y, w, h, hot) {
    c.save();
    c.fillStyle = hot ? '#ffd23f' : 'rgba(255,255,255,0.92)';
    rr(c, x, y, w, h, 14); c.fill();
    c.strokeStyle = 'rgba(40,30,60,0.5)'; c.lineWidth = 3;
    rr(c, x, y, w, h, 14); c.stroke();
    text(c, label, x + w / 2, y + h / 2 + 8, 23, '#2b2340');
    c.restore();
  },
  wrapText(c, str, x, y, maxW, lh) {
    let line = '', yy = y;
    for (const ch of str.split('')) {
      if (c.measureText(line + ch).width > maxW) { c.fillText(line, x, yy); line = ch; yy += lh; }
      else line += ch;
    }
    if (line) c.fillText(line, x, yy);
  },
  drawPause(c) {
    c.save();
    c.fillStyle = 'rgba(8,10,20,0.62)'; c.fillRect(0, 0, W, H);
    text(c, '⏸ 暫停', W / 2, 150, 48, '#ffd23f');
    if (MonkeyArt.ready) { /* 掛在磚塊上休息的小猴 */
      drawMonkey(c, { x: W - 130, y: 236, size: 108, dir: -1, pose: 'hang', t: this.t });
    }
    this.drawBtn(c, '▶ 繼續遊戲', W / 2 - 110, 224, 220, 42);
    this.drawBtn(c, '↻ 重開本關', W / 2 - 110, 268, 220, 42);
    this.drawBtn(c, '🏃 重新開始一趟', W / 2 - 110, 312, 220, 42);
    this.drawBtn(c, '🏠 回到標題', W / 2 - 110, 356, 220, 42);
    const onoff = b => b ? '開' : '關';
    this.drawBtn(c, `♪ 音樂：${onoff(A.musicOn)}`, W / 2 - 205, 408, 190, 38, A.musicOn);
    this.drawBtn(c, `🔊 音效：${onoff(A.sfxOn)}`, W / 2 + 15, 408, 190, 38, A.sfxOn);
    this.drawBtn(c, `📳 震動：${onoff(Save.data.shake !== false)}`, W / 2 - 205, 450, 190, 38, Save.data.shake !== false);
    this.drawBtn(c, `✨ 閃光：${onoff(Save.data.flash !== false)}`, W / 2 + 15, 450, 190, 38, Save.data.flash !== false);
    const owned = this.run.upg;
    if (owned.length) {
      text(c, '目前強化', W / 2, 176, 17, 'rgba(255,255,255,0.75)');
      owned.forEach((id, i) => {
        const u = UPGRADES.find(q => q.id === id);
        if (u) text(c, u.icon, W / 2 + (i - (owned.length - 1) / 2) * 42, 200, 23, '#ffffff');
      });
    }
    { /* 本關紀錄 */
      const gr = Save.data.bestGrades ? Save.data.bestGrades[this.run.stage] : 0;
      const bt = Save.data.bestTimes ? Save.data.bestTimes[this.run.stage] : 0;
      if (gr || bt) text(c, `本關紀錄${gr ? '　評級 ' + gr : ''}${bt ? '　最佳 ' + this.fmtTime(bt) : ''}`, W / 2, 504, 16, 'rgba(255,255,255,0.85)');
    }
    text(c, '按 P 繼續・按 R 重開本關・按 C 截圖存 PNG', W / 2, 528, 18, 'rgba(255,255,255,0.7)');
    c.restore();
  },
  drawClear(c) {
    const a = clamp(this.clearT * 2, 0, 1) * 0.5;
    c.save();
    c.fillStyle = `rgba(8,10,20,${a})`; c.fillRect(0, 0, W, H);
    const s = 1 + Math.sin(this.t * 6) * 0.03;
    c.save(); c.translate(W / 2, 210); c.scale(s, s);
    text(c, this.bossWin ? '🎉 打倒香蕉大王！' : '⭐ 關卡完成！', 0, 0, 52, '#ffd23f');
    c.restore();
    const g = this.clearGrade;
    if (g) text(c, `評級 ${g.grade}　⏱ ${this.fmtTime(g.time)}　🍌 +${g.bananas}　⭐ +${g.stars}` + (g.noHurt ? '　✨ 無傷通關！' : '') + (this._newBest ? '　⏱ 新紀錄！' : ''), W / 2, 252, 24, '#ffffff');
    if (!this.bossWin) text(c, '接下來…選擇一個強化！', W / 2, 292, 26, '#ffffff');
    c.restore();
  },
  drawUpgrade(c) {
    c.save();
    c.fillStyle = 'rgba(8,10,20,0.66)'; c.fillRect(0, 0, W, H);
    text(c, '🌟 選一個強化！', W / 2, 120, 44, '#ffd23f');
    text(c, '點擊卡片，或按 1 / 2 / 3', W / 2, 164, 20, 'rgba(255,255,255,0.8)');
    for (let i = 0; i < 3; i++) {
      const u = this.upgChoices[i];
      const x = W / 2 + (i - 1) * 268 - 105;
      const y = H / 2 - 135 + Math.sin(this.t * 2 + i * 1.3) * 7;
      const w = 210, h = 270, hot = this.upgSel === i;
      c.save();
      c.fillStyle = hot ? '#fff7d6' : 'rgba(255,255,255,0.92)';
      rr(c, x, y, w, h, 20); c.fill();
      c.strokeStyle = hot ? '#ffb45e' : 'rgba(40,30,60,0.35)';
      c.lineWidth = hot ? 5 : 3;
      rr(c, x, y, w, h, 20); c.stroke();
      text(c, u.icon, x + w / 2, y + 86, 56, '#333333');
      text(c, u.name, x + w / 2, y + 152, 30, '#2b2340');
      c.fillStyle = '#4a4360';
      c.font = '19px "PingFang TC","Microsoft JhengHei",sans-serif';
      c.textAlign = 'center';
      this.wrapText(c, u.desc, x + w / 2, y + 198, 176, 26);
      text(c, String(i + 1), x + w / 2, y + h - 16, 20, '#b8b0cc');
      c.restore();
    }
    const owned2 = this.run.upg;
    if (owned2.length) {
      let s = '';
      for (const id of owned2) {
        const u = UPGRADES.find(q => q.id === id);
        if (u) s += u.icon;
      }
      text(c, '已擁有 ' + s, W / 2, H - 22, 20, 'rgba(255,255,255,0.85)');
    }
    c.restore();
  },
  drawOver(c) {
    const a = clamp(this.overT * 2, 0, 1);
    c.save();
    c.fillStyle = `rgba(20,6,14,${0.6 * a})`; c.fillRect(0, 0, W, H);
    c.save(); c.globalAlpha = a;
    text(c, '💪 別灰心！', W / 2, 160, 52, '#ff5e7a');
    text(c, `這次收集了 ${this.run.bananas + (this.run._banSpent || 0)} 根香蕉、${this.run.stars} 顆星星`, W / 2, 232, 26, '#ffffff');
    text(c, `擊敗 ${this.run.kills || 0} 名敵人・用時 ${this.fmtTime(this.run._runElapsed || 0)}`, W / 2, 262, 20, 'rgba(255,255,255,0.8)');
    text(c, '再挑戰一次一定會更厲害！', W / 2, 290, 22, 'rgba(255,255,255,0.85)');
    if (this.lvl && this.lvl.boss) { /* 魔王關專屬：死亡可直接重打本關（升級保留） */
      this.drawBtn(c, '↻ 重開魔王關（R鍵）', W / 2 - 125, 330, 250, 52, true);
      this.drawBtn(c, '再挑戰一次（空白鍵）', W / 2 - 125, 396, 250, 52);
      this.drawBtn(c, '回到標題', W / 2 - 125, 462, 250, 52);
    } else {
      this.drawBtn(c, '再挑戰一次（空白鍵）', W / 2 - 125, 330, 250, 52);
      this.drawBtn(c, '回到標題', W / 2 - 125, 396, 250, 52);
    }
    c.restore();
    c.restore();
  },
  drawWin(c) {
    const a = clamp(this.winT * 1.5, 0, 1);
    c.save();
    c.fillStyle = `rgba(10,8,26,${0.55 * a})`; c.fillRect(0, 0, W, H);
    c.save(); c.globalAlpha = a;
    const s = 1 + Math.sin(this.t * 4) * 0.04;
    c.save(); c.translate(W / 2, 150); c.scale(s, s);
    text(c, '🎉 冒險完成！', 0, 0, 56, '#ffd23f');
    c.restore();
    text(c, '香蕉大王被你的勇氣感動了，', W / 2, 226, 26, '#ffffff');
    text(c, '把香蕉分享給叢林的每一個人！', W / 2, 264, 26, '#ffffff');
    text(c, `🍌 ${this.run.bananas + (this.run._banSpent || 0)}　⭐ ${this.run.stars}　💪 ${this.run.kills}`, W / 2, 304, 30, '#7ee8fa');
    text(c, `⏱ 通關用時 ${this.fmtTime(this.run.totalTime || 0)}` + (Save.data.bestTime && Math.floor(this.run.totalTime || 0) <= Save.data.bestTime ? '　🏅 新紀錄！' : ''), W / 2, 338, 24, '#ffffff');
    { /* 七關最佳評級一覽 */
      const grades = Save.data.bestGrades || {};
      const gcol = { S: '#ffd23f', A: '#7dff9a', B: '#7ee8fa', C: '#ffb3c1' };
      for (let i = 0; i < 7; i++) {
        const gx = W / 2 - 108 + i * 36, gr = grades[i] || '–';
        c.beginPath(); c.arc(gx, 374, 15, 0, TAU);
        c.fillStyle = 'rgba(255,255,255,0.14)'; c.fill();
        c.lineWidth = 2; c.strokeStyle = gcol[gr] || 'rgba(255,255,255,0.4)'; c.stroke();
        text(c, gr, gx, 381, 18, gcol[gr] || 'rgba(255,255,255,0.6)');
      }
    }
    {
      const mx2 = 170, my2 = 448 - Math.abs(Math.sin(this.t * 5)) * 26;
      c.save(); c.globalAlpha = 0.22 * a; c.fillStyle = '#000';
      c.beginPath(); c.ellipse(mx2, 452, 38, 8, 0, 0, TAU); c.fill(); c.restore();
      drawMonkey(c, { x: mx2, y: my2, size: 150, dir: 1, pose: 'win', t: this.t });
    }
    this.drawBtn(c, '再玩一次（空白鍵）', W / 2 - 125, 400, 250, 52);
    this.drawBtn(c, '回到標題', W / 2 - 125, 466, 250, 52);
    c.restore();
    c.restore();
  },
  drawTitle(c) {
    const th = THEMES.jungle;
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.skyTop); g.addColorStop(1, th.skyBot);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save(); c.fillStyle = th.sun; c.globalAlpha = 0.95;
    c.beginPath(); c.arc(150, 110, 46, 0, TAU); c.fill(); c.restore();
    const scroll = this.titleT * 46;
    for (const L of this.bg.layers) {
      const per = L.cv._period || W;
      const ox = -((scroll * L.fx) % per);
      for (let x = ox - per; x < W; x += per) c.drawImage(L.cv, Math.round(x), 0);
    }
    c.fillStyle = th.ground; c.fillRect(0, 468, W, H - 468);
    c.fillStyle = th.groundTop; c.fillRect(0, 468, W, 12);
    const bob = Math.sin(this.titleT * 2.2) * 12;
    const mx = W - 240, my = 462;
    c.save(); c.globalAlpha = 0.25; c.fillStyle = '#000';
    c.beginPath(); c.ellipse(mx, my + 6, 66, 12, 0, 0, TAU); c.fill(); c.restore();
    drawMonkey(c, { x: mx, y: my + bob * 0.5, size: 312, dir: -1, pose: 'idle', t: this.titleT, blink: (this.titleT % 3.4) < 0.14 });
    c.save();
    c.translate(W / 2 - 90, 150);
    c.rotate(Math.sin(this.titleT * 1.8) * 0.02);
    text(c, '星星猴子大冒險', 0, 0, 64, '#ffd23f');
    c.restore();
    text(c, '叢林 → 洞窟 → 雲端 → 沙灘 → 雲端激戰 → 星空雲端 → 打倒香蕉大王！', W / 2 - 90, 210, 22, '#ffffff');
    text(c, '跳到敵人頭上！收集香蕉與星星！', W / 2 - 90, 250, 22, 'rgba(255,255,255,0.92)');
    const pu = 1 + Math.sin(this.titleT * 4) * 0.05;
    c.save(); c.translate(W / 2 - 90, 350); c.scale(pu, pu);
    this.drawBtn(c, '🌟 開始冒險！', -110, -30, 220, 60, true);
    c.restore();
    text(c, '點擊畫面或按空白鍵開始　·　← → 移動　·　空白鍵跳躍　·　空中 ↓ 大地踐踏', W / 2 - 90, 424, 19, 'rgba(255,255,255,0.9)');
    const d = Save.data;
    const allS = STAGES.every((s, i) => d.bestGrades[i] === 'S');
    text(c, '選擇關卡直接開局（或按數字鍵 1–7）' + (allS ? '　👑 全關 S 評級達成！' : ''), W / 2 - 90, 448, 17, 'rgba(255,255,255,0.8)');
    for (let i = 0; i < STAGES.length; i++) {
      const bx = W / 2 - 90 + (i - (STAGES.length - 1) / 2) * 56;
      this.drawBtn(c, i <= d.unlocked ? (i + 1) + (d.bestGrades[i] ? '·' + d.bestGrades[i] : '') : '🔒', bx - 24, 458, 48, 34, i === d.unlocked);
    }
    text(c, `🏆 最佳紀錄　香蕉 ${d.bestBananas}　星星 ${d.bestStars}　通關 ${d.wins} 次` + (d.totalClears ? `　單關通關 ${d.totalClears} 關` : '') + (d.bestTime ? `　⏱最佳 ${this.fmtTime(d.bestTime)}` : ''), W / 2 - 90, 520, 20, 'rgba(255,255,255,0.85)');
    for (const pt of this.parts) {
      if (pt.kind === 'banana-float') {
        c.save(); c.globalAlpha = clamp(pt.life, 0, 1);
        c.translate(pt.x, pt.y); c.rotate(pt.rot);
        drawItem(c, { type: 'banana', x: 0, y: 0, t: 0 }, 0);
        c.restore();
      } else if (pt.kind === 'butterfly') {
        drawParticle(c, pt);
      }
    }
  }
};
Game.init();
