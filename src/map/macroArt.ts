import { pen, type C } from './draw'
import { machine } from './grounds'
import type { Town } from '../core/types'

const ink = '#233345',
  dark = '#3b3840',
  earth = '#81503b',
  oak = '#b97742',
  sun = '#ffc469',
  cream = '#ffecb4'
const pine = '#23605e',
  moss = '#279083',
  frost = '#88e7ce',
  shadow = '#161f3640'
const steel = '#71869b',
  slate = '#3f596c',
  rim = '#a4bdc0',
  copper = '#e88a42',
  rose = '#aa4b38'

function gear(c: C, x: number, y: number, r: number, angle: number, lit: boolean) {
  const p = pen(c, x, y)
  const band = lit ? sun : '#768591',
    shine = lit ? '#fff4b7' : '#aab7ba'
  p.o(ink, 0, 1, r + 2, r + 2)
  const step = r > 8 ? 3 : 2
  for (let i = 0; i < 10; i++) {
    const a = angle + (i * Math.PI) / 5,
      dx = Math.cos(a) * r,
      dy = Math.sin(a) * r
    p.r(ink, dx - step, dy - step, step * 2, step * 2 + 1)
    p.r(band, dx - step + 1, dy - step + 1, step * 2 - 1, step * 2 - 1)
  }
  p.o(band, 0, 0, r, r)
  p.o(slate, 0, 0, r - 2, r - 2)
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < r - 1; i++) {
      const a = angle + j * Math.PI * 0.4
      p.r(band, Math.cos(a) * i - 1, Math.sin(a) * i - 1, 2, 2)
    }
  p.o(ink, 0, 0, 3, 3)
  p.r(shine, -1, -2, 3, 3)
}
function glow(c: C, x: number, y: number, size: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, size)
  g.addColorStop(0, color + '95')
  g.addColorStop(0.5, color + '37')
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(x - size, y - size, 2 * size, 2 * size)
}

function pennant(c: C, x: number, y: number, time: number, tint: string, h = 24) {
  const { r } = pen(c, x, y)
  r(dark, -1, -h, 3, h + 2)
  r(sun, 0, -h, 1, h)
  r(ink, -2, -h - 3, 5, 4)
  r(cream, -1, -h - 3, 3, 3)
  for (let i = 0; i < 8; i++) {
    const y = Math.round(Math.sin(time * 3 - i * 0.63) * 1.2)
    const hh = 9 - Math.max(0, i - 4) * 2
    r(ink, 2 + i * 2, y - h + 1, 2, hh + 2)
    r(i === 2 || i === 3 ? cream : tint, 2 + i * 2, y - h + 2, 2, hh - 1)
  }
}
function caseArt(c: C, x: number, y: number, s = 1) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  const { r } = pen(c)
  r(ink, -6, -9, 12, 10)
  r(earth, -5, -8, 10, 8)
  r(oak, -4, -7, 7, 6)
  r(sun, -5, -8, 9, 2)
  r('#e7a352', -5, -5, 1, 5)
  r(sun, 2, -6, 1, 6)
  for (let i = 0; i < 5; i++) r('#854634', -3 + i, -1 - i, 2, 1)
  c.restore()
}

