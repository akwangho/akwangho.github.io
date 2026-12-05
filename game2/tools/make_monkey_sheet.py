#!/usr/bin/env python3
# 產生高解析猴子 sprite sheet（重新繪製，參考 game/assets/monkey-sheet.png 的形象）
# 輸出: game2/assets/monkey-hd-sheet.png (1920x1920, 每格 480px) 與 tools/preview_sheet.png
import math
from PIL import Image, ImageDraw

SS = 2          # 超取樣倍率（抗鋸齒）
TILE = 480      # 每格輸出尺寸
COLS, ROWS = 4, 4
UNIT = TILE / 150.0 * SS   # 標準身高 120 單位 → 縮放（留邊）

OUT = (58, 63, 74, 255); BODY = (154, 160, 168, 255); BODY_D = (125, 131, 141, 255)
CREAM = (248, 238, 217, 255); CREAM_S = (238, 219, 186, 255)
NAVY = (44, 74, 138, 255); NAVY_L = (143, 169, 217, 255)
STAR = (255, 210, 63, 255); STAR_O = (200, 135, 26, 255)
EYE = (43, 35, 64, 255); BLUSH = (242, 169, 169, 160)
TONGUE = (255, 138, 154, 255); MOUTH = (91, 70, 54, 255); DARKRED = (122, 74, 58, 255)

W, H = TILE * COLS * SS, TILE * ROWS * SS
sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0))

# ---- 圖樣 tiles（格紋）----
def make_gingham():
    # 預混色（模擬 canvas 的 alpha 混合）：白 0.6 與 0.28 疊在紅底上
    base = (232, 93, 93)
    mix = lambda a: tuple(int(c + (255 - c) * a) for c in base) + (255,)
    cell = int(round(8 * UNIT))
    t = Image.new('RGBA', (cell * 4, cell * 4), base + (255,))
    d = ImageDraw.Draw(t)
    d.rectangle([0, 0, cell * 2 - 1, cell * 2 - 1], fill=mix(0.6))
    d.rectangle([cell * 2, cell * 2, cell * 4 - 1, cell * 4 - 1], fill=mix(0.6))
    d.rectangle([cell * 2, 0, cell * 4 - 1, cell * 2 - 1], fill=mix(0.28))
    d.rectangle([0, cell * 2, cell * 2 - 1, cell * 4 - 1], fill=mix(0.28))
    return t

def make_plaid():
    # 預混色：白 0.55 疊在藏青上
    w = tuple(int(c + (255 - c) * 0.55) for c in (44, 74, 138)) + (255,)
    cell = int(round(14 * UNIT))
    t = Image.new('RGBA', (cell, cell), NAVY)
    d = ImageDraw.Draw(t)
    lw = max(2, int(2.4 * UNIT))
    d.line([(int(3.2 / 14 * cell), 0), (int(3.2 / 14 * cell), cell)], fill=NAVY_L, width=lw)
    d.line([(0, int(3.2 / 14 * cell)), (cell, int(3.2 / 14 * cell))], fill=NAVY_L, width=lw)
    lw2 = max(1, int(1.1 * UNIT))
    d.line([(int(9.5 / 14 * cell), 0), (int(9.5 / 14 * cell), cell)], fill=w, width=lw2)
    d.line([(0, int(9.5 / 14 * cell)), (cell, int(9.5 / 14 * cell))], fill=w, width=lw2)
    return t

GINGHAM, PLAID = make_gingham(), make_plaid()

def pat_fill(base, mask, tile):
    tiled = Image.new('RGBA', base.size, (0, 0, 0, 0))
    tw, th = tile.size
    for y in range(0, base.size[1], th):
        for x in range(0, base.size[0], tw):
            tiled.paste(tile, (x, y))
    base.paste(tiled, (0, 0), mask)

def circle_mask(size, cx, cy, r):
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).ellipse([cx - r, cy - r, cx + r, cy + r], fill=255)
    return m

# ---- 幾何輔助 ----
def E(d, cx, cy, rx, ry, fill=None, outline=None, ow=0):
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=fill, outline=outline, width=ow)

def cap(d, x1, y1, x2, y2, r, fill):
    d.line([x1, y1, x2, y2], fill=OUT, width=int((r * 2 + 4.2) * UNIT))
    d.line([x1, y1, x2, y2], fill=fill, width=int(r * 2 * UNIT))
    for (px, py) in [(x1, y1), (x2, y2)]:
        E(d, px, py, (r + 2.1) * UNIT, (r + 2.1) * UNIT, fill=OUT)
        E(d, px, py, r * UNIT, r * UNIT, fill=fill)

