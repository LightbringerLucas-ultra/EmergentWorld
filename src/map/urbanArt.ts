import type { Town } from '../core/types'
import type { City, Building } from '../core/industry'
import type { XY } from './travel'
import { parcel } from '../core/streetPlan'
import { cartStop, freightRoute } from '../core/urban'
import { crate, cart } from './avenue'
import { pen, rng, surface, tree, type C, type Rand } from './draw'
import { foundations, borders } from './frontage'
import type { Plan, Path, Lot } from './cityPlan'
import { curve, between } from './lanes'

const ink = '#493638', post = '#6d4634', light = '#f1be71'
const marble = ['#c29155', '#daad69', '#e2c080', '#cdb897', '#b9b3a2']
const block = ['#cca165', '#dfb675', '#dac190', '#b1aaa0', '#8a9fa6']
const cobbles = ['#d9ae67', '#eac37f', '#e6cc99', '#c8bdac', '#a6b9b8']

function finish(c: C, era: number, main: boolean) {
  const road = surface(96, 96), { r } = pen(road), q = rng('road' + era + main)
  r((main ? cobbles : marble)[era], 0, 0, 96, 96)
  if (era >= 2) {
    const h = main ? 6 : 4
    for (let y = 0; y <= 96; y += h) {
      for (let x = -12 + (y / h % 2) * 6; x < 96; x += 12) {
        const n = 4 + Math.floor(5 * q())
        for (const [a, w] of [[x, n], [x + n, 12 - n]]) {
          r('#714f452b', a, y, w, h)
          r((main ? cobbles : block)[era], a + 1, y, w - 1, h - 1)
          r(q() < .5 ? '#66453719' : '#ffffed21', a + 1, y, w - 1, h - 1)
          r('#fff8d650', a + 1, y, Math.max(2, w - 2), 1)
        }
      }
    }
  }
  for (let j = 0; j < 330; j++) r(q() < .58 ? '#52373e27' : '#ffffca4f', 96 * q(), 96 * q(), 1 + 3 * q(), 1 + q() * .6)
  return c.createPattern(road.canvas, 'repeat')!
}

function stroke(c: C, ps: Path[], extra: number, style: string | CanvasPattern) {
  if (!ps.length) return
  c.strokeStyle = style
  c.lineWidth = Math.max(1, ps[0].wide * 100 + extra)
  c.beginPath()
  for (const { a, b, control } of ps) {
    c.moveTo(a.x * 100, a.y * 100)
    c.quadraticCurveTo(control.x * 100, control.y * 100, b.x * 100, b.y * 100)
  }
  c.stroke()
}

