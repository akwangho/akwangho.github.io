#!/usr/bin/env python3
# 高解析猴子 sprite sheet v2 — 更貼近原娃照（花生臉、豆豆眼、縫線笑、
# 愛心刺繡、格紋耳/腳底、藍格背帶+小包掛星、細長肢體、大腳掌、低垂捲尾）
# 輸出: game2/assets/monkey-hd-sheet.png (1920x1920, 每格 480px)
import math
from PIL import Image, ImageDraw

SS = 2
TILE = 480
COLS, ROWS = 4, 4
UNIT = TILE / 155.0 * SS  # 標準身高約 124 單位

OUT = (74, 79, 90, 255); BODY = (174, 177, 182, 255); BODY_D = (143, 147, 155, 255)
CREAM = (247, 238, 221, 255); CREAM_S = (233, 217, 189, 255)
NAVY = (43, 73, 134, 255); NAVY_L = (142, 168, 214, 255)
STAR = (255, 210, 63, 255); STAR_O = (207, 138, 22, 255)
EYE = (51, 48, 46, 255); MOUTH = (107, 83, 64, 255)
TONGUE = (255, 154, 168, 255)
HEART = (224, 82, 82, 255); DARKRED = (122, 74, 58, 255)
BLUSH = (246, 203, 196, 255); WHITE = (255, 255, 255, 255)

W, H = TILE * COLS * SS, TILE * ROWS * SS
sheet = Image.new('RGBA', (W, H), (0, 0, 0, 0))

def mix(c, a):
    return tuple(int(v + (255 - v) * a) for v in c) + (255,)

def make_gingham():
    base = (217, 84, 84)
    cell = int(round(8 * UNIT))
    t = Image.new('RGBA', (cell * 4, cell * 4), base + (255,))
    d = ImageDraw.Draw(t)
    d.rectangle([0, 0, cell * 2 - 1, cell * 2 - 1], fill=mix(base, 0.62))
    d.rectangle([cell * 2, cell * 2, cell * 4 - 1, cell * 4 - 1], fill=mix(base, 0.62))
    d.rectangle([cell * 2, 0, cell * 4 - 1, cell * 2 - 1], fill=mix(base, 0.3))
    d.rectangle([0, cell * 2, cell * 2 - 1, cell * 4 - 1], fill=mix(base, 0.3))
    return t

def make_plaid():
    cell = int(round(14 * UNIT))
    t = Image.new('RGBA', (cell, cell), NAVY)
    d = ImageDraw.Draw(t)
    lw = max(2, int(2.4 * UNIT))
    d.line([(int(3.2 / 14 * cell), 0), (int(3.2 / 14 * cell), cell)], fill=NAVY_L, width=lw)
    d.line([(0, int(3.2 / 14 * cell)), (cell, int(3.2 / 14 * cell))], fill=NAVY_L, width=lw)
    lw2 = max(1, int(1.1 * UNIT))
    d.line([(int(9.5 / 14 * cell), 0), (int(9.5 / 14 * cell), cell)], fill=mix((44, 74, 138), 0.55), width=lw2)
    d.line([(0, int(9.5 / 14 * cell)), (cell, int(9.5 / 14 * cell))], fill=mix((44, 74, 138), 0.55), width=lw2)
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

def ellipse_mask(size, cx, cy, rx, ry):
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=255)
    return m

def poly_mask(size, pts):
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    return m

def E(d, cx, cy, rx, ry, fill=None, outline=None, ow=0):
    d.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=fill, outline=outline, width=ow)

def cap(d, x1, y1, x2, y2, r, fill):
    d.line([x1, y1, x2, y2], fill=OUT, width=int((r * 2 + 3.8) * UNIT))
    d.line([x1, y1, x2, y2], fill=fill, width=int(r * 2 * UNIT))
    for (px, py) in [(x1, y1), (x2, y2)]:
        E(d, px, py, (r + 1.9) * UNIT, (r + 1.9) * UNIT, fill=OUT)
        E(d, px, py, r * UNIT, r * UNIT, fill=fill)

