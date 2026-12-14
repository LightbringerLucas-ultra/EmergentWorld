import type { Lot, Plan, Path } from './cityPlan'
import type { Town } from '../core/types'
import { type C, type Rand, pen, rng, tree } from './draw'
import { curve, along } from './lanes'

function shrub(c: C, x: number, y: number, q: Rand, blossom = false) {
  const { r, o } = pen(c, x, y)
  o('#3f442467', 1, 1, 5, 2)
  o('#385135', 0, 0, 4, 3)
  o(q() < .5 ? '#698737' : '#578248', -.5, -1.5, 3.8, 2.8)
  r('#a4bf54', -3, -4, 4, 2)
  r('#c6cc6a', -2, -4, 2, 1)
  if (blossom) r(q() < .6 ? '#ffe797' : '#ed8254', 0, -2, 2, 2)
}

// A soil margin around a working plot. Vary the boundary rather than
// laying a flat grid under the whole town.
function edge(c: C, x: number, y: number, hx: number, hy: number, q: Rand) {
  const { o, r } = pen(c, x, y)
  o('#6355362f', 1, 4, hx * 1.25, hy * 1.23)
  for (let i = 0; i < 50; i++) {
    const a = q() * Math.PI * 2
    const u = Math.round((q() * .4 + .74) * Math.cos(a) * hx)
    const v = Math.round((q() * .4 + .74) * Math.sin(a) * hy)
    o(i % 3 === 1 ? '#84613021' : '#d7bb693c', u, v, 3 + q() * 5, 1 + q() * 3)
    r('#e9c8678c', u, v, 1 + q() * 2, 1)
  }
}

export function foundations(c: C, t: Town, g: Plan) {
  for (const l of g.lots) {
    if (l.tree || l.kind === '道路' || l.pending || l.use === '码头' || l.site === 7 || l.site === 11 || l.site >= 12) continue
    const q = rng('base/' + l.x + '/' + l.y)
    const x = Math.round(l.x * 100), y = Math.round(l.y * 100)
    const { r, o, p } = pen(c, x, y)
    if (l.use === '院落') {
      edge(c, x, y + 24, 43, 33, q)
      edge(c, x, y + 51, 48, 19, q)
      o('#b3925ab5', 0, 50, 49, 17)
      o('#d5af68', -2, 47, 43, 16)
      o('#d6b777', 0, 36, 22, 20)
      for (let i = 0; i < 72; i++) {
        const a = q() * 2 * Math.PI, n = q()
        const u = Math.cos(a) * n * 45, v = 48 + Math.sin(a) * n * 15
        r(i % 2 ? '#ffdf8d90' : '#976c4366', u, v, q() * 5 + 1, q() * 2 + 1)
      }
      for (let i = 0; i < 5; i++) {
        const u = i % 2 ? -2 : 1
        r('#9f704a', u - 6, 22 + i * 6, 12, 5)
        r('#dfc49b', u - 6, 22 + i * 6, 12, 4)
        r('#fff0b0', u - 6, 22 + i * 6, 11, 1)
      }
      for (const s of [-1, 1]) {
        const u = s * 37
        for (let i = 0; i < 5; i++)shrub(c, x + u - s * (i % 2) * 2, y + 13 + i * 5, q, i % 2 === 0)
        if (s === 1 && q() > .35) {
          r('#855532', u - 4, 30, 3, 13)
          r('#ecc382', u - 3, 30, 1, 13)
          r('#60584c', u - 20, 31, 18, 1)
          r('#fff1b0', u - 18, 32, 4, 6)
          r('#e78257', u - 12, 32, 5, 5)
        }
      }
      continue
    }
    if (l.parcel !== undefined || l.use === '装卸' || l.use === '广场') {
      edge(c, x, y + 2, 25, 21, q)
      const garage = l.kind === '仓库' || l.kind === '货栈' || l.kind === '工坊'
      const road = l.entry ? { x: Math.sign(l.entry.x - l.x), y: Math.sign(l.entry.y - l.y) } : { x: 0, y: 1 }
      const tone = garage ? '#b68d58' : (l.builtEra ?? 0) >= 3 ? '#b0a28a' : '#caa56b'
      const ex = road.x * 9, ey = road.y * 9
      p('#76523259', -21, -18, 20, -18, 23, 10, 22, 21, -20, 22, -23, -7)
      r(tone, -20, -17, 41, 37)
      r(tone, ex - 10, ey - 10, 20, 20)
      // Extend the forecourt to the kerb; the gate always faces its deed.
      for (let i = 0; i < 7; i++) {
        const k = 13 + i * 3.5
        r(tone, road.x * k - (road.x ? 2 : 12), road.y * k - (road.y ? 2 : 11), road.x ? 5 : 25, road.y ? 5 : 23)
      }
      for (let i = 0; i < 48; i++) {
        const px = q() * 40 - 20, py = q() * 37 - 17
        r(i % 2 ? '#fff3bf54' : '#74513947', px, py, 3 + q() * 5, 1 + q())
      }
      if (l.use === '装卸' || l.use === '广场') continue
      if (road.y < 0) {
        r(tone, -21, -23, 8, 40)
        for (let j = -3; j <= 4; j++) r('#edce9796', -21, j * 5, 6, 3)
      }
      if (road.x) {
        r(tone, road.x < 0 ? -24 : -2, 11, 27, 8)
        for (let j = 0; j < 5; j++)r('#efc886bd', road.x * j * 5 - 2, 13, 4, 6)
      }
      // A cast shadow and a short run of fencing mark the private edge.
      p('#362d3157', -15, 10, -7, -16, 15, -13, 24, -2, 23, 17, 14, 21, -11, 18)
      if (!garage) {
        const side = road.x === 1 ? -1 : 1
        const xx = side * 21
        r('#835336', xx, -16, 2, 33)
        r('#cd9a5a', xx, -15, 1, 31)
        for (let j = -2; j <= 2; j++) {
          r('#664333', xx - 1, j * 7 - 4, 4, 6)
          r('#efc079', xx - 1, j * 7 - 4, 3, 2)
        }
        for (let j = 0; j < 4; j++)shrub(c, x + side * 18, y + j * 6 - 10, q, j === 0)
        if (q() < .66) shrub(c, x + side * 13, y + 18, q, true)
      }
    } else if (l.field || l.use === '集市' || l.use === '生产') {
      edge(c, x, y + 4, l.hx * 106, l.hy * 103, q)
      if (l.field) { r('#a58148', -l.hx * 100 - 2, -l.hy * 100 + 1, l.hx * 200 + 4, l.hy * 200 + 2); continue }
      o('#bf995f8a', 0, 4, l.hx * 108, l.hy * 110)
      if (l.use === '生产') {
        for (let j = 0; j < 5; j++) {
          r('#836044', -26 + j * 12, 17, 10, 4); r('#ceaf79', -26 + j * 12, 17, 10, 2)
        }
        for (const u of [-28, 27]) {
          r('#705448', u, 0, 3, 19)
          r('#d28f56', u, 1, 2, 16)
          r('#efd68a', u - 1, 0, 4, 3)
        }
      }
    }
  }
}

