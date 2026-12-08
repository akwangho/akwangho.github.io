'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, noFx } = require('./helpers');

function fixture(stage = 0) {
  const h = createGame(), Game = h.reset(stage);
  noFx(Game);
  return h;
}
function advance(h, seconds, stop) {
  const frames = Math.ceil(seconds * 60);
  for (let i = 0; i < frames; i++) {
    h.Game.tick(1 / 60);
    if (stop?.()) return i;
  }
  return frames;
}

test('七關配置與魔王競技場完整', () => {
  const h = createGame(), g = h.g;
  for (let stage = 0; stage < 7; stage++) {
    const lvl = g(`generateLevel(${stage},12345)`);
    assert.equal(lvl.idx, stage); assert.equal(lvl.biome, ['jungle','cave','sky','beach','sky','night','boss'][stage]);
    assert.ok(lvl.plats.length >= 5); assert.ok(lvl.items.length >= 10);
    if (stage === 6) {
      assert.equal(lvl.goal, null); assert.equal(lvl.boss, true);
      assert.equal(lvl.enemies.filter(e => e.type === 'boss').length, 1);
      assert.equal(lvl.arenaL, 0); assert.equal(lvl.arenaR, 1500);
    } else {
      assert.ok(lvl.goal.x > lvl.len - 400); assert.ok(lvl.enemies.length >= 4);
      assert.ok(lvl.vines.length >= 1); assert.ok(lvl.qblocks.length >= 1);
      assert.equal(lvl.items.filter(i => i.type === 'bigstar').length, 1);
      assert.equal(lvl.props.filter(p => p.kind === 'pedestal').length, 1);
    }
  }
});

test('相同 seed 的平台、敵人種類與道具位置完全一致', () => {
  const h = createGame(), g = h.g;
  for (let stage = 0; stage < 4; stage++) {
    g(`a=generateLevel(${stage},777);b=generateLevel(${stage},777)`);
    assert.deepEqual(g('a.plats.map(p=>[p.x,p.y,p.w,p.h,!!p.oneWay])'), g('b.plats.map(p=>[p.x,p.y,p.w,p.h,!!p.oneWay])'));
    assert.deepEqual(g('a.enemies.map(e=>[e.type,e.x,e.y])'), g('b.enemies.map(e=>[e.type,e.x,e.y])'));
    assert.deepEqual(g('a.items.map(i=>[i.type,i.x,i.y])'), g('b.items.map(i=>[i.type,i.x,i.y])'));
  }
});

test('多 seed 的終點、檢查點與大星星都有可站立表面', () => {
  const h = createGame(), g = h.g;
  for (let seed = 1; seed <= 20; seed++) {
    for (let stage = 0; stage < 4; stage++) {
      g(`lv=generateLevel(${stage},${seed * 991})`);
      for (const point of g('[lv.goal,...lv.checkpoints]')) {
        assert.ok(g(`lv.plats.some(p=>${point.x}>=p.x&&${point.x}<=p.x+p.w&&Math.abs(p.y-${point.y})<1)`), `seed ${seed} stage ${stage}`);
      }
      const star = g('lv.items.find(i=>i.type==="bigstar")');
      assert.ok(g(`lv.plats.some(p=>${star.x}>=p.x-100&&${star.x}<=p.x+p.w+100&&${star.y}<p.y)`));
      assert.ok(g('lv.items.filter(i=>i.type==="star").length') >= 2);
    }
  }
});