// A cutaway of the machine yard. This uses the dispatched fraction, not the
// age of the city. The four figures at the front are actual task samples.
export function mill(c: C, t: Town, ratio: number, clock: number, mini = false) {
  const { r, o } = pen(c)
  const on = ratio > 0,
    time = on ? clock * (0.3 + ratio * 1.3) : 0
  const light = on ? '#ffdf86' : '#607080',
    glass = on ? '#fffacd' : '#929fac'
  const roof = on ? '#368e96' : '#536377',
    beam = on ? '#bb7150' : '#646075'
  const wall = on ? '#e8af6f' : '#85858a'
  o(shadow, 0, 7, 50, 18)
  const processing = on && t.eco.units.some((u) => u.task === '制造')
  if (!mini) {
    // A loading apron connects the machinery with the workers' street.
    o(shadow, 0, 25, 52, 20)
    r(ink, -43, 13, 87, 25)
    r(steel, -42, 14, 85, 22)
    for (let j = 0; j < 7; j++) {
      r('#54677b', -41 + j * 12, 18, 11, 16)
      r('#657e8a', -41 + j * 12, 26, 11, 8)
      r(rim, -41 + j * 12, 27, 11, 1)
    }
    r(ink, -12, 32, 25, 13)
    r(steel, -11, 32, 23, 11)
    for (let j = 0; j < 4; j++) r(rim, -11, 32 + 3 * j, 23, 1)
    for (const x of [-41, -33, -25, 15, 23, 31]) r(processing ? sun : '#8293a4', x, 35, 6, 2)
  }
  r(ink, -44, -5, 89, 25)
  r(slate, -43, -4, 87, 22)
  r(steel, -41, 13, 83, 4)
  for (const x of [-36, 31]) {
    const y = x === -36 ? -56 : -50
    r(ink, x - 4, y, 9, 34)
    r(earth, x - 3, y + 2, 7, 30)
    r(beam, x - 2, y + 2, 4, 30)
    r(ink, x - 5, y, 11, 6)
    r(rim, x - 4, y + 1, 9, 2)
    for (let i = y + 7; i < -28; i += 7) r(on ? cream : steel, x - 3, i, 7, 2)
    if (on && !mini) {
      for (let i = 0; i < 5; i++) {
        const f = (time * 0.31 + 0.2 * i + (x === 31 ? 0.3 : 0)) % 1
        o(
          'rgba(239,244,216,' + (1 - f) * 0.53 * ratio + ')',
          x + f * 12,
          y - 1 - f * 24,
          2 + f * 5,
          2 + f * 4,
        )
      }
    }
  }
  // Sawtooth roof and glazed clerestories.
  r(ink, -44, -24, 89, 33)
  r(beam, -42, -22, 85, 29)
  r(wall, -40, -20, 78, 24)
  for (const x of [-44, -15, 14]) {
    for (let j = 0; j < 9; j++) {
      const y = -28 - j * 2
      r(ink, x + j * 3, y, 30 - j * 3, -19 - y)
      r(roof, x + j * 3 + 2, y + 2, 26 - j * 3, -23 - y)
      if (j > 0) r(on ? '#237378' : '#475669', x + j * 3 + 3, y + 5, 2, Math.max(0, -26 - y))
      if (j < 8) {
        r(on ? frost : rim, x + j * 3 + 1, y + 1, 4, 2)
        r(slate, x + 25, y + 3, 2, 3)
        if (j % 2 === 0) r(on ? '#77c9c3' : steel, x + j * 3 + 4, y + 3, 4, 2)
      }
    }
    r(ink, x + 2, -29, 27, 8)
    r(slate, x + 3, -28, 25, 5)
    for (let i = 0; i < 4; i++) r(i / 4 < ratio ? light : steel, x + 5 + i * 6, -27, 4, 3)
  }
  r(ink, -46, -23, 93, 4)
  r(rim, -45, -23, 91, 2)
  for (let i = 0; i < 10; i++) {
    const x = -40 + i * 8,
      lit = on && i < Math.round(ratio * 10)
    r(ink, x, -18, 7, 11)
    r(lit ? copper : '#303c4d', x + 1, -17, 5, 9)
    r(lit ? glass : '#495e6b', x + 1, -16, 5, 6)
    r(lit ? sun : '#34495c', x + 1, -13, 5, 1)
    if (lit && !mini) glow(c, x + 3, -13, 8, '#ffc64c')
  }
  r(ink, -42, -7, 84, 13)
  r(slate, -40, -6, 80, 11)
  for (let i = 0; i < 15; i++) {
    const x = -37 + i * 5
    r(ink, x, -4, 4, 8)
    const rate = (Math.floor(time * 6) + i) % 6
    r(on && i / 15 < ratio ? (rate < 3 ? frost : '#4cbdc0') : '#536475', x + 1, -3, 2, rate < 3 && on ? 5 : 3)
  }
  r(ink, -42, 5, 85, 5)
  r(on ? copper : steel, -41, 6, 83, 2)
  if (!mini) {
    gear(c, -30, -5, 8, time * 1.55, on)
    gear(c, -14, -5, 5, -time * 2.48 + 0.15, on && ratio > 0.17)
    if (processing) {
      for (let k = 0; k < Math.ceil(ratio * 4); k++) {
        const x = -7 + ((time * 13 + 11 * k) % 44)
        r(copper, x, 3, 5, 3)
        r(cream, x, 3, 4, 1)
      }
    }
    const stamp = Math.round(processing ? 3 * Math.sin(time * 5) : 3)
    r(ink, 12, -9, 17, 4)
    r(rim, 13, -9, 15, 2)
    r(steel, 18, -7, 4, 6 + stamp)
    r(ink, 15, -3 + stamp, 10, 4)
    r(processing ? sun : steel, 16, -3 + stamp, 8, 2)
    for (const x of [-43, 41]) {
      r(ink, x - 1, -22, 4, 36)
      r(rim, x, -19, 1, 28)
      if (on) glow(c, x + 1, -12, 10, '#ff9b42')
      r(ink, x - 2, -16, 6, 8)
      r(light, x - 1, -15, 4, 5)
      r(glass, x, -14, 2, 3)
    }
    if (processing) {
      const amount = Math.ceil(ratio * 3)
      for (let i = 0; i < amount; i++) caseArt(c, -42 + (i % 2) * 8, 34 - Math.floor(i / 2) * 7, 0.75)
    }
    // Sampling from each quarter of the live roster keeps identities stable.
    const n = Math.min(4, t.eco.units.length)
    for (let i = 0; i < n; i++) {
      const u = t.eco.units[Math.floor((i * t.eco.units.length) / n)]
      machine(c, Math.round((i - (n - 1) / 2) * 19), 21 + (i % 2) * 3, u.task, time * 3 + i)
    }
  }
  if (mini) {
    gear(c, -12, -1, 13, time * 1.3, on)
    gear(c, 11, 0, 8, -time * 2, on)
  }
}

