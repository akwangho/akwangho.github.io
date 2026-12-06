#!/usr/bin/env python3
# 切割 Adorable Plush Monkey Character Sheet.png → 逐幀透明 PNG（v2：徹底去白邊/影子/雜點）
# 產出：
#   game2/assets/monkey-f/fXX.png      去背逐幀（白邊已清除、邊緣去污、羽化）
#   game2/assets/monkey-f/frames.json  幀後設資料（錨點/尺寸，供人工檢查）
#   game2/js/monkey_frames.js          給遊戲用的幀表（避免 file:// fetch 問題，直接內嵌）
#   game2/tools/preview_dark.png / preview_light.png / preview_checker.png  驗證去背品質
import json
import os
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'game2/assets/source-sheet.png')
OUTDIR = os.path.join(ROOT, 'game2/assets/monkey-f')
GENJS = os.path.join(ROOT, 'game2/js/monkey_frames.js')

im = Image.open(SRC).convert('RGB')
a = np.asarray(im).astype(np.int16)
h, w, _ = a.shape
mn = a.min(axis=2)
mx = a.max(axis=2)
chroma = mx - mn

# ---- 背景判定 ----
hard_white = (mn >= 236) & (chroma <= 16)          # 純白（含腿部之間的封閉白區）
soft_bg = (mn >= 218) & (chroma <= 26)             # 近白＋極淡影子
bg_cand = hard_white | soft_bg

# 外側洪泛：從邊界把候選背景連起來
vis = np.zeros((h, w), bool)
dq = deque()
for x in range(w):
    for y in (0, h - 1):
        if bg_cand[y, x] and not vis[y, x]:
            vis[y, x] = True
            dq.append((y, x))
for y in range(h):
    for x in (0, w - 1):
        if bg_cand[y, x] and not vis[y, x]:
            vis[y, x] = True
            dq.append((y, x))
while dq:
    y, x = dq.popleft()
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ny, nx = y + dy, x + dx
        if 0 <= ny < h and 0 <= nx < w and bg_cand[ny, nx] and not vis[ny, nx]:
            vis[ny, nx] = True
            dq.append((ny, nx))

# 暈影擴張：貼著背景的更淡灰影（影子橢圓的主體）
def grow_pass(n, mn_min=210, chroma_max=26):
    global vis
    for _ in range(n):
        nb = np.zeros((h, w), bool)
        nb[1:, :] |= vis[:-1, :]
        nb[:-1, :] |= vis[1:, :]
        nb[:, 1:] |= vis[:, :-1]
        nb[:, :-1] |= vis[:, 1:]
        vis |= (~vis) & nb & (mn >= mn_min) & (chroma <= chroma_max)

grow_pass(3)

def flood():
    global vis
    dq = deque()
    for x in range(w):
        for y in (0, h - 1):
            if bg_cand[y, x] and not vis[y, x]:
                vis[y, x] = True
                dq.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if bg_cand[y, x] and not vis[y, x]:
                vis[y, x] = True
                dq.append((y, x))
    while dq:
        y, x = dq.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and bg_cand[ny, nx] and not vis[ny, nx]:
                vis[ny, nx] = True
                dq.append((ny, nx))

# 影子移除後，原本被封閉的白區（兩腿之間、腋下）已與外界相通 → 再洪泛一次
flood()
grow_pass(2)

# 封閉純白清掃改到逐幀階段做（需知道「遮罩底部」才能區分腿間白與格子褲白格）
fg = ~vis

# ---- 連通元件（8 鄰接）----
lab = np.zeros((h, w), np.int32)
nl = 0
boxes = []
for y in range(h):
    xs = np.nonzero(fg[y] & (lab[y] == 0))[0]
    for x in xs:
        if lab[y, x]:
            continue
        nl += 1
        dq = deque([(y, x)])
        lab[y, x] = nl
        x0 = x1 = x
        y0 = y1 = y
        cnt = 0
        while dq:
            cy, cx = dq.popleft()
            cnt += 1
            if cx < x0:
                x0 = cx
            if cx > x1:
                x1 = cx
            if cy < y0:
                y0 = cy
            if cy > y1:
                y1 = cy
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and fg[ny, nx] and not lab[ny, nx]:
                        lab[ny, nx] = nl
                        dq.append((ny, nx))
        boxes.append([x0, y0, x1, y1, cnt, nl])

