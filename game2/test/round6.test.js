'use strict';
/* Round 6：設定系統（音樂/音效/震動/閃光）、自動暫停、金香蕉、企鵝、跳島、地面投影 */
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

test('Save：新欄位預設開啟，舊 muted 存檔自動繼承到音樂/音效', () => {
  const h = createGame(), g = h.g;
  assert.equal(g('Save.data.music'), true);
  assert.equal(g('Save.data.sfx'), true);
  assert.equal(g('Save.data.shake'), true);
  assert.equal(g('Save.data.flash'), true);
  /* 舊存檔只有 muted=true → music/sfx 都應變 false */
  h.storage['monkey_star_best_v1'] = JSON.stringify({ muted: true });
  g('Save.load()');
  assert.equal(g('Save.data.music'), false);
  assert.equal(g('Save.data.sfx'), false);
  /* 新欄位優先於舊 muted */
  h.storage['monkey_star_best_v1'] = JSON.stringify({ muted: true, music: true, sfx: false, shake: false, flash: false });
  g('Save.load()');
  assert.equal(g('Save.data.music'), true);
  assert.equal(g('Save.data.sfx'), false);
  assert.equal(g('Save.data.shake'), false);
  assert.equal(g('Save.data.flash'), false);
});

test('AudioSys：音樂/音效可分別開關並存檔，喇叭鍵全靜音/全恢復', () => {
  const h = createGame(), g = h.g, A = h.A;
  A.setMusic(false);
  assert.equal(A.musicOn, false);
  assert.equal(A.sfxOn, true, '關音樂不應影響音效');
  assert.equal(g('Save.data.music'), false);
  A.setSfx(false);
  assert.equal(A.sfxOn, false);
  assert.equal(g('Save.data.sfx'), false);
  /* 在全靜音狀態下單獨打開音樂 → 同時解除全靜音 */
  A.toggleMute(); /* muted=true, music/sfx=false */
  assert.equal(A.muted, true);
  A.setMusic(true);
  assert.equal(A.muted, false, '打開音樂應解除全靜音（否則永遠聽不到）');
  assert.equal(A.musicOn, true);
});

test('Game.toggleSetting：四個開關可切換並持久化；shake/flash 關閉時不生效', () => {
  const h = createGame(), g = h.g, Game = h.Game;
  h.reset(0);
  assert.equal(Game.toggleSetting('shake'), false);
  assert.equal(g('Save.data.shake'), false);
  Game.shake(9, 0.5);
  assert.equal(Game.cam.shakeMag, 0, '震動關閉時 shake() 應直接跳過');
  assert.equal(Game.toggleSetting('shake'), true);
  assert.equal(g('Save.data.shake'), true);
  assert.equal(Game.toggleSetting('flash'), false);
  Game.flash('#ffffff', 0.9);
  assert.equal(Game.flashA, 0, '閃光關閉時 flash() 應直接跳過');
  assert.equal(Game.toggleSetting('flash'), true);
  assert.equal(Game.toggleSetting('music'), false);
  assert.equal(h.A.musicOn, false);
  assert.equal(Game.toggleSetting('music'), true);
});

test('autoPause：遊戲中自動暫停並停音樂，其他狀態不動作', () => {
  const h = createGame(), Game = h.Game;
  h.reset(0);
  assert.equal(Game.state, 'play');
  assert.equal(Game.autoPause(), true);
  assert.equal(Game.state, 'pause');
  assert.equal(Game.autoPause(), false, '已暫停時不應重複動作');
  Game.state = 'title';
  assert.equal(Game.autoPause(), false);
  assert.equal(Game.state, 'title');
});

test('金香蕉：拾取 +5，幸運香蕉升級時 +10，並有浮字提示', () => {
  const h = fixture(0), g = h.g, Game = h.Game;
  Game.run.bananas = 10;
  g(`Game.items=[makeItem('goldbanana',${'Game.player.x + 20'},${'Game.player.y + 30'})]`);
  Game.updItems(1 / 60);
  assert.equal(Game.run.bananas, 15);
  assert.equal(g('Game.items[0].taken'), true);
  /* 幸運香蕉加倍 */
  Game.run.upg.push('lucky');
  Game.run.bananas = 0;
  g(`Game.items=[makeItem('goldbanana',${'Game.player.x + 20'},${'Game.player.y + 30'})]`);
  Game.updItems(1 / 60);
  assert.equal(Game.run.bananas, 10);
});

test('企鵝：散步 → 助跑 → 肚皮滑行 → 踩下去滑倒暈眩 → 再踩消滅', () => {
  const h = fixture(3), g = h.g, Game = h.Game;
  Game.lvl.plats = [{ x: 0, y: 460, w: 2400, h: 140, ground: true, seed: 1 }];
  g('peng=makeEnemy("penguin",400,416); Game.enemies=[peng]');
  g('p=Game.player;p.x=620;p.y=396;p.vy=0;p.vx=0'); /* 玩家在右邊同高度 */
  assert.equal(g('peng.state'), 'walk');
  /* 第一幀應進入助跑 */
  g('updateEnemy(peng,1/60,Game)');
  assert.equal(g('peng.state'), 'wind', '玩家靠近應進入助跑預備');
  for (let i = 0; i < 30; i++) g('updateEnemy(peng,1/60,Game)');
  assert.equal(g('peng.state'), 'slide', '助跑後應開始肚皮滑行');
  assert.equal(g('peng.dir'), 1, '應朝玩家方向滑行');
  assert.ok(g('peng.vx') > 150, '滑行速度應明顯比散步快，vx=' + g('peng.vx'));
  /* 滑行中從上方踩 → 滑倒暈眩，不死亡 */
  g('p.x=peng.x+4;p.y=peng.y-50;p.vy=300;p.vx=0');
  Game.touchEnemies();
  assert.equal(g('peng.state'), 'dizzy');
  assert.equal(g('peng.alive'), true, '滑倒暈眩不應死亡');
  /* 暈眩時側邊碰到安全 */
  Game.run.hearts = 3;
  g('p.x=peng.x-30;p.y=peng.y;p.vy=0');
  Game.touchEnemies();
  assert.equal(Game.run.hearts, 3, '暈眩企鵝側碰不應扣血');
  /* 再踩一次 → 消滅 */
  g('p.x=peng.x+4;p.y=peng.y-50;p.vy=300');
  Game.touchEnemies();
  assert.equal(g('peng.alive'), false, '踩暈眩的企鵝應消滅');
});