def star(d, cx, cy, R, rot):
    pts = []
    for i in range(10):
        r = R if i % 2 == 0 else R * 0.5
        a = -math.pi / 2 + math.pi * i / 5 + rot
        pts.append((cx + math.cos(a) * R * UNIT / SS, cy + math.sin(a) * R * UNIT / SS))
    d.polygon(pts, fill=STAR, outline=STAR_O, width=max(2, int(2 * UNIT / SS)))

def rot_pt(ux, uy, th):
    return (ux * math.cos(th) - uy * math.sin(th), ux * math.sin(th) + uy * math.cos(th))

def pose_params(pose, t, ph):
    w_ = math.sin(math.pi * 2 * ph); w2_ = math.sin(math.pi * 2 * ph + math.pi)
    P = dict(bob=0, lean=0, legF=0, legB=0, armF=0.32, armB=-0.28, earL=0,
             eyes='open', mouth='smile', lie=0, swing=0.1, armWig=0)
    if pose == 'idle':
        P['bob'] = math.sin(t * 2.1) * 1.4
        P['armF'] = 0.32 + math.sin(t * 2.1) * 0.05
        P['armB'] = -0.28 - math.sin(t * 2.1) * 0.04
        P['swing'] = 0.12 * math.sin(t * 2.1 + 1)
    elif pose == 'walk':
        P['legF'] = w_ * 0.55; P['legB'] = w2_ * 0.55
        P['bob'] = -abs(math.cos(math.pi * 2 * ph)) * 2; P['lean'] = 0.07
        P['armF'] = 0.22 - w_ * 0.42; P['armB'] = -0.22 + w_ * 0.42
        P['earL'] = -P['bob'] * 0.22; P['swing'] = -w_ * 0.35
    elif pose == 'run':
        P['legF'] = w_ * 0.92; P['legB'] = w2_ * 0.92
        P['bob'] = -abs(math.cos(math.pi * 2 * ph)) * 5; P['lean'] = 0.22; P['earL'] = 0.15
        P['armF'] = 0.15 - w_ * 0.68; P['armB'] = -0.15 + w_ * 0.68
        P['mouth'] = 'grin'; P['swing'] = -w_ * 0.7
    elif pose == 'jump':
        P['legF'] = -0.78; P['legB'] = -0.38; P['armF'] = 2.05; P['armB'] = 1.75
        P['earL'] = 0.45; P['mouth'] = 'open'; P['lean'] = -0.03; P['bob'] = -2; P['swing'] = -0.55
    elif pose == 'fall':
        P['legF'] = 0.58; P['legB'] = 0.16; P['armF'] = 2.5; P['armB'] = 2.28
        P['earL'] = 0.7; P['mouth'] = 'o'; P['lean'] = 0.04; P['bob'] = 2; P['swing'] = 0.42
    elif pose == 'skid':
        P['lean'] = -0.3; P['legF'] = 0.95; P['legB'] = -0.55
        P['armF'] = 0.85; P['armB'] = 0.55
        P['earL'] = 0.3; P['mouth'] = 'o'; P['swing'] = 0.8
    elif pose == 'hurt':
        P['lean'] = -0.42; P['legF'] = -0.2; P['legB'] = 0.5
        P['armF'] = 2.8; P['armB'] = 2.95
        P['earL'] = 0.7; P['eyes'] = 'x'; P['mouth'] = 'wavy'; P['swing'] = 1.25
    elif pose == 'dead':
        P['lie'] = 1; P['lean'] = -0.18
        P['armF'] = 2.72; P['armB'] = 2.4; P['legF'] = 0.5; P['legB'] = -0.35
        P['eyes'] = 'x'; P['mouth'] = 'wavy'; P['swing'] = 0.5
    elif pose == 'win':
        P['armF'] = 2.72; P['armB'] = 2.72; P['legF'] = -0.18
        P['bob'] = math.sin(t * 6.2) * 3.5; P['earL'] = 0.5
        P['mouth'] = 'grin'; P['swing'] = 0.35 * math.sin(t * 6.2)
    return P

