'use strict';
/* 導航輔助：高台相機構圖、坑洞偵測與可站立表面查詢（純函式便於測試） */
const NAV = Object.freeze({
  groundY: 460,
  edgeLookahead: 190,
  minGap: 24,
  cameraMinY: -220,
  cameraMaxY: 120,
  highAnchorY: 250,
  groundScreenY: 458,
  maxLookAhead: 68
});

function standingPlatform(p, plats) {
  const bottom = p.y + p.h;
  if (p.standPlat && Math.abs(p.standPlat.y - bottom) <= 8) return p.standPlat;
  let best = null, distance = 9;
  for (const q of plats || []) {
    if (p.x + p.w <= q.x + 2 || p.x >= q.x + q.w - 2) continue;
    const d = Math.abs(q.y - bottom);
    if (d < distance) { best = q; distance = d; }
  }
  return best;
}

/* 回傳平台前緣資訊；danger=false 代表下方另有安全地面，不是無底洞。 */
function getEdgeAlert(p, plats, direction) {
  if (!p || !p.ground) return null;
  const support = standingPlatform(p, plats);
  if (!support) return null;
  const dir = direction || Math.sign(p.vx) || p.face || 1;
  const edgeX = dir > 0 ? support.x + support.w : support.x;
  const frontX = dir > 0 ? p.x + p.w : p.x;
  const distance = dir > 0 ? edgeX - frontX : frontX - edgeX;
  if (distance < -3 || distance > NAV.edgeLookahead) return null;

  const probeX = edgeX + dir * Math.min(NAV.minGap, 30);
  /* 幾乎等高的相鄰平台可直接走過去，不應誤報。 */
  for (const q of plats) {
    if (q === support || Math.abs(q.y - support.y) > 12) continue;
    if (probeX >= q.x && probeX <= q.x + q.w) return null;
  }

  let landing = null, gap = Infinity;
  for (const q of plats) {
    if (q === support || q.y < support.y - 145 || q.y > support.y + 380) continue;
    const g = dir > 0 ? q.x - edgeX : edgeX - (q.x + q.w);
    if (g >= NAV.minGap && g < gap) { gap = g; landing = q; }
  }
  const scanEnd = Number.isFinite(gap) ? edgeX + dir * gap : edgeX + dir * 260;
  const lo = Math.min(edgeX, scanEnd), hi = Math.max(edgeX, scanEnd);
  let safeLanding = null;
  for (const q of plats) {
    if (q === support || q.y <= support.y + 24 || q.y > 700) continue;
    if (q.x + q.w > lo + 5 && q.x < hi - 5) {
      if (!safeLanding || q.y < safeLanding.y) safeLanding = q;
    }
  }
  return {
    support, dir, x: edgeX, y: support.y, distance: Math.max(0, distance),
    gap: Number.isFinite(gap) ? gap : null, landing, safeLanding,
    danger: !safeLanding
  };
}

/*
 * 水平構圖只看實際速度前瞻，不看 face／方向鍵邊緣，避免原地轉向時鏡頭跳動。
 * 垂直以「最後站立表面」為錨：一般跳躍不重新取景；高台保留下方地面帶。
 * floorY / lookAhead 由 Game.updCam 以時間常數平滑後傳入，函式本身保持純粹。
 */
function getCameraTarget(p, lvl, lookDown, floorY, lookAhead) {
  const groundY = lvl.groundY || NAV.groundY;
  const bottom = p.y + p.h;
  const support = standingPlatform(p, lvl.plats);
  const anchorFloor = p.ground && support ? support.y
    : Number.isFinite(floorY) ? floorY : bottom;
  const elevation = Math.max(0, groundY - anchorFloor);
  const elevated = elevation > 70;
  let y = anchorFloor - (elevated ? NAV.highAnchorY : 460);

  /* 高台不能只看到腳下：地面至少露出畫面底部 82px。 */
  if (elevated) y = Math.max(y, groundY - NAV.groundScreenY);
  /* 真的長距離下落時仍跟住角色；例行跳躍不觸發。 */
  if (!p.ground && bottom - anchorFloor > 180) y = Math.max(y, bottom - (H - 80));
  const look = clamp(typeof lookDown === 'number' ? lookDown : (lookDown ? 1 : 0), 0, 1);
  y += (elevated ? 86 : 64) * look;

  const ahead = clamp(Number.isFinite(lookAhead) ? lookAhead : p.vx * 0.22,
    -NAV.maxLookAhead, NAV.maxLookAhead);
  return {
    x: clamp(p.x + p.w / 2 + ahead - W * 0.46, 0, Math.max(0, lvl.len - W)),
    y: clamp(y, NAV.cameraMinY, NAV.cameraMaxY),
    edge: getEdgeAlert(p, lvl.plats, null),
    elevated,
    floorY: anchorFloor
  };
}

/* 任務物件與重生點必須錨在真正平台，不可落在缺口半空。 */
function nearestSurfaceX(plats, desiredX, margin = 42, maxY = 600) {
  let best = null, score = Infinity;
  for (const q of plats || []) {
    if (q.y > maxY || q.w < margin * 2 + 8) continue;
    const x = clamp(desiredX, q.x + margin, q.x + q.w - margin);
    const d = Math.abs(x - desiredX) + Math.abs(q.y - NAV.groundY) * 0.04;
    if (d < score) { score = d; best = { x, y: q.y, platform: q }; }
  }
  return best;
}