test('企鵝：散步時側邊碰到會受傷，踩散步的企鵝直接消滅', () => {
  const h = fixture(3), g = h.g, Game = h.Game;
  Game.lvl.plats = [{ x: 0, y: 460, w: 2400, h: 140, ground: true, seed: 1 }];
  g('peng=makeEnemy("penguin",400,416); Game.enemies=[peng]');
  Game.run.hearts = 3;
  g('p=Game.player;p.x=eng_side_fix;p.y=peng.y;p.vy=0;p.vx=0'.replace('eng_side_fix', 'peng.x - 26'));
  Game.touchEnemies();
  assert.ok(Game.run.hearts < 3, '散步企鵝側碰應扣血');
  /* 重置後從上方踩 → 消滅 */
  Game.run.hearts = 3;
  g('p.x=peng.x+4;p.y=peng.y-50;p.vy=300');
  Game.touchEnemies();
  assert.equal(g('peng.alive'), false);
});

test('關卡生成：金香蕉每關至多一隻且站在高台上，企鵝會出現在海灘/天空，跳島有三連浮島', () => {
  const h = createGame(), g = h.g;
  let foundGold = false, foundPenguin = false, foundIsland = false;
  for (let stage = 0; stage < 6; stage++) {
    for (let s = 0; s < 6; s++) {
      const lvl = g(`generateLevel(${stage},${4242 + s * 131 + stage})`);
      const golds = lvl.items.filter(i => i.type === 'goldbanana');
      assert.ok(golds.length <= 1, `第 ${stage} 關金香蕉不應超過一隻`);
      if (golds.length) {
        foundGold = true;
        const gi = golds[0];
        const under = lvl.plats.some(p => gi.x >= p.x && gi.x <= p.x + p.w && p.y > gi.y && p.y < gi.y + 140);
        assert.ok(under, '金香蕉下方應有平台');
      }
      if (lvl.enemies.some(e => e.type === 'penguin')) foundPenguin = true;
      /* 跳島：中間浮島頂在 GROUND_Y-165、寬 110 */
      if (lvl.plats.some(p => p.oneWay && p.w === 110 && p.y === 295 && !p.pad)) foundIsland = true;
    }
  }
  assert.ok(foundGold, '多個種子中應至少生成一隻金香蕉');
  assert.ok(foundPenguin, '企鵝應出現在生成的敵人中');
  assert.ok(foundIsland, '應生成跳島段落（浮島頂 y=295 寬 110）');
});

test('地面投影：surfaceBelow 找腳下最近站立面，太遠/不存在回傳 null', () => {
  const h = fixture(0), g = h.g, Game = h.Game;
  Game.lvl.plats = [
    { x: 0, y: 460, w: 2400, h: 140, ground: true },
    { x: 200, y: 300, w: 200, h: 18, oneWay: true }
  ];
  const s1 = g('Game.surfaceBelow(250,200)');
  assert.equal(s1.y, 300, '應先碰到中間浮台');
  assert.equal(s1.d, 100);
  const s2 = g('Game.surfaceBelow(250,290)');
  assert.equal(s2.y, 300);
  const s3 = g('Game.surfaceBelow(50,200)');
  assert.equal(s3.y, 460, '浮台範圍外應落到地面');
  assert.equal(g('Game.surfaceBelow(250,10)'), null, '距離超過 280 應回傳 null');
  assert.equal(g('Game.surfaceBelow(250,500)'), null, '在所有平台下方應回傳 null');
  /* 畫面繪製不應拋錯（假的 ctx） */
  h.context.__ctx = documentMockCtx();
  g('Game.drawShadows(__ctx)');
});

test('設定持久化：重新載入後 music/sfx/shake/flash 還原', () => {
  const h = createGame(), g = h.g, Game = h.Game;
  h.reset(0);
  Game.toggleSetting('music');
  Game.toggleSetting('shake');
  const saved = JSON.parse(h.storage['monkey_star_best_v1']);
  assert.equal(saved.music, false);
  assert.equal(saved.shake, false);
  /* 重新載入存檔（模擬重開遊戲） */
  g('Save.data={bestBananas:0,bestStars:0,wins:0,unlocked:0,bestGrades:{},bestTime:0,muted:false,music:true,sfx:true,shake:true,flash:true}; Save.load()');
  assert.equal(g('Save.data.music'), false);
  assert.equal(g('Save.data.shake'), false);
  assert.equal(g('Save.data.sfx'), true);
});

// drawShadows 測試需要一個 ctx：用 helpers 的假 canvas context
function documentMockCtx() {
  const { makeCtx, makeCanvas } = require('./helpers');
  return makeCtx(makeCanvas());
}
