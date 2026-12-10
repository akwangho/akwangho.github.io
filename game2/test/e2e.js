'use strict';
/* 真實 Chromium 驗收：直接開啟 file://，不使用 stub，也不啟動額外伺服器。 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('@playwright/test');

(async () => {
  const root = path.join(__dirname, '..');
  const artifacts = path.join(__dirname, 'artifacts');
  fs.mkdirSync(artifacts, { recursive: true });
  /* file:// 圖片會 taint canvas；僅測試瀏覽器允許讀像素，以自動檢查白邊。 */
  const browser = await chromium.launch({ headless: true, args: ['--allow-file-access-from-files'] });
  const context = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(`console: ${msg.text()}`); });

  try {
    await page.goto(pathToFileURL(path.join(root, 'index.html')).href);
    await page.waitForFunction(() => typeof Game !== 'undefined' && Game.state === 'title');
    await page.waitForFunction(() => MonkeyArt.ready && MONKEY_FRAME_META.every(m => !!MonkeyArt.get(m.key)), null, { timeout: 15000 });
    const assets = await page.evaluate(() => ({
      frames: MONKEY_FRAME_META.length,
      loaded: MonkeyArt.loaded,
      size: [document.querySelector('canvas').width, document.querySelector('canvas').height],
      broken: MONKEY_FRAME_META.filter(m => !MonkeyArt.get(m.key)).map(m => m.key)
    }));
    assert.equal(assets.frames, 30); assert.equal(assets.loaded, 30); assert.deepEqual(assets.broken, []);
    const matte = await page.evaluate(() => {
      let exteriorWhite = 0;
      for (const meta of MONKEY_FRAME_META) {
        const img = MonkeyArt.get(meta.key), cv = document.createElement('canvas');
        cv.width = meta.w; cv.height = meta.h;
        const cx = cv.getContext('2d', { willReadFrequently: true });
        cx.drawImage(img, 0, 0);
        const px = cx.getImageData(0, 0, cv.width, cv.height).data;
        const at = (x, y, c) => px[(y * cv.width + x) * 4 + c];
        for (let y = 1; y < cv.height - 1; y++) for (let x = 1; x < cv.width - 1; x++) {
          const a = at(x, y, 3);
          if (a === 0 || a >= 250) continue;
          const r = at(x, y, 0), g = at(x, y, 1), b = at(x, y, 2);
          if (Math.min(r, g, b) <= 225 || Math.max(r, g, b) - Math.min(r, g, b) >= 28) continue;
          if (at(x - 1, y, 3) === 0 || at(x + 1, y, 3) === 0 || at(x, y - 1, 3) === 0 || at(x, y + 1, 3) === 0) exteriorWhite++;
        }
      }
      return { exteriorWhite };
    });
    assert.equal(matte.exteriorWhite, 0, 'sprite exterior must not retain semi-transparent white halo');
    await page.screenshot({ path: path.join(artifacts, 'title.png') });

    await page.keyboard.press('Space');
    await page.waitForFunction(() => Game.state === 'play', null, { timeout: 5000 });
    await page.evaluate(() => { Game.seed = 424242; Game.beginStage(0); Game.enemies = []; });
    const x0 = await page.evaluate(() => Game.player.x);
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(450);
    await page.keyboard.down('Space'); await page.waitForTimeout(180);
    await page.keyboard.up('Space'); await page.keyboard.up('ArrowRight');
    const movement = await page.evaluate(() => ({ x: Game.player.x, air: !Game.player.ground || Game.player.airT > 0 }));
    assert.ok(movement.x > x0 + 25, `keyboard movement ${x0} -> ${movement.x}`);
    assert.ok(movement.air, 'Space should jump');

    /* Round 31：真實 Web Audio graph，不透過 mock 或讀取任何圖片。 */
    const audio = await page.evaluate(() => {
      const testGain = A.ctx.createGain();
      const testPan = A._route(testGain, { music: false, pan: 0.5 }, A.ctx.currentTime);
      const panValue = testPan ? testPan.pan.value : 0;
      window.__audioTestGain = testGain; window.__audioTestPan = testPan;
      A.setScene({ combat: true, lowHealth: true, enraged: true });
      for (let i = 0; i < 120; i++) A.update(1 / 60);
      const result = {
        state: A.ctx.state, layers: Object.keys(A.layers),
        impulseChannels: A.reverb && A.reverb.buffer ? A.reverb.buffer.numberOfChannels : 0,
        impulseLength: A.reverb && A.reverb.buffer ? A.reverb.buffer.length : 0,
        combat: A.layers.combat.gain.value, danger: A.layers.danger.gain.value,
        panValue, sharedImpulse: A._impulse === (A.reverb && A.reverb.buffer)
      };
      A.setScene({ active: false }); for (let i = 0; i < 120; i++) A.update(1 / 60);
      return result;
    });
    assert.equal(audio.state, 'running');
    assert.equal(audio.layers.length, 6);
    assert.equal(audio.impulseChannels, 2);
    assert.ok(audio.impulseLength > 1000 && audio.sharedImpulse, JSON.stringify(audio));
    assert.ok(audio.combat > 0.63 && audio.danger > 0.35, JSON.stringify(audio));
    await page.waitForFunction(() => window.__audioTestPan && window.__audioTestPan.pan.value > 0.49, null, { timeout: 2000 });
    await page.evaluate(() => {
      window.__audioTestGain.disconnect(); window.__audioTestPan.disconnect();
      delete window.__audioTestGain; delete window.__audioTestPan;
    });

    /* 獨立審查：真實 X 鍵火球命中、短暫擊敗演出、實際選卡換關與檢查點重生。 */
    await page.evaluate(() => {
      Game.beginStage(0); Game.bannerT = 0;
      Game.lvl.plats = [{ x: 0, y: 460, w: 2400, h: 140, ground: true, seed: 1, biome: 'jungle' }];
      Game.lvl.goal = { x: 1800, y: 460 }; Game.lvl.checkpoints = [{ x: 900, y: 460, on: false }];
      Game.lvl.saws = []; Game.lvl.vines = []; Game.lvl.qblocks = []; Game.lvl.hints = []; Game.lvl.props = [];
      Game.items = []; Game.applyUpgrade('fire');
      window.__auditFoe = makeEnemy('snail', 620, 422); Game.enemies = [window.__auditFoe];
      Object.assign(Game.player, { x: 300, y: 396, vx: 0, vy: 0, face: 1, ground: true });
    });
    await page.keyboard.press('KeyX');
    await page.waitForFunction(() => !window.__auditFoe.alive, null, { timeout: 3000 });
    assert.ok(await page.evaluate(() => window.__auditFoe.deadT > 0), 'defeat should leave a short impact animation');
    await page.screenshot({ path: path.join(artifacts, 'round29-impact.png') });
    await page.waitForFunction(() => window.__auditFoe.deadT === 0, null, { timeout: 2000 });

    await page.evaluate(() => { Game.player.x = Game.lvl.goal.x; Game.player.y = 396; });
    await page.waitForFunction(() => Game.state === 'upgrade' && Game.irisDir === 0, null, { timeout: 7000 });
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => Game.upgSel === 1, null, { timeout: 2000 });
    await page.keyboard.press('Space');
    await page.waitForFunction(() => Game.state === 'play' && Game.run.stage === 1, null, { timeout: 5000 });
    assert.ok(await page.evaluate(() => Game.run.upg.includes('fire')), 'existing upgrade must survive stage transition');
    await page.evaluate(() => {
      const cp = Game.lvl.checkpoints[0];
      Game.run.hearts = 3; Game.player.x = cp.x + 2; Game.player.y = cp.y - 64;
    });
    await page.waitForFunction(() => Game.lvl.checkpoints[0].on);
    await page.evaluate(() => { Game.run.hearts = 3; Game.player.y = 800; });
    await page.waitForFunction(() => Game.run.hearts === 2 && Game.player.y < 700);
    assert.ok(await page.evaluate(() => Math.abs(Game.player.x - Game.respawn.x) < 2), 'pitfall should return to checkpoint');

    /* 模擬瀏覽器 Gamepad（非實體手把）：方向邊緣選卡、A 確認。 */
    await page.evaluate(() => {
      window.__fakePad = { buttons: Array.from({ length: 16 }, () => ({ pressed: false })), axes: [0, 0] };
      Object.defineProperty(navigator, 'getGamepads', { configurable: true, writable: true, value: () => [window.__fakePad] });
      Game.openUpgrade(); Game.irisDir = 0; Game.upgSel = 0;
      window.__fakePad.buttons[15].pressed = true;
    });
    await page.waitForFunction(() => Game.upgSel === 1, null, { timeout: 2000 });
    await page.evaluate(() => { window.__fakePad.buttons[15].pressed = false; window.__fakePad.buttons[0].pressed = true; });
    await page.waitForFunction(() => Game.state === 'clear' || Game.state === 'play', null, { timeout: 3000 });
    await page.evaluate(() => { window.__fakePad.buttons[0].pressed = false; navigator.getGamepads = () => []; });

    /* Round 28 實景：真正鍵盤反向會觸發轉向，待機貼圖可眨眼。 */
    await page.evaluate(() => {
      Game.beginStage(0); Game.bannerT = 0; Game.enemies = []; Game.lvl.hints = [];
      Object.assign(Game.player, { x: 220, y: 396, vx: 0, vy: 0, face: 1, ground: true, idleT: 0 });
    });
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(140);
    await page.keyboard.up('ArrowRight'); await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(90);
    assert.ok(await page.evaluate(() => Game.player.face === -1 && Game.player.turnT > 0), 'real keyboard reversal should start turn transition');
    assert.ok(await page.evaluate(() => (monkeyTurnFrame({ dir: Game.player.face, pose: 'run', turnT: Game.player.turnT })?.key || '').startsWith('back')), 'mid-turn must use a real back/quarter-back frame, not horizontal squash');
    await page.screenshot({ path: path.join(artifacts, 'round28-turn.png') });
    await page.keyboard.up('ArrowLeft');
    await page.evaluate(() => { Game.t = 3.0; Game.player.vx = 0; Game.player.idleT = 0; });
    await page.waitForTimeout(25);
    await page.screenshot({ path: path.join(artifacts, 'round28-blink.png') });

    /* Round 30：以真實鍵盤跑跳並記錄純狀態，不讀取截圖或依賴圖像辨識。 */
    await page.evaluate(() => {
      Game.beginStage(0); Game.bannerT = 0; Game.enemies = []; Game.items = []; Game.lvl.hints = [];
      Game.lvl.vines = []; Game.lvl.qblocks = []; Game.lvl.saws = [];
      Game.lvl.plats = [{ x: 0, y: 460, w: 2400, h: 140, ground: true, seed: 1, biome: 'jungle' }];
      Object.assign(Game.player, { x: 160, y: 396, vx: 0, vy: 0, face: 1, ground: true, wasGround: true, runT: 0, landT: 0, hurtT: 0 });
      window.__motionSeen = new Set(); window.__resolvePlayerMotionBase = resolvePlayerMotion;
      resolvePlayerMotion = (p, opts) => {
        const motion = window.__resolvePlayerMotionBase(p, opts);
        window.__motionSeen.add(motion.pose); return motion;
      };
    });
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(350);
    await page.keyboard.down('Space'); await page.waitForTimeout(220); await page.keyboard.up('Space');
    await page.waitForFunction(() => window.__motionSeen.has('fall') && Game.player.ground && Game.player.landT > 0, null, { timeout: 5000 });
    await page.keyboard.up('ArrowRight');
    const locomotion = await page.evaluate(() => ({ seen: [...window.__motionSeen], phase: Game.player.runT, hurtT: Game.player.hurtT }));
    for (const pose of ['walk', 'run', 'jump', 'fall', 'crouch']) assert.ok(locomotion.seen.includes(pose), `missing real-input motion ${pose}: ${JSON.stringify(locomotion)}`);
    assert.ok(locomotion.phase > 0 && locomotion.hurtT === 0, JSON.stringify(locomotion));
    await page.evaluate(() => { resolvePlayerMotion = window.__resolvePlayerMotionBase; delete window.__motionSeen; });

    await page.keyboard.press('KeyP'); await page.waitForFunction(() => Game.state === 'pause');
    await page.keyboard.press('KeyP'); await page.waitForFunction(() => Game.state === 'play');

    const camera = await page.evaluate(() => {
      const p = Game.player;
      p.vx = 0; p.face = 1;
      const a = getCameraTarget(p, Game.lvl, false, Game.cam.floorY, 0).x;
      p.face = -1;
      const b = getCameraTarget(p, Game.lvl, false, Game.cam.floorY, 0).x;
      return { a, b };
    });
    assert.equal(camera.a, camera.b, 'facing must not jump horizontal camera target');

    /* 高台實景：前方真的是無底缺口，地面與跳躍提示都必須進入畫面。 */
    await page.evaluate(() => {
      Game.beginStage(0); Game.bannerT = 0; Game.enemies = []; Game.items = []; Game.lvl.hints = [];
      Game.lvl.checkpoints = []; Game.lvl.vines = []; Game.lvl.qblocks = []; Game.lvl.props = [];
      Game.lvl.plats = [
        { x: 0, y: 460, w: 300, h: 140, ground: true, seed: 1, biome: 'jungle' },
        { x: 300, y: 190, w: 340, h: 410, seed: 2, biome: 'jungle' },
        { x: 790, y: 280, w: 180, h: 20, oneWay: true, seed: 3, biome: 'jungle' },
        { x: 970, y: 460, w: 1030, h: 140, ground: true, seed: 4, biome: 'jungle' }
      ];
      const p = Game.player;
      Object.assign(p, { x: 530, y: 126, vx: 0, vy: 0, face: 1, ground: true, standPlat: Game.lvl.plats[1] });
      Game.cam.x = 0; Game.cam.y = 0; Game.cam.floorY = 190; Game.cam.lookAhead = 0;
      Game.respawn = { x: 400, y: 190 };
    });
    await page.waitForTimeout(1600);
    const high = await page.evaluate(() => ({
      groundScreen: (Game.lvl.groundY || GROUND_Y) - Game.cam.y,
      playerScreen: Game.player.y + Game.player.h - Game.cam.y,
      elevated: Game.camElevated,
      danger: !!Game.edgeAlert?.danger,
      targetY: getCameraTarget(Game.player, Game.lvl, false, Game.cam.floorY, Game.cam.lookAhead).y
    }));
    assert.equal(high.elevated, true); assert.equal(high.danger, true);
    assert.ok(high.groundScreen >= 420 && high.groundScreen <= 500, JSON.stringify(high));
    assert.ok(high.playerScreen > 80 && high.playerScreen < 320, JSON.stringify(high));
    await page.screenshot({ path: path.join(artifacts, 'high-platform.png') });
    const perf = await page.evaluate(() => new Promise(resolve => {
      const samples = []; let last = performance.now();
      const measure = now => {
        samples.push(now - last); last = now;
        if (samples.length < 120) requestAnimationFrame(measure);
        else {
          const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
          resolve({ fps: 1000 / avg, avgMs: avg, maxMs: Math.max(...samples), parts: Game.parts.length, cap: Game.PART_CAP });
        }
      };
      requestAnimationFrame(measure);
    }));
    assert.ok(perf.fps > 20 && perf.parts <= perf.cap, `frame pacing ${JSON.stringify(perf)}`);

    await page.keyboard.down('ArrowDown'); await page.waitForTimeout(700);
    const lookDownY = await page.evaluate(() => Game.cam.y);
    assert.ok(lookDownY > high.targetY + 20, 'Down should reveal lower area');
    await page.keyboard.up('ArrowDown');

    await page.evaluate(() => {
      Game.beginStage(6); Game.run.hearts = 99;
      Game.boss.hp = 3; Game.boss.state = 'stun'; Game.boss.st = 0.2;
      Game.player.x = 650; Game.player.y = 396; Game.cam.x = 250;
    });
    await page.waitForTimeout(50);
    await page.screenshot({ path: path.join(artifacts, 'round27-boss-stun.png') });
    await page.evaluate(() => { while (Game.boss.alive) { Game.boss.invT = 0; damageBoss(Game, Game.boss); } });
    await page.waitForFunction(() => Game.state === 'win' && Game.irisDir === 0 && Game.iris === 0 && Game.winT > 0.8, null, { timeout: 7000 });
    await page.screenshot({ path: path.join(artifacts, 'win.png') });
    assert.deepEqual(errors, [], errors.join('\n'));

    /* 觸控按鈕使用獨立 coarse-pointer context，驗證 pointer capture 流程。 */
    const touchContext = await browser.newContext({ viewport: { width: 960, height: 540 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const touchPage = await touchContext.newPage();
    touchPage.on('pageerror', error => errors.push(`touch pageerror: ${error.message}`));
    await touchPage.goto(pathToFileURL(path.join(root, 'index.html')).href);
    await touchPage.waitForFunction(() => typeof Game !== 'undefined' && MonkeyArt.ready);
    assert.deepEqual(await touchPage.evaluate(() => [CV.width, CV.height]), [1920, 1080], 'DPR=2 must preserve 960×540 logical coordinates');
    const visible = await touchPage.locator('.tbtn[data-k="right"]').isVisible();
    assert.equal(visible, true, 'touch controls should be visible');
    await touchPage.locator('.tbtn[data-k="jump"]').dispatchEvent('pointerdown', { pointerId: 5 });
    await touchPage.locator('.tbtn[data-k="jump"]').dispatchEvent('pointerup', { pointerId: 5 });
    await touchPage.waitForFunction(() => Game.state === 'play', null, { timeout: 5000 });
    await touchPage.locator('.tbtn[data-k="right"]').dispatchEvent('pointerdown', { pointerId: 7 });
    assert.equal(await touchPage.evaluate(() => Input.right), true);
    await touchPage.locator('.tbtn[data-k="right"]').dispatchEvent('pointerup', { pointerId: 7 });
    assert.equal(await touchPage.evaluate(() => Input.right), false);
    await touchPage.locator('.tbtn[data-k="pause"]').dispatchEvent('pointerdown', { pointerId: 8 });
    await touchPage.locator('.tbtn[data-k="pause"]').dispatchEvent('pointerup', { pointerId: 8 });
    await touchPage.waitForFunction(() => Game.state === 'pause');
    await touchPage.locator('.tbtn[data-k="pause"]').dispatchEvent('pointerdown', { pointerId: 9 });
    await touchPage.locator('.tbtn[data-k="pause"]').dispatchEvent('pointerup', { pointerId: 9 });
    await touchPage.waitForFunction(() => Game.state === 'play');
    await touchContext.close();
    assert.deepEqual(errors, [], errors.join('\n'));

    /* 手動視覺場景也納入自動冒煙，避免展示頁與主程式腳本順序漂移。 */
    for (const scenario of ['title', 'climb', 'carry', 'qblock', 'run', 'sleep', 'pause', 'win']) {
      await page.goto(pathToFileURL(path.join(root, 'test/visual.html')).href + `?scenario=${scenario}`);
      await page.waitForFunction(() => typeof Game !== 'undefined' && MonkeyArt.ready);
      const expected = scenario === 'win' ? 'win' : scenario === 'title' ? 'title' : scenario === 'pause' ? 'pause' : 'play';
      await page.waitForFunction(s => Game.state === s, expected, { timeout: 7000 });
    }
    assert.deepEqual(errors, [], errors.join('\n'));

    console.log(`✓ Chromium ${browser.version()}：30 幀載入、外輪廓白邊=${matte.exteriorWhite}、鍵盤、觸控暫停、跳躍、魔王勝利`);
    console.log(`✓ 高台構圖：玩家 y=${high.playerScreen.toFixed(1)}、地面 y=${high.groundScreen.toFixed(1)}、缺口警示=${high.danger}`);
    console.log(`✓ 實際火球命中／擊敗演出、鍵盤選卡換關、檢查點重生、模擬手把選卡`);
    console.log(`✓ 幀節奏（120 幀）：${perf.fps.toFixed(1)} FPS、平均 ${perf.avgMs.toFixed(2)}ms、最大 ${perf.maxMs.toFixed(2)}ms、粒子 ${perf.parts}`);
    console.log(`✓ 截圖：${artifacts}`);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