def star(d, cx, cy, R, rot):
    pts = []
    for i in range(10):
        r = R if i % 2 == 0 else R * 0.45
        a = -math.pi / 2 + math.pi * i / 5 + rot
        pts.append((cx + math.cos(a) * R * UNIT / SS, cy + math.sin(a) * R * UNIT / SS))
    d.polygon(pts, fill=STAR, outline=STAR_O, width=max(2, int(2.2 * UNIT / SS)))

def rot_pt(ux, uy, th):
    return (ux * math.cos(th) - uy * math.sin(th), ux * math.sin(th) + uy * math.cos(th))

# ---- 姿態參數（與 js/monkey.js 一致）----
def pose_params(pose, t, ph):
    w_ = math.sin(math.pi * 2 * ph); w2_ = math.sin(math.pi * 2 * ph + math.pi)
    P = dict(bob=0, lean=0, legF=0, legB=0, armF=0.35, armB=-0.3, earL=0,
             eyes='open', mouth='smile', lie=0, starTilt=0)
    if pose == 'idle':
        P['bob'] = math.sin(t * 2.3) * 1.6; P['armF'] = 0.4 + math.sin(t * 2.3) * 0.04
    elif pose == 'walk':
        P['legF'] = w_ * 0.5; P['legB'] = w2_ * 0.5
        P['bob'] = -abs(math.cos(math.pi * 2 * ph)) * 2; P['lean'] = 0.05
        P['armF'] = 0.25 - w_ * 0.45; P['armB'] = -0.25 + w_ * 0.45
    elif pose == 'run':
        P['legF'] = w_ * 0.85; P['legB'] = w2_ * 0.85
        P['bob'] = -abs(math.cos(math.pi * 2 * ph)) * 4.5; P['lean'] = 0.17
        P['armF'] = 0.3 - w_ * 0.75; P['armB'] = -0.3 + w_ * 0.75
        P['earL'] = 0.18; P['mouth'] = 'grin'
    elif pose == 'jump':
        P['legF'] = 0.85; P['legB'] = 0.5; P['armF'] = 2.15; P['armB'] = 1.85
        P['earL'] = 0.4; P['mouth'] = 'open'; P['lean'] = -0.06; P['bob'] = -2
    elif pose == 'fall':
        P['legF'] = -0.4; P['legB'] = 0.3; P['armF'] = 2.5; P['armB'] = 2.3
        P['earL'] = 0.6; P['mouth'] = 'o'; P['lean'] = 0.04; P['bob'] = 2
    elif pose == 'hurt':
        P['lean'] = -0.34; P['armF'] = 2.75; P['armB'] = 2.95
        P['legF'] = -0.5; P['legB'] = 0.55; P['earL'] = 0.6
        P['eyes'] = 'x'; P['mouth'] = 'wavy'; P['starTilt'] = 0.9
    elif pose == 'dead':
        P['lie'] = 1; P['lean'] = -0.2
        P['armF'] = 2.9; P['armB'] = 2.6; P['legF'] = 0.55; P['legB'] = -0.45
        P['eyes'] = 'x'; P['mouth'] = 'wavy'; P['starTilt'] = 1.4
    elif pose == 'win':
        P['armF'] = 2.85; P['armB'] = 2.85; P['legF'] = -0.25
        P['bob'] = math.sin(t * 6.2) * 3.5; P['earL'] = 0.45; P['mouth'] = 'grin'
    return P

