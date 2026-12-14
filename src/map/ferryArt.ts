import { onDeck, type Crossing } from '../core/waterTravel'
import { pen, type C } from './draw'
import type { XY } from './travel'

const navy = '#192d42', wood = '#914e35', gold = '#ffdc8b'
const mix = (a: XY, b: XY, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
const plus = (a: XY, b: XY) => ({ x: a.x + b.x, y: a.y + b.y })
const underway = (s: Crossing['stage']) => s === '离岸' || s === '航行' || s === '靠岸'

/** Keep one real hull per six seats, even after a passenger has died. This
 * layout (in 1/100 cells) is reused by camera, hit-testing and rendering. */
export function hullSpot(hulls: number, hull: number) {
  const row = hulls < 3 ? hull : Math.floor(hull / 2)
  return {
    x: hulls < 3 || (hulls === 3 && hull === 2) ? 0 : hull % 2 ? 20 : -20,
    y: hulls === 1 ? 0 : row ? 17 : -17,
    scale: hulls === 1 ? 1.18 : hulls === 2 ? 0.82 : 0.64,
  }
}

/** All positions here are offsets in 1/100 cells from the current route
 * cursor. Actors approach their own plank before stepping onto the deck. */
export function ferryPose(v: Crossing, bank: XY, ship: XY, land: XY & {size: number}, i: number, n: number) {
  const deck = onDeck(v, i % 6, Math.min(6, n - Math.floor(i / 6) * 6)), berth = hullSpot(v.hulls, Math.floor(i / 6))
  const end = plus(ship, berth)
  const start = plus(bank, land)
  const gate = mix(bank, end, 0.32), board = mix(bank, end, 0.94)
  if (v.stage === '备船' || v.stage === '收船') {
    // Haul timber to and from the launch. An individual porter never
    // crosses the wet part of the bank before the vessel is ready.
    const progress = v.stage === '备船' ? v.progress : 1 - v.progress
    const order = n <= 1 ? 0 : (i % 6) / 5
    const phase = Math.max(0, Math.min(1, (progress - order * 0.45) / 0.55))
    const walk = 1 - Math.abs(2 * phase - 1)
    return { ...mix(start, gate, walk), size: land.size, approaching: walk > 0, timber: phase > 0 && phase <= 0.5 }
  }
  const slot = {
    x: end.x + ((i % 3) - 1) * 13 * berth.scale,
    y: end.y + (i % 6 < 3 ? -8 : 5) * berth.scale,
  }
  const pt = deck <= 0.28 ? mix(start, gate, deck / 0.28)
    : deck < 0.78 ? mix(gate, board, (deck - 0.28) / 0.5)
      : mix(board, slot, (deck - 0.78) / 0.22)
  return {
    ...pt, size: land.size + (Math.min(land.size, 0.81 * berth.scale) - land.size) * deck,
    approaching: deck > 0 && deck < 1,
  }
}

function plank(c: C, bank: XY, end: XY, finished: number) {
  const gate = mix(bank, end, 0.23)
  const length = Math.hypot(end.x - gate.x, end.y - gate.y) * finished
  c.save()
  c.translate(gate.x, gate.y)
  c.rotate(Math.atan2(end.y - gate.y, end.x - gate.x))
  const { r } = pen(c)
  r('#1a3745aa', 0, -5, length, 14)
  r('#653c32', 0, -6, length, 12)
  for (let i = 1; i < length - 1; i += 4) {
    r(i % 8 === 1 ? '#eab576' : '#de9860', i, -5, 3, 10)
    r('#fce1a2', i, -5, 2, 1)
    if (i % 12 === 1) r(navy, i, 3, 1, 1)
  }
  c.restore()
}

function hull(c: C, v: Crossing, time: number, hue: string, ready: number, west: boolean) {
  if (ready <= 0) return
  const { p, r, o } = pen(c)
  const powered = v.kind === '蒸汽船' || v.kind === '电动艇' || v.kind === '自航艇'
  const sailing = underway(v.stage), sweep = Math.sin(time * 5)
  if (west) c.scale(-1, 1)
  if (sailing) {
    for (let j = 0; j < 7; j++) {
      const wave = (time * 15 + j * 4) % 28
      r(j % 2 ? '#b2efe2' : '#6ad1ca', -21 - wave, 7 + j * 2, 5 - wave / 7, 1)
    }
    r('#effff3', 23, 10 + 2 * sweep, 9, 1)
    r('#7ed8de', 17, 14 + 2 * sweep, 12, 2)
  }
  // Lash the two keel rails, fit the planks, raise the rig. Reverse those
  // operations at the other shore. No opacity tween or fully built ghost.
  const extent = Math.min(1, ready * 4)
  o('#14384860', 0, 9, 30 * extent, 12 * extent)
  for (const y of [-8, 9]) {
    r(navy, -24, y, 48 * extent, 4)
    r(wood, -23, y + 1, 46 * extent, 2)
  }
  for (let i = 0; i < 13 && i < Math.floor((ready - 0.15) * 22); i++) {
    const x = -25 + i * 4
    r(wood, x, -13, 4, 32)
    r(i % 2 ? '#de9b59' : '#dfad6e', x, -14, 3, 31)
    r('#ffe7a8', x, -14, 3, 1)
    r(navy, x + 1, 13, 1, 1)
  }
  if (ready < 0.72) return
  if (v.kind === '木筏') {
    for (const y of [-9, 12]) {
      r('#4c3d33', -26, y, 55, 2)
      r('#f3d59d', -25, y, 53, 1)
    }
  } else {
    p(navy, -29, -15, -24, -13, -24, 14, 21, 14, 24, -14, 31, 0, 21, 21, -23, 21, -29, 14)
    p(powered ? '#66869b' : wood, -28, -10, -23, 15, 21, 15, 29, 0, 20, 19, -21, 19, -27, 14)
    r(powered ? '#d4ecdf' : gold, -23, 15, 45, 1)
    r(hue, -21, 17, 39, 1)
  }
  const rig = Math.min(1, (ready - 0.72) / 0.28)
  if (v.kind === '帆船') {
    r(navy, -7, -12 - 27 * rig, 3, 28 * rig)
    r(gold, -6, -11 - 27 * rig, 1, 26 * rig)
    const top = -14 - rig * 26
    p(navy, -4, top, 20, -16, -4, -12)
    p('#fff8dd', -3, top + 2, 17, -17, -3, -14)
    p(hue, -3, top + 4, 11, -17, 3, -17, -3, top + 10)
    p('#b9ece6', -8, top + 3, -8, -14, -21, -16)
  } else if (powered) {
    r(navy, -25, -14 - 9 * rig, 21, 10 * rig)
    r('#f5e2b1', -23, -13 - 9 * rig, 17, 8 * rig)
    for (const x of [-22, -17, -12]) r('#53748a', x, -12 - 9 * rig, 3, 4 * rig)
    if (v.kind === '蒸汽船') {
      r('#243343', -22, -21 - 10 * rig, 6, 11 * rig)
      r('#ec7947', -22, -18 - 10 * rig, 6, 3 * rig)
      if (sailing) for (let j = 0; j < 3; j++) {
        const t = (time * 1.4 + j / 3) % 1
        o('#e8e5d09e', -19 - 12 * t, -32 - 12 * t, 2 + t * 2, 2 + t)
      }
    } else {
      r('#c3eff0', -16, -21 - 9 * rig, 1, 9 * rig)
      r(v.kind === '自航艇' ? '#7fffc7' : gold, -18, -22 - 9 * rig, 5, 2)
      if (v.kind === '自航艇') r('#f8fff8', -16 - 5 * sweep, -18 - 9 * rig, 10 * sweep, 1)
    }
  } else {
    for (const x of [-16, 0, 16]) {
      const tip = (sailing ? sweep * 6 : 3) - 5
      p(navy, x - 1, 14, x + 1, 14, x + tip + 2, 24, x + tip - 1, 24)
      r('#e1ad64', x + tip - 1, 22, 4, 5)
      if (sailing && sweep > 0) r('#c3f7e8', x + tip - 3, 27, 6, 1)
    }
  }
  r(navy, 19, -13 - 12 * rig, 2, 13 * rig)
  p(hue, 19, -13 - 12 * rig, 10, -13 - 10 * rig, 19, -13 - 7 * rig)
}

/** Draw before the passengers. No timer outside the map's shared world clock. */
export function ferries(c: C, v: Crossing, bank: XY, ship: XY, time: number, hue: string, west: boolean) {
  const ready = v.stage === '备船' ? v.progress : v.stage === '收船' ? 1 - v.progress : 1
  if (v.bank !== undefined) {
    const reach = v.stage === '离岸' ? 1 - v.progress : v.stage === '靠岸' ? v.progress : Math.min(1, ready * 2)
    for (let i = 0; i < v.hulls; i++) plank(c, bank, plus(ship, hullSpot(v.hulls, i)), reach)
    const { r } = pen(c, bank.x, bank.y)
    for (let i = 0; i < Math.floor((1 - ready) * 6); i++) {
      r(wood, -17, -18 - 3 * i, 25, 3)
      r(gold, -16, -18 - 3 * i, 21, 1)
    }
  }
  for (let j = 0; j < v.hulls; j++) {
    const berth = hullSpot(v.hulls, j)
    c.save()
    c.translate(ship.x + berth.x, ship.y + berth.y)
    c.scale(berth.scale, berth.scale)
    hull(c, v, time, hue, ready, west)
    c.restore()
  }
}
