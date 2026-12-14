import type { World } from '../core/types'
import type { XY } from './travel'
import { peak, pen, rng, surface, type C, type Rand } from './draw'
import { cover, releaseSeason, seasonArt, type SeasonArt, type SeasonFrame } from './seasonArt'

// All positions use the same subcell lattice at every scale. Chunk ownership
// is independent of the viewport, DPR and the simulation's random generator.
const colors = [
  '1b527d',
  '1c5d88',
  '1c6b95',
  '207ea2',
  '2496b2',
  '30b1bf',
  '4dcac5',
  '84dbcd',
  'ceeee0',
  '785945',
  'bc8752',
  'e6b770',
  'f6da95',
  'ffebb0',
  '709649',
  '84aa4e',
  'a3be58',
  'b2cb64',
  'c6d772',
  'd2d980',
  '558854',
  '689950',
  '809b56',
  '98a35c',
  '99906e',
  '77776a',
  '626364',
  '9ca8ae',
  '415c4b',
  '21849b',
  '4cbcca',
  '83d8d2',
  'c3d1d6',
].map((v) => parseInt(v, 16))
const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n))
function fade(px: number, low: number, high: number) {
  const f = clamp((px - low) / (high - low), 0, 1)
  return f * f * (3 - 2 * f)
}
function hash(x: number, y: number, salt: number) {
  let n = Math.imul(x, 0x9e3779b9) ^ Math.imul(y, 0x45d9f3b) ^ salt
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad)
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97)
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296
}
const xy = (i: number, w: number) => [i % w, Math.floor(i / w)]
type Field = {
  w: number
  h: number
  map: Uint8Array
  seed: string
  key: number
  values: Float32Array
  inTown: Int8Array
}
// Six bilinear fields. A small replicated boundary allows branchless sampling.
function prepare(world: World): Field {
  const { width: w, height: h, tiles } = world.map,
    values = new Float32Array((w + 2) * (h + 2) * 6)
  const map = Uint8Array.from(tiles),
    coast = Float32Array.from(map, (k) => (k < 2 ? -18 : 18))
  for (const dir of [1, -1])
    for (let j = 0; j < map.length; j++) {
      const i = dir === 1 ? j : map.length - 1 - j,
        sign = Math.sign(coast[i])
      for (const offset of [1, w - 1, w, w + 1]) {
        const adj = i - offset * dir
        if (adj < 0 || adj >= map.length || Math.abs((i % w) - (adj % w)) > 1) continue
        const d = offset === w || offset === 1 ? 1 : 1.41
        coast[i] =
          sign * Math.min(Math.abs(coast[i]), coast[adj] * sign <= 0 ? d / 2 : Math.abs(coast[adj]) + d)
      }
    }
  const random = rng(world.seed)
  const speck = Float32Array.from(map, () => random() - 0.5)
  function val(u: number, v: number) {
    u = clamp(u, 0, w - 1.001)
    v = clamp(v, 0, h - 1.001)
    const i = Math.floor(u) + Math.floor(v) * w,
      a = u % 1,
      b = v % 1
    return (
      (speck[i] * (1 - a) + speck[i + 1] * a) * (1 - b) + (speck[i + w] * (1 - a) + speck[i + w + 1] * a) * b
    )
  }
  let z = 0
  for (let y = -1; y <= h; y++)
    for (let x = -1; x <= w; x++) {
      const i = clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1),
        g = map[i]
      values[z++] = coast[i] * (w > 200 ? 0.6 : 1) + speck[i] * 0.16
      values[z++] = +(g === 8)
      values[z++] = g <= 2 ? 1 : 0
      values[z++] = g === 5 ? 0.3 : g === 6 ? 1 : g === 7 ? 1.45 : 0
      values[z++] = g === 4 ? 1 : g === 5 ? 0.32 : 0
      values[z++] = speck[i] * 0.44 + val(x / 4, y / 4) * 0.83 + val(x / 15 + 35, y / 15) * 0.72
    }
  const inTown = new Int8Array(map.length)
  return { w, h, map, values, seed: world.seed, key: Math.floor(random() * 0x7fffffff), inTown }
}
function towns(f: Field, w: World) {
  f.inTown.fill(0)
  for (const t of w.towns) {
    for (let dy = -12; dy <= 12; dy++)
      for (let dx = -12; dx <= 12; dx++) {
        const x = t.x + dx,
          y = t.y + dy,
          i = y * f.w + x,
          d = dx * dx + dy * dy
        if (x < 0 || x >= f.w || y < 0 || y >= f.h) continue
        if (d < 30) f.inTown[i] = 1
        if (
          d >= 81 &&
          d <= 138 &&
          t.pop &&
          t.era &&
          f.map[i] === 3 &&
          hash(Math.floor(x / 2), Math.floor(y / 2), f.key) < 0.2 &&
          !f.inTown[i]
        )
          f.inTown[i] = 2
      }
  }
}
// Periodic, smooth small-scale texture. The signs, shelves, forests and
// vegetation positions vary across the whole world; only microtexture repeats.
function texture() {
  const size = 512,
    n = new Float32Array(size * size)
  for (const pitch of [16, 64]) {
    const m = size / pitch,
      weight = pitch === 16 ? 0.45 : 1
    const q = (x: number, y: number) => weight * (hash(x % m, y % m, 134 + pitch) - 0.5)
    for (let u = 0; u < m; u++)
      for (let v = 0; v < m; v++) {
        const tl = q(u, v),
          tr = q(u + 1, v),
          bl = q(u, v + 1),
          br = q(u + 1, v + 1)
        for (let y = 0; y < pitch; y++) {
          const i = (v * pitch + y) * size + u * pitch
          const left = tl + ((bl - tl) * y) / pitch,
            right = tr + ((br - tr) * y) / pitch
          for (let x = 0; x < pitch; x++) n[i + x] += left + ((right - left) * x) / pitch
        }
      }
  }
  return n
}
function pigment(f: Field, x: number, y: number, grain: number, jitter: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    a = x - ix,
    b = y - iy
  const i = ((iy + 1) * (f.w + 2) + ix + 1) * 6,
    j = i + (f.w + 2) * 6,
    v = f.values
  const tl = (1 - a) * (1 - b),
    tr = a * (1 - b),
    bl = (1 - a) * b,
    br = a * b
  const at = (k: number) => v[i + k] * tl + v[i + 6 + k] * tr + v[j + k] * bl + v[j + 6 + k] * br
  const ripple = grain * 0.16 + jitter * 0.015
  const d = at(0) + ripple
  const river = at(1) + ripple * 0.6
  const noise = at(5)
  if (d < 0) {
    const deep = -d + noise * Math.min(3, -d) + grain * 0.09
    if (d > -0.035 || (Math.abs(d + 0.32 + grain * 0.05) < 0.013 && grain > -0.16)) return 8
    return deep < 0.45
      ? 7
      : deep < 1.2
        ? 6
        : deep < 2.2
          ? 5
          : deep < 3.4
            ? 4
            : deep < 4.6
              ? 3
              : deep < 6.3
                ? 2
                : deep < 9
                  ? 1
                  : 0
  }
  if (river > 0.385) return river < 0.422 ? 28 : river < 0.47 ? 31 : river < 0.68 ? 30 : 29
  if (d < 0.06) return 9
  if (d < 0.19) return 10
  if (d < 0.35) return 11
  if (d < 0.6 || at(2) + grain * 0.18 > 0.5) return grain > 0.33 ? 13 : 12
  const elevation = at(3) + ripple,
    wood = at(4)
  if (elevation > 0.22)
    return elevation > 1.4
      ? 32
      : elevation > 1.24
        ? 27
        : elevation > 0.98
          ? 26
          : elevation > 0.76
            ? 25
            : elevation > 0.52
              ? 24
              : noise > 0.05
                ? 23
                : 22
  if (wood + grain * 0.25 > 0.54) return noise < -0.09 ? 20 : 21
  const light = noise - wood * 0.35 + grain * 0.3
  return light < -0.36
    ? 14
    : light < -0.17
      ? 15
      : light < 0.05
        ? 16
        : light < 0.22
          ? 17
          : light < 0.36
            ? 18
            : 19
}

