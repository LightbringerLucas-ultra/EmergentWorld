"""Edit, grade and title the Emergent World trailer from captured gameplay frames.

    python trailer/compose.py --shots <dir> --eras <dir> --music score.wav --globe globe.png --out trailer.mp4

Every picture comes from frames recorded by capture.mjs / capture-eras.mjs (the real
game, unmodified simulation). This script only chooses in/out points, frames the
camera, grades, and adds typography, letterbox and transitions.
"""
import argparse
import math
import os

for _v in ('OMP_NUM_THREADS', 'OPENBLAS_NUM_THREADS', 'MKL_NUM_THREADS'):
    os.environ.setdefault(_v, '1')  # one thread per worker; the pool provides the parallelism
import subprocess
import sys
from functools import lru_cache
from multiprocessing import Pool

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FPS = 30
W, H = 1920, 1080
BAR = 2.5
SERIF = 'C:/Windows/Fonts/NotoSerifSC-VF.ttf'
SANS = 'C:/Windows/Fonts/NotoSansSC-VF.ttf'
GOLD = (222, 196, 140)
IVORY = (244, 238, 226)

A = None  # parsed args (set in main / worker init)


def ease(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def ease_out(t):
    t = min(1.0, max(0.0, t))
    return 1 - (1 - t) ** 3


def lerp(a, b, t):
    return a + (b - a) * t


# ───────────────────────────── edit decision list ─────────────────────────────
# src: shot id;  t0/t1 timeline seconds;  s0 source second;  sp speed (neg = reverse)
# cam: ((cx, cy, zoom) at t0, (cx, cy, zoom) at t1)  — normalised centre in the source
# xin: dissolve from the previous picture;  fin/fout: from/to black;  cap: chronicle caption
def C(src, t0, t1, s0=0.0, sp=1.0, cam=((0.5, 0.5, 1.0), (0.5, 0.5, 1.06)), xin=0.0, fin=0.0,
      fout=0.0, cap=None, sat=1.0, gain=1.0, flash=0.0, era=None):
    return dict(src=src, t0=t0, t1=t1, s0=s0, sp=sp, cam=cam, xin=xin, fin=fin, fout=fout,
                cap=cap, sat=sat, gain=gain, flash=flash, era=era)


def push(cx, cy, z0, z1, dx=0.0, dy=0.0):
    return ((cx, cy, z0), (cx + dx, cy + dy, z1))


ERAS = ['000', '004', '012', '024', '040', '060', '080', '100', '120', '140', '160', '180', '200',
        '220', '240', '260', '280', '300', '320', '340', '360', '400']
ERA_YEAR = {e: int(e) // 4 + 1 for e in ERAS}

clips = []
# ── cold open
clips.append(C('A1-continent', 5.0, 10.6, 0.5, 1.0, push(0.5, 0.5, 1.0, 1.1), fin=1.6))
clips.append(C('A2-descent', 10.0, 15.0, 7.85, -1.5, push(0.5, 0.5, 1.0, 1.0), xin=0.6))
# ── 生息
clips.append(C('A4-yunting-close', 15.0, 19.375, 0.4, 1.0, push(0.46, 0.46, 1.18, 1.34), cap='云汀 · 建村之初', flash=0.35))
clips.append(C('B3-terrace', 19.375, 22.5, 0.4, 2.6, push(0.5, 0.48, 1.12, 1.2), cap='云汀 · 梯田四季'))
clips.append(C('B2-fishing', 22.5, 25.0, 0.4, 1.0, push(0.4, 0.5, 1.3, 1.4), cap='云汀 · 渔船返航'))
clips.append(C('B4-build', 25.0, 27.5, 1.0, 1.0, push(0.47, 0.4, 1.3, 1.4), cap='云汀 · 主街动工'))
clips.append(C('B5-market', 27.5, 30.0, 0.5, 1.0, push(0.5, 0.45, 1.22, 1.3), cap='云汀 · 河岸市集'))
# ── time-lapse: the same street of 云汀, year 1 → year 101
_n = len(ERAS)
for i, e in enumerate(ERAS):
    a = 30.0 + 7.5 * i / _n
    b = 30.0 + 7.5 * (i + 1) / _n
    z0 = lerp(1.0, 1.16, i / _n)
    z1 = lerp(1.0, 1.16, (i + 1) / _n)
    clips.append(C('era:era-' + e, a, b + (0.0 if i == _n - 1 else 0.0), 0.0, 1.0,
                   ((0.5, 0.47, z0), (0.5, 0.47, z1)), xin=0.0 if i == 0 else 0.12, era=e))
# ── 拓殖
clips.append(C('C9-camp-tent', 37.5, 40.0, 1.0, 1.0, push(0.46, 0.5, 1.15, 1.25), cap='望舒 · 城外立棚', flash=0.25))
clips.append(C('C1-to-camp', 40.0, 42.5, 3.2, 1.0, push(0.47, 0.5, 1.1, 1.18), cap='望舒 · 分批到营'))
clips.append(C('C3-twentyfour', 42.5, 45.0, 0.0, 1.0, push(0.42, 0.5, 1.1, 1.2), cap='云汀 · 二十四人到营'))
clips.append(C('C4-four-boats', 45.0, 48.75, 0.6, 1.0, push(0.45, 0.45, 1.12, 1.24), cap='云汀 · 四艇渡海'))
clips.append(C('C6-settle', 48.75, 50.625, 2.9, 1.6, push(0.5, 0.52, 1.12, 1.2), cap='栖霞 · 落户建村'))
clips.append(C('C8-xingye-founded', 50.625, 52.5, 0.0, 1.0, push(0.5, 0.5, 1.0, 1.07), cap='星野建村'))
# ── 商埠与城邦
clips.append(C('D1-bazaar', 52.5, 55.0, 0.0, 1.0, push(0.45, 0.45, 1.15, 1.25), cap='望舒 · 街市'))
clips.append(C('D3-ten-thousand', 55.0, 57.5, 3.0, 1.0, push(0.42, 0.45, 1.1, 1.2), cap='四城万人领粮'))
clips.append(C('D5-merge-notice', 57.5, 60.4, 0.0, 1.0, push(0.5, 0.5, 1.03, 1.08), cap='鹿鸣与望舒 · 合并公示'))
clips.append(C('D6-merged', 59.6, 62.5, 0.5, 1.0, push(0.5, 0.5, 1.08, 1.12), xin=0.8, cap='鹿鸣与望舒 · 完成合并'))
# ── 兵戈
clips.append(C('E2-mobilise', 62.5, 65.0, 0.0, 1.0, push(0.36, 0.4, 1.4, 1.5), cap='云汀与青岚 · 两城动员', flash=0.3))
clips.append(C('E3-march', 65.0, 67.5, 1.5, 1.0, push(0.5, 0.48, 1.3, 1.4), cap='云汀 · 整队出征'))
clips.append(C('E4-field-battle', 67.5, 70.0, 0.0, 1.0, push(0.42, 0.42, 1.25, 1.38), cap='野外会战'))
clips.append(C('E5-street-fight', 70.0, 72.5, 2.0, 1.0, push(0.47, 0.45, 1.3, 1.42), cap='青岚 · 街口迎战'))
clips.append(C('E6-evacuate', 72.5, 75.0, 1.0, 1.0, push(0.46, 0.45, 1.3, 1.42), cap='青岚 · 街坊撤离'))
clips.append(C('E7-handover', 75.0, 77.5, 1.0, 1.0, push(0.46, 0.45, 1.28, 1.4), cap='城内争夺与易帜'))
# ── 饥馑 (hard cut through black)
clips.append(C('F1-drought-near', 77.75, 79.4, 0.0, 1.0, push(0.5, 0.5, 1.08, 1.12), fin=0.35, sat=0.92, cap='云汀 · 长旱将至'))
clips.append(C('F2-dry-fields', 78.6, 80.0, 0.5, 1.0, push(0.5, 0.5, 1.12, 1.14), xin=0.8, sat=0.85, cap='云汀 · 田渠干涸'))
clips.append(C('F3-short-ration', 80.0, 82.5, 3.0, 1.0, push(0.55, 0.5, 1.15, 1.24), sat=0.82, cap='云汀 · 配给短缺'))
clips.append(C('F5-plague', 82.5, 85.0, 0.0, 1.0, push(0.45, 0.45, 1.2, 1.3), sat=0.8, gain=0.95, cap='云汀 · 疫病流行'))
clips.append(C('F6-relief-ship', 85.0, 87.5, 0.0, 1.0, push(0.46, 0.5, 1.25, 1.32), sat=0.9, cap='海上济粮'))
clips.append(C('F8-nobody', 87.5, 90.0, 2.0, 1.0, push(0.45, 0.5, 1.1, 1.18), sat=0.78, cap='鹿鸣 · 无人领粮'))
# ── 工业
clips.append(C('G1-mine-empty', 90.0, 92.5, 0.0, 1.0, push(0.4, 0.5, 1.2, 1.3), cap='云汀 · 矿点采空', flash=0.2))
clips.append(C('G4-relight', 92.5, 95.0, 1.0, 1.0, push(0.38, 0.46, 1.3, 1.4), cap='云汀 · 炭炉重新点火'))
clips.append(C('G5-assembly', 95.0, 97.5, 2.0, 1.0, push(0.5, 0.45, 1.3, 1.4), cap='望舒 · 首台机体装配'))
clips.append(C('G3-blackout', 97.5, 98.75, 0.5, 1.0, push(0.4, 0.38, 1.3, 1.34), cap='望舒 · 全城停摆'))
clips.append(C('G6-recover', 98.75, 100.0, 0.5, 1.0, push(0.4, 0.38, 1.34, 1.38), cap='望舒 · 复工'))
# ── 星海 (letterbox opens)
clips.append(C('H1-machine-council', 100.0, 102.5, 0.5, 1.0, push(0.44, 0.45, 1.15, 1.25), cap='青岚 · 机器议会选择远航', flash=0.6))
clips.append(C('H2-starport-build', 102.5, 105.0, 0.0, 1.0, push(0.44, 0.45, 1.2, 1.3), cap='青岚 · 光帆星港施工'))
clips.append(C('H3-starport-charge', 105.0, 107.5, 0.0, 1.0, push(0.44, 0.45, 1.25, 1.38), cap='光帆星港 · 充能'))
clips.append(C('H4-launch', 107.5, 111.25, 0.0, 1.0, push(0.44, 0.45, 1.3, 1.48), cap='二十人启航，前往晨星'))
clips.append(C('H6-dawnport', 111.25, 113.125, 0.5, 1.0, push(0.44, 0.47, 1.3, 1.4), cap='晨星 · 曙港工厂施工'))
clips.append(C('H5-star-ore', 113.125, 115.0, 1.0, 1.0, push(0.42, 0.42, 1.2, 1.3), cap='星矿抵港'))
# ── montage: one beat each
_m = [('H7-independence', 1.0, (0.44, 0.47)), ('D7-vote-split', 1.0, (0.5, 0.5)), ('E10-defend', 1.0, (0.46, 0.45)),
      ('F10-green-again', 2.0, (0.5, 0.5)), ('C2-eight', 0.5, (0.45, 0.5)), ('G8-recycle', 2.0, (0.5, 0.45)),
      ('H8-customs', 3.5, (0.5, 0.5)), ('I2-yunting-441', 0.2, (0.45, 0.45))]
for i, (s, s0, (cx, cy)) in enumerate(_m):
    t0 = 115.0 + i * 0.625
    clips.append(C(s, t0, t0 + 0.625, s0, 1.0, push(cx, cy, 1.15, 1.25), flash=0.35))
# ── finale: pull back to the whole continent, then the title
clips.append(C('I1-pullback', 120.0, 127.5, 0.5, 1.05, push(0.5, 0.5, 1.0, 1.0), fout=1.6, flash=0.5))

# Narrative lines (zh, en, t0, t1)
LINES = [
    ('给世界一粒种子', 'GIVE THE WORLD A SEED', 0.9, 4.5, 'center'),
    ('一片陌生的大陆，一百个居民', 'ONE CONTINENT · ONE HUNDRED PEOPLE', 5.9, 9.6, 'low'),
    ('没有剧本', 'NO SCRIPT', 15.6, 18.9, 'center'),
    ('他们耕种、捕鱼、筑路、成家', 'THEY FARM, FISH, BUILD AND RAISE FAMILIES', 20.0, 24.6, 'low'),
    ('有人留下，有人渡海远行', 'SOME STAY · SOME SAIL BEYOND THE HORIZON', 41.0, 45.4, 'low'),
    ('商路兴衰，城邦分合', 'TRADE RISES AND FALLS · CITIES UNITE AND PART', 53.0, 57.2, 'low'),
    ('也会为一片土地，兵戎相见', 'AND THEY WILL FIGHT FOR LAND', 63.0, 67.2, 'center'),
    ('旱灾、疫病、空城', 'DROUGHT · PLAGUE · EMPTY STREETS', 78.4, 82.4, 'center'),
    ('邻城的粮船，会不会来？', 'WILL THE NEIGHBOURS SEND GRAIN?', 85.3, 89.4, 'low'),
    ('从篝火，到熔炉，到机器', 'FROM CAMPFIRE TO FURNACE TO MACHINE', 90.5, 94.7, 'low'),
    ('直到有一天，他们望向星空', 'UNTIL ONE DAY, THEY LOOK TO THE STARS', 100.6, 104.9, 'center'),
    ('每一段历史，都由居民亲手写下', 'EVERY HISTORY IS WRITTEN BY ITS PEOPLE', 121.0, 126.2, 'center'),
]
LOGO_T = 127.5
END = 141.0


def letterbox(t):
    """Height of each black bar in pixels."""
    cine = (H - W / 2.35) / 2  # 2.35:1
    if t < 99.6:
        return cine
    if t < 100.6:
        return cine * (1 - ease((t - 99.6) / 1.0))
    if t < 119.4:
        return 0.0
    if t < 120.6:
        return cine * ease((t - 119.4) / 1.2)
    return cine


# ───────────────────────────── image helpers ─────────────────────────────

def src_dir(src):
    if src.startswith('era:'):
        return os.path.join(A.eras, src[4:])
    return os.path.join(A.shots, src)


@lru_cache(maxsize=64)
def frame_count(src):
    d = src_dir(src)
    return len([f for f in os.listdir(d) if f.endswith('.jpg')])


@lru_cache(maxsize=6)
def load(src, i):
    n = frame_count(src)
    i = max(0, min(n - 1, i))
    return Image.open(os.path.join(src_dir(src), '%05d.jpg' % i)).convert('RGB')


def render_clip(c, t):
    u = (t - c['t0']) / max(1e-6, c['t1'] - c['t0'])
    s = c['s0'] + (t - c['t0']) * c['sp']
    img = load(c['src'], int(round(s * FPS)))
    sw, sh = img.size
    (x0, y0, z0), (x1, y1, z1) = c['cam']
    k = ease(u) * 0.6 + u * 0.4
    z = lerp(z0, z1, k)
    cx = lerp(x0, x1, k) * sw
    cy = lerp(y0, y1, k) * sh
    bw, bh = sw / z, sh / z
    cx = min(max(cx, bw / 2), sw - bw / 2)
    cy = min(max(cy, bh / 2), sh - bh / 2)
    box = (cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2)
    out = img.resize((W, H), Image.LANCZOS, box=box)
    arr = np.asarray(out, dtype=np.float32) / 255.0
    if c['sat'] != 1.0:
        L = arr @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
        arr = L[..., None] + (arr - L[..., None]) * c['sat']
        # famine: a touch warmer and dustier
        arr = arr * np.array([1.03, 1.0, 0.94], dtype=np.float32)
    if c['gain'] != 1.0:
        arr = arr * c['gain']
    return arr


def grade_lut():
    x = np.linspace(0, 1, 256, dtype=np.float32)
    y = x - 0.035 * np.sin(2 * np.pi * x)
    sh = (1 - y) ** 2
    hi = y ** 2
    r = y + 0.012 * hi - 0.010 * sh
    g = y + 0.002 * hi + 0.004 * sh
    b = y - 0.018 * hi + 0.018 * sh
    lut = np.stack([r, g, b], axis=1)
    lut = 0.012 + 0.978 * lut
    return np.clip(lut, 0, 1)


LUT = grade_lut()
_yy, _xx = np.mgrid[0:H, 0:W].astype(np.float32)
_r = np.sqrt(((_xx - W / 2) / (W / 2)) ** 2 + ((_yy - H / 2) / (H / 2)) ** 2) / math.sqrt(2)
VIGNETTE = (1 - 0.30 * np.clip((_r - 0.35) / 0.65, 0, 1) ** 1.6).astype(np.float32)[..., None]


def grade(arr):
    idx = np.clip(arr * 255 + 0.5, 0, 255).astype(np.uint8)
    out = np.empty_like(arr)
    for ch in range(3):
        out[..., ch] = LUT[idx[..., ch], ch]
    L = out @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    out = L[..., None] + (out - L[..., None]) * 1.06
    return out * VIGNETTE


# ───────────────────────────── typography ─────────────────────────────

@lru_cache(maxsize=32)
def font(path, size, weight):
    f = ImageFont.truetype(path, size)
    try:
        f.set_variation_by_axes([weight])
    except Exception:
        pass
    return f


@lru_cache(maxsize=512)
def glyph(ch, path, size, weight, blur):
    f = font(path, size, weight)
    pad = int(size * 0.6) + int(blur * 3)
    l, t, r, b = f.getbbox(ch)
    w = max(1, r - l) + 2 * pad
    h = size + 2 * pad
    im = Image.new('L', (w, h), 0)
    ImageDraw.Draw(im).text((pad - l, pad), ch, font=f, fill=255)
    if blur:
        im = im.filter(ImageFilter.GaussianBlur(blur))
    adv = f.getlength(ch)
    return np.asarray(im, dtype=np.float32) / 255.0, pad, adv


def draw_text(layer_rgb, layer_a, text, x_center, y, path, size, weight, color, tracking,
              alpha_fn, blur_fn=None, rise_fn=None):
    """Composite text char by char. alpha_fn(i) -> 0..1 per char; blur_fn(i) -> 0..1 mix of blurred."""
    f = font(path, size, weight)
    advs = [f.getlength(ch) + (tracking * size if k < len(text) - 1 else 0) for k, ch in enumerate(text)]
    total = sum(advs)
    x = x_center - total / 2
    col = np.array(color, dtype=np.float32) / 255.0
    for k, ch in enumerate(text):
        a = alpha_fn(k)
        if a > 0.003 and ch != ' ':
            g, pad, _ = glyph(ch, path, size, weight, 0)
            mixb = blur_fn(k) if blur_fn else 0.0
            if mixb > 0.02:
                gb, padb, _ = glyph(ch, path, size, weight, max(1, size // 10))
                # align blurred to sharp
                if gb.shape != g.shape:
                    gb2 = np.zeros_like(g)
                    oy = (gb.shape[0] - g.shape[0]) // 2
                    ox = (gb.shape[1] - g.shape[1]) // 2
                    gb = gb[max(0, oy):max(0, oy) + g.shape[0], max(0, ox):max(0, ox) + g.shape[1]]
                    gb2[:gb.shape[0], :gb.shape[1]] = gb
                    gb = gb2
                g = g * (1 - mixb) + gb * mixb * 1.3
            dy = rise_fn(k) if rise_fn else 0.0
            gx = int(round(x)) - pad
            gy = int(round(y + dy)) - pad
            h, w = g.shape
            x0, y0 = max(0, gx), max(0, gy)
            x1, y1 = min(W, gx + w), min(H, gy + h)
            if x1 > x0 and y1 > y0:
                sub = g[y0 - gy:y1 - gy, x0 - gx:x1 - gx] * a
                la = layer_a[y0:y1, x0:x1]
                layer_rgb[y0:y1, x0:x1] = layer_rgb[y0:y1, x0:x1] * (1 - sub[..., None]) + col * sub[..., None]
                layer_a[y0:y1, x0:x1] = la + sub * (1 - la)
        x += advs[k]


def composite(base, rgb, a):
    return base * (1 - a[..., None]) + rgb * a[..., None]


def composite_shadow(frame, rgb, al, strength=0.8, radius=9):
    """Soft dark halo under the glyphs, then the glyphs themselves."""
    ys, xs = np.nonzero(al > 0.004)
    if len(ys):
        m = radius * 3
        y0, y1 = max(0, ys.min() - m), min(H, ys.max() + m + 1)
        x0, x1 = max(0, xs.min() - m), min(W, xs.max() + m + 1)
        crop = Image.fromarray((np.clip(al[y0:y1, x0:x1], 0, 1) * 255).astype(np.uint8))
        sh = np.asarray(crop.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32) / 255
        frame[y0:y1, x0:x1] *= (1 - np.clip(sh * 1.6, 0, 1) * strength)[..., None]
    frame[:] = composite(frame, rgb, al)


SHADE = None


def shade_mask():
    global SHADE
    if SHADE is None:
        e = np.exp(-(((_xx - W / 2) / (W * 0.36)) ** 2 + ((_yy - H / 2) / (H * 0.16)) ** 2))
        SHADE = e.astype(np.float32)
    return SHADE


def line_layer(frame, t):
    for zh, en, t0, t1, pos in LINES:
        if not (t0 - 0.01 <= t <= t1 + 0.01):
            continue
        y = H * 0.47 if pos == 'center' else H * 0.66
        dur_in = 0.9
        stagger = min(0.085, 1.1 / max(1, len(zh)))
        out = 1 - ease((t - (t1 - 0.6)) / 0.6)

        def a_zh(k):
            return ease((t - t0 - k * stagger) / dur_in) * out

        def b_zh(k):
            return 1 - ease((t - t0 - k * stagger) / (dur_in * 0.9)) + (1 - out) * 0.8

        def r_zh(k):
            return 14 * (1 - ease_out((t - t0 - k * stagger) / dur_in))

        # soft shade behind the words for legibility
        sh = ease((t - t0) / 0.8) * out
        if pos == 'low':
            m = np.roll(shade_mask(), int(H * 0.66 - H / 2), axis=0)
        else:
            m = np.roll(shade_mask(), int(y - H / 2 + 20), axis=0)
        frame *= ((1 - 0.22 * sh) * (1 - 0.5 * sh * m))[..., None]
        rgb = np.zeros((H, W, 3), dtype=np.float32)
        al = np.zeros((H, W), dtype=np.float32)
        size = 62 if pos == 'center' else 54
        draw_text(rgb, al, zh, W / 2, y - size * 0.62, SERIF, size, 600, IVORY, 0.32, a_zh, b_zh, r_zh)
        ten = 0.30 + 0.06 * ease((t - t0) / (t1 - t0))

        def a_en(k):
            return ease((t - t0 - 0.45) / 1.0) * out * 0.95

        draw_text(rgb, al, en, W / 2, y + size * 0.74, SERIF, 19, 600, GOLD, ten, a_en)
        composite_shadow(frame, rgb, al, 0.75, 9)


def caption_layer(frame, t, c, bar):
    if not c or not c.get('cap'):
        return
    t0, t1 = c['t0'], c['t1']
    if c['xin']:
        t0 += c['xin'] * 0.5
    if t1 - t0 < 1.2:
        return
    a = ease((t - t0 - 0.25) / 0.4) * (1 - ease((t - (t1 - 0.35)) / 0.3))
    if a <= 0:
        return
    rgb = np.zeros((H, W, 3), dtype=np.float32)
    al = np.zeros((H, W), dtype=np.float32)
    yb = H - max(bar, 0) / 2 - 13 if bar > 40 else H - 64
    txt = c['cap']
    f = font(SERIF, 21, 500)
    total = sum(f.getlength(ch) + 0.18 * 21 for ch in txt)
    x = 92 + total / 2
    # hairline + diamond
    col = np.array(GOLD, dtype=np.float32) / 255
    yy = int(yb + 13)
    al[yy:yy + 1, 56:84] = a * 0.85
    rgb[yy:yy + 1, 56:84] = col
    draw_text(rgb, al, txt, x, yb, SERIF, 21, 500, GOLD, 0.18, lambda k: a * 0.92)
    composite_shadow(frame, rgb, al, 0.7 if bar < 40 else 0.0, 7)


def counter_layer(frame, t, year):
    a = ease((t - 30.2) / 0.5) * (1 - ease((t - 37.1) / 0.35))
    if a <= 0:
        return
    rgb = np.zeros((H, W, 3), dtype=np.float32)
    al = np.zeros((H, W), dtype=np.float32)
    m = np.roll(shade_mask(), int(H * 0.70 - H / 2), axis=0)
    frame *= ((1 - 0.12 * a) * (1 - 0.45 * a * m))[..., None]
    txt = '第 %d 年' % year
    draw_text(rgb, al, txt, W / 2, H * 0.655, SERIF, 66, 700, IVORY, 0.12, lambda k: a)
    draw_text(rgb, al, '云汀 · 同一条街的一百年', W / 2, H * 0.655 + 92, SERIF, 24, 600, GOLD, 0.3, lambda k: a * 0.95)
    composite_shadow(frame, rgb, al, 0.8, 10)


def extras_layer(frame, t):
    """The typed world seed under the first line, and the gameplay stamp in the top bar."""
    rgb = np.zeros((H, W, 3), dtype=np.float32)
    al = np.zeros((H, W), dtype=np.float32)
    used = False
    if 1.9 < t < 4.6:
        seed = 'SEED  ·  AURORA-01'
        n = int(max(0, (t - 2.1) / 0.055))
        out = 1 - ease((t - 3.9) / 0.6)
        shown = seed[:n]
        cursor = '_' if (n < len(seed) or int(t * 3) % 2 == 0) else ' '
        txt = shown + cursor
        f = font(SANS, 18, 500)
        full = sum(f.getlength(ch) + 0.42 * 18 for ch in seed + '_')
        x0 = W / 2 - full / 2
        part = sum(f.getlength(ch) + 0.42 * 18 for ch in txt)
        draw_text(rgb, al, txt, x0 + part / 2, H * 0.47 + 104, SANS, 18, 500, GOLD, 0.42, lambda k: 0.85 * out)
        used = True
    a = ease((t - 5.8) / 0.6) * (1 - ease((t - 11.6) / 0.6))
    if a > 0:
        draw_text(rgb, al, '实机画面  ·  GAMEPLAY FOOTAGE', W - 260, 56, SERIF, 16, 500, GOLD, 0.25, lambda k: a * 0.75)
        used = True
    if used:
        frame[:] = composite(frame, rgb, al)


GLOBE = None
BACKDROP = None


def logo_layer(t):
    global GLOBE, BACKDROP
    if GLOBE is None:
        GLOBE = Image.open(A.globe).convert('RGBA')
        bd = load('A1-continent', 269).resize((W, H), Image.LANCZOS, box=(160, 90, 2400, 1350))
        bd = bd.filter(ImageFilter.GaussianBlur(10))
        BACKDROP = np.asarray(bd, dtype=np.float32) / 255
    u = t - LOGO_T
    frame = np.zeros((H, W, 3), dtype=np.float32)
    # faint continent behind the title, slowly breathing in
    bga = 0.20 * ease(u / 2.5) * (1 - ease((t - (END - 2.8)) / 2.2))
    if bga > 0:
        z = 1.0 + 0.04 * u / (END - LOGO_T)
        bd = BACKDROP
        if z != 1.0:
            hh, ww = int(H / z), int(W / z)
            y0, x0 = (H - hh) // 2, (W - ww) // 2
            bd = np.asarray(Image.fromarray((BACKDROP[y0:y0 + hh, x0:x0 + ww] * 255).astype(np.uint8)).resize((W, H), Image.BILINEAR), dtype=np.float32) / 255
        frame += bd * bga * VIGNETTE
    fade_all = 1 - ease((t - (END - 2.6)) / 2.0)
    rgb = np.zeros((H, W, 3), dtype=np.float32)
    al = np.zeros((H, W), dtype=np.float32)
    # globe icon (pixel art, nearest-neighbour)
    ga = ease((u - 0.05) / 0.9) * fade_all
    if ga > 0:
        s = int(172 + 14 * ease_out(u / 3.0))
        g = GLOBE.resize((s, s), Image.NEAREST)
        g = np.asarray(g, dtype=np.float32) / 255
        gx, gy = W // 2 - s // 2, int(H * 0.285) - s // 2
        sub = g[..., 3] * ga
        rgb[gy:gy + s, gx:gx + s] = rgb[gy:gy + s, gx:gx + s] * (1 - sub[..., None]) + g[..., :3] * sub[..., None]
        al[gy:gy + s, gx:gx + s] = al[gy:gy + s, gx:gx + s] + sub * (1 - al[gy:gy + s, gx:gx + s])
    title = '文明涌现'

    def ta(k):
        return ease((u - 0.35 - k * 0.16) / 1.1) * fade_all

    def tb(k):
        return 1 - ease((u - 0.35 - k * 0.16) / 1.0)

    def tr(k):
        return 18 * (1 - ease_out((u - 0.35 - k * 0.16) / 1.2))

    draw_text(rgb, al, title, W / 2, H * 0.40, SERIF, 138, 700, IVORY, 0.22, ta, tb, tr)
    # light sweep across the title
    sweep = (u - 1.6) / 1.6
    if 0 < sweep < 1:
        band = np.exp(-((_xx - (W * 0.25 + W * 0.5 * sweep) + (_yy - H * 0.5) * 0.35) / 60) ** 2)
        rgb += (band[..., None] * 0.55 * al[..., None] * (_yy > H * 0.39)[..., None] * (_yy < H * 0.575)[..., None])
    sub_a = lambda k: ease((u - 1.5) / 1.2) * fade_all * 0.9
    ten = 0.55 + 0.1 * ease(u / 8)
    draw_text(rgb, al, 'EMERGENT WORLD', W / 2, H * 0.40 + 208, SERIF, 28, 500, GOLD, ten, sub_a)
    # hairlines
    la = ease((u - 1.8) / 1.0) * fade_all
    if la > 0:
        half = int(130 * ease_out((u - 1.8) / 1.4))
        yy = int(H * 0.40 + 268)
        for x0, x1 in ((W // 2 - 40 - half, W // 2 - 40), (W // 2 + 40, W // 2 + 40 + half)):
            al[yy:yy + 1, x0:x1] = np.maximum(al[yy:yy + 1, x0:x1], la * 0.7)
            rgb[yy:yy + 1, x0:x1] = np.array(GOLD) / 255
        cx = W // 2
        for d in range(4):
            al[yy - d:yy + d + 1, cx - (3 - d):cx + (3 - d) + 1] = la * 0.8
            rgb[yy - d:yy + d + 1, cx - (3 - d):cx + (3 - d) + 1] = np.array(GOLD) / 255
    ca = lambda k: ease((u - 4.0) / 1.2) * fade_all * 0.92
    draw_text(rgb, al, '浏览器单人文明沙盒 · 离线运行 · MIT 开源', W / 2, H * 0.40 + 300, SERIF, 27, 500, IVORY, 0.2, ca)
    ua = lambda k: ease((u - 5.0) / 1.2) * fade_all * 0.9
    draw_text(rgb, al, '免费试玩  lightbringerlucas-ultra.github.io/EmergentWorld', W / 2, H * 0.40 + 354, SERIF, 21, 500, GOLD, 0.08, ua)
    frame = composite(frame, rgb, al)
    return frame


# ───────────────────────────── frame renderer ─────────────────────────────

def era_year_at(t):
    act = [c for c in clips if c['era'] and c['t0'] <= t < c['t1'] + (0.12)]
    if not act:
        return None
    c = max(act, key=lambda c: c['t0'])
    i = ERAS.index(c['era'])
    y0 = ERA_YEAR[ERAS[i]]
    y1 = ERA_YEAR[ERAS[min(i + 1, len(ERAS) - 1)]]
    u = (t - c['t0']) / (c['t1'] - c['t0'])
    return int(round(lerp(y0, y1, u)))


def render(fi):
    t = fi / FPS
    if t >= LOGO_T:
        img = logo_layer(t)
        return (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes()
    act = [c for c in clips if c['t0'] - c['xin'] <= t < c['t1'] + (0 if True else 0)]
    # incoming dissolves start at t0 (xin overlaps the previous clip, which we extend)
    frame = np.zeros((H, W, 3), dtype=np.float32)
    top = None
    for c in sorted(act, key=lambda c: c['t0']):
        if t < c['t0'] and not c['xin']:
            continue
        a = 1.0
        if c['xin']:
            a = ease((t - c['t0']) / c['xin'])
            if a <= 0:
                continue
        pic = render_clip(c, t)
        if c['fin']:
            pic = pic * ease((t - c['t0']) / c['fin'])
        if c['fout']:
            pic = pic * (1 - ease((t - (c['t1'] - c['fout'])) / c['fout']))
        frame = pic if a >= 1 else frame * (1 - a) + pic * a
        top = c
    # previous clip must stay under an incoming dissolve: extend clips that end inside a dissolve
    frame = grade(frame)
    # flashes on hard cuts
    for c in clips:
        if c['flash'] and c['t0'] <= t < c['t0'] + 0.3:
            f = c['flash'] * (1 - ease((t - c['t0']) / 0.3))
            frame = frame + (1 - frame) * f
    bar = letterbox(t)
    yr = era_year_at(t)
    if yr is not None:
        counter_layer(frame, t, yr)
    line_layer(frame, t)
    b = int(round(bar))
    if b > 0:
        frame[:b] = 0
        frame[H - b:] = 0
    caption_layer(frame, t, top, bar)
    extras_layer(frame, t)
    return (np.clip(frame, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes()


def extend_for_dissolves():
    """A clip followed by a dissolve keeps playing under it."""
    for c in clips:
        if c['xin']:
            for p in clips:
                if p is not c and abs(p['t1'] - c['t0']) < 1e-6:
                    p['t1'] = c['t0'] + c['xin']


def init(args):
    global A
    A = args
    extend_for_dissolves()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--shots', required=True)
    ap.add_argument('--eras', required=True)
    ap.add_argument('--music', required=True)
    ap.add_argument('--globe', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--start', type=float, default=0)
    ap.add_argument('--end', type=float, default=END)
    ap.add_argument('--procs', type=int, default=16)
    ap.add_argument('--stills', default='')
    args = ap.parse_args()
    init(args)
    if args.stills:
        for s in args.stills.split(','):
            fi = int(float(s) * FPS)
            Image.frombytes('RGB', (W, H), render(fi)).save(os.path.splitext(args.out)[0] + '-%06.2f.jpg' % float(s), quality=90)
        return
    f0, f1 = int(args.start * FPS), int(args.end * FPS)
    cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS),
           '-i', '-', '-ss', str(args.start), '-t', str(args.end - args.start), '-i', args.music,
           '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-tune', 'animation', '-pix_fmt', 'yuv420p',
           '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', '-shortest', args.out]
    ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    with Pool(args.procs, initializer=init, initargs=(args,)) as pool:
        for k, buf in enumerate(pool.imap(render, range(f0, f1), chunksize=4)):
            ff.stdin.write(buf)
            if k % 150 == 0:
                print('frame', f0 + k, '/', f1, flush=True)
    ff.stdin.close()
    ff.wait()
    print('wrote', args.out)


if __name__ == '__main__':
    main()