def draw_monkey(base, ox, oy, dir_, pose, t, ph, blink=False):
    P = pose_params(pose, t, ph)
    S = UNIT
    th = -1.32 if P['lie'] else 0.0

    def T(ux, uy):
        rx, ry = rot_pt(ux, uy, th)
        return (ox + dir_ * rx * S, oy + ry * S)

    bob, lean = P['bob'], P['lean']
    d = ImageDraw.Draw(base)
    hipY, shY, headY = -23.5 + bob, -57 + bob, -84 + bob

    def foot(hx, a):
        return T(hx + math.sin(a) * 24, hipY + math.cos(a) * 24)

    def hand(sx, a):
        return T(sx + math.sin(a) * 29, shY + math.cos(a) * 29)

    fF, fB = foot(6.5, P['legF']), foot(-6.5, P['legB'])
    hF, hB = hand(14.5, P['armF']), hand(-14.5, P['armB'])
    # 尾巴
    tail = [T(-5, -12 + bob), T(-16, -7 + bob), T(-25, -1 + bob), T(-23, 8 + bob)]
    d.line(tail, fill=BODY_D, width=int(6.4 * S), joint='curve')
    tc = T(-21.5, 9.5 + bob)
    d.arc([tc[0] - 4.4 * S, tc[1] - 4.4 * S, tc[0] + 4.4 * S, tc[1] + 4.4 * S], 28, 269, fill=BODY_D, width=int(6.4 * S))
    # 後手（圓掌）
    cap(d, *T(-14.5, shY), *hB, 4.3, BODY)
    E(d, hB[0], hB[1], 6.3 * S, 5 * S, fill=BODY, outline=OUT, ow=max(2, int(2 * S)))
    # 後腳
    cap(d, *T(-6.5, hipY), *fB, 4.7, BODY)
    fb = (fB[0] + dir_ * 1.5 * S, fB[1] + 2 * S)
    E(d, fb[0], fb[1], 9.6 * S, 5.7 * S, fill=BODY, outline=OUT, ow=max(2, int(2.2 * S)))
    pat_fill(base, ellipse_mask(base.size, int(fb[0]), int(fb[1] + 3.2 * S), int(7.4 * S), int(2.9 * S)), GINGHAM)
    # 身體 + 肚肚 + 愛心刺繡
    E(d, *T(0, -39 + bob), 18.5 * S, 24 * S, fill=BODY, outline=OUT, ow=max(2, int(2.6 * S)))
    E(d, *T(0, -33.5 + bob), 12.6 * S, 15.2 * S, fill=CREAM, outline=CREAM_S, ow=max(1, int(1.5 * S)))
    hc2 = T(0, -37 + bob)
    for uex in (-1.7, 1.7):
        cp = (hc2[0] + dir_ * uex * S, hc2[1] - 2.6 * S)
        d.arc([cp[0] - 2.1 * S, cp[1] - 2.1 * S, cp[0] + 2.1 * S, cp[1] + 2.1 * S], 180, 360, fill=HEART, width=max(1, int(1.7 * S / SS)))
    d.line([T(-3.8, -39 + bob), T(0, -32.8 + bob), T(3.8, -39 + bob)], fill=HEART, width=max(1, int(1.7 * S / SS)), joint='curve')
    for udx, udy in [(3.4, -44.5), (5.4, -47.6), (6.0, -51)]:
        dp = T(udx, udy + bob)
        E(d, dp[0], dp[1], 0.95 * S, 0.95 * S, fill=HEART)
    cc = T(6.4, -52.8 + bob)
    d.arc([cc[0] - 1.7 * S, cc[1] - 1.7 * S, cc[0] + 1.7 * S, cc[1] + 1.7 * S], -34, 149, fill=HEART, width=max(1, int(1.7 * S / SS)))
    # 斜背帶 + 小包 + 掛星（swing 旋轉）
    s1, s2 = T(-12, -54 + bob), T(10, -33 + bob)
    d.line([s1, s2], fill=OUT, width=int(14 * S))
    m = Image.new('L', base.size, 0)
    ImageDraw.Draw(m).line([s1, s2], fill=255, width=int(11 * S))
    pat_fill(base, m, PLAID)
    pivot = T(10, -33 + bob)
    ca, sa = math.cos(P['swing']), math.sin(P['swing'])

    def R2(ux, uy):
        rx, ry = ux * ca - uy * sa, ux * sa + uy * ca
        return (pivot[0] + dir_ * rx * S, pivot[1] + ry * S)

    bag = [R2(-12, -2), R2(13, -2), R2(13, 20), R2(-12, 20)]
    pat_fill(base, poly_mask(base.size, bag), PLAID)
    d.polygon(bag, outline=OUT, width=max(2, int(2.4 * S / SS)))
    fl1, fl2 = R2(-12, 4.5), R2(13, 4.5)
    d.line([fl1, fl2], fill=OUT, width=max(2, int(2 * S / SS)))
    st_c = R2(8, 23)
    star(d, st_c[0], st_c[1], 14.5, 0.15 + P['swing'] * 0.25)
    # 前腳
    cap(d, *T(6.5, hipY), *fF, 4.7, BODY)
    ff = (fF[0] + dir_ * 1.5 * S, fF[1] + 2 * S)
    E(d, ff[0], ff[1], 9.6 * S, 5.7 * S, fill=BODY, outline=OUT, ow=max(2, int(2.2 * S)))
    pat_fill(base, ellipse_mask(base.size, int(ff[0]), int(ff[1] + 3.2 * S), int(7.4 * S), int(2.9 * S)), GINGHAM)
    # 頭部
    hc = T(1, headY)
    earY = -8 - P['earL'] * 5
    earX = 23.5 + P['earL'] * 2
    for uex in (-earX, earX):
        ep = (hc[0] + dir_ * uex * S, hc[1] + earY * S)
        E(d, ep[0], ep[1], 10.6 * S, 10.6 * S, fill=BODY, outline=OUT, ow=max(2, int(2.4 * S)))
        pat_fill(base, circle_mask(base.size, int(ep[0]), int(ep[1]), int(7.6 * S)), GINGHAM)
        E(d, ep[0], ep[1], 7.6 * S, 7.6 * S, outline=OUT, ow=max(1, int(1.4 * S)))
    E(d, hc[0], hc[1], 25 * S, 23.5 * S, fill=BODY, outline=OUT, ow=max(2, int(2.6 * S)))
    face = [(-8.5, -3.5, 10.4, 10.4), (8.5, -3.5, 10.4, 10.4), (0, 10.5, 14.8, 11.4)]
    for ux, uy, rx, ry in face:
        E(d, hc[0] + dir_ * ux * S, hc[1] + uy * S, (rx + 2) * S, (ry + 2) * S, fill=OUT)
    for ux, uy, rx, ry in face:
        E(d, hc[0] + dir_ * ux * S, hc[1] + uy * S, rx * S, ry * S, fill=CREAM)
    # 豆豆眼
    for uex, uey in [(-7.6, -4.2), (7.6, -4.6)]:
        ep = (hc[0] + dir_ * uex * S, hc[1] + uey * S)
        if P['eyes'] == 'x':
            e = 3.2 * S
            d.line([ep[0] - e, ep[1] - e, ep[0] + e, ep[1] + e], fill=OUT, width=max(2, int(2.8 * S / SS)))
            d.line([ep[0] + e, ep[1] - e, ep[0] - e, ep[1] + e], fill=OUT, width=max(2, int(2.8 * S / SS)))
        elif blink:
            d.arc([ep[0] - 2.8 * S, ep[1] - 3.6 * S, ep[0] + 2.8 * S, ep[1] + 2 * S], 27, 153, fill=OUT, width=max(2, int(2.2 * S / SS)))
        else:
            E(d, ep[0], ep[1], 2.3 * S, 3.2 * S, fill=EYE)
            E(d, ep[0] + dir_ * 0.8 * S, ep[1] - 1.2 * S, 0.9 * S, 0.9 * S, fill=WHITE)
    # 鼻孔 + 縫線微笑
    for unx in (-2.6, 2.6):
        np_ = (hc[0] + dir_ * unx * S, hc[1] + 5.4 * S)
        E(d, np_[0], np_[1], 1.05 * S, 1.05 * S, fill=EYE)
    mo = (hc[0] + dir_ * 0 * S, hc[1] + 10.5 * S)
    if P['mouth'] in ('open', 'o'):
        rx = (2.6 if P['mouth'] == 'o' else 4.4) * S
        ry = (3 if P['mouth'] == 'o' else 5.2) * S
        E(d, mo[0], mo[1], rx, ry, fill=DARKRED)
    elif P['mouth'] == 'wavy':
        wav = [(-6, 11.5), (-3, 9.8), (0, 12), (3, 9.8), (6, 11.5)]
        pts = [(hc[0] + dir_ * ux * S, hc[1] + uy * S) for ux, uy in wav]
        d.line(pts, fill=MOUTH, width=max(2, int(2.3 * S / SS)), joint='curve')
    elif P['mouth'] == 'grin':
        d.chord([mo[0] - 7 * S, mo[1] - 5.8 * S, mo[0] + 7 * S, mo[1] + 4.8 * S], 22, 158, fill=DARKRED)
        E(d, mo[0], mo[1] + 3 * S, 3.2 * S, 1.9 * S, fill=TONGUE)
    else:
        d.arc([mo[0] - 6.4 * S, mo[1] - 6.6 * S, mo[0] + 6.4 * S, mo[1] + 3.4 * S], 22, 158, fill=MOUTH, width=max(2, int(2.3 * S / SS)))
        for utx in (-6.2, 6.2):
            t1 = (hc[0] + dir_ * utx * S, hc[1] + 6.2 * S)
            t2 = (hc[0] + dir_ * (utx + dir_ * 1.0) * S, hc[1] + 3.2 * S)
            d.line([t1, t2], fill=MOUTH, width=max(2, int(2 * S / SS)))
    for ubx in (-13, 13):
        bp = (hc[0] + dir_ * ubx * S, hc[1] + 6 * S)
        E(d, bp[0], bp[1], 3 * S, 1.9 * S, fill=BLUSH)
    # 前手（圓掌）
    cap(d, *T(14.5, shY), *hF, 4.3, BODY)
    E(d, hF[0], hF[1], 6.3 * S, 5 * S, fill=BODY, outline=OUT, ow=max(2, int(2 * S)))