# 只保留夠大的元件（猴體與手持道具）；灰塵/問號/Zz 等碎屑直接丟棄
keep = [b for b in boxes if b[4] >= 2600]
keep.sort(key=lambda b: (round(b[1] / 150), b[0]))
print('components total:', len(boxes), 'kept:', len(keep))
for i, (x0, y0, x1, y1, cnt, lb) in enumerate(keep):
    print(f'  f{i:02d}: x={x0}-{x1} y={y0}-{y1} w={x1-x0+1} h={y1-y0+1} px={cnt}')

# ---- 去背輸出 ----
os.makedirs(OUTDIR, exist_ok=True)
frames = []
for i, (x0, y0, x1, y1, cnt, lb) in enumerate(keep):
    pad = 6
    X0, Y0 = max(0, x0 - pad), max(0, y0 - pad)
    X1, Y1 = min(w, x1 + 1 + pad), min(h, y1 + 1 + pad)
    sub = (lab[Y0:Y1, X0:X1] == lb)
    m = Image.fromarray((sub * 255).astype(np.uint8), 'L')
    m = m.filter(ImageFilter.MinFilter(5))          # 侵蝕 2px：殺掉輪廓外圈的白暈
    m = m.filter(ImageFilter.GaussianBlur(1.0))     # 羽化 1px
    al = np.asarray(m).astype(np.float32) / 255.0
    # 白背景去污：假設邊緣像素原為「前景色與白混合」，反推前景色
    rgb = a[Y0:Y1, X0:X1].astype(np.float32)
    am = al[..., None]
    de = (rgb - (1.0 - am) * 255.0) / np.maximum(am, 0.30)
    out_rgb = np.where(am > 0.99, rgb, np.clip(de, 0, 255))
    rgba = np.dstack([out_rgb.astype(np.uint8), (al * 255).astype(np.uint8)])
    img = Image.fromarray(rgba, 'RGBA')
    arr = np.asarray(img).copy()

    # 逐幀背景洪泛：從所有透明像素向內吃掉白／淺灰背景與影子。
    # 這能處理「腿間白隙仍開口向外界、但被誤判為前景」的情況；角色的深色
    # 輪廓會擋住洪泛，奶油色臉與肚子的彩度高於門檻，格紋白格則被封在輪廓內。
    local_mn = mn[Y0:Y1, X0:X1]
    local_chroma = chroma[Y0:Y1, X0:X1]
    bg_candidate = (local_mn >= 185) & (local_chroma <= 30)
    reached = arr[..., 3] == 0
    q = deque(zip(*np.nonzero(reached)))
    hh2, ww2 = reached.shape
    while q:
        cy, cx = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < hh2 and 0 <= nx < ww2 and not reached[ny, nx] and bg_candidate[ny, nx]:
                reached[ny, nx] = True
                q.append((ny, nx))
    removed = reached & (arr[..., 3] > 0)
    # 安全閥：若未來更換來源圖導致顏色條件侵蝕主體，立刻失敗而非輸出破圖。
    if removed.sum() > max(500, (arr[..., 3] > 0).sum() * 0.12):
        raise RuntimeError(f'background flood removed too much foreground in frame {i}: {removed.sum()} px')
    arr[reached, 3] = 0

    # 兩個來源圖特例：背對 3/4 姿態的腳間封閉白隙，以及跑步姿態左下灰塵。
    # 只處理限定 ROI 內的亮色低彩度像素，不會吃掉灰色猴體或格紋。
    yy, xx = np.mgrid[0:arr.shape[0], 0:arr.shape[1]]
    local_rgb = arr[..., :3].astype(np.int16)
    local_min = local_rgb.min(axis=2)
    local_chroma = local_rgb.max(axis=2) - local_min
    if i == 4:
        gap_roi = (xx >= 83) & (xx <= 99) & (yy >= 220) & (yy <= 285)
        white_gap = gap_roi & (local_min >= 145) & (local_chroma <= 60)
        arr[white_gap, 3] = 0
    elif i == 13:
        dust_roi = ((xx <= 80) & (yy >= 178)) | ((xx <= 96) & (yy >= 192))
        arr[dust_roi, 3] = 0
        # 後腳左緣仍有一小條不透明的米色塵雲；只清除亮灰／米色，
        # 保留同一 ROI 內較深的腿部輪廓，避免跑出長方形白塊。
        dust_edge = (xx >= 81) & (xx <= 96) & (yy >= 178) & (yy < 192)
        pale_dust = dust_edge & (local_min >= 185) & (local_chroma <= 70)
        arr[pale_dust, 3] = 0

    # 註：climb 幀（f22）保留 embedded 金幣——原圖金幣與頭部重疊，移除會留下破洞；
    # 遊戲中藤蔓對位後，金幣看起來就像掛在藤蔓上的獎勵。

    # 清掉羽化後殘留的小雜點（面積 < 70px 的 alpha 島）
    alpha = arr[..., 3] > 0
    seen = np.zeros(alpha.shape, bool)
    hh, ww = alpha.shape
    for yy in range(hh):
        for xx in range(ww):
            if alpha[yy, xx] and not seen[yy, xx]:
                comp = [(yy, xx)]
                seen[yy, xx] = True
                k = 0
                while k < len(comp):
                    cy, cx = comp[k]
                    k += 1
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < hh and 0 <= nx < ww and alpha[ny, nx] and not seen[ny, nx]:
                                seen[ny, nx] = True
                                comp.append((ny, nx))
                if len(comp) < 70:
                    for cy, cx in comp:
                        arr[cy, cx, 3] = 0
    # 最後一道白邊保險：只處理「半透明、近白、低彩度」的輪廓像素。
    # 從最近的不透明鄰居回填顏色，保留 alpha 羽化；不透明本體不受影響。
    alpha8 = arr[..., 3]
    rgb16 = arr[..., :3].astype(np.int16)
    neutral_white = (rgb16.min(axis=2) > 225) & ((rgb16.max(axis=2) - rgb16.min(axis=2)) < 28)
    fringe = (alpha8 > 0) & (alpha8 < 250) & neutral_white
    hh, ww = alpha8.shape
    for fy, fx in zip(*np.nonzero(fringe)):
        for radius in range(1, 5):
            y0, y1 = max(0, fy - radius), min(hh, fy + radius + 1)
            x0, x1 = max(0, fx - radius), min(ww, fx + radius + 1)
            ys2, xs2 = np.nonzero(alpha8[y0:y1, x0:x1] >= 250)
            if len(ys2):
                distances = (ys2 + y0 - fy) ** 2 + (xs2 + x0 - fx) ** 2
                k = int(np.argmin(distances))
                arr[fy, fx, :3] = arr[ys2[k] + y0, xs2[k] + x0, :3]
                break

    # 透明像素也清成透明黑：避免非預乘 alpha 的縮圖器把隱藏白底
    # 混回邊緣；瀏覽器中的可見結果不變，但外部預覽／再加工更安全。
    arr[arr[..., 3] == 0, :3] = 0
    img = Image.fromarray(arr, 'RGBA')

    # 錨點：腳底中心（遮罩最底部 10 列的 x 中心、遮罩最底 y）
    ys, xs = np.nonzero(arr[..., 3] > 24)
    ay = int(ys.max())
    ax = int(round(xs[ys >= ay - 10].mean()))
    # f22（爬藤）：偵測綠色藤蔓的 x 範圍，供遊戲對位
    vine = None
    r, g, b = arr[..., 0].astype(np.int16), arr[..., 1].astype(np.int16), arr[..., 2].astype(np.int16)
    gmask = (g > r + 24) & (g > b + 24) & (arr[..., 3] > 60)
    if gmask.sum() > 400:
        gxs = np.nonzero(gmask.any(axis=0))[0]
        vine = [int(gxs.min()), int(gxs.max())]
    name = f'f{i:02d}.png'
    img.save(os.path.join(OUTDIR, name))
    frames.append({'name': name, 'w': img.width, 'h': img.height, 'ax': ax, 'ay': ay, 'vine': vine})