function tent(c: C, x: number, y: number, s: number, tint: string, trim: string, fold = 0) {
  c.save()
  c.translate(x, y)
  c.scale(s, s * (1 - 0.86 * fold))
  const { r, o } = pen(c)
  o(shadow, 0, 0, 24, 5)
  r(ink, -1, -30, 2, 31)
  r(cream, -1, -29, 1, 2)
  for (let j = 0; j < 13; j++) {
    const d = Math.round(j * 1.55)
    r(dark, -d - 2, 2 * j - 25, 2 * d + 5, 2)
    r(tint, -d, 2 * j - 25, 2 * d + 1, 2)
    r(trim, Math.max(0, d - 5), 2 * j - 25, Math.min(5, d), 2)
    if (j >= 4) r(dark, -Math.floor(j * 0.56), 2 * j - 25, Math.floor(j * 1.1) + 1, 2)
    if (j > 5) r(earth, -Math.floor(j * 0.48), 2 * j - 25, Math.round(j * 0.55), 2)
    if (j >= 5) r(trim, Math.floor(j * 0.6), 2 * j - 25, 2, 2)
    if (j >= 2) r(cream, -d + 1, 2 * j - 25, 2, 2)
    if (j >= 7) r('#fff5c2c0', -Math.floor(j * 0.62) - 2, 2 * j - 25, 2, 2)
  }
  r(dark, -21, -1, 43, 2)
  r(cream, -18, -3, 10, 2)
  r(trim, 9, -3, 10, 2)
  for (const a of [-22, 21]) {
    r(dark, a, -4, 2, 6)
    r(sun, a, -5, 2, 2)
  }
  r(dark, -4, -27, 9, 3)
  r(sun, -3, -28, 7, 2)
  c.restore()
}

// Stacks, packed crates and the travelling cart all read the same kit.
export function cartLoad(wood: number, stone: number, level: number, age: number) {
  const crates = level < 3 ? 0 : Math.min(wood, 1 + Number(age >= 10) + Number(age >= 13))
  const rocks = level < 4 ? 0 : stone
  return { crates, rocks, loose: wood - crates, pile: stone - rocks }
}

