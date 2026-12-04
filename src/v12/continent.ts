import type { Terrain } from './terrain'
import { mix, hash } from './random'

const N = 256

function noise(seed: number) {
  const f = (i: number, j: number) =>
    mix(seed ^ Math.imul(i, 1911527) ^ Math.imul(j, 7916387)) / 2147483648 - 1
  const blend = (a: number, b: number, v: number) => a + (b - a) * v * v * (3 - 2 * v)
  return (x: number, y: number, s = 1) => {
    const i = Math.floor(x / s),
      j = Math.floor(y / s),
      u = x / s - i,
      v = y / s - j
    return blend(blend(f(i, j), f(i + 1, j), u), blend(f(i, j + 1), f(i + 1, j + 1), u), v)
  }
}

const hub = (map: Terrain, id: number) => [
  Math.round(map.width * (id % 2 ? 0.7 : 0.29)),
  Math.round(map.height * (id < 2 ? 0.385 : 0.615)),
]

// Four climate regions share a warped watershed. Their radii, central straits
// and off-shore shelves vary independently by seed.
export function continent(seed: string): Terrain {
  const map = { width: N, height: N, tiles: Array<number>(N * N).fill(0) }
  const { tiles } = map
  const n = noise(hash(seed)),
    relief = new Float32Array(N * N)
  const shape = (x: number, y: number, a: number, b: number, rx: number, ry: number) =>
    (1 - Math.sqrt(((x - a) / rx) ** 2 + ((y - b) / ry) ** 2)) * Math.min(rx, ry)
  const land = Array.from({ length: 4 }, (_, k) => [...hub(map, k), 46 + n(k, 1) * 12, 32 + n(k, 5) * 10])
  land.push([129, 127, 78 + n(0, 45) * 38, 33 + n(1, 45) * 18])
  for (let k = 0; k < 20; k++) {
    land.push([128 + 115 * n(k, 20), 128 + 79 * n(k, 22), 9 + n(k, 27) * 5, 7 + n(k, 30) * 4])
  }
  const divide = n(11, 31) * 0.23
  for (let y = 18; y < N - 18; y++)
    for (let x = 0; x < N; x++) {
      const u = x + 14 * n(x, y, 34) + 5 * n(x, y, 12)
      const v = y + 13 * n(x, y + 300, 32) + 4 * n(x + 772, y, 10)
      let d = -100
      for (const [a, b, rx, ry] of land) d = Math.max(d, shape(u, v, a, b, rx, ry))
      const coast = Math.min(d + 3.4 * n(x, y, 7) + 1.45 * n(x, y, 2.5), x - 6, N - 7 - x)
      const ridge = 19 - Math.abs(v - 127 - (u - 128) * divide) - Math.abs(u - 128) * 0.076
      const h = Math.min(
        coast,
        Math.max(ridge, shape(u, v, 92, 147, 12, 26), shape(u, v, 147, 107, 18, 22)) +
          8 * n(x, y, 16) +
          3 * n(x, y, 5),
      )
      const woods = n(x + 338, y, 15) + 0.55 * n(x + 40, y, 5) + 0.22 * n(x, y, 2.3)
      const i = x + y * N
      relief[i] = h
      tiles[i] =
        coast < -5
          ? 0
          : coast < 0
            ? 1
            : coast < 1.65
              ? 2
              : h > 15.7
                ? 7
                : h > 9
                  ? 6
                  : h > 4.5
                    ? 5
                    : woods > 0.1
                      ? 4
                      : 3
    }
  for (let r = 0; r < 9; r++) {
    const start = 50 + 19 * r,
      dy = r % 2 ? -1 : 1
    let tip = 0
    for (let j = 87; j <= 163; j++)
      for (let i = start - 6; i <= start + 6; i++) if (relief[j * N + i] > relief[tip]) tip = j * N + i
    if (!tip) continue
    let x = tip % N,
      y = tip >> 8
    const drift = (y: number) => n(r * 69, y, 17) * 10 + n(r * 96, y, 7) * 4
    const from = x - drift(y),
      slope = (x - 128) / 150 + n(r, 14) * 0.3
    river: for (let row = 1; row < 110; row++) {
      y += dy
      const target = Math.round(from + drift(y) + slope * row)
      while (true) {
        const i = y * N + x
        if (tiles[i] < 2 || tiles[i] === 8) break river
        tiles[i] = 8
        if (x === target) break
        x += Math.sign(target - x)
      }
    }
  }
  return map
}

export function siteAt(map: Terrain, id: number, x?: number, y?: number) {
  const { width: W, height: H, tiles } = map
  const at = (x: number, y: number) => (x >= 0 && x < W && y >= 0 && y < H ? tiles[y * W + x] : 0)
  const [a, b] = hub(map, id)
  if (x === undefined || y === undefined) {
    let best = -Infinity
    x = a
    y = b
    for (let j = b - 20; j <= b + 20; j++)
      for (let i = a - 25; i <= a + 25; i++) {
        if (at(i, j) !== 3 && at(i, j) !== 4) continue
        let water = 0
        for (let u = i - 4; u <= i + 4; u++)
          for (let v = j - 4; v <= j + 4; v++) {
            const k = at(u, v)
            if (k === 8) water = 200
            if (k === 1) water = Math.max(85, water)
          }
        const score = water - (a - i) ** 2 - (b - j) ** 2 - (at(i, j) === 4 ? 40 : 0)
        if (score > best) {
          best = score
          x = i
          y = j
        }
      }
    if (!isFinite(best)) tiles[y * W + x] = 3
  }
  const count = Array<number>(9).fill(0)
  for (let j = y - 5; j <= y + 5; j++) for (let i = x - 5; i <= x + 5; i++) count[at(i, j)]++
  const site = count[8] ? '河谷' : count[1] ? '海湾' : count[4] > 38 ? '林间' : '平原'
  return {
    x,
    y,
    site,
    fertility: 91 + Math.floor(count[3] / 8) + (count[8] ? 6 : 0),
    capacity: 85 + count[3] + Math.floor((count[4] + count[1]) / 2),
  }
}