export function paveTown(c: C, t: Town, g: Plan) {
  const a = g.district!, era = t.era, q = rng(t.name + '/paving')
  const main = finish(c, era, true), side = finish(c, Math.min(3, era), false)
  const groups = new Map<string, Path[]>()
  c.save()
  c.lineCap = c.lineJoin = 'round'
  const { o, r } = pen(c)
  foundations(c, t, g)
  for (const p of g.paths) {
    if (p.kind === '码头' || p.kind === '院前') continue
    const key = p.kind + '/' + p.wide
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(p)
    const n = Math.ceil(Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) * 18)
    for (let i = 0; i < n; i++) {
      const b = curve(p, q())
      const x = 100 * b.x, y = 100 * b.y, pad = p.wide * 50
      if (p.kind !== '放线') o('#e2b35a2c', x, y, pad + q() * 7, pad + q() * 6)
    }
  }
  const rank: Record<string, number> = { 放线: 0, 门前: 1, 小径: 2, 支路: 3, 主街: 4 }
  const all = [...groups.values()].sort((p, v) => rank[p[0].kind!] - rank[v[0].kind!])
  for (const group of all) stroke(c, group, group[0].kind === '小径' ? 4 : 7, '#4d502e1c')
  for (const group of all) {
    const key = group[0].kind
    stroke(c, group, key === '主街' ? 5 : 2.4, key === '放线' ? '#89603650' : key === '主街' ? '#72553ac9' : key === '小径' ? '#83512f4c' : '#75573b87')
  }
  for (const group of all) {
    const key = group[0].kind
    stroke(c, group, key === '主街' ? 2.5 : 1.1, key === '放线' ? '#be995d' : key === '小径' ? '#caa762' : '#f2d295')
  }
  for (const group of all) {
    const key = group[0].kind
    stroke(c, group, key === '主街' ? -.8 : -1, key === '主街' ? main : key === '支路' ? side : key === '放线' ? '#c6a968' : key === '小径' ? '#ddb66d' : '#deb772')
  }
  for (const p of g.paths) {
    if (p.kind === '码头' || p.kind === '院前') continue
    const dx = p.b.x - p.a.x, dy = p.b.y - p.a.y, len = Math.hypot(dx, dy)
    const n = Math.max(1, Math.round(len * (p.kind === '主街' ? 24 : 15)))
    for (let j = 0; j < n; j++) {
      const pos = curve(p, q()), offset = (q() - .5) * p.wide * 118
      const x = 100 * pos.x + dy / len * offset, y = 100 * pos.y - dx / len * offset
      r(j % 2 ? '#fff2b26b' : '#683d3434', x, y, 1 + q() * 3, 1)
    }
    if (p.kind === '主街' && era < 2) {
      for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
        const a = curve(p, i / n), b = curve(p, (i + 1) / n)
        const k = side * 5 / Math.hypot(b.x - a.x, b.y - a.y)
        r('#93572f32', 100 * a.x + (b.y - a.y) * k, 100 * a.y - (b.x - a.x) * k, 2, 2)
      }
    }
  }
  // A small loading apron and the shared public square widen into their
  // entrances. Each is reserved ground in the same cadastral plan.
  for (const l of g.lots) {
    if (l.use !== '装卸' && l.use !== '广场') continue
    const x = l.x * 100, y = l.y * 100
    c.fillStyle = main
    c.beginPath()
    c.roundRect(x - 22, y - 21, 44, 43, 9)
    c.fill()
  }
  for (const pt of a.corners) {
    c.fillStyle = main
    c.beginPath()
    c.arc(pt.x * 100, pt.y * 100, 12.5, 0, 2 * Math.PI)
    c.fill()
  }
  borders(c, g, t)
  c.restore()
}

function bush(c: C, x: number, y: number, hue: string, q: Rand) {
  const { o, r } = pen(c, x, y)
  o('#36482d70', 1, 0, 6, 3)
  o('#365841', 0, -2, 5, 4)
  o('#6b923e', -1, -4, 4.5, 3.5)
  r('#b1cf59', -4, -6, 4, 2)
  if (q() < .85) { r(hue, -2, -5, 2, 2); r(hue, 2, -3, 2, 2) }
}
function lamp(c: C, x: number, y: number, era: number) {
  const { r, o, p } = pen(c, x, y)
  o('#39263050', 2, 0, 5, 2)
  r(ink, -1, -14, 3, 15)
  r(era < 3 ? light : '#bcbcb5', 0, -13, 1, 12)
  o(era > 3 ? '#6de9e444' : '#ffdb7133', 0, -15, 7, 7)
  r('#493a40', -3, -17, 7, 6)
  r(era > 3 ? '#5ffff2' : '#ffbd4c', -2, -16, 5, 4)
  r('#ffffbb', -1, -16, 2, 4)
  p(ink, -5, -17, 0, -21, 5, -17)
}
function jars(c: C, x: number, y: number) {
  const { o, r } = pen(c, x, y)
  r('#5b3c34', -4, -8, 9, 8)
  r('#ae6c43', -3, -8, 7, 7)
  r('#d69953', -2, -8, 2, 7)
  r('#513835', -4, -3, 9, 1)
  o('#654034', 0, -8, 4.6, 2.3)
  o('#d79652', 0, -8, 3.7, 1.3)
}
function fence(c: C, x: number, y: number, n: number, step: number) {
  const { r } = pen(c, x, y)
  r('#72452e', 0, -6, (n - 1) * step + 1, 3)
  r('#e9b969', 0, -6, (n - 1) * step + 1, 1)
  for (let i = 0; i < n; i++) {
    r(post, i * step - 1, -8, 3, 9)
    r(light, i * step - 1, -8, 3, 2)
    r('#b67849', i * step, -6, 1, 5)
  }
}