test('平台連通性：多 seed 終點皆可達', () => {
  const h = createGame(), g = h.g;
  for (let seed = 1; seed <= 12; seed++) {
    for (let stage = 0; stage < 4; stage++) {
      g(`lv=generateLevel(${stage},${seed * 31337});
        seen=new Set();queue=[];
        start=lv.plats.findIndex(p=>p.ground&&lv.spawn.x>=p.x&&lv.spawn.x<=p.x+p.w);
        if(start>=0){seen.add(start);queue.push(start)}
        while(queue.length){ai=queue.pop();ap=lv.plats[ai];for(let bi=0;bi<lv.plats.length;bi++){
          if(seen.has(bi))continue;bp=lv.plats[bi];
          gap=Math.max(bp.x-(ap.x+ap.w),ap.x-(bp.x+bp.w),0);
          range=(ap.mv||bp.mv)?230:175;boost=ap.pad?303:143;
          if(gap<=range&&ap.y-bp.y<=boost&&bp.y-ap.y<=420){seen.add(bi);queue.push(bi)}
        }}
        reachable=lv.plats.some((p,i)=>seen.has(i)&&Math.abs(p.y-lv.goal.y)<2&&lv.goal.x>=p.x&&lv.goal.x<=p.x+p.w)`);
      assert.equal(g('reachable'), true, `seed ${seed} stage ${stage}`);
    }
  }
});

test('標題開始、暫停恢復與 frame dt 上限', () => {
  const h = createGame();
  assert.equal(h.Game.state, 'title');
  h.Input.jp = true; advance(h, 0.02);
  assert.equal(h.Game.irisDir, 1);
  advance(h, 1, () => h.Game.state === 'play');
  assert.equal(h.Game.state, 'play');
  h.Input.pauseEdge = true; h.Game.tick(1/60);
  assert.equal(h.Game.state, 'pause');
  const x = h.Game.player.x; advance(h, 0.2);
  assert.equal(h.Game.player.x, x);
  h.Input.pauseEdge = true; h.Game.tick(1/60);
  assert.equal(h.Game.state, 'play');
  const timeBefore = h.Game.t;
  h.Game._last = 100; h.Game.frame(1100);
  assert.ok(h.Game.t - timeBefore <= 0.050001);
});

test('過關選強化進下一關，heal 不進入 upg 清單', () => {
  const h = fixture();
  h.Game.stageClear(); assert.equal(h.Game.state, 'clear');
  advance(h, 2.2, () => h.Game.state === 'upgrade');
  assert.equal(h.Game.state, 'upgrade'); assert.equal(h.Game.upgChoices.length, 3);
  h.Game.upgChoices = [{id:'heal',name:'補血',icon:'',desc:''},{id:'djump'},{id:'fire'}];
  h.Game.run.hearts = 2;
  h.Game.chooseUpgrade(0);
  assert.equal(h.Game.run.hearts, h.Game.run.maxHearts);
  assert.equal(h.Game.run.upg.includes('heal'), false);
  advance(h, 1, () => h.Game.run.stage === 1 && h.Game.state === 'play');
  assert.equal(h.Game.run.stage, 1);
});

test('全部強化套用與卡片去重／補血保底', () => {
  const h = fixture();
  for (const id of h.g('UPGRADES.map(u=>u.id)')) h.Game.applyUpgrade(id);
  assert.equal(new Set(h.Game.run.upg).size, h.Game.run.upg.length);
  const max = h.Game.run.maxHearts; h.Game.applyUpgrade('heart');
  assert.equal(h.Game.run.maxHearts, max + 1);
  h.Game.openUpgrade();
  assert.equal(h.Game.upgChoices.length, 3);
  assert.ok(h.Game.upgChoices.every(u => u.id === 'heal' || u.id === 'heart'));
});

test('香蕉、幸運加倍、磁鐵、愛心與星星收集', () => {
  const h = fixture(), g = h.g;
  g('Game.lvl.props=[];Game.player.x=200;Game.player.y=396');
  g('Game.items=[makeItem("banana",223,428),makeItem("star",223,428)]');
  g('Game.updItems(1/60)');
  assert.equal(g('Game.run.bananas'), 1); assert.equal(g('Game.run.stars'), 1);
  g('Game.run.upg=["lucky"];Game.items=[makeItem("banana",223,428)];Game.updItems(1/60)');
  assert.equal(g('Game.run.bananas'), 3);
  g('Game.run.upg=["magnet"];Game.items=[makeItem("banana",330,428)];bx=Game.items[0].x;Game.updItems(1/60)');
  assert.ok(g('Game.items[0].x') < g('bx'));
  g('Game.run.hearts=2;Game.items=[makeItem("heart",223,428)];Game.updItems(1/60)');
  assert.equal(g('Game.run.hearts'), 3);
  g('Game.run.hearts=Game.run.maxHearts;b0=Game.run.bananas;Game.items=[makeItem("heart",223,428)];Game.updItems(1/60)');
  assert.equal(g('Game.run.bananas'), g('b0') + 5);
});