poses = [
    ('idle', dict(t=0.0, ph=0.0)), ('idle', dict(t=1.4, ph=0.0, blink=True)),
    ('walk', dict(t=0.3, ph=0.08)), ('walk', dict(t=0.6, ph=0.33)),
    ('walk', dict(t=0.9, ph=0.58)), ('walk', dict(t=1.2, ph=0.83)),
    ('run', dict(t=0.2, ph=0.08)), ('run', dict(t=0.5, ph=0.58)),
    ('jump', dict(t=0.2, ph=0.0)), ('fall', dict(t=0.4, ph=0.0)),
    ('skid', dict(t=0.2, ph=0.0)), ('hurt', dict(t=0.2, ph=0.0)),
    ('dead', dict(t=0.2, ph=0.0)), ('win', dict(t=0.3, ph=0.0)),
]
for i, (pose, kw) in enumerate(poses):
    col, row = i % COLS, i // COLS
    ox = (col + 0.5) * TILE * SS
    if pose == 'dead':
        ox += 250  # 死亡姿態頭部向左倒，錨點右移避免出格
    oy = (row + 1) * TILE * SS - 45 * SS
    draw_monkey(sheet, ox, oy, 1, pose, **kw)

out = sheet.resize((TILE * COLS, TILE * ROWS), Image.LANCZOS)
out.save('game2/assets/monkey-hd-sheet.png')
pv = Image.new('RGB', out.size, (34, 139, 74))
pv.paste(out, (0, 0), out)
pv.save('game2/tools/preview_sheet.png')
print('saved', out.size)