function stall(c: C, x: number, y: number, hue: string, q: Rand) {
  const { p, r, o } = pen(c, x, y)
  o('#4e3d345d', 3, 2, 18, 5)
  r(ink, -13, -19, 3, 21); r(ink, 10, -19, 3, 21)
  r('#834333', -13, -6, 26, 7)
  r('#d18a4b', -12, -5, 24, 5)
  r('#ffcf79', -13, -6, 26, 2)
  for (let i = 0; i < 7; i++) {
    const fruit = ['#eda83e', '#ce5337', '#acd65c'][Math.floor(q() * 3)]
    o(fruit, -10 + i * 3.3, -8, 2.5, 2.6)
    r('#ffe288', -11 + i * 3.3, -10, 2, 1)
  }
  p(ink, -17, -11, -10, -24, 10, -24, 17, -11, 16, -8, -16, -8)
  for (let i = 0; i < 5; i++) {
    const color = i % 2 ? '#ffedb4' : hue
    p(color, -15 + i * 6, -12, -9 + i * 3.6, -23, -5.4 + i * 3.6, -23, -9 + i * 6, -12)
    r(color, -15 + i * 6, -13, 6, 4)
    r('#552e382f', -15 + i * 6, -12, 6, 3)
    r('#fff5ab60', -8 + i * 3.6, -22, 3, 2)
  }
}

function garden(c: C, t: Town, l: Lot, q: Rand) {
  const { r, o, p } = pen(c)
  const x = Math.round(l.hx * 100), y = Math.round(l.hy * 100)
  o('#54502c6e', 2, 4, x + 3, y)
  r('#725035', -x, -y, 2 * x, 2 * y)
  r('#c09352', -x + 1, -y + 1, 2 * x - 2, 2 * y - 3)
  if (l.use === '果园') {
    r('#739442', -x + 2, -y + 2, 2 * x - 4, 2 * y - 4)
    for (let i = 0; i < 5; i++) {
      const px = (i % 3 - 1) * 14 + (i > 2 ? 6 : 0), py = i > 2 ? 13 : -6
      tree(c, px, py, 2, q)
      r('#e1773f', px, py - 9, 3, 3); r('#fde390', px + 1, py - 9, 1, 1)
    }
    fence(c, -x, y, 5, 11)
    return
  }
  const green = t.eco.nature.water < 28 ? '#edba50' : '#a4c449'
  for (let i = -y + 5; i < y - 3; i += 7) {
    r('#7c4831', -x + 3, i, 2 * x - 6, 5)
    r('#976036', -x + 4, i + 1, 2 * x - 9, 2)
    for (let j = -x + 6; j < x - 4; j += 6) {
      if (q() < .13) continue
      const k = i + q() * 1.5
      p('#496433', j - 3, k - 1, j, k + 3, j + 3, k - 3, j, k - 2)
      r(green, j - 2, k - 2, 3, 3)
      r(q() < .55 ? '#f8dc7c' : '#d8e765', j, k - 3, 2, 2)
    }
  }
  r('#538170', x - 4, -y + 2, 3, 2 * y - 5)
  r('#93c6a0', x - 4, -y + 2, 1, 2 * y - 6)
  if (x > 30) {
    fence(c, -x + 1, -y + 1, 6, 14)
    fence(c, -x + 1, y, 3, 12)
    fence(c, 15, y, 3, 12)
    jars(c, x - 11, y + 1)
  } else fence(c, -x, y, 3, 10)
}