test('抱星王座成功歸位且只領一次獎勵', () => {
  const h = fixture(), g = h.g;
  g('pd={kind:"pedestal",x:800,y:460,done:false};Game.lvl.props=[pd];Game.items=[makeItem("bigstar",223,400)];Game.player.x=200;Game.player.y=396');
  g('Game.updItems(1/60)'); assert.equal(g('Game.run.carryStar'), true);
  g('pd.x=223;Game.run.hearts=2;Game.player.x=200;Game.player.y=360;Game.updItems(1/60)');
  assert.equal(g('pd.done'), true); assert.equal(g('Game.run.carryStar'), false);
  assert.equal(g('Game.run.hearts'), 3);
  const bananas = g('Game.run.bananas'); g('Game.updItems(1/60)');
  assert.equal(g('Game.run.bananas'), bananas);
});

test('檢查點補血、重生落地與終點過關', () => {
  const h = fixture(), g = h.g;
  g('cp={x:400,y:460,on:false};Game.lvl.checkpoints=[cp];Game.lvl.goal={x:900,y:460};Game.run.hearts=2;Game.player.x=410;Game.player.y=396');
  g('Game.updGoal()');
  assert.equal(g('cp.on'), true); assert.equal(g('Game.run.hearts'), 3);
  assert.equal(g('Game.respawn.y'), 460);
  g('Game.player.y=900;hearts=Game.run.hearts;Game.updPlay(1/60)');
  assert.equal(g('Game.run.hearts'), g('hearts') - 1);
  assert.equal(g('Game.player.y+Game.player.h'), 460);
  g('Game.player.x=900;Game.player.y=396;Game.updGoal()');
  assert.equal(g('Game.state'), 'clear');
});

test('愛心歸零經 dying 到 over，可重新開始', () => {
  const h = fixture();
  h.Game.run.hearts = 1; h.Game.startDying();
  assert.equal(h.Game.state, 'dying');
  advance(h, 1.4, () => h.Game.state === 'over');
  assert.equal(h.Game.state, 'over');
  advance(h, 0.7); h.Input.jp = true; advance(h, 0.02);
  advance(h, 1, () => h.Game.state === 'play');
  assert.equal(h.Game.state, 'play');
});

test('魔王勝利更新最佳紀錄並到 win', () => {
  const h = fixture(3), g = h.g;
  g('bananas0=Game.run.bananas;Game.onBossDead()');
  assert.equal(g('Game.state'), 'clear');
  advance(h, 3.2, () => h.Game.state === 'win');
  assert.equal(h.Game.state, 'win');
  assert.equal(h.g('Save.data.wins'), 1);
});

test('強化選擇左右鍵、數字鍵與按鈕邊界', () => {
  const h = fixture();
  h.Game.openUpgrade(); h.Game.upgSel = 1;
  h.Input.leftEdge = true; h.Game.updUpgrade(1/60); assert.equal(h.Game.upgSel, 0);
  h.Input.endFrame(); h.Input.rightEdge = true; h.Game.updUpgrade(1/60); assert.equal(h.Game.upgSel, 1);
  assert.equal(h.Game.btnHit({x:10,y:10},0,0,20,20), true);
  assert.equal(h.Game.btnHit({x:20,y:20},0,0,20,20), false);
  h.Input.endFrame(); h.Input.digitEdge = 2; h.Game.updUpgrade(1/60);
  assert.equal(h.Game.state, 'clear');
});