export function kitCart(
  c: C,
  x: number,
  y: number,
  wood: number,
  stone: number,
  time: number,
  rolling = false,
) {
  c.save()
  c.translate(x, y)
  const { r, o } = pen(c)
  o(shadow, 2, 17, 18, 5)
  r(dark, -16, 9, 32, 5)
  r(oak, -15, 9, 30, 2)
  for (const v of [-10, 8]) {
    o(dark, v, 15, 5, 5)
    o(oak, v, 15, 3, 3)
    if (rolling) {
      const dx = Math.round(Math.sin(time * 6) * 2),
        dy = Math.round(Math.cos(time * 6) * 2)
      r(cream, v + dx - 1, 14 + dy, 2, 2)
      r(cream, v - dx - 1, 14 - dy, 2, 2)
    } else r(cream, v - 1, 14, 2, 2)
  }
  if (wood > 0) caseArt(c, -7, 9, 0.94)
  if (wood > 1) caseArt(c, 5, 9, 0.94)
  if (wood > 2) caseArt(c, -3, -1, 0.84)
  if (stone) {
    const y = wood > 1 ? -6 : 3
    r(dark, 3, y, 11, 6)
    r(steel, 4, y - 1, 9, 6)
    r(cream, 5, y - 1, 6, 2)
  }
  if (rolling) {
    r(earth, -23, 8, 9, 3)
    r(sun, -23, 8, 7, 1)
  } else {
    r(earth, -17, 14, 3, 14)
    r(earth, -11, 14, 3, 14)
  }
  c.restore()
}

export function fieldCamp(
  c: C,
  level: number,
  wood: number,
  stone: number,
  group: boolean,
  time: number,
  mini = false,
  age = 0,
) {
  const { r, o } = pen(c)
  const w = level === 1 ? 45 : level < 3 ? 59 : 72
  o('#5146355e', 0, 4, w + 2, 37)
  o('#b48c57', 0, 2, w, 37)
  o('#c6a267', 0, 2, w - 3, 34)
  o('#dab879', -4, -2, w - 8, 29)
  for (let i = 0; i < 46; i++) {
    const a = i * 1.8,
      d = 0.3 + (i % 10) * 0.068
    r(i % 3 ? '#c6985e' : '#eaca91', Math.sin(a) * w * d, Math.cos(a) * 32 * d, 2 + (i % 3), 1 + (i % 2))
  }
  for (let j = -2; j <= 2; j++) {
    r(earth, j * 10 - 3, -34 + Math.abs(j), 10, 2)
    r(dark, j * 10 - 4, -38 + Math.abs(j), 3, 9)
    r(sun, j * 10 - 4, -38 + Math.abs(j), 2, 2)
  }
  const fold = (start: number) => Math.min(1, Math.max(0, (age - start) / 1.6))
  if (level >= 2) tent(c, 23, -8, 0.89, '#7bc9bb', '#327989', fold(17.4))
  if (level >= 3) tent(c, 49, 1, 0.78, '#f1c381', '#cd7651', fold(18.8))
  tent(c, level === 1 ? -5 : -18, -5, 1.12, '#ffe1a1', '#d98a52', fold(17.1))
  if (level >= 4) tent(c, -48, 3, 0.73, '#9ace93', '#598c6a', fold(19.1))
  if (age < 19)
    pennant(c, level === 1 ? 21 : 6, -9, time, level === 4 ? '#e65d38' : '#26ac9e', 32 - 23 * fold(17.2))
  if (mini) return
  const { crates, rocks, loose, pile } = cartLoad(wood, stone, level, age)
  for (let j = 0; j < loose; j++) {
    const y = 13 - 4 * j,
      x = -w + 12 + j
    r(earth, x, y - 4, 21, 5)
    r(oak, x, y - 4, 20, 3)
    r(cream, x + 2, y - 4, 17, 1)
    o(dark, x + 20, y - 2, 3, 3)
    o(sun, x + 20, y - 2, 2, 2)
  }
  if (pile) {
    for (const [x, y] of [
      [-43, 22],
      [-34, 24],
      [-39, 18],
    ]) {
      r('#584c50', x - 5, y - 5, 10, 6)
      r(steel, x - 4, y - 5, 8, 4)
      r('#d9d3b7', x - 3, y - 6, 6, 2)
    }
  }
  if (level >= 3 && age <= 19) kitCart(c, w - 23, 0, crates, rocks, time)
  if (!group) {
    // Empty ground is reserved for the actual roster at assembly.
    o(dark, -4, 12, 10, 5)
    o(earth, -4, 11, 8, 3)
    for (let i = 0; i < 4; i++) {
      const y = 8 + Math.round(Math.sin(time * 5 + i) * 3)
      r(i % 2 ? '#ffc743' : '#f97036', -10 + i * 3, y - 5, 4, 14 - y)
    }
    r('#fff495', -6, 7, 5, 5)
    glow(c, -4, 9, 18, '#ff8e21')
  } else if (age <= 19) {
    // The kit is on the cart during assembly.
    r(earth, 27, 23, 12, 4)
    r(cream, 28, 22, 10, 3)
  }
}