function pier(c: C, a: NonNullable<Plan['district']>['quay']) {
  if (!a) return
  const { r, o } = pen(c)
  c.save()
  c.rotate(Math.atan2(a.dy, a.dx))
  o('#1234414c', -3, 3, 45, 19)
  r('#5b392d', -90, -16, 111, 32)
  for (let i = -87; i < 21; i += 6) {
    r('#ad7349', i, -15, 5, 30)
    r('#ddb274', i, -15, 2, 28)
    r('#6e4538', i + 1, -12, 2, 2); r('#6e4538', i + 1, 10, 2, 2)
  }
  for (const s of [-1, 1]) {
    for (const x of [-84, -58, -27, 15]) {
      o('#473438', x, s * 15, 4, 4)
      o('#e9ac6c', x, s * 15, 3, 3)
      o('#956241', x, s * 15, 1.5, 1.5)
    }
  }
  c.restore()
  crate(c, -4, 1)
  crate(c, 4, -3)
}

export function districtObject(c: C, t: Town, g: Plan, l: Lot, q: Rand) {
  if (l.use === '生产') return true
  if (l.use === '码头') { pier(c, g.district?.quay); return true }
  if (l.use === '集市') {
    stall(c, -16, 1, '#d65e40', q); stall(c, 17, -4, '#369381', q)
    crate(c, -31, 17); crate(c, -21, 17); jars(c, 29, 16)
    if (t.era >= 2) { stall(c, 6, 22, '#cc9040', q); lamp(c, 37, 15, t.era) }
    return true
  }
  if (l.use === '菜圃' || l.use === '果园') { garden(c, t, l, q); return true }
  if (l.use === '装卸') {
    const { r } = pen(c)
    const sign = l.entry && l.entry.x < l.x ? 1 : -1
    for (let i = 0; i < 4; i++) { r('#895a39', sign * 12 - 6, -16 + i * 4, 13, 3); r('#eeb472', sign * 12 - 6, -16 + i * 4, 13, 1) }
    crate(c, sign * 12, 14); crate(c, sign * 8, 7); jars(c, -sign * 13, -8)
    return true
  }
  if (l.use === '广场') c.scale(.47, .48)
  if (l.use === '院落') {
    fence(c, -32, 24, 3, 9); fence(c, 14, 24, 3, 9)
    bush(c, -29, 22, '#ef916a', q)
    bush(c, 29, 23, '#fff1aa', q)
  }
  if (l.site === 14) c.scale(.84, .84)
  return false
}

const roofs = [
  ['#793726', '#b65235', '#dc7540', '#ffb462'],
  ['#764334', '#a95330', '#c98649', '#ffc36c'],
  ['#3c5052', '#3c706e', '#60988b', '#a6c3a0'],
  ['#674338', '#a77542', '#db9f51', '#fcd67d'],
  ['#474055', '#58637c', '#7088a0', '#aabdb8'],
]
function panes(c: C, x: number, y: number, modern: boolean, lit: boolean) {
  const { r } = pen(c, x, y)
  r('#53383a', -4, -7, 8, 9)
  r('#212d3b', -3, -6, 6, 7)
  r(lit ? '#ffc95e' : modern ? '#86ccce' : '#578599', -3, -6, 5, 5)
  r(lit ? '#ffed9d' : '#addad0', -3, -6, 5, 2)
  r('#5e443b', -1, -6, 1, 6)
  r(modern ? '#b5c2b8' : '#dd985b', -5, 1, 10, 2)
}
function roof(c: C, half: number, top: number, palette: string[], gable: boolean, q: Rand) {
  const { r, p } = pen(c, 0, top)
  const [dark, red, sun, ridge] = palette
  const h = half + 3
  p('#503337', -h, 2, -h + 8, -12, h - 8, -12, h, 2)
  p(dark, -h + 1, 0, -h + 8, -11, h - 8, -11, h - 1, 0)
  p(red, -h + 1, 0, -h + 9, -10, h - 10, -10, h - 4, 0)
  p(sun, -h + 2, -2, -h + 9, -10, h - 10, -10, h - 7, -3)
  for (let i = 0; i < 3; i++) {
    const y = -8 + i * 3, a = h - 9 + i * 2
    r(dark + '90', -a, y, 2 * a, 1)
    for (let k = -a + 1; k < a - 3; k += 4) {
      r(q() < .4 ? ridge + 'a9' : red + 'b0', k, y - 1, 3, 1)
      r(dark + 'b0', k - 1, y, 1, 2)
    }
  }
  r('#4a3536', -h, 0, h * 2, 3)
  r(red, -h, 0, h * 2, 1)
  r(ridge, -h + 1, -1, h * 2 - 3, 1)
  r(dark, -h + 7, -12, h * 2 - 14, 3)
  r(ridge, -h + 7, -12, h * 2 - 14, 1)
  if (gable) {
    p(ink, -11, 1, -2, -12, 8, 1)
    p('#f0d7a4', -9, 0, -2, -10, 6, 0)
    p(red, -13, 0, -2, -13, 10, 0, 7, 0, -2, -10, -10, 0)
    r(post, -4, -5, 5, 5); r('#ffd882', -3, -4, 2, 3)
  }
}