test('汽球：戳破 +3 香蕉，幸運香蕉時 +6', () => {
  const h = fixture(), g = h.g;
  g('Game.lvl.props=[];Game.player.x=200;Game.player.y=396');
  g('Game.items=[makeItem("balloon",223,428)]');
  const b0 = g('Game.run.bananas');
  g('Game.updItems(1/60)');
  assert.equal(g('Game.run.bananas'), b0 + 3);
  g('Game.run.upg=["lucky"];Game.items=[makeItem("balloon",223,428)]');
  g('Game.updItems(1/60)');
  assert.equal(g('Game.run.bananas'), b0 + 9);
});

test('香蕉磁鐵：星星也會被吸向玩家，汽球不會被吸走', () => {
  const h = fixture(), g = h.g;
  g('Game.run.upg=["magnet"];sx=Game.player.x+200;sy=Game.player.y+20;Game.items=[makeItem("star",sx,sy),makeItem("balloon",sx+60,sy)]');
  g('Game.updItems(1/60)');
  assert.ok(g('Game.items[0].x') < g('sx'), '星星應被磁鐵吸向玩家');
  assert.equal(g('Game.items[1].x'), g('sx') + 60, '汽球不應被磁鐵拉走');
});

test('新內容生成：沙灘有螃蟹、浮空段有汽球、塔段有高柱平台', () => {
  const h = createGame(), g = h.g;
  let crabs = 0, balloons = 0, towers = 0;
  for (let seed = 1; seed <= 12; seed++) {
    g(`lv=generateLevel(3,${seed * 7919})`);
    crabs += g('lv.enemies.filter(e=>e.type==="crab").length');
    for (let stage = 0; stage < 4; stage++) {
      g(`lv=generateLevel(${stage},${seed * 104729})`);
      balloons += g('lv.items.filter(i=>i.type==="balloon").length');
      towers += g('lv.plats.filter(p=>!p.ground&&p.h>=90).length');
    }
  }
  assert.ok(crabs > 0, '沙灘關應生成螃蟹');
  assert.ok(balloons > 0, '浮空段應生成汽球');
  assert.ok(towers > 0, '應生成高塔柱形平台');
});

test('道具淨化：沒有道具卡在實體裡、香蕉不互相重疊', () => {
  const h = createGame(), g = h.g;
  for (let stage = 0; stage < 4; stage++) for (let seed = 1; seed <= 20; seed++) {
    g(`lv=generateLevel(${stage},${seed * 7777 + stage})`);
    const bad = g('lv.items.filter(it=>lv.plats.some(p=>!p.oneWay&&it.x>=p.x&&it.x<=p.x+p.w&&it.y>=p.y&&it.y<=p.y+p.h)||lv.qblocks.some(q=>it.x>=q.x&&it.x<=q.x+q.w&&it.y>=q.y&&it.y<=q.y+q.h)).length');
    assert.equal(bad, 0, `stage ${stage} seed ${seed} 有道具卡在實體平台裡`);
    const close = g('(()=>{const bs=lv.items.filter(i=>i.type==="banana");let n=0;for(let a=0;a<bs.length;a++)for(let b=a+1;b<bs.length;b++){const dx=bs[a].x-bs[b].x,dy=bs[a].y-bs[b].y;if(dx*dx+dy*dy<30*30)n++}return n})()');
    assert.equal(close, 0, `stage ${stage} seed ${seed} 有香蕉重疊`);
  }
});