def draw_monkey(base, ox, oy, dir_, pose, t, ph, blink=False):
    P = pose_params(pose, t, ph)
    S = UNIT
    th = -1.28 if P['lie'] else 0.0

    def T(ux, uy):
        rx, ry = rot_pt(ux, uy, th)
        return (ox + dir_ * rx * S, oy + ry * S)

    bob, lean = P['bob'], P['lean']
    d = ImageDraw.Draw(base)
    hipY, shY, headY = -26 + bob, -58 + bob, -87 + bob
    def foot(hx, a):
        return T(hx + math.sin(a) * 24, hipY + math.cos(a) * 24)
    def hand(sx, a):
        return T(sx + math.sin(a) * 21, shY + math.cos(a) * 21)
    fF, fB = foot(7, P['legF']), foot(-7, P['legB'])
    hF, hB = hand(13, P['armF']), hand(-13, P['armB'])
    # 尾巴
    tail = [T(-16, -42 + bob), T(-34, -38 + bob), T(-45, -50 + bob), T(-41, -64 + bob)]
    d.line(tail, fill=BODY_D, width=int(7 * S), joint='curve')
    tc = T(-42, -70 + bob)
    d.arc([tc[0] - 6.5 * S, tc[1] - 6.5 * S, tc[0] + 6.5 * S, tc[1] + 6.5 * S], 28, 275, fill=BODY_D, width=int(7 * S))
    # 後手、後腳
    cap(d, *T(-13, shY), *hB, 4.6, BODY)
    E(d, hB[0], hB[1], 5.4 * S, 5.4 * S, fill=BODY, outline=OUT, ow=max(2, int(2 * S)))
    cap(d, *T(-7, hipY), *fB, 5, BODY)
    E(d, fB[0], fB[1] + 1.5 * S, 8.4 * S, 5.6 * S, fill=BODY, outline=OUT, ow=max(2, int(2.2 * S)))
    pat_fill(base, circle_mask(base.size, int(fB[0]), int(fB[1] + 3 * S), int(5.8 * S)), GINGHAM)
    # 身體 + 肚肚
    E(d, *T(0, -48 + bob), 21 * S, 27 * S, fill=BODY, outline=OUT, ow=max(2, int(2.6 * S)))
    E(d, *T(3, -42 + bob), 12.5 * S, 15.5 * S, fill=CREAM, outline=CREAM_S, ow=max(1, int(1.6 * S)))
    # 斜背帶
    s1, s2 = T(-11, -55 + bob), T(9, -33 + bob)
    d.line([s1, s2], fill=OUT, width=int(12.5 * S))
    m = Image.new('L', base.size, 0)
    md = ImageDraw.Draw(m)
    md.line([s1, s2], fill=255, width=int(9 * S))
    pat_fill(base, m, PLAID)
    tail_poly = [T(8, -33 + bob), T(21, -27 + bob), T(17, -12 + bob), T(5, -22 + bob)]
    m2 = Image.new('L', base.size, 0)
    ImageDraw.Draw(m2).polygon(tail_poly, fill=255)
    pat_fill(base, m2, PLAID)
    d.polygon(tail_poly, outline=OUT, width=max(2, int(2.2 * S)))
    knot = T(9, -33 + bob)
    pat_fill(base, circle_mask(base.size, int(knot[0]), int(knot[1]), int(4.6 * S)), GINGHAM)
    E(d, knot[0], knot[1], 4.6 * S, 4.6 * S, outline=OUT, ow=max(1, int(1.8 * S)))
    # 前腳
    cap(d, *T(7, hipY), *fF, 5, BODY)
    E(d, fF[0], fF[1] + 1.5 * S, 8.4 * S, 5.6 * S, fill=BODY, outline=OUT, ow=max(2, int(2.2 * S)))
    pat_fill(base, circle_mask(base.size, int(fF[0]), int(fF[1] + 3 * S), int(5.8 * S)), GINGHAM)
    # 頭部
    hc = T(1, headY)
    earL_y = earL_y0 = -10 - P['earL'] * 6
    for ex in (-20, 20):
        ep = T(ex + (1 if False else 0), 0)  # placeholder
    for uex in (-20, 20):
        ep = (hc[0] + dir_ * uex * S, hc[1] + earL_y * S)
        E(d, ep[0], ep[1], 10.5 * S, 10.5 * S, fill=BODY, outline=OUT, ow=max(2, int(2.4 * S)))
        pat_fill(base, circle_mask(base.size, int(ep[0]), int(ep[1]), int(6.2 * S)), GINGHAM)
        E(d, ep[0], ep[1], 6.2 * S, 6.2 * S, outline=OUT, ow=max(1, int(1.4 * S)))
    E(d, hc[0], hc[1], 23 * S, 23 * S, fill=BODY, outline=OUT, ow=max(2, int(2.6 * S)))
    E(d, hc[0] + dir_ * 4 * S, hc[1] + 2.5 * S, 17.2 * S, 15 * S, fill=CREAM, outline=CREAM_S, ow=max(1, int(1.4 * S)))
    # 眼睛
    for uex in (5, 15):
        ep = (hc[0] + dir_ * uex * S, hc[1] - 4.75 * S)
        if P['eyes'] == 'x':
            e = 3.6 * S
            d.line([ep[0] - e, ep[1] - e, ep[0] + e, ep[1] + e], fill=OUT, width=max(2, int(3 * S)))
            d.line([ep[0] + e, ep[1] - e, ep[0] - e, ep[1] + e], fill=OUT, width=max(2, int(3 * S)))
        elif blink:
            d.arc([ep[0] - 3.4 * S, ep[1] - 4.4 * S, ep[0] + 3.4 * S, ep[1] + 2.4 * S], 27, 153, fill=OUT, width=max(2, int(2.6 * S)))
        else:
            E(d, ep[0], ep[1], 3.7 * S, 4.3 * S, fill=EYE)
            E(d, ep[0] + dir_ * 1.2 * S, ep[1] - 1.5 * S, 1.3 * S, 1.3 * S, fill=(255, 255, 255, 255))
    # 口鼻
    mz = (hc[0] + dir_ * 10 * S, hc[1] + 8.5 * S)
    E(d, mz[0], mz[1], 9.5 * S, 6.8 * S, fill=CREAM_S)
    for unx in (7.6, 12.6):
        E(d, hc[0] + dir_ * unx * S, hc[1] + 6.6 * S, 1.1 * S, 1.1 * S, fill=EYE)
    mo = (hc[0] + dir_ * 10 * S, hc[1] + 11 * S)
    if P['mouth'] in ('open', 'o'):
        rx = (2.8 if P['mouth'] == 'o' else 4.6) * S
        ry = (3.2 if P['mouth'] == 'o' else 5.4) * S
        E(d, mo[0], mo[1], rx, ry, fill=DARKRED)
    elif P['mouth'] == 'wavy':
        pts = [T(0, 0)]  # placeholder to keep positions local
        wav = [(4, 11), (7, 9.4), (10, 11.6), (13, 9.4), (16, 11)]
        pts = [(hc[0] + dir_ * ux * S, hc[1] + uy * S) for ux, uy in wav]
        d.line(pts, fill=MOUTH, width=max(2, int(2.4 * S)), joint='curve')
    elif P['mouth'] == 'grin':
        d.chord([mo[0] - 7.2 * S, mo[1] - 6.2 * S, mo[0] + 7.2 * S, mo[1] + 5.2 * S], 22, 158, fill=DARKRED)
        E(d, mo[0], mo[1] + 2.6 * S, 3.4 * S, 2 * S, fill=TONGUE)
    else:
        d.arc([mo[0] - 5.6 * S, mo[1] - 6.4 * S, mo[0] + 5.6 * S, mo[1] + 3.6 * S], 36, 144, fill=MOUTH, width=max(2, int(2.3 * S)))
    for ubx in (-2, 17.5):
        bp = (hc[0] + dir_ * ubx * S, hc[1] + 4.5 * S)
        E(d, bp[0], bp[1], 3 * S, 1.8 * S, fill=BLUSH)
    # 前手 + 星星
    cap(d, *T(13, shY), *hF, 4.6, BODY)
    E(d, hF[0], hF[1], 5.4 * S, 5.4 * S, fill=BODY, outline=OUT, ow=max(2, int(2 * S)))
    st_c = T(17, -60 + P['starTilt'] * 14)
    star(d, st_c[0], st_c[1], 14.5, -0.3 + P['starTilt'] + math.sin(t * 2) * 0.08)