function cottage(c: C, type: Building, era: number, index: number, q: Rand) {
  const { r, o, p } = pen(c)
  const dwelling = type === '住宅'
  const factory = type === '工坊', store = type === '仓库', retail = type === '铺面'
  const h = dwelling ? 13 + index % 3 : 16, top = dwelling ? (era >= 2 && index % 2 ? -7 : -3) : -5
  const hue = roofs[store ? 2 : factory ? 0 : retail ? 1 : era === 0 ? 3 : index % roofs.length]
  o('#3d392d66', 3, 13, h + 5, 6)
  if (factory || index % 4 === 1) {
    r(ink, 8, top - 16, 6, 15); r('#946052', 9, top - 14, 4, 11)
    r('#c58b64', 9, top - 14, 1, 11); r('#64403d', 7, top - 17, 8, 4)
    r('#d0996c', 7, top - 17, 8, 1)
  }
  r(ink, -h, top, h * 2, 15 - top)
  r('#dac08d', -h + 1, top, h * 2 - 2, 13 - top)
  r('#ffe2ad', -h + 2, top + 3, h * 2 - 8, 9 - top)
  r('#aa7753', h - 6, top + 1, 5, 12 - top)
  r('#735446', -h, 11, h * 2, 3)
  r('#ceb68c', -h + 1, 12, h * 2 - 3, 1)
  for (const x of [-h + 1, h - 7, h - 2]) {
    r(post, x, top + 1, 2, 13 - top); r('#ad7343', x, top + 4, 1, 8 - top)
  }
  r('#60403b', -h, top + 1, 2 * h, 4)
  r('#d2985d', -h, top + 3, 2 * h, 1)
  if (store) {
    r('#503633', -12, -2, 19, 16)
    r('#352931', -10, 0, 16, 14)
    r('#966645', -10, 1, 6, 12)
    for (let i = 0; i < 3; i++) r('#dc9656', -10 + i * 2, 2, 1, 11)
    r('#efc46b', -11, 2, 8, 2); r('#efc46b', -11, 10, 8, 2)
    crate(c, 2, 14)
    r('#6a4637', -14, 14, 23, 3); r('#c98b4a', -14, 14, 23, 1)
  } else if (factory) {
    r('#5d3935', -11, 1, 11, 13); r('#362632', -9, 3, 8, 10)
    p('#ea5929', -9, 12, -8, 6, -6, 9, -4, 4, -2, 12)
    r('#ffd348', -7, 9, 3, 3)
    panes(c, 6, 8, false, true)
    jars(c, 14, 15)
  } else {
    const left = index % 2 ? -7 : 2
    r(ink, left - 3, 2, 8, 13)
    r(index % 3 ? '#905237' : '#397265', left - 2, 3, 5, 11)
    r('#ffc872', left + 1, 8, 1, 2)
    panes(c, index % 2 ? 4 : -8, 7, false, index % 3 !== 1)
    r('#ad8b63', left - 5, 14, 12, 2); r('#f1d597', left - 4, 14, 10, 1)
    if (era >= 2 && index % 2) r('#9d6841', -h, 0, 2 * h, 2)
    if (retail) stall(c, 0, 17, '#b9523d', q)
  }
  roof(c, h, top, hue, dwelling && index % 3 !== 0, q)
  if (store) { crate(c, 14, 17); crate(c, 13, 9) }
  if (dwelling && index % 2 !== 0) { o('#658345', 9, 13, 5, 3); r('#f8b159', 7, 10, 3, 2) }
}