test('綠色水管是可站立實體：每根水管都有對應平台並能踩上去', () => {
  const h = createGame(), g = h.g;
  h.reset(0);
  let found = 0;
  for (let seed = 1; seed <= 10; seed++) {
    g(`lv=generateLevel(0,${seed * 31337})`);
    const pipes = g('lv.decos.filter(d=>d.kind==="pipe")');
    for (const d of pipes) {
      found++;
      const pp = g(`lv.plats.find(p=>p.pipe&&${d.x}>=p.x&&${d.x}<=p.x+p.w&&Math.abs(p.y+p.h-${d.y})<2)`);
      assert.ok(pp, `水管 ${Math.round(d.x)} 應有對應的可站平台`);
    }
  }
  assert.ok(found > 0, '應生成水管');
  g('lv=generateLevel(0,31337);pp=lv.plats.find(p=>p.pipe);sp=lv.plats.filter(p=>!p.oneWay);p2=makePlayer(0,0,Game.run);p2.x=pp.x+pp.w/2-p2.w/2;p2.y=pp.y-90;p2.vy=0;rr={ground:false};for(let i=0;i<60&&!rr.ground;i++){p2.vy=Math.min(p2.vy+2300/60,920);rr=moveAndCollide(p2,1/60,sp)}');
  assert.equal(g('rr.ground'), true);
  assert.ok(Math.abs(g('p2.y+p2.h') - g('pp.y')) < 2, '玩家應站上水管頂部');
});

test('通關評級：無傷快速撿星為 S，受傷慢通關只剩 C', () => {
  const h = fixture(0), g = h.g;
  g('Game.run._stageBan0=Game.run.bananas;Game.run._stageStar0=Game.run.stars;Game.run._stageElapsed=0;Game.run._stageHurt=false');
  g('Game.run.bananas+=20;Game.run.stars+=1;Game.run._stageElapsed=100');
  let gr = JSON.parse(g('JSON.stringify(Game.computeGrade())'));
  assert.equal(gr.grade, 'S'); assert.equal(gr.noHurt, true); assert.equal(gr.bananas, 20);
  g('Game.run._stageHurt=true;Game.run._stageElapsed=500');
  gr = JSON.parse(g('JSON.stringify(Game.computeGrade())'));
  assert.equal(gr.grade, 'B'); assert.equal(gr.noHurt, false); /* 雖慢但有撿星 */
  g('Game.run._stageStar0=Game.run.stars');
  gr = JSON.parse(g('JSON.stringify(Game.computeGrade())'));
  assert.equal(gr.grade, 'C'); /* 又慢又受傷又沒星星 */
  assert.equal(g('Game.fmtTime(125)'), '2:05');
  assert.equal(g('Game.fmtTime(0)'), '0:00');
});

test('選關：進入新關卡解鎖存檔，startAt 可直接跳關', () => {
  const h = fixture(0), g = h.g;
  assert.ok(g('Save.data.unlocked') >= 0);
  g('Game.beginStage(3)');
  assert.ok(g('Save.data.unlocked') >= 3, '到達第 4 關應解鎖');
  g('Game.startAt(2)');
  assert.equal(g('Game.run.stage'), 2);
  assert.equal(g('Game.state'), 'play');
});

test('每關最佳評級存檔：只增不減，壞資料載入時被清除', () => {
  const h = fixture(0), g = h.g;
  g('Game.run._stageBan0=Game.run.bananas;Game.run._stageStar0=Game.run.stars;Game.run._stageElapsed=60;Game.run._stageHurt=false;Game.run.bananas+=10;Game.run.stars+=1;');
  g('Game.stageClear()');
  assert.equal(g('Save.data.bestGrades[0]'), 'S');
  g('Game.run._stageStar0=Game.run.stars;Game.run._stageHurt=true;Game.run._stageElapsed=660;Game.stageClear()');
  assert.equal(g('Game.clearGrade.grade'), 'C');
  assert.equal(g('Save.data.bestGrades[0]'), 'S', '較差評級不應覆寫最佳');
  g('localStorage.setItem(Save.key, JSON.stringify({bestGrades:{"0":"A","x":"S","2":"Z"},bestTime:95,unlocked:2}))');
  g('Save.load()');
  assert.equal(g('Save.data.bestGrades[0]'), 'A');
  assert.equal(g('Save.data.bestGrades[2]'), undefined);
  assert.equal(g('Save.data.bestTime'), 95);
});