with open(os.path.join(OUTDIR, 'frames.json'), 'w') as f:
    json.dump(frames, f, indent=1)

# 產生 monkey_frames.js（內嵌幀表，避免 file:// fetch 限制）
sem = {
    0: 'idle1', 1: 'idle2', 2: 'side', 3: 'back1', 4: 'back2', 5: 'back3',
    6: 'headSmile', 7: 'headNeutral', 8: 'headCheer', 9: 'headSleep', 10: 'headShock',
    11: 'headThink', 12: 'headWink', 13: 'run', 14: 'wave', 15: 'jump',
    16: 'sit', 17: 'crouch', 18: 'lie', 19: 'sleep', 20: 'carry', 21: 'carryWalk',
    22: 'climb', 23: 'hang', 24: 'cheer', 25: 'propStar', 26: 'propCoin',
    27: 'shock', 28: 'mushBlock', 29: 'pipe',
}
lines = ["'use strict';",
         '/* 自動產生：tools/slice_monkey_sheet.py → 勿手改（錨點=腳底中心 ax/ay，單位=原圖 px） */',
         'const MONKEY_FRAME_META = [']
for i, fr in enumerate(frames):
    key = sem.get(i, '')
    v = f", vine:{fr['vine']}" if fr['vine'] else ''
    lines.append(f"  {{ key:'{key}', file:'assets/monkey-f/{fr['name']}', w:{fr['w']}, h:{fr['h']}, ax:{fr['ax']}, ay:{fr['ay']}{v} }},")