// Each deed keeps its facade family as it is renovated. Pitched and flat
// roofs can coexist, and only a later building gets contemporary fittings.
const finishes = [
  ['#edc898', '#aa7454', '#92513b', 0],
  ['#b2d1bd', '#537c73', '#46656e', 2],
  ['#d1895e', '#8f5448', '#583e42', 1],
  ['#e4e3cf', '#67889a', '#335d73', 4],
  ['#dfaf86', '#9d7059', '#844a36', 3],
  ['#b7c2cf', '#63667d', '#4b485d', 4],
] as const
function balcony(c: C, y: number, flora: boolean) {
  const { r } = pen(c, 0, y)
  r('#403439', -15, -1, 26, 4)
  r('#ead5a9', -14, -1, 24, 1)
  for (let i = -13; i < 12; i += 4) r('#503e3e', i, -5, 1, 5)
  r('#483543', -15, -6, 26, 2)
  r('#cf9960', -15, -6, 26, 1)
  if (flora) {
    for (const x of [-12, 1]) {
      r('#86402c', x, 0, 8, 3)
      r('#609145', x - 1, -2, 9, 3)
      r('#ffcf65', x, -3, 2, 2); r('#fb8560', x + 4, -3, 3, 2)
    }
  }
}
function townhouse(c: C, era: number, index: number, type: Building, q: Rand) {
  const { r, p, o } = pen(c)
  const recent = era === 4, shop = type === '铺面', style = index % 6
  const [stone, shade, trim, ridge] = finishes[style]
  const high = style === 2 || (style === 3 && recent) || (style === 5 && index % 4 === 1)
  const top = high ? -24 : style === 1 ? -12 : -14
  const tilted = style === 0 || style === 1 || style === 4 || style === 5
  o('#34343363', 3, 13, 19, 6)
  r('#393441', -15, top, 30, 16 - top)
  r(stone, -14, top + 1, 28, 13 - top)
  r(shade, 9, top + 1, 5, 13 - top)
  r('#fff1d3', -14, top + 1, 2, 12 - top)
  if (style === 2 || style === 4) {
    for (let y = top + 4; y <= 9; y += 3) {
      for (let i = -11; i < 8; i += 6) {
        r(q() < .5 ? '#742f3034' : '#ffd09770', i + y % 2, y, 3, 1)
      }
    }
  }
  for (const floor of high ? [-11, 0] : [0]) {
    r(trim, -15, floor, 29, 3)
    r(style === 3 && recent ? '#adf1e0' : '#ffe4ae', -16, floor, 31, 1)
    for (const x of [-8, 3]) {
      panes(c, x, floor - 4, true, q() < .33)
      if (style === 1 || style === 4) {
        for (const side of [-1, 1]) r(trim, x + side * 4 - 1, floor - 10, 2, 7)
      }
    }
    if (style === 3 || style === 2) {
      r(trim, 10, floor - 8, 2, 6); r('#7bd0cb', 10, floor - 8, 1, 4)
    }
  }
  if (style === 3 && recent) {
    r('#2e5463', -12, -20, 19, 6)
    for (let x = -11; x < 6; x += 6) {
      r('#79c8c6', x, -20, 5, 5)
      r('#bcf0d9', x, -20, 4, 1)
      r('#61a0b5', x, -16, 5, 1)
    }
  }
  r('#625759', -15, 12, 29, 3)
  panes(c, -8, 9, true, style !== 1)
  r(ink, 0, 4, 7, 11); r(trim, 1, 5, 5, 9)
  r('#fad580', 2, 6, 3, 3)
  r('#efd480', 4, 11, 1, 1)
  r('#bfb6a1', -1, 14, 10, 2)
  if (tilted) {
    if (style === 1 || style === 5) {
      r('#483943', 6, top - 14, 6, 14)
      r('#bf7852', 7, top - 12, 4, 12)
      r('#483943', 5, top - 16, 8, 4)
      r('#efb077', 6, top - 15, 6, 1)
    }
    roof(c, 14, top, roofs[ridge], style === 0 || style === 5, q)
  } else {
    p('#423e4b', -16, top + 2, -12, top - 4, 13, top - 4, 17, top + 2)
    r('#4b4a54', -16, top, 32, 4)
    r('#e9dec4', -16, top - 1, 32, 2)
    r(shade, -13, top - 3, 26, 2)
    r(ink, -8, top - 7, 8, 5); r(stone, -7, top - 6, 6, 3)
    if (style === 2) {
      r(trim, -17, top - 1, 33, 3)
      r('#fbc38a', -16, top - 1, 32, 1)
      for (const x of [-14, -5, 4, 10]) r(trim, x, top, 3, 4)
      r(trim, -13, top - 6, 7, 6); r(stone, -12, top - 5, 5, 3)
    } else if (recent) {
      r('#61c5c7', -14, top + 1, 28, 1)
      r('#29516b', 2, top - 6, 11, 4); r('#6bcbcf', 3, top - 6, 9, 1)
      for (let i = 0; i < 2; i++) r('#97d8dd', 5 + i * 4, top - 5, 1, 3)
    }
  }
  if (shop) {
    stall(c, 0, 18, index % 2 ? '#3d9690' : '#c25134', q)
    r(ink, 11, -9, 10, 2); r(post, 18, -8, 2, 4)
    r(ink, 15, -5, 8, 10); r('#e9a750', 16, -4, 6, 8); r('#ffef99', 17, -3, 3, 5)
  } else if (style === 0 || style === 2 || style === 5) balcony(c, 0, style !== 5)
  else if (style === 4 || style === 1) {
    r('#61504d', -13, 9, 10, 3); r('#7d994b', -12, 8, 9, 2); r('#ffe28a', -9, 7, 3, 2)
    p(trim, -1, 5, 1, 2, 8, 2, 11, 5, 11, 7, -1, 7)
    r('#edd395', 0, 5, 10, 1)
  }
}