const tints = [
  ['#173f43', '#215849', '#338058', '#63aa5c', '#a9d565'],
  ['#153c41', '#215352', '#337360', '#599670', '#8dbb70'],
  ['#2f503c', '#476137', '#74913a', '#9db843', '#dde671'],
  ['#66422f', '#a25d32', '#d79738', '#efc451', '#fff194'],
  ['#283d4c', '#3f606a', '#578078', '#78a496', '#c5dfb5'],
]
function canopy(c: C, tone: number, a: Rand, dormant = false) {
  const { p, r, o } = pen(c),
    pal = dormant ? ['#244355', '#376055', '#54868c', '#c1dbe0', '#f5fff8'] : tints[tone]
  const tall = tone === 1 || tone === 4 || a() < 0.25
  o('#25464645', 13, 0, 27, 6)
  o('#21364263', 2, -1, 15, 4)
  p('#4a352c', -4, 0, -2, -33, 3, -35, 4, -3, 8, 1, 2, 0, 0, 2)
  r('#8e5c34', -2, -20, 3, 19)
  r('#c78c49', -2, -11, 1, 9)
  if (tall) {
    const h = 55 + a() * 33
    for (let layer = 0; layer < 5; layer++) {
      const y = -13 - h * layer * 0.145,
        d = 22 - layer * 2.9 + a() * 3,
        l = h * 0.39
      p(pal[0], 0, y - l, d, y - 3, 8, y - 2, 12, y + 1, 4, y, 1, y + 4, -4, y, -d, y + 1)
      p(pal[2], 0, y - l, 5, y - 5, 0, y - 7, -7, y, -6, y - 4, -d, y - 2)
      p(pal[3], 0, y - l, -3, y - 10, -9, y - 7, -10, y - 5, -d, y - 2)
      for (let j = 0; j < 12; j++) {
        const k = a()
        r(pal[j % 4 === 0 ? 4 : 2], -d * k * a(), y - l * (1 - k) - 2, 2 + a() * 3, 1)
      }
    }
  } else if (dormant) {
    p('#563f37', -2, -20, -3, -44, 0, -56, 1, -40, 3, -20)
    for (let i = 0; i < 8; i++) {
      const x = (i % 2 ? 1 : -1) * (14 + a() * 12 - i * 0.8)
      const y = -14 - i * 4.6
      const tip = y - (14 + a() * 9)
      p('#563f37', 0, y, x * 0.73, y - 9, x, tip, x * 0.68, y - 13, 0, y - 6)
      p('#614f45', x * 0.53, y - 8, x * 0.39, tip - 3, x * 0.68, y - 10)
      p('#c2dbe6', 0, y - 5, x * 0.68, y - 10, x, tip, x * 0.62, y - 14, 0, y - 8)
      const pad = 3 + 7 * a()
      o('#b2cddf', x * 0.8, tip + 3, pad, 3)
      o('#eefaf7', x * 0.8 - 1, tip + 1, pad * 0.96, 2.5)
      r('#fbfff9', x * 0.8 - pad * 0.67, tip - 2, pad, 2)
    }
    r('#dfeee9', -4, -5, 4, 5)
  } else {
    for (const [x, y, u] of [
      [1, -25, 18],
      [13, -31, 14],
      [-13, -29, 13],
      [1, -43, 21],
      [-15, -44, 14],
      [4, -51, 14],
    ]) {
      const sy = y - Math.floor(a() * 5)
      o(pal[0], x, sy, u, u * 0.85)
      o(pal[1], x - 1, sy - 3, u, u * 0.77)
      o(pal[2], x - 3, sy - 5, u * 0.92, u * 0.7)
      o(pal[3], x - 6, sy - u * 0.55, u * 0.62, u * 0.43)
      for (let j = 0; j < 28; j++) {
        const q = a() * 6.28,
          l = Math.sqrt(a()) * u
        const xx = Math.cos(q) * l,
          yy = Math.sin(q) * l
        const shade = clamp(Math.round(2.1 - (1.25 * yy) / u - (0.73 * xx) / u + a() - 0.48), 0, 4)
        r(pal[shade], x + xx - 3, sy + yy * 0.79 - 3, 3 + a() * 5, 1 + a() * 2)
      }
    }
  }
}
type Glyph = { img: HTMLCanvasElement; x: number; y: number }
function sprite(kind: number, variant: number, dormant = false): Glyph {
  const a = rng(kind + ':' + variant),
    mountain = kind === 6 || kind === 7,
    grain = kind === 12
  const size = mountain ? 412 : grain ? 164 : kind === 5 ? 120 : kind < 5 ? 86 : 64
  const oY = mountain ? 210 : grain ? 151 : kind === 5 ? 58 : kind < 5 ? 110 : 28
  const c = surface(size, oY + (mountain ? 22 : 12))
  c.translate(size / 2, oY)
  const { r, p, o } = pen(c)
  if (kind < 5) canopy(c, kind, a, dormant)
  else if (mountain) {
    c.scale(2.55, 2.7)
    peak(c, 0, 0, kind === 7, a, false, dormant)
  } else if (kind === 5) {
    c.scale(1.25, 1.23)
    peak(c, 0, 0, false, a, false, dormant)
  } else if (kind === 8 || kind === 9) {
    for (let k = 0; k < 5; k++) {
      const x = a() * 32 - 16,
        y = -8 + k * 2,
        radius = 3 + a() * 7
      const cold = kind === 9
      o('#32404d46', x + 4, y, radius + 4, 3)
      p(
        '#4b4751',
        x - radius,
        y,
        x - radius * 0.6,
        y - radius,
        x + 5,
        y - radius - 2,
        x + radius + 2,
        y - 2,
        x + 4,
        y + 2,
      )
      p(
        cold ? '#809097' : '#a08c71',
        x - radius,
        y,
        x - radius * 0.65,
        y - radius,
        x + 5,
        y - radius - 2,
        x + 2,
        y - 3,
      )
      p(
        cold ? '#d9dede' : '#e6c591',
        x - radius * 0.7,
        y - radius,
        x,
        y - radius - 3,
        x + 6,
        y - radius - 1,
        x - 4,
        y - radius * 0.6,
      )
    }
  } else if (kind === 13) {
    o('#193f4359', 3, 2, 16, 2.6)
    for (let i = 0; i < 14; i++) {
      const x = a() * 18 - 9,
        y = a() * 6 - 2,
        h = 6 + 13 * a(),
        k = x + (a() - 0.5) * 6 + x * 0.4
      p(i % 2 ? '#506433' : '#b4bf55', x, y, x - 1, y - 5, k, y - h, x + 2, y - 3)
      if (i % 4 === 0) {
        r('#726139', x, y - h, 1, h)
        r('#754832', x - 1, y - h - 4, 3, 6)
        r('#dfab5d', x - 1, y - h - 4, 1, 4)
      }
    }
  } else if (kind === 14) {
    for (let i = 0; i < 4; i++) {
      const x = a() * 24 - 12,
        y = a() * 11 - 8,
        u = 3 + a() * 6
      o('#19526ca8', x + 2, y + 2, u + 2, u * 0.5 + 1)
      o('#46774d', x, y, u + 1, u * 0.54)
      o('#74af60', x - 0.6, y - 1, u, u * 0.49)
      r('#b3da79', x - u * 0.6, y - u * 0.42, 4, 1)
      p('#31655a', x, y, x + u, y - 1, x + u, y + 2)
      if (i === 3 && variant % 2 === 0) {
        p('#ffa5a5', x - 6, y - 6, x, y - 2, x + 5, y - 6, x + 4, y - 1, x, y + 1, x - 4, y)
        r('#ffecdc', x - 3, y - 5, 6, 3)
        r('#ffb83f', x - 1, y - 4, 2, 2)
      }
    }
  } else if (kind === 15) {
    for (let i = 0; i < 14; i++) {
      const x = a() * 40 - 20,
        y = a() * 14 - 7
      r('#c1935d', x, y, 2 + a() * 4, 1.2)
      r('#ffe5ad', x, y - 1, 3, 1)
    }
    if (variant % 3 === 0) {
      p('#ba6137', 0, -7, 1, -2, 7, -4, 3, 0, 6, 4, 0, 2, -5, 5, -3, 0, -7, -3, -1, -2)
      p('#fa9356', 0, -8, 1, -3, 7, -5, 2, -1, 5, 2, 0, 1, -5, 4, -2, -1, -7, -4, -2, -3)
      r('#ffe4a2', -2, -3, 2, 2)
    }
  } else if (kind === 12 && dormant) {
    r('#927b6a', -75, -141, 150, 143)
    for (let y = -138; y < 0; y += 10) {
      r('#a5c0cf', -72, y, 144, 10)
      r('#dce9ee', -72, y, 144, 8)
      r('#f3faf3', -72, y, 144, 3)
      for (let x = -68; x <= 67; x += 7)
        if (a() < 0.64) r('#998870', x, y + 6, 2, 3)
    }
    for (let x = -74; x <= 74; x += 37) {
      r('#734933', x, -5, 3, 8)
      r('#fffefb', x - 1, -7, 5, 3)
    }
  } else if (kind === 12) {
    // Small parcels, paths, sheaves and corner posts.
    const gold = variant % 3 !== 0
    r('#967548', -75, -141, 150, 143)
    r(gold ? '#b68343' : '#759043', -72, -136, 144, 134)
    for (let y = -134; y < 0; y += 10) {
      r(gold ? '#d89b3d' : '#93af43', -71, y, 142, 7)
      for (let x = -68; x <= 67; x += 3) {
        const base = y + Math.floor(a() * 4)
        r(gold ? '#efbf54' : '#b3ce60', x, base - 2, 2, 6)
        r(gold ? '#ffde78' : '#d8e576', x - 1, base - 3, 3, 3)
        if (a() > 0.6) r('#fff1a7', x, base - 4, 1, 2)
      }
    }
    r('#dfba76', -74, -2, 146, 3)
    for (let x = -74; x <= 74; x += 37) {
      r('#734933', x, -5, 3, 8)
      r('#f5cf86', x - 1, -7, 4, 2)
    }
  } else if (dormant) {
    for (let i = 0; i < 5; i++) {
      const x = a() * 26 - 13, y = a() * 12 - 7
      r('#a5bcc3', x, y, 5, 2)
      r('#feffef', x - 1, y - 1, 5, 2)
      if (a() < 0.39) r('#8c866f', x + 2, y - 3, 1, 3)
    }
  } else {
    for (let j = 0; j < (kind === 10 ? 11 : 8); j++) {
      const x = a() * 26 - 13,
        y = a() * 12 - 7
      r('#577a40', x, y - 4, 1, 5)
      r('#739447', x - 2, y - 2, 2, 2)
      if (kind === 10) {
        const flower = ['#fff3b9', '#f89684', '#ba8ce5', '#f2c454'][variant % 4]
        r(flower, x - 2, y - 6, 5, 3)
        r('#fff7cf', x - 1, y - 7, 2, 2)
        r('#a66140', x, y - 5, 1, 1)
      } else r('#d5df70', x + 1, y - 4, 1, 4)
    }
  }
  return { img: c.canvas, x: -size / 2, y: -oY }
}
type Stamp = { kind: number; variant: number; x: number; y: number; s: number }
function scatter(f: Field, x: number, y: number, list: Stamp[], density: number) {
  const k = x + y * f.w,
    g = f.map[k],
    city = f.inTown[k]
  if (g <= 1) return
  const key = Math.imul(x + 17019, y + 6761) ^ f.key
  const v = (n: number) => hash(x, y, key + n)
  const add = (kind: number, dx: number, dy: number, s = 1) => {
    list.push({
      kind,
      x: x + dx,
      y: y + dy,
      s,
      variant: Math.floor(v(Math.floor(dx * 231 + dy * 917) + 49) * 8),
    })
  }
  if (city === 2) {
    add(12, 0, 0.35)
    return
  }
  if (!city && g >= 5 && g <= 7) {
    if (g === 7 || g === 6 || v(3) < 0.4)
      add(g, v(41) * 0.62 - 0.31, 0.46 - v(23) * 0.61, 0.77 + 0.33 * v(19))
    if (v(23) < 0.65) add(g === 7 ? 6 : 5, v(74) * 0.86 - 0.43, -v(5) * 0.23, 0.65 + 0.55 * v(77))
  }
  const color = hash(x >> 2, y >> 2, f.key)
  const tone = g > 5 ? 4 : color < 0.08 ? 3 : color < 0.34 ? 1 : color > 0.9 ? 2 : 0
  const count = g === 4 ? 20 : g === 3 ? 11 : g === 8 ? 7 : g === 2 ? 4 : 9
  for (let i = 0; i < count; i++) {
    const n = 47 * i
    const dx = v(n) - 0.5,
      dy = v(n + 1) - 0.5
    const p = pigment(f, x + dx, y + dy, 0, 0)
    const decide = v(n + 2)
    if (p <= 10 || (p >= 28 && p <= 31)) {
      if (density >= 20 && p === 28) add(13, dx, dy)
      if (density >= 20 && p === 30 && decide > 0.82) add(14, dx, dy)
      continue
    }
    if (g === 2 && decide > 0.4) {
      if (density >= 20 && p <= 13) add(15, dx, dy)
      continue
    }
    const tall =
      !city &&
      decide < (g === 4 ? 0.77 : g === 3 ? 0.045 : g === 5 ? 0.21 : g === 6 ? 0.06 : 0) &&
      p >= 14 &&
      p < 27
    const kind = tall
      ? v(n + 3) > 0.83 && tone !== 4
        ? 2
        : tone
      : g === 7
        ? 9
        : p <= 13 || p >= 24 || (g === 5 && decide > 0.6)
          ? 8
          : decide < (city === 1 ? 0.18 : 0.33)
            ? 10
            : 11
    if (kind >= 10 && density < 20) continue
    const s = (v(n + 4) * 0.42 + 0.74) * (kind === 8 && g === 2 ? 0.63 : 1)
    add(kind, dx, dy, s)
  }
}
const side = 192
type Chunk = { img: HTMLCanvasElement; size: number; x: number; y: number; season?: SeasonArt }
type Projection = (x: number, y: number) => XY
function animated(
  c: C,
  f: Field,
  point: Projection,
  px: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  time: number,
  season?: SeasonFrame,
) {
  if (px < 42) return
  const s = px / 192,
    old = c.globalAlpha
  c.globalAlpha *= fade(px, 42, 90)
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = x + y * f.w,
        g = f.map[i]
      if (g === 8 || g < 2) {
        for (let n = 0; n < 8; n++) {
          const a = hash(x, y, f.key + n * 23)
          const light = Math.max(0.02, Math.cos(time * 1.7 + a * 129))
          if (light < 0.08) continue
          const q = hash(y, x, f.key + n * 37)
          const dx = (a - 0.5) * 0.78 + Math.sin(time * 0.7 + q) * 0.026,
            dy = (q - 0.5) * 0.8
          const wet = pigment(f, x + dx, y + dy, 0, 0)
          if (wet >= 8 && !(wet === 29 || wet === 30)) continue
          const p = point(x + dx, y + dy)
          c.fillStyle = wet > 5 ? '#ecfff0a8' : '#a2f6ed83'
          c.fillRect(Math.round(p.x), Math.round(p.y), Math.ceil((13 + 6 * q) * s * light), Math.ceil(s))
          if (light > 0.7) c.fillRect(p.x + 6 * s, p.y + 3 * s, 7 * s, Math.ceil(s))
        }
        continue
      }
      if (f.inTown[i] === 1) continue
      const h = hash(x, y, f.key)
      if (g === 3 && h < 0.42) {
        // Meadow butterflies are scenic, not additional simulated individuals.
        const growth = season ? season.at(x, y).growth : 1
        if (growth < 0.005) continue
        const strength = c.globalAlpha
        c.globalAlpha *= growth
        const cloud = time * 0.65 + h * 212
        const p = point(x + Math.sin(cloud) * 0.21, y + Math.sin(cloud * 2) * 0.11)
        const wing = Math.abs(Math.cos(cloud * 8)) * 4 + 1
        c.fillStyle = '#6c753f67'
        c.fillRect(p.x + 5 * s, p.y + 11 * s, 9 * s, 2 * s)
        c.fillStyle = h < 0.2 ? '#f8e9a0' : '#ec703c'
        for (const side of [-1, 1]) {
          c.fillRect(p.x, p.y - 2 * s, side * wing * s, 3 * s)
          c.fillRect(p.x + side * wing * 0.45 * s, p.y - 3 * s, side * wing * 0.55 * s, s)
          c.fillRect(p.x, p.y + s, side * wing * 0.72 * s, 2 * s)
        }
        c.fillStyle = h < 0.2 ? '#fffef1' : '#ffcf77'
        c.fillRect(p.x - wing * s, p.y - 2 * s, (wing * 2 + 1) * s, s)
        c.fillStyle = '#4e4053'
        c.fillRect(p.x, p.y - 2 * s, s, 5 * s)
        c.globalAlpha = strength
      } else if ((g === 2 || g >= 5) && h < 0.095) {
        const q = time * 0.5 + h * 125
        const p = point(x + Math.cos(q) * 0.54, y + Math.sin(q) * 0.17 - 0.3)
        const lift = Math.cos(q * 5) * 5
        c.save()
        c.translate(p.x, p.y)
        c.scale(s, s)
        const { p: poly, r } = pen(c)
        poly(
          '#fffbe8',
          0,
          1,
          -3,
          0,
          -8,
          -lift,
          -14,
          -lift - 1,
          -7,
          -lift - 2,
          0,
          -2,
          6,
          -lift - 2,
          13,
          -lift,
          7,
          -lift,
          3,
          0,
        )
        r('#415260', -1, 1, 3, 2)
        c.restore()
      }
    }
  c.globalAlpha = old
}
/** A lazy atlas of three resolutions. The fixed memory cap does not depend
 * on world dimensions, viewport, zoom or how far a camera has travelled. */