lines.append('];')
with open(GENJS, 'w') as f:
    f.write('\n'.join(lines) + '\n')
print('metadata ->', GENJS)

# ---- 驗證預覽：深色 / 淺色 / 棋盤底（白邊會立刻現形）----
from PIL import ImageDraw

def preview(bg, title):
    cols = 6
    rows = (len(frames) + cols - 1) // cols
    CW, CH = 300, 340
    pv = Image.new('RGB', (cols * CW, rows * CH))
    dr = ImageDraw.Draw(pv)
    if bg == 'checker':  # 深淺棋盤：半透明白邊無所遁形
        cs = 20
        for yy in range(0, pv.height, cs):
            for xx in range(0, pv.width, cs):
                c = (210, 210, 215) if (xx // cs + yy // cs) % 2 else (150, 150, 158)
                dr.rectangle([xx, yy, xx + cs - 1, yy + cs - 1], fill=c)
    else:
        dr.rectangle([0, 0, pv.width, pv.height], fill=bg)
    for i, fr in enumerate(frames):
        img = Image.open(os.path.join(OUTDIR, fr['name']))
        cx, cy = (i % cols) * CW, (i // cols) * CH
        sc = min((CW - 24) / img.width, (CH - 46) / img.height, 1.0)
        fr2 = img.resize((max(1, int(img.width * sc)), max(1, int(img.height * sc))), Image.LANCZOS)
        pv.paste(fr2, (cx + (CW - fr2.width) // 2, cy + (CH - 20 - fr2.height) // 2), fr2)
        dr.text((cx + 8, cy + CH - 26), fr['name'], fill=(255, 220, 120) if bg != 'checker' else (30, 30, 40))
    p = os.path.join(ROOT, 'game2/tools', title)
    pv.save(p)
    print('preview ->', p)

preview((24, 28, 52), 'preview_dark.png')
preview((245, 242, 232), 'preview_light.png')
preview('checker', 'preview_checker.png')
