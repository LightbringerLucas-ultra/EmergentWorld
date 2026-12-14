import type { World } from '../core'
import { type C, rng, pen, cellSize, surface } from './draw'
import { cloud, ship } from './sprites'

export function atmosphere(w: World) {
  const { width: W, height: H, tiles } = w.map,
    next = rng('sea' + w.seed)
  const T = cellSize(W)
  const boat = ship(),
    mist = [1, 2, 3].map((i) => cloud(w.seed + i))
  const shades = mist.map((m) => {
    const ctx = surface(m.width, m.height)
    ctx.drawImage(m, 0, 0)
    ctx.globalCompositeOperation = 'source-in'
    pen(ctx).r('#073055', 0, 0, m.width, m.height)
    return ctx.canvas
  })
  const dry = (i: number, j: number) => i >= 0 && i < W && j >= 0 && j < H && tiles[j * W + i] > 1
  const safe = (i: number, j: number) => {
    for (let y = -2; y <= 2; y++) for (let x = -4; x <= 4; x++) if (dry(i + x, j + y)) return false
    return true
  }
  const points = (count: number, pad: number) =>
    Array.from({ length: count }, () => ({
      i: Math.floor(next() * (W + pad * 2) - pad),
      j: Math.floor(next() * (H + pad) - pad * 0.5),
      n: next() * 30,
    }))
  const glints = points(1200, 48).filter(({ i, j }) => !dry(i, j) && !dry(i + 1, j))
  const boats = (w.flow?.seasons ? [] : points(300, 0))
    .filter(({ i, j }) => safe(i, j) && i > 8 && i < W - 8 && Math.abs(j - H / 2) * T < 346)
    .filter(({ i, j }, k, a) => !a.slice(0, k).some((b) => Math.hypot(b.i - i, b.j - j) * T < 210))
    .slice(0, 4)
  const clouds = points(90, 38)
    .filter(
      ({ i, j }) =>
        safe(i, j) &&
        boats.every((b) => Math.hypot(b.i - i, b.j - j) * T > 140) &&
        w.towns.every((t) => Math.hypot(t.x - i, t.y - j) * T > 145),
    )
    .filter(({ i, j }, k, a) => !a.slice(0, k).some((b) => Math.hypot(b.i - i, b.j - j) * T < 150))
  const flocks = points(20, 0)
    .filter(({ i, j }) => safe(i, j))
    .slice(0, 5)
  return (c: C, t: number) => {
    const { r } = pen(c)
    for (const { i, j, n } of glints) {
      const f = Math.sin(t * 1.8 + n)
      if (f > 0) r(f > 0.83 ? '#dafaf388' : '#81dfed44', i * T, j * T, 4 + f * 8, 2)
    }
    for (const { i, j, n } of boats)
      c.drawImage(
        boat,
        Math.round(i * T - 20 + Math.sin(t * 0.16 + n) * 13),
        Math.round(j * T - 38 + Math.sin(t * 2 + n) * 2),
      )
    clouds.forEach(({ i, j, n }, k) => {
      const a = k % 3,
        size = 0.72 + n / 27
      const x = i * T + Math.sin(t * 0.046 + n) * 34 - 54 * size,
        y = j * T - 25
      c.globalAlpha = 0.26
      c.drawImage(shades[a], x + 24, y + 53, 105 * size, 42 * size)
      c.globalAlpha = 0.74
      c.drawImage(mist[a], x, y, 105 * size, 42 * size)
      c.globalAlpha = 1
    })
    for (const { i, j, n } of flocks)
      for (let k = 0; k < 4; k++) {
        const x = i * T + Math.cos(t * 0.2 + n) * 44 + k * 14,
          y = j * T + Math.sin(t * 0.2 + n) * 12 + Math.abs(1 - k) * 9
        const s = Math.sin(t * 4 + k) * 2
        r('#12394888', x + 5, y + 16, 7, 1)
        r('#fffbed', x, y, 3, 2)
        r('#fffbed', x - 3, y + s, 3, 1)
        r('#fffbed', x + 3, y + s, 3, 1)
      }
  }
}
