import type { World } from '../core'
import { cellSize, pen, surface, tree, peak, rng } from './draw'

export const ocean = '#1b527d'

// Cache all geography. The decoration RNG never consumes simulation randomness.
export function landscape(w: World) {
  const { width: W, height: H, tiles } = w.map
  const T = cellSize(W)
  const c = surface(W * T, H * T)
  const rand = rng(w.seed)
  const n = tiles.length
  const field = (f: (k: number) => number) => Float32Array.from(tiles, f)
  const sc = field(() => rand() - 0.5)
  const water = field((k) => (k < 2 ? -1 : 1))
  const fl = field((k) => (k === 4 ? 1 : k === 5 ? 0.38 : 0))
  const ht = field((k) => (k === 5 ? 0.3 : k === 6 ? 1 : k === 7 ? 1.45 : 0))
  const sand = field((k) => (k <= 2 ? 1 : 0))
  const stream = field((k) => (k === 8 ? 1 : 0))
  // Signed chamfer distance gives the coastline shallow shelves and foam contours.
  for (const dir of [1, -1]) {
    for (let j = 0; j < n; j++) {
      const i = dir > 0 ? j : n - 1 - j
      if (dir === 1) water[i] *= 16
      const side = Math.sign(water[i])
      for (const d of [1, W - 1, W, W + 1]) {
        const b = water[i - d * dir] * side
        if (isFinite(b)) {
          const step = d === 1 || d === W ? 1 : 1.414
          water[i] = side * Math.min(side * water[i], b < 0 ? step / 2 : b + step)
        }
      }
    }
  }
  const sample = (f: Float32Array, x: number, y: number) => {
    const i = x | 0,
      j = y | 0,
      t = x - i,
      s = y - j,
      k = j * W + i
    return (f[k] * (1 - t) + f[k + 1] * t) * (1 - s) + (f[k + W] * (1 - t) + f[k + W + 1] * t) * s
  }
  const palette = [
    '#1b527d',
    '#1c5d88',
    '#1c6b95',
    '#207ea2',
    '#2496b2',
    '#30b1bf',
    '#4dcac5',
    '#84dbcd',
    '#ceeee0',
    '#785945',
    '#bc8752',
    '#e6b770',
    '#f6da95',
    '#ffebb0',
    '#709649',
    '#84aa4e',
    '#a3be58',
    '#b2cb64',
    '#c6d772',
    '#d2d980',
    '#4e8752',
    '#61964c',
    '#809b56',
    '#98a35c',
    '#99906e',
    '#77776a',
    '#626364',
    '#757881',
    '#415c4b',
    '#21849b',
    '#4cbcca',
    '#83d8d2',
  ].map((s) => parseInt(s.slice(1), 16))
  const half = surface((W * T) / 2, (H * T) / 2)
  const data = half.createImageData(half.canvas.width, half.canvas.height)
  let i = 0
  for (let y = 0; y < half.canvas.height; y++)
    for (let x = 0; x < half.canvas.width; x++) {
      const a = Math.max(0, Math.min(W - 1.01, (x * 2 + 1) / T - 0.5))
      const b = Math.max(0, Math.min(H - 1.01, (y * 2 + 1) / T - 0.5))
      const speck = rand() - 0.5
      const v = sample(sc, a, b)
      const noise = v * 0.4 + sample(sc, a / 4, b / 4) * 0.83 + sample(sc, a / 15 + 35, b / 15) * 0.72
      const d = (sample(water, a, b) * T) / 10 + v * 0.25 + speck * 0.18
      const river = sample(stream, a, b) + speck * 0.09
      let p
      if (d < 0) {
        const edge = Math.min(a, b, W - 1 - a, H - 1 - b)
        const l = -d + noise * Math.min(3, -d) + Math.max(0, 3 - edge) ** 2
        p =
          d > -0.23
            ? 8
            : l < 0.58
              ? 7
              : l < 1.3
                ? 6
                : l < 2.3
                  ? 5
                  : l < 3.4
                    ? 4
                    : l < 4.6
                      ? 3
                      : l < 6.3
                        ? 2
                        : l < 9
                          ? 1
                          : 0
        if (Math.abs(d + 0.8) < 0.11 && noise < 0.12) p = 8
      } else if (river > 0.4) p = river < 0.52 ? 28 : river < 0.65 ? 31 : river < 0.82 ? 30 : 29
      else if (d < 0.18) p = 9
      else if (d < 0.39) p = 10
      else if (d < 0.59 || sample(sand, a, b) + speck * 0.28 > 0.44)
        p = d < 0.56 ? 11 : speck > 0.28 ? 13 : 12
      else {
        const forest = sample(fl, a, b),
          elev = sample(ht, a, b) + v * 0.35 + speck * 0.14
        const grass = noise + speck * 0.17 - forest * 0.33
        p =
          elev > 1.24
            ? 27
            : elev > 0.98
              ? 26
              : elev > 0.76
                ? 25
                : elev > 0.52
                  ? 24
                  : elev > 0.22
                    ? v > 0
                      ? 23
                      : 22
                    : forest > 0.58
                      ? v < 0
                        ? 20
                        : 21
                      : grass < -0.38
                        ? 14
                        : grass < -0.18
                          ? 15
                          : grass < 0.04
                            ? 16
                            : grass < 0.22
                              ? 17
                              : grass < 0.38
                                ? 18
                                : 19
      }
      const col = palette[p],
        shade = Math.round(speck * (p === 0 ? 1 : p < 8 ? 5 : 12))
      data.data[i++] = (col >> 16) + shade
      data.data[i++] = ((col >> 8) & 255) + shade
      data.data[i++] = (col & 255) + shade
      data.data[i++] = 255
    }
  half.putImageData(data, 0, 0)
  c.imageSmoothingEnabled = false
  c.drawImage(half.canvas, 0, 0, W * T, H * T)
  const objects: { y: number; draw: () => void }[] = []
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      // Per-tile streams keep unrelated scenery fixed during land interventions.
      const rand = rng(String(Math.floor(sc[j * W + i] * 2147483648)))
      if (T < 10 && rand() > 0.4) continue
      const k = tiles[j * W + i]
      const x = (i + 0.18 + rand() * 0.64) * T,
        y = (j + 0.18 + rand() * 0.64) * T
      const { r, o } = pen(c, x, y)
      if (k < 2) {
        if (rand() < 0.14) {
          r(k ? '#ccfff582' : '#8ee9ff48', 0, 0, 3 + rand() * 11, 1 + rand())
          r('#94dcf939', -6, 3, 5, 1)
        }
        continue
      }
      if (k === 8) {
        if (rand() < 0.38) r('#94e5dd', -1, 0, 3, 1)
        continue
      }
      if (w.towns.some((t) => Math.abs(i - t.x) * T < 37 && Math.abs(j - t.y) * T < 26)) continue
      const q = rand()
      if (k >= 6 && q < (k === 6 ? 0.137 : 0.098)) {
        objects.push({ y, draw: () => peak(c, x, y, k === 7, rand) })
      } else if (k >= 5 && q < 0.28) {
        objects.push({ y, draw: () => peak(c, x, y, false, rand, true) })
      } else if (k === 4 || (k === 3 && q < 0.064) || (k >= 5 && q > (k === 5 ? 0.56 : 0.85))) {
        const colour = sample(sc, i / 7, j / 7) + rand() * 0.2
        const tone = k >= 6 ? 4 : colour < -0.15 ? 1 : colour < 0.24 ? 0 : colour < 0.42 ? 2 : 3
        objects.push({ y, draw: () => tree(c, x, y, tone, rand) })
      } else if (k === 3) {
        r('#669648', 0, 0, 2, 2)
        r('#ede699', 2, -1, 2, 1)
        if (q < 0.27) {
          r(rand() > 0.5 ? '#ffeb9c' : '#eca258', 3, 2, 2, 2)
          r('#fff6bc', -2, -1, 2, 2)
        }
        if (q > 0.95) {
          o('#607835', 1, 0, 5, 2)
          o('#81a43a', 0, -2, 4, 3)
          r('#c6d756', -2, -4, 3, 1)
        }
      } else if (q < 0.48) {
        o('#403a495d', 2, 1, 5, 2)
        o('#797577', 0, -1, 4, 3)
        r('#bbaf8e', -3, -3, 4, 2)
      }
    }
  objects.sort((a, b) => a.y - b.y).forEach((o) => o.draw())
  return c.canvas
}