# ---- 產生 13 格 ----
poses = [
    ('idle', dict(t=0.0, ph=0.0)), ('idle', dict(t=1.4, ph=0.0, blink=True)),
    ('walk', dict(t=0.3, ph=0.08)), ('walk', dict(t=0.6, ph=0.33)),
    ('walk', dict(t=0.9, ph=0.58)), ('walk', dict(t=1.2, ph=0.83)),
    ('run', dict(t=0.2, ph=0.08)), ('run', dict(t=0.5, ph=0.58)),
    ('jump', dict(t=0.2, ph=0.0)), ('fall', dict(t=0.4, ph=0.0)),
    ('hurt', dict(t=0.2, ph=0.0)), ('dead', dict(t=0.2, ph=0.0)),
    ('win', dict(t=0.3, ph=0.0)),
]
for i, (pose, kw) in enumerate(poses):
    col, row = i % COLS, i // COLS
    ox = (col + 0.5) * TILE * SS
    oy = (row + 1) * TILE * SS - 40 * SS
    draw_monkey(sheet, ox, oy, 1, pose, **kw)

out = sheet.resize((TILE * COLS, TILE * ROWS), Image.LANCZOS)
out.save('game2/assets/monkey-hd-sheet.png')
pv = Image.new('RGB', out.size, (34, 139, 74))
pv.paste(out, (0, 0), out)
pv.save('game2/tools/preview_sheet.png')
print('saved', out.size)