export function borders(c: C, g: Plan, t: Town) {
  const { o, r } = pen(c)
  const roads = new Set<number>()
  const grid = (x: number, y: number) => Math.round(x * 20) + 512 * Math.round(y * 20)
  for (const p of g.paths) along(p, .048, (x, y) => {
    const n = p.wide > .145 ? 3 : 2
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (i * i + j * j <= n * n) roads.add(grid(x + i / 20, y + j / 20))
  })
  const clear = (x: number, y: number) => !roads.has(grid(x, y)) &&
    !g.lots.some(b => !b.tree && b.kind !== '道路' && Math.abs(b.x - x) < b.hx + .03 && Math.abs(b.y - y) < b.hy + .04)
  const q = rng(t.name + '-lanes')
  // Footpaths fade into sod and little banks of pebbles. Street corners
  // remain open so a turning cart and any walkers can actually be seen.
  for (const a of g.paths) {
    if (a.kind !== '小径' && a.kind !== '主街' && a.kind !== '支路') continue
    const dirt = a.kind === '小径', dx = a.a.x - a.b.x, dy = a.a.y - a.b.y, length = Math.hypot(dx, dy)
    for (let i = 0; i < length * (dirt ? 30 : 16); i++) {
      const b = curve(a, q()), k = (q() < .5 ? -1 : 1) * (a.wide * .5 + q() * .054) / length
      const x = b.x + dy * k, y = b.y - dx * k
      const tone = q()
      if (dirt) {
        if (g.terrain(x, y) === 8 || g.terrain(x, y) < 2) continue
        r(tone < .3 ? '#7177418c' : tone < .7 ? '#f5d68b8a' : '#cfb571a8', x * 100, y * 100, 1 + q() * 4, 1 + q() * 2)
      }
      if (q() < .94) continue
      const fx = b.x + dy * k * 1.97, fy = b.y - dx * k * 1.97
      if (g.terrain(fx, fy) < 2 || g.terrain(fx, fy) === 8 || !clear(fx, fy)) continue
      if (tone > .34) shrub(c, fx * 100, fy * 100, q, tone > .82)
      else { o('#63743c91', fx * 100, fy * 100, 3, 1.5); r('#e9d490', fx * 100 - 1, fy * 100 - 2, 3, 2) }
    }
  }
  // A few older trees shade the outer courts instead of repeating identical
  // green verges on each individual road segment.
  for (const a of g.homes) {
    for (const side of [1, -1]) {
      const x = a.x + side * .47, y = a.y + .17
      if (!clear(x, y) || q() < .4 || g.terrain(x, y) < 2 || g.terrain(x, y) === 8) continue
      c.save()
      c.translate(x * 100, y * 100)
      c.scale(1.22, 1.22)
      tree(c, 0, 0, q() < .4 ? 1 : 2, q)
      c.restore()
    }
  }
}