export function streetBuilding(c: C, l: Lot, t: Town, q: Rand) {
  if (!l.kind || l.kind === '道路') return
  const index = ((l.parcel ?? 0) * 37 + t.id * 7 + Math.floor(q() * 131)) % 60
  const era = l.builtEra ?? t.era
  if (l.kind === '货栈') {
    const { r, p } = pen(c)
    for (const x of [-14, 12]) r(post, x, -12, 3, 26)
    r('#755341', -16, 10, 33, 5); r('#ebad63', -16, 10, 33, 2)
    for (let i = 0; i < 3; i++)crate(c, -10 + 10 * i, 10)
    crate(c, -6, 1); crate(c, 4, 1)
    p(ink, -20, -7, -12, -17, 9, -17, 20, -7, 20, -4, -20, -4)
    p('#637679', -18, -7, -11, -16, 9, -16, 18, -7)
    r('#e4bd86', -19, -7, 38, 2)
    jars(c, 17, 15)
    return
  }
  const front = l.entry
  if (front && l.kind !== '工坊' && l.kind !== '仓库') {
    const x = front.x < l.x ? 1 : -1
    if (index % 3 !== 0) bush(c, x * 18, 12, '#ffe996', q)
  }
  if (era >= 3 && !l.pioneer) townhouse(c, era, index, l.kind, q)
  else cottage(c, l.kind, era, index, q)
  if (front && front.y < l.y) {
    // The side wicket remains visible when the frontage is behind a roof.
    const { r } = pen(c)
    r(post, -19, -14, 3, 19); r(light, -19, -15, 3, 2)
    r('#9f763f', -19, -12, 7, 2)
    r('#edd68b', -14, -11, 4, 5)
  }
}

