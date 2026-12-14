import { adjacent, fieldAt, front, parcel, streetEra, type Survey } from '../core/streetPlan'
import type { Town, World } from '../core/types'
import { grounds } from '../core/landUse'
import type { Room } from '../core/address'
import { apronScale } from '../core/homeGeometry'
import { layoutRandom } from '../core/layoutRandom'
import type { Lot, Path, Streets } from './cityPlan'
import type { XY } from './travel'
import { sitePoint } from './lineSite'
import { along, between, footpaths, segment } from './lanes'
import { boardwalk } from './riverfront'

export type Neighbourhood = {
  rooms: Room[]
  doors: XY[]
  yard: XY
  trunk: number[]
  corners: XY[]
  quay?: Landing
  planks: { i: number; j: number }[]
}
const wet = (i: number) => i < 2 || i === 8
const dist = (a: XY, b: XY) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2

type Landing = NonNullable<Survey['quay']> & { dock: number; water: number; fishing: boolean }

// When a town is built beside an actual fishing route, put its landing on
// that route. Inland rivers get a local landing. A survey is not a licence
// to paint a jetty over a pre-existing house or a completed road.
function findLanding(w: World, t: Town, R: number, lots: Lot[], shore: Survey['quay']) {
  if (!shore) return
  const port = grounds(w, t).port
  let best = Infinity, result: Landing | undefined
  const { width, height } = w.map
  const tile = (x: number, y: number) => x + t.x + (y + t.y) * width
  for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) {
    const land = fieldAt(w, t, x, y)
    if (wet(land) || land === 7 || x * x + y * y > 25) continue
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const wx = t.x + x + dx, wy = t.y + y + dy
      if (wx < 0 || wx >= width || wy < 0 || wy >= height || !wet(fieldAt(w, t, x + dx, y + dy))) continue
      if (Math.hypot(x + dx, y + dy) > R - .16) continue
      const a = x + .58 * dx, b = y + .58 * dy
      const hx = .215 + .355 * Math.abs(dx), hy = .215 + .355 * Math.abs(dy)
      if (lots.some(l => Math.abs(l.x - a) < hx + l.hx && Math.abs(l.y - b) < hy + l.hy)) continue
      const dock = tile(x, y), water = tile(x + dx, y + dy)
      const fishing = dock === port?.approach.at(-1) && water === port?.boat[0]
      const score = dist(shore, { x, y }) + Number(dx !== shore.dx || dy !== shore.dy) * .5 - (fishing ? 100 : 0)
      if (score >= best) continue
      best = score
      result = { x, y, dx, dy, dock, water, fishing }
    }
  }
  return result
}

// A southern gate is preferred, unless it faces another parcel or open
// water. Try the other edges before tracing the common farm track.
function entrance(l: Lot, lots: Lot[], terrain: Streets['terrain'], R: number) {
  let best = Infinity, gate = { x: l.x, y: l.y + l.hy + .11 }
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
    for (const shift of [0, .48, -.48]) {
      const x = l.x + dx * (l.hx + .12) + dy * l.hx * shift
      const y = l.y + dy * (l.hy + .12) + dx * l.hy * shift
      const a = Math.round(x * 8) / 8, b = Math.round(y * 8) / 8
      const edge = Math.hypot(a, b) > R - .28
      let s = 2 * (1 - dy) + Math.abs(shift) + (wet(terrain(a, b)) ? 16 : 0) + (edge ? 150 : 0)
      for (const t of lots) {
        if (t === l || t.kind === '道路') continue
        const gap = Math.max(Math.abs(a - t.x) - t.hx, Math.abs(b - t.y) - t.hy)
        if (gap < .09) s += 100
        else if (gap < .145) s += 3
      }
      if (s >= best) continue
      best = s
      gate = { x, y }
    }
  }
  return gate
}

