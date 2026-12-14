"""Poster frame for the README: the opening continent shot, graded like the film, with the title.

    python trailer/poster.py --shots <dir> --globe globe.png --out poster.jpg
"""
import argparse

import numpy as np
from PIL import Image

import compose as c


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--shots', required=True)
    ap.add_argument('--globe', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--frame', type=int, default=150)
    a = ap.parse_args()
    c.init(argparse.Namespace(shots=a.shots, eras=a.shots, globe=a.globe))
    W, H = c.W, c.H
    src = c.load('A1-continent', a.frame)
    sw, sh = src.size
    z = 1.06
    bw, bh = sw / z, sh / z
    img = src.resize((W, H), Image.LANCZOS, box=((sw - bw) / 2, (sh - bh) / 2 + 20, (sw + bw) / 2, (sh + bh) / 2 + 20))
    f = c.grade(np.asarray(img, dtype=np.float32) / 255)
    # darken towards the lower edge for the title block
    yy = np.linspace(0, 1, H, dtype=np.float32)[:, None, None]
    f *= 1 - 0.62 * np.clip((yy - 0.48) / 0.52, 0, 1) ** 1.3
    f *= 0.92
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    shade = np.exp(-(((X - W / 2) / (W * 0.30)) ** 2 + ((Y - H * 0.79) / (H * 0.15)) ** 2))
    f *= (1 - 0.6 * shade)[..., None]
    rgb = np.zeros((H, W, 3), dtype=np.float32)
    al = np.zeros((H, W), dtype=np.float32)
    one = lambda k: 1.0
    c.draw_text(rgb, al, '文明涌现', W / 2, H * 0.655, c.SERIF, 112, 700, c.IVORY, 0.22, one)
    c.draw_text(rgb, al, 'EMERGENT WORLD  ·  官方宣传片', W / 2, H * 0.655 + 168, c.SERIF, 24, 600, c.GOLD, 0.42, one)
    c.draw_text(rgb, al, '实机画面  ·  2:21  ·  点击观看', W / 2, H * 0.655 + 216, c.SERIF, 20, 500, c.IVORY, 0.3, lambda k: 0.8)
    c.composite_shadow(f, rgb, al, 0.8, 12)
    # play button
    cx, cy, r = W // 2, int(H * 0.40), 64
    d =np.sqrt((X - cx) ** 2 + (Y - cy) ** 2)
    disc = np.clip(r - d, 0, 1)
    ring = np.clip(1.5 - np.abs(d - r), 0, 1)
    f *= (1 - 0.45 * disc)[..., None]
    f[:] = c.composite(f, np.ones_like(f) * (np.array(c.IVORY) / 255), ring * 0.9)
    tri = (X > cx - 18) & (np.abs(Y - cy) < (X - (cx - 18)) * -0.62 + 0.62 * 50 + 0.5) & (X < cx + 32)
    tri = tri.astype(np.float32)
    tri = np.asarray(Image.fromarray((tri * 255).astype(np.uint8)).resize((W, H)), dtype=np.float32) / 255
    f[:] = c.composite(f, np.ones_like(f) * (np.array(c.IVORY) / 255), tri * 0.95)
    out = (np.clip(f, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(out).save(a.out, quality=90, optimize=True, progressive=True)
    print('wrote', a.out)


if __name__ == '__main__':
    main()
