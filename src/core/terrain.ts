import { mix } from './random'

export interface Terrain {
  width: number
  height: number
  /** Row-major. Sea, shelf, beach, meadow, forest, hills, mountains, peaks, river. */
  tiles: number[]
}

const W = 144,
  H = 96

function blend(a: number, b: number, t: number) {
  return a + (b - a) * t * t * (3 - 2 * t)
}

function field(seed: number) {
  const point = (x: number, y: number) =>
    mix(seed ^ Math.imul(x, 0x1f1f1f1f) ^ Math.imul(y, 0x5cab03ab)) / 2147483648 - 1
  return (u: number, v: number, size: number) => {
    const x = u / size,
      y = v / size,
      i = Math.floor(x),
      j = Math.floor(y)
    return blend(
      blend(point(i, j), point(i + 1, j), x - i),
      blend(point(i, j + 1), point(i + 1, j + 1), x - i),
      y - j,
    )
  }
}

function oval(x: number, y: number, w: number, h: number) {
  return (1 - Math.sqrt((x / w) ** 2 + (y / h) ** 2)) * Math.min(w, h)
}

export function buildTerrain(seed: number): Terrain {
  const n = field(seed)
  const tiles: number[] = []
  const relief: number[] = []
  // Warped land masses leave bays and straits between the headlands.
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x + 9 * n(x, y, 18) + 2 * n(x, y, 5)
      const v = y + 7 * n(x, y + 200, 17) + 2 * n(x + 400, y, 6)
      const mainland = Math.max(
        oval(u - 69, v - 47, 52, 25),
        oval(u - 38, v - 33, 23, 19),
        oval(u - 46, v - 62, 15, 18),
        oval(u - 101, v - 35, 26, 17),
        oval(u - 84, v - 28, 12, 15),
        oval(u - 101, v - 62, 21, 19),
      )
      const islands = Math.max(
        oval(u - 14, v - 65, 5, 8),
        oval(u - 25, v - 78, 4, 3),
        oval(u - 61, v - 10, 6, 3),
        oval(u - 126, v - 14, 5, 4),
        oval(u - 133, v - 54, 4, 7),
        oval(u - 73, v - 84, 6, 4),
      )
      const coast = Math.min(
        x - 4,
        W - 5 - x,
        y - 4,
        H - 5 - y,
        Math.max(mainland, islands) + 2 * n(x, y, 4) + n(x, y, 1.6),
      )
      const ridge = 11 - Math.abs(v - (45 + (u - 72) * 0.21)) - Math.abs(u - 72) * 0.065
      const mountain = Math.max(ridge, oval(u - 89, v - 31, 7, 14), oval(u - 45, v - 63, 6, 9))
      const elevation = Math.min(coast, mountain + 5 * n(x, y, 8) + 2 * n(x, y, 3))
      const woods = n(x + 300, y, 10) + 0.48 * n(x, y, 3) + 0.2 * n(x, y, 1)
      relief.push(elevation)
      tiles.push(
        coast < -3
          ? 0
          : coast < 0
            ? 1
            : coast < 0.85
              ? 2
              : elevation > 9.3
                ? 7
                : elevation > 5.6
                  ? 6
                  : elevation > 2.8
                    ? 5
                    : woods > 0.13
                      ? 4
                      : 3,
      )
    }
  }

  // Carve cardinally connected channels on alternating sides of the main divide.
  // Each row advances toward the sea. An existing channel is a valid outlet.
  for (let r = 0; r < 7; r++) {
    const center = 35 + r * 12
    const direction = r % 2 ? -1 : 1
    let source = 0
    for (let y = 22; y < 70; y++) {
      for (let x = center - 4; x <= center + 4; x++) {
        const i = y * W + x
        if (relief[i] > relief[source]) source = i
      }
    }
    let x = source % W,
      y = Math.floor(source / W)
    const bend = (v: number) => 6 * n(r * 77, v, 9) + 2 * n(r * 111, v, 4)
    const start = x - bend(y),
      slope = (center - 72) / 88 + 0.32 * n(r, 28, 1)
    const carve = () => {
      const i = y * W + x
      if (tiles[i] < 2 || tiles[i] === 8) return false
      tiles[i] = 8
      return true
    }
    river: for (let row = 1; row < H; row++) {
      y += direction
      if (!carve()) break
      const target = Math.round(start + row * slope + bend(y))
      while (x !== target) {
        x += Math.sign(target - x)
        if (!carve()) break river
      }
    }
  }
  return { width: W, height: H, tiles }
}

export function siteFor(map: Terrain, id: number) {
  const cx = id % 2 ? 100 : 40,
    cy = id < 2 ? 29 : 66
  const at = (x: number, y: number) => map.tiles[x + y * W]
  let best = -Infinity
  let position = { x: cx, y: cy }
  for (let y = cy - 11; y <= cy + 11; y++) {
    for (let x = cx - 16; x <= cx + 16; x++) {
      if (at(x, y) !== 3 && at(x, y) !== 4) continue
      let water = 0
      for (let j = y - 3; j <= y + 3; j++) {
        for (let i = x - 3; i <= x + 3; i++) {
          if (at(i, j) === 8) water = 95
          else if (at(i, j) <= 1) water = Math.max(water, 37)
        }
      }
      const score = water - (cx - x) ** 2 - (cy - y) ** 2 - (at(x, y) === 4 ? 24 : 0)
      if (score > best) {
        best = score
        position = { x, y }
      }
    }
  }
  const { x, y } = position
  if (best === -Infinity) map.tiles[x + y * W] = 3
  const count = Array<number>(9).fill(0)
  for (let j = y - 5; j <= y + 5; j++) {
    for (let i = x - 5; i <= x + 5; i++) count[at(i, j)]++
  }
  const site = count[8] ? '河谷' : count[1] ? '海湾' : count[4] > 38 ? '林间' : '平原'
  const fertility = 91 + Math.floor(count[3] / 8) + (count[8] ? 6 : 0)
  const capacity = 85 + count[3] + Math.floor((count[4] + count[1]) / 2)
  return { x, y, site, fertility, capacity }
}