function stall(c: C, x: number, y: number, tint: string, shade: string, stock: number) {
  const { r, o } = pen(c, x, y)
  o(shadow, 0, 2, 20, 4)
  for (const i of [-14, 12]) {
    r(ink, i, -22, 3, 24)
    r(oak, i + 1, -20, 1, 21)
  }
  r(ink, -16, -8, 32, 11)
  r(earth, -15, -7, 30, 8)
  for (let i = -13; i < 15; i += 5) r(oak, i, -6, 3, 6)
  r(sun, -15, -8, 29, 2)
  for (let i = 0; i < stock; i++) {
    const x = -12 + i * 6
    r(earth, x, -11, 6, 4)
    r(cream, x, -11, 5, 2)
    r([rose, moss, sun, '#a074b5', copper][i], x, -13 - (i % 2), 5, 4)
    r(cream, x + 1, -13 - (i % 2), 2, 1)
  }
  for (let j = 0; j < 6; j++) {
    const w = 10 + j * 1.3
    r(ink, -w - 2, -28 + j * 2, w * 2 + 4, 2)
    for (let i = 0; i < 5; i++) r(i % 2 ? cream : tint, -w + i * w * 0.4, -28 + j * 2, w * 0.4 + 1, 2)
  }
  r(ink, -19, -17, 39, 4)
  for (let i = 0; i < 5; i++) {
    r(i % 2 ? '#d8a35b' : shade, -17 + i * 7, -17, 7, 4)
    r(i % 2 ? cream : tint, -16 + i * 7, -17, 5, 3)
    r(ink, -16 + i * 7, -13, 5, 1)
  }
  r(dark, -11, -30, 23, 2)
}