export function streetFixtures(c: C, t: Town, g: Plan) {
  const { r, o, p } = pen(c)
  const q = rng('lanterns' + t.name)
  for (const l of g.lots) {
    if (l.kind !== '道路' || l.pending || !g.district!.trunk.includes(l.parcel!)) continue
    const x = l.x * 100, y = l.y * 100
    const k = g.district!.trunk.indexOf(l.parcel!)
    const a = parcel(g.district!.trunk[k - 1] ?? g.district!.trunk[k + 1] ?? l.parcel!)
    const vertical = a.x === l.x, s = k % 2 ? 1 : -1
    const px = x + (vertical ? 16 * s : 8), py = y + (vertical ? -8 : 16 * s)
    if (g.paths.some(path => {
      const b = curve(path, .5)
      return (px - b.x * 100) ** 2 + (py - b.y * 100) ** 2 < (path.wide * 50 + 2) ** 2
    })) continue
    if (k % 3 === 0) lamp(c, px, py, t.era)
    else if (k % 3 === 1) bush(c, px, py, '#ffed91', q)
    else {
      o('#47353442', px + 2, py, 6, 2)
      r(post, px - 1, py - 17, 3, 18)
      r(light, px - 1, py - 17, 1, 14)
      p(ink, px - 5, py - 15, px + 5, py - 15, px + 9, py - 12, px + 5, py - 9, px - 5, py - 9)
      r('#d89650', px - 4, py - 14, 10, 4)
      r('#fff1b6', px - 2, py - 13, 5, 1)
    }
  }
}

export function cartPoint(city: City, phase: number) {
  const o = city.orders.at(-1)
  if (!o?.escrow) return
  const f = city.urban?.flow
  const a = parcel(o.cell)
  const route = city.urban ? freightRoute(city, o.cell) : []
  const next = route[1]
  const previous = f?.route.at(-2)
  const b = next === undefined ? a : parcel(next)
  const slot = f && o.id === f.cart && !cartStop(city) ? Math.max(f.waits * 6, f.beat ?? 0) : 24
  const x = slot >= 18 || phase <= slot ? 0 : Math.min(1, (phase - slot) / 6)
  const point = between(a, b, x * x * (3 - 2 * x))
  const pre = previous === undefined ? a : parcel(previous)
  return { ...point, dx: next !== undefined ? b.x - a.x : a.x - pre.x, dy: next !== undefined ? b.y - a.y : a.y - pre.y }
}
export function streetCart(c: C, city: City, era: number, phase: number) {
  const a = cartPoint(city, phase)
  if (!a) return
  c.save()
  c.translate(a.x * 100, a.y * 100)
  if (a.dy) {
    const { r, o } = pen(c)
    o('#41313b6b', 1, 1, 8, 11)
    for (const side of [-1, 1]) for (const y of [-7, 3]) r('#292d3b', side * 6 - 1, y, 3, 6)
    r(ink, -6, -10, 13, 21); r(era < 3 ? '#a66932' : '#4c8792', -5, -9, 11, 19)
    r('#dfac65', -5, -8, 1, 16)
    r(ink, -5, a.dy > 0 ? 4 : -11, 11, 7)
    r(era < 3 ? '#e4a055' : '#6eb5c4', -4, a.dy > 0 ? 5 : -10, 9, 5)
    crate(c, 0, a.dy > 0 ? 3 : 7)
  } else {
    c.translate(0, 6); c.scale(a.dx < 0 ? -.67 : .67, .68)
    cart(c, 0, 0, era)
  }
  c.restore()
}


// A view-only overlay uses the same route as the next cart beat.
export function showFreight(c: C, city: City) {
  const order = city.orders.at(-1)
  const path = freightRoute(city, order?.escrow ? order.cell : undefined)
  if (!path.length) return
  const pts = [...path, city.warehouse].map(parcel)
  c.save()
  c.scale(.01, .01)
  c.lineCap = c.lineJoin = 'round'
  for (const [width, color] of [[8, '#142f3ec9'], [4, '#68f6cf']] as const) {
    c.beginPath()
    for (const a of pts) c.lineTo(100 * a.x, 100 * a.y)
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], u = between(a, b, .55)
    c.save()
    c.translate(u.x * 100, u.y * 100)
    c.rotate(Math.atan2(b.y - a.y, b.x - a.x))
    const { p } = pen(c)
    p('#142f3e', -5, -7, 7, 0, -5, 7)
    p('#ffffb1', -3, -4, 4, 0, -3, 4)
    c.restore()
  }
  c.restore()
}