export function urbanStreets(w: World, t: Town, R: number): Streets {
  const c = w.industry.cities[t.id], u = c.urban!, trunk = u.trunk
  const terrain = (x: number, y: number) => fieldAt(w, t, x, y)
  const paths: Path[] = [], lots: Lot[] = [], homes = u.courts
  const q = layoutRandom(w.seed + '/courts/' + t.id)
  const hubs: XY[] = Array.from({ length: 15 }, () => ({ x: 0, y: 0 }))
  const doors: XY[] = hubs.slice()
  const pending = c.project?.title === '翻修' ? [] : c.project?.sites ?? []
  const entries = [...c.sites, ...pending]
  const roads = entries.filter(s => s.type === '道路').map(s => s.tile)
  const roots = roads.map(parcel), corners: XY[] = []
  const stops: { point: XY; wide: number }[] = []
  const stop = (point: XY, wide = .11) => stops.push({ point, wide })
  const apron = apronScale(w, t)
  const planned = new Set(pending.map(s => s.tile))

  // One continuous surface across parcel boundaries. Round a corner only
  // when the two arms have the same priority and no third arm joins it.
  for (const i of roads) {
    const a = parcel(i), main = trunk.includes(i)
    const arms = adjacent(i).filter(j => roads.includes(j)).map(j => {
      const built = !planned.has(i) && !planned.has(j), primary = main && trunk.includes(j)
      const kind: Path['kind'] = !built ? '放线' : primary ? '主街' : '支路'
      return { mid: between(a, parcel(j)), wide: !built ? .105 : primary ? .215 : .148, kind }
    })
    if (arms.length === 2 && arms[0].kind === arms[1].kind) {
      const [l, r] = arms
      segment(paths, l.mid, r.mid, l.wide, l.kind, a)
    } else {
      for (const arm of arms) segment(paths, a, arm.mid, arm.wide, arm.kind)
      if (arms.length >= 3 && !planned.has(i)) corners.push(a)
    }
    lots.push({ ...a, parcel: i, kind: '道路', site: 5, hx: .235, hy: .235, pending: planned.has(i) })
  }
  if (!roots.length) roots.push({ x: 0, y: 0 })
  function approach(tile: number, road: number | undefined, wide = .105) {
    const a = parcel(tile), b = road === undefined ? { x: a.x, y: a.y + .5 } : parcel(road)
    const gate = between(a, b, .5)
    segment(paths, a, b, wide, '门前')
    return gate
  }
  const first = c.sites.find(x => x.type === '住宅')
  for (const s of entries) {
    if (s.type === '道路') continue
    const a = parcel(s.tile), gate = approach(s.tile, front(c, s.tile), s.type === '仓库' ? .185 : s.type === '住宅' ? .095 : .132)
    const site = { 住宅: 6, 仓库: 10, 工坊: 1, 铺面: 3, 货栈: 9 }[s.type]
    const base = 'tick' in s ? streetEra(c, s, t.era) : t.era
    lots.push({
      ...a, site, kind: s.type, parcel: s.tile, pending: planned.has(s.tile), hx: .193, hy: .185,
      entry: gate, builtEra: base, pioneer: s === first || s.type === '工坊' || s.type === '仓库'
    })
    if (site === 10 || site === 1) { hubs[site] = a; doors[site] = gate }
  }
  if (!entries.some(s => s.type === '仓库')) {
    hubs[10] = doors[10] = { x: -.85, y: -1.24 }
    lots.push({ ...hubs[10], site: 10, hx: .24, hy: .18, crates: true })
    stop(hubs[10])
  }
  if (!entries.some(s => s.type === '工坊')) hubs[1] = doors[1] = { x: .95, y: 1 }
  function reserve(i: number, site: number, use: Lot['use'], fallback: XY) {
    const a = i >= 0 ? parcel(i) : fallback
    const access = i >= 0 ? roads.filter(k => adjacent(i).includes(k)) : []
    const gate = access.length ? approach(i, access[0], .18) : { x: a.x, y: a.y + .25 }
    if (!access.length) stop(gate)
    hubs[site] = a
    doors[site] = gate
    lots.push({ ...a, site, use, entry: gate, hx: site === 5 ? .163 : .15, hy: site === 5 ? .158 : .13 })
    return a
  }
  reserve(u.square, 5, '广场', { x: .35, y: 1.25 })
  const yard = reserve(u.yard, 9, '装卸', { x: -.6, y: 1.25 })
  const civic: Lot[] = []
  for (const pad of u.pads) {
    const a = { x: pad.x, y: pad.y }, site = pad.site
    if (!pad.patch) hubs[site] = a
    const field = site === 0
    const l: Lot = { ...pad, field, use: site === 3 ? '集市' : field ? pad.patch ?? '菜圃' : undefined }
    lots.push(l)
    civic.push(l)
  }
  hubs[6] = homes[0]; doors[6] = { x: homes[0].x, y: homes[0].y + .54 }
  for (const [n, a] of homes.entries()) {
    if (t.housing && !t.housing.lots.some(l => l.plot === n)) continue
    const door = { x: a.x, y: a.y + .55 }
    lots.push({ ...a, site: 6, hx: .307, hy: .275, use: '院落', entry: door })
    segment(paths, { x: a.x, y: a.y + .14 }, door, .124, '院前')
    const dx = .485 * apron
    segment(paths, { x: a.x - dx, y: door.y }, { x: a.x + dx, y: door.y }, .18, '院前')
    stop(door, .085)
  }
  for (const l of t.eco.lines ?? []) {
    const site = sitePoint(l, w.map.width)
    const x = site.x - t.x, y = site.y - t.y
    if (x * x + y * y > (R - .24) ** 2) continue
    const door = { x, y: y + .27 }
    lots.push({ x, y: y - .045, site: l.kind === '梯田' ? 0 : 1, hx: .293, hy: .25, use: '生产', entry: door })
    segment(paths, { x, y: y + .125 }, door, .125, '门前')
    stop(door, l.kind === '梯田' ? .096 : .139)
  }
  const quay = findLanding(w, t, R, lots, u.land.quay)
  if (quay) {
    const end = { x: quay.x + quay.dx * .87, y: quay.y + quay.dy * .87 }
    hubs[15] = end
    doors[15] = quay
    lots.push({ ...end, site: 15, use: '码头', hx: .16 + .25 * Math.abs(quay.dx), hy: .16 + .25 * Math.abs(quay.dy) })
    segment(paths, quay, end, .28, '码头')
    stop(quay, .158)
  }
  for (const l of civic) {
    const b = l.entry = entrance(l, lots, terrain, R), site = l.site
    if (l.x === hubs[site].x && l.y === hubs[site].y) doors[site] = b
    if ([7, 11, 12, 13].includes(site)) continue
    stop(b, site === 3 ? .137 : site === 0 ? .077 : .096)
    segment(paths, between(l, b, .61), b, site === 3 ? .135 : .086, '门前')
  }
  footpaths(R, terrain, lots, paths, roots, stops)

  const { planks, paved } = boardwalk(terrain, paths, lots, apron)
  const clear = new Set<number>(), key = (x: number, y: number) => Math.round(x * 10) + Math.round(y * 10) * 256
  for (const p of paths) along(p, .065, (x, y) => {
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (i * i + j * j <= 6) clear.add(key(x + i * .1, y + j * .1))
  })
  function empty(a: XY, gap: number) {
    if (lots.some(b => Math.abs(a.x - b.x) < b.hx + gap && Math.abs(a.y - b.y) < b.hy + gap)) return false
    return !homes.some(b => Math.abs(a.x - b.x) < .56 * apron + gap && a.y > b.y + .33 - gap && a.y < b.y + .38 + .48 * apron + gap)
  }
  for (let i = 0; i < R * R * 24; i++) {
    const a = { x: R * (q() * 2 - 1), y: R * (q() * 2 - 1) }, d = Math.hypot(a.x, a.y), g = terrain(a.x, a.y)
    if (wet(g) || d > R - .2 || d < .54 || clear.has(key(a.x, a.y)) || !empty({ x: a.x, y: a.y - .065 }, .237)) continue
    if (q() > (d > R - 1 ? .86 : g === 4 ? .57 : d < 2.3 ? .13 : .27)) continue
    lots.push({ ...a, site: 12, tree: true, hx: .138, hy: .17 })
  }
  return { R, hubs, lots, paths, homes, terrain, paved, district: { doors, trunk, yard, corners, quay, planks, rooms: u.rooms } }
}