export function detailTerrain() {
  let field: Field | undefined,
    micro: Float32Array | undefined,
    settlements = ''
  const chunks = new Map<number, Chunk>(),
    brushes = new Map<number, Glyph>()
  const reveal = new Map<number, number>()
  function release(img: HTMLCanvasElement) {
    img.width = img.height = 1
  }
  function flush() {
    for (const entry of chunks.values()) {
      release(entry.img)
      releaseSeason(entry.season)
    }
    chunks.clear()
    reveal.clear()
  }
  function clear() {
    flush()
    for (const s of brushes.values()) release(s.img)
    brushes.clear()
    field = undefined
    micro = undefined
    settlements = ''
  }
  function invalidate(left: number, top: number, right: number, bottom: number) {
    for (const [id, k] of chunks)
      if (k.x <= right && k.y <= bottom && k.x + k.size >= left && k.y + k.size >= top) {
        release(k.img)
        releaseSeason(k.season)
        chunks.delete(id)
      }
  }
  function update(w: World) {
    const { width, height, tiles } = w.map
    if (!field || field.seed !== w.seed || field.w !== width || field.h !== height) {
      flush()
      field = prepare(w)
      settlements = ''
    } else {
      // Compare tile values instead of object identity. Workers may send new
      // wrappers for unchanged maps; in-place edits also have to invalidate.
      let l = width,
        t = height,
        r = -1,
        b = -1
      for (let i = 0; i < tiles.length; i++)
        if (tiles[i] !== field.map[i]) {
          const [x, y] = xy(i, width)
          const margin = tiles[i] < 2 !== field.map[i] < 2 ? 20 : 3
          l = Math.min(l, x - margin)
          r = Math.max(r, x + margin)
          t = Math.min(t, y - margin)
          b = Math.max(b, y + margin)
        }
      if (r >= 0) {
        invalidate(l, t, r, b)
        const before = field.inTown
        field = prepare(w)
        field.inTown = before
        settlements = ''
      }
    }
    const townsKey = w.towns.map((t) => t.x + ',' + t.y + ',' + Number(t.pop > 0 && t.era > 0)).join('/')
    if (townsKey !== settlements) {
      const old = field.inTown.slice()
      towns(field, w)
      let l = width,
        t = height,
        r = -1,
        b = -1
      for (let i = 0; i < old.length; i++)
        if (old[i] !== field.inTown[i]) {
          const [x, y] = xy(i, width)
          l = Math.min(l, x - 2)
          r = Math.max(r, x + 2)
          t = Math.min(t, y - 2)
          b = Math.max(b, y + 2)
        }
      if (r >= 0) invalidate(l, t, r, b)
      settlements = townsKey
    }
    return field
  }
  function bake(f: Field, left: number, top: number, size: number, seasonal: boolean): Chunk {
    const density = side / size,
      c = surface(side, side),
      mix = micro!
    const data = c.createImageData(side, side)
    const x0 = left - 0.5,
      y0 = top - 0.5
    let i = 0
    for (let j = 0; j < side; j++) {
      const y = y0 + (j + 0.5) / density,
        iy = Math.floor(y * 192)
      for (let k = 0; k < side; k++) {
        const x = x0 + (k + 0.5) / density,
          ix = Math.floor(x * 192)
        if (x >= f.w - 0.5 || y >= f.h - 0.5) {
          i += 4
          continue
        }
        const noise = mix[(ix & 511) + ((iy & 511) << 9)],
          dot = hash(ix, iy, f.key) - 0.5
        const p = pigment(f, x, y, noise, dot)
        const col = colors[p]
        // Elongate wavelets horizontally; grass is mottled, not checkerboard.
        const ocean = p < 9 || p === 30 || p === 29
        const rip = ocean ? mix[((ix * 3) & 511) + (((iy * 12 + ix) & 511) << 9)] : 0
        const shade = ocean ? rip * 19 + noise * 5 + dot * 4 + (rip > 0.36 ? 14 : 0) : noise * 17 + dot * 8
        data.data[i++] = (col >> 16) + shade
        data.data[i++] = ((col >> 8) & 255) + shade
        data.data[i++] = (col & 255) + shade
        data.data[i++] = 255
      }
    }
    c.putImageData(data, 0, 0)
    // Include neighbours for objects straddling chunk boundaries. Identical
    // stable layering on both sides prevents chopped trees and mountain seams.
    const all: Stamp[] = []
    for (let y = Math.max(0, top - 1); y < Math.min(f.h, top + size + 2); y++)
      for (let x = Math.max(0, left - 2); x < Math.min(f.w, left + size + 2); x++)
        scatter(f, x, y, all, density)
    all.sort((a, b) => a.y - b.y || a.x - b.x)
    function stamps(canvas: C, dormant: boolean) {
      canvas.imageSmoothingEnabled = density < 192
      for (const a of all) {
        const key = a.kind * 8 + a.variant + (dormant ? 128 : 0)
        let glyph = brushes.get(key)
        if (!glyph) {
          glyph = sprite(a.kind, a.variant, dormant)
          brushes.set(key, glyph)
        }
        const scale = (density * a.s) / 192
        const x = Math.round((a.x - x0) * density + glyph.x * scale),
          y = Math.round((a.y - y0) * density + glyph.y * scale)
        const w = Math.ceil(glyph.img.width * scale),
          h = Math.ceil(glyph.img.height * scale)
        if (x < side && y < side && x + w > 0 && y + h > 0) canvas.drawImage(glyph.img, x, y, w, h)
      }
    }
    stamps(c, false)
    const season = seasonal ? seasonArt(c.canvas, true, side, data) : undefined
    if (season) stamps(season.winter.getContext('2d')!, true)
    return { img: c.canvas, size, x: left, y: top, season }
  }
  let settled = true
  function draw(c: C, w: World, point: Projection, px: number, width: number, height: number, time: number, season?: SeasonFrame) {
    settled = true
    if (px <= 12 || width <= 0 || height <= 0) return
    const deadline = performance.now() + 7
    const before = field
    const f = update(w)
    if (before !== field && performance.now() > deadline) {
      settled = false
      return
    }
    const first = !micro
    micro ??= texture()
    if (first && performance.now() > deadline) {
      settled = false
      return
    }
    const origin = point(0, 0)
    const x0 = clamp(Math.floor(-origin.x / px + 0.5), 0, f.w - 1),
      x1 = clamp(Math.ceil((width - origin.x) / px - 0.5), 0, f.w - 1)
    const y0 = clamp(Math.floor(-origin.y / px + 0.5), 0, f.h - 1),
      y1 = clamp(Math.ceil((height - origin.y) / px - 0.5), 0, f.h - 1)
    const dpr = c.getTransform().a || 1
    const snap = (v: number) => Math.round(v * dpr) / dpr
    c.save()
    c.imageSmoothingEnabled = false
    const base = c.globalAlpha
    // Large viewports use the coarser level for a little longer so that a
    // visible atlas fits the LRU even on a 4K monitor at browser zoom-out.
    const area = Math.sqrt((width * height) / 180)
    let baked = false
    function layer(size: number, start: number, span: number) {
      const low = Math.max(start, area / size)
      if (px < low * 0.9) return
      const wanted = fade(px, low, low + span)
      const cells: { x: number; y: number; key: number; k?: Chunk }[] = []
      const missing: typeof cells = []
      for (let y = Math.floor(y0 / size) * size; y <= y1; y += size)
        for (let x = Math.floor(x0 / size) * size; x <= x1; x += size) {
          const key = (y * f.w + x) * 32 + size
          const cell = { x, y, key, k: chunks.get(key) }
          cells.push(cell)
          if (!cell.k || (season && !cell.k.season)) missing.push(cell)
        }
      // Prioritise tiles near the zoom focus. Eviction and iteration order
      // cannot affect pixels or positions, only when the new detail fades in.
      const distance = ({ x, y }: XY) =>
        (x + size / 2 - (x0 + x1) / 2) ** 2 + (y + size / 2 - (y0 + y1) / 2) ** 2
      if (missing.length) missing.sort((a, b) => distance(a) - distance(b))
      let unseen = missing.length
      for (const cell of missing) {
        if (baked && performance.now() > deadline) break
        if (cell.k) release(cell.k.img)
        cell.k = bake(f, cell.x, cell.y, size, !!season)
        baked = true
        unseen--
      }
      // Avoid a patchwork when first revealing a new layer. Keep the lower
      // resolution visible until the batch is ready or while a pan loads edges.
      if (missing.length === cells.length && unseen > 0) reveal.delete(size)
      if (!reveal.has(size) && unseen === 0) reveal.set(size, time)
      if (unseen && wanted) settled = false
      const started = reveal.get(size)
      // The world clock freezes while paused. Reveal completed batches
      // immediately in continuous worlds, without advancing ambient time.
      const show =
        started === undefined ? 0 : w.flow || time === 0 || time < started ? 1 : fade(time - started, 0, 0.18)
      if (wanted && show < 1) settled = false
      c.globalAlpha = base * wanted * show
      for (const { k, key, x, y } of cells) {
        if (!k) continue
        chunks.delete(key)
        chunks.set(key, k)
        if (!show || !wanted) continue
        const sx = snap(origin.x + (x - 0.5) * px),
          sy = snap(origin.y + (y - 0.5) * px)
        const sw = snap(origin.x + (x + size - 0.5) * px) - sx,
          sh = snap(origin.y + (y + size - 0.5) * px) - sy
        c.drawImage(k.img, sx, sy, sw, sh)
        if (season && k.season)
          cover(c, k.season, season.land(y + (size - 1) / 2), sx, sy, sw, sh)
      }
    }
    layer(16, 12, 20)
    layer(4, 34, 29)
    layer(1, 136, 72)
    c.globalAlpha = base
    animated(c, f, point, px, x0, x1, y0, y1, time, season)
    c.restore()
    while (chunks.size > (season ? 256 : 384)) {
      const [id, entry] = chunks.entries().next().value!
      release(entry.img)
      releaseSeason(entry.season)
      chunks.delete(id)
    }
  }
  return { draw, clear, settled: () => settled }
}