export function market(
  c: C,
  amount: number,
  prior: number,
  peers: number,
  hub: boolean,
  time: number,
  mini = false,
  chilled = false,
) {
  const { r, o } = pen(c)
  const quiet = chilled && !hub && amount < 48
  const lots = Math.min(quiet ? 2 : 5, Math.ceil(amount / (quiet ? 12 : 7)))
  const busy = !quiet && amount >= 16 && peers >= 2
  const wide = busy || hub ? 52 : 43
  if (!mini && amount) {
    // Extend the exchange out to the public footpath.
    o(shadow, 0, 22, wide, 21)
    const width = wide - 5
    r('#986540', -width, 15, width * 2, 22)
    for (let y = 16; y < 36; y += 4) {
      r('#c4824a', -width + 1, y, width * 2 - 2, 3)
      r('#ebb267', -width + 1, y, width * 2 - 2, 1)
    }
    for (let j = 0; j < (quiet ? 1 : 2); j++) {
      const x = j === 0 ? -37 : 12
      const tint = quiet ? slate : j === 0 ? moss : '#b65344'
      r(ink, x, 23, 25, 17)
      r(tint, x + 1, 24, 23, 15)
      r(cream, x + 2, 25, 21, 1)
      r(cream, x + 2, 36, 21, 1)
      for (let i = 1; i < 20; i += 4) r(cream, x + 2 + i, 39, 2, 2)
      for (let i = 2; i < 20; i += 6) r(sun, x + 2 + i, 30, 3, 2)
    }
    if (!quiet && amount >= 16) {
      for (const j of [-1, 1]) caseArt(c, j * 41, 33, 0.7)
      caseArt(c, 39, 26, 0.7)
    }
  }
  o(shadow, 0, 7, wide, 22)
  o('#a37047', 0, 5, wide, 22)
  o('#e1ae68', 0, 4, wide - 1, 21)
  o('#efc681', -2, 7, wide - 7, 16)
  if (hub) {
    // The exchange bell and the pennant belong only to the reviewed hub.
    r(ink, -10, -39, 21, 43)
    r(earth, -8, -38, 17, 41)
    r(copper, -7, -30, 2, 26)
    r(sun, -3, -31, 9, 26)
    r(pine, -3, -21, 9, 17)
    r(frost, 0, -19, 3, 14)
    r(ink, -8, -36, 17, 12)
    r(sun, -3, -34, 7, 7)
    r(cream, -4, -31, 2, 3)
    r(cream, -5, -28, 11, 2)
    for (let j = 0; j < 6; j++) {
      r(ink, -j * 2 - 3, j * 2 - 50, 7 + j * 4, 4)
      r(j === 5 ? sun : moss, -j * 2 - 1, j * 2 - 49, 4 + j * 4, 2)
      r(frost, -2 * j, j * 2 - 49, 2, 2)
    }
    pennant(c, 0, -48, time, '#31c7b5', 15)
  }
  if (busy || hub) {
    stall(c, -24, 4, moss, pine, lots)
    stall(c, 24, 4, '#db6351', rose, lots)
    stall(c, 0, 19, '#4782ad', '#315782', Math.min(5, Math.max(0, peers + 1)))
  } else {
    stall(c, -16, 9, amount ? (quiet ? '#638d8b' : moss) : '#88998a', pine, lots)
    if (!quiet && amount > 6) stall(c, 17, 5, '#da6553', rose, lots)
    else if (prior > 0 || quiet) {
      if (quiet) {
        r(dark, 7, -18, 3, 24)
        r(oak, 8, -18, 1, 24)
        r(dark, 31, -18, 3, 24)
        r(oak, 32, -17, 1, 22)
        r(dark, 4, -20, 33, 7)
        r('#858b91', 5, -19, 31, 4)
        r('#b2a8a1', 5, -18, 31, 1)
        r(ink, 17, -15, 9, 8)
        r('#917055', 18, -14, 7, 6)
        r('#dbb27c', 19, -13, 5, 1)
      }
      r(ink, 7, -2, 27, 8)
      r(oak, 8, -2, 25, 6)
      r('#87807b', 8, -8, 25, 6)
      r(rim, 9, -8, 23, 2)
    }
  }
  if (mini) return
  for (let i = 0; i < Math.min(3, Math.floor(amount / 10)); i++)
    caseArt(c, -34 + (i % 2) * 9, 14 - Math.floor(i / 2) * 6, 0.7)
  if (busy || hub) {
    for (const j of [-1, 1]) {
      const x = j * 45
      r(dark, x - 1, -41, 3, 51)
      r(oak, x, -40, 1, 48)
      r(ink, x - 2, -43, 5, 4)
      r(sun, x - 1, -43, 3, 3)
      r(dark, x - 4, -19, 10, 12)
      r(hub ? sun : frost, x - 3, -18, 8, 9)
      r(cream, x - 1, -17, 3, 7)
      if (hub) glow(c, x + 1, -14, 10, '#ffb53c')
    }
    c.beginPath()
    c.moveTo(-45, -40)
    c.quadraticCurveTo(0, -22, 45, -40)
    c.strokeStyle = dark
    c.lineWidth = 1
    c.stroke()
    for (let j = -4; j <= 4; j++) {
      const y = -31 - Math.round(j * j * 0.36 + Math.sin(time * 2 + j) * 0.45)
      r(dark, j * 9 - 3, y, 6, 1)
      if (j !== 0) {
        r(j % 2 ? cream : frost, j * 9 - 3, y + 1, 6, 3)
        r(j % 2 ? sun : moss, j * 9 - 1, y + 4, 3, 2)
      }
    }
  }
}
