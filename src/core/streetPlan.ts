import type { Building, City, Project, Site } from './industry'
import type { Town, World } from './types'
import { hash } from './random'
import type { Room } from './address'
import { outskirts, sitCourts, type Pad } from './outskirts'
import { courtyards } from './homeGeometry'

import { adjacent, grid, lots, missingLink, type Point } from './streetNetwork'
export { adjacent, parcel, type Point } from './streetNetwork'

export type Frontage = { tile: number; type: Building }
export type District = '市街' | '作坊街' | '里巷' | '仓巷' | '外街'
export type Survey = {
  farm: Point
  woods: Point
  trade: Point
  quay?: Point & { dx: number; dy: number }
}
export type StreetBook = {
  land: Survey
  pads: Pad[]
  courts: Point[]
  rooms: Room[]
  trunk: number[]
  square: number
  yard: number
  inherited?: number
  // Renovation never destroys the historical land deed or changes its identifier.
  rebuilt: { tile: number; tick: number; era: number; project: number }[]
  flow?: {
    tick: number; people: number; loads: number; capacity: number; waits: number
    cart?: number; moved: number; route: number[]; stop?: string; beat?: number
  }
  delayed: number
}

const water = (g: number) => g < 2 || g === 8
const dx = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
const dist = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2

export function fieldAt(w: World, t: Town, x: number, y: number) {
  const i = Math.round(x) + t.x, j = Math.round(y) + t.y
  return i < 0 || i >= w.map.width || j < 0 || j >= w.map.height ? 0 : w.map.tiles[i + j * w.map.width]
}

// Look beyond the cadastral grid. An open shore, a group of fields and a
// stand of trees are stronger cues than a single speck of good terrain.
function survey(w: World, t: Town): Survey {
  const key = w.seed + '/shore/' + t.id + '/'
  let forest = Infinity, grain = Infinity, shore = Infinity
  let woods = { x: 3, y: 1 }, farm = { x: -3, y: 1 }, quay: Survey['quay']
  const directions = [[0, -1], [1, 0], [0, 1], [-1, 0]]
  for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
    const d2 = x * x + y * y
    if (!d2 || d2 > 26) continue
    const g = fieldAt(w, t, x, y)
    if (water(g) || g === 7) continue
    const bias = hash(key + x + '/' + y) % 41
    let green = 0, field = 0
    for (const [u, v] of directions) {
      const a = fieldAt(w, t, x + u, y + v)
      if (a === 4 || a === 5 || a === 6) green++
      if (a === 3 || a === 2) field++
      if (!water(a) || (x + u) ** 2 + (y + v) ** 2 > 28 ||
        x + u + t.x < 0 || x + u + t.x >= w.map.width || y + v + t.y < 0 || y + v + t.y >= w.map.height) continue
      const q = d2 * 5 + bias + (a === 8 ? 0 : 8) - (u * x + v * y) * 4
      if (q < shore) {
        shore = q
        quay = { x, y, dx: u, dy: v }
      }
    }
    const f = Math.abs(d2 - 9) * 3 + bias
    const tree = f - green * 8 - (g === 4 ? 54 : g === 5 || g === 6 ? 37 : 0)
    const bread = f - field * 6 - (g === 3 ? 45 : g === 2 ? 30 : 0)
    if (tree < forest) { forest = tree; woods = { x, y } }
    if (bread < grain) { grain = bread; farm = { x, y } }
  }
  const peer = w.towns.filter(a => a !== t && a.pop).sort((a, b) => dist(a, t) - dist(b, t))[0]
  const length = peer ? Math.max(1, Math.abs(peer.x - t.x), Math.abs(peer.y - t.y)) : 1
  const trade = peer ? { x: 3 * (peer.x - t.x) / length, y: 3 * (peer.y - t.y) / length } : farm
  return { farm, woods, trade, ...(quay ? { quay } : {}) }
}

export function streetBook(w: World, t: Town, c: City, inherited = false): StreetBook {
  const trunk = c.road.concat((c.project?.sites ?? []).filter(b => b.type === '道路').map(b => b.tile))
  const land = survey(w, t)
  const courts = inherited ? courtyards(w.seed, t.name) : sitCourts(w, t, land)
  const book: StreetBook = { land, courts, rooms: [], pads: outskirts(w, t, land, courts), trunk, square: -1, yard: -1, rebuilt: [], delayed: 0 }
  if (trunk.length) {
    if (inherited) book.inherited = w.tick
    reserve(c, book, [...c.sites, ...(c.project?.sites ?? [])])
  }
  return book
}

function reserve(c: City, u: StreetBook, deeds: Frontage[]) {
  const occupied = new Set(deeds.map(d => d.tile))
  const { trunk } = u
  function pick(near: number[], target: Point) {
    let tile = -1, best = Infinity
    for (let j = 0; j < near.length; j++) for (const i of adjacent(near[j])) {
      if (occupied.has(i)) continue
      const s = c.value[i] + 5 * j + (water(c.ground[i]) ? 40 : 0) + dx(lots[i], target)
      if (s < best) { best = s; tile = i }
    }
    // The original 2.11 frontage can already be full. Reserve the closest
    // vacant plot beyond it so a later extension cannot build over the square.
    if (tile < 0) {
      for (const [i, a] of lots.entries()) {
        if (occupied.has(i)) continue
        const gap = Math.min(...near.map(j => dx(lots[j], a)))
        const s = 24 * gap + c.value[i] + (water(c.ground[i]) ? 40 : 0) + dx(a, target)
        if (s < best) { best = s; tile = i }
      }
    }
    if (tile >= 0) occupied.add(tile)
    return tile
  }
  const warehouse = deeds.find(d => d.type === '仓库')?.tile
  u.yard = pick(trunk.slice(-2).reverse(), warehouse === undefined ? u.land.farm : lots[warehouse])
  const centre = trunk.slice().sort((a, b) => dist(lots[a], lots[31]) - dist(lots[b], lots[31]))
  u.square = pick(centre, u.land.trade)
}

// Each alternative is a simple rectilinear walk. Both endpoints have a
// separate building, so even the last parcel remains passable.
type End = { plot: number; extra: number }
type Path = { cells: number[]; bends: number; centre: number; from: End[]; to: End[] }
// Endpoints depend only on the 9 × 7 grid. Share these alternatives
// across cities, leaving terrain, price and budget to the town survey.
function frontage(cells: number[], tile: number) {
  return grid[tile].filter(plot => !cells.includes(plot)).map(plot => ({
    plot, extra: grid[plot].filter(i => cells.includes(i)).length - 1,
  }))
}
const paths: Path[] = []
function extend(cells: number[], bend: number, nearest: number) {
  const at = cells.at(-1)!
  if (cells.length >= 5 && nearest <= 0.5 && Math.abs(lots[at].x) + Math.abs(lots[at].y) >= 1)
    paths.push({ cells, bends: bend, centre: nearest, from: frontage(cells, cells[0]), to: frontage(cells, at) })
  if (cells.length === 7) return
  for (const next of grid[at]) {
    const q = lots[next]
    if (Math.abs(q.x) > 1.5 || Math.abs(q.y) > 1 || dx(q, lots[cells[0]]) * 2 !== cells.length) continue
    const turns = bend + Number(cells.length > 1 && next - at !== at - cells[cells.length - 2])
    if (turns > 2) continue
    extend([...cells, next], turns, Math.min(nearest, dist(q, lots[31])))
  }
}
for (let i = 0; i < lots.length; i++) {
  const { x, y } = lots[i]
  if (Math.abs(x) <= 1.5 && Math.abs(y) <= 1 && Math.abs(x) + Math.abs(y) >= 1) extend([i], 0, x * x + y * y)
}

export function initialStreet(w: World, t: Town, c: City, budget: number) {
  const u = c.urban!, { woods, farm, trade, quay } = u.land
  const port = quay ?? farm
  const source = lots.map((a, i) => 4 * dx(a, woods) + (c.ground[i] === 4 ? -3 : 0))
  const sink = lots.map(a => 4 * dx(a, port) + dx(a, trade) + dx(a, farm))
  const terrain = lots.map((_, i) => c.value[i] + (water(c.ground[i]) ? 75 : c.ground[i] === 7 ? 32 : 0))
  const salt = hash(w.seed + '/bend/' + t.id)
  let best = Infinity, road: number[] = [], warehouse = -1, workshop = -1
  for (const { cells, bends, centre, from, to } of paths) {
    const first = cells[0], last = cells[cells.length - 1]
    const bias = (Math.imul(salt ^ first * 659 ^ last * 1283 ^ cells[2] * 997, 2654435761) >>> 24) % 6
    const cost = cells.reduce((sum, i) => sum + c.value[i], 0)
    const lane = cells.reduce((sum, i) => sum + terrain[i], 0) + centre * 8 + bias +
      (bends === 0 ? 4 : bends - 1) + 2 * Math.abs(cells.length - 6)
    for (const { plot: a, extra: left } of from) {
      for (const { plot: b, extra: right } of to) {
        if (a === b || cost + c.value[a] + c.value[b] + 12 > budget) continue
        const score = lane + terrain[a] + terrain[b] + source[a] + sink[b] + (left + right) * 3
        if (score >= best) continue
        best = score; road = cells; warehouse = b; workshop = a
      }
    }
  }
  if (road.length) {
    u.trunk = road.slice()
    reserve(c, u, [...road.map(tile => ({ tile, type: '道路' as const })), { tile: warehouse, type: '仓库' }, { tile: workshop, type: '工坊' }])
  }
  return { road, warehouse, workshop, best: Math.round(best) }
}

export function streetName(c: City, tile: number) {
  if (c.urban?.trunk.includes(tile)) return '主街'
  const id = c.sites.find(s => s.tile === tile)?.project
  return c.projects?.find(p => p.id === id)?.title ?? (c.project?.id === id ? c.project?.title : undefined) ?? '街巷'
}
export function streetEra(c: City, site: Site, era: number) {
  if (!c.urban) return era
  return c.urban.rebuilt.slice().reverse().find(b => b.tile === site.tile)?.era ?? site.era ?? 0
}
export function front(c: City, i: number) {
  const u = c.urban
  const type = c.sites.find(s => s.tile === i)?.type ?? c.project?.sites.find(s => s.tile === i)?.type
  if (u && type === '工坊') return u.trunk[0]
  if (u && type === '仓库') return u.trunk.at(-1)
  const all = [...c.road, ...(c.project?.sites ?? []).filter(s => s.type === '道路').map(s => s.tile)]
  return all.find(j => adjacent(i).includes(j))
}

function available(w: World, t: Town, c: City) {
  const u = c.urban!
  const used = new Set([u.square, u.yard, ...c.sites.map(s => s.tile)])
  return lots.map((a, i) => {
    const g = fieldAt(w, t, a.x, a.y)
    return !used.has(i) && !water(g) && g !== 7
  })
}

type Extension = { title: Project['title']; sites: Frontage[]; note: string }
function streetGoal(w: World, t: Town, c: City, kind: District) {
  const { land, trunk, yard } = c.urban!
  if (kind === '作坊街') return lots[c.workshop] ?? land.woods
  if (kind === '市街') return land.trade
  if (kind === '仓巷') return land.quay ?? lots[yard] ?? lots[trunk.at(-1)!]
  // The busiest unserved family entrances exert the strongest pull.
  const doors = c.urban!.courts
  const exits = t.streetExits ?? [], n = Math.max(1, exits.length / (8 + c.urban!.rooms.length))
  let best = -Infinity, goal = land.farm
  for (let i = 0; i < 8; i++) {
    const use = exits.slice(i * n, (i + 1) * n).reduce((s, a) => s + a.length, 0)
    const far = Math.min(...c.road.map(k => dist(doors[i], lots[k])))
    const score = far + 1.5 * Math.min(12, use)
    if (score > best) { best = score; goal = doors[i] }
  }
  return goal
}

function branch(w: World, t: Town, c: City, kind: District, free: boolean[]): Extension | undefined {
  const u = c.urban!, target = streetGoal(w, t, c, kind)
  const shop = kind === '市街' || kind === '作坊街' || kind === '仓巷'
  const type = kind === '市街' ? '铺面' : shop ? '货栈' : '住宅'
  const main = u.trunk
  const aim = kind === '作坊街' ? main[0] : kind === '仓巷' ? main.at(-1)! : u.square
  const roads = new Set(c.road)
  let best = Infinity, chosen: Frontage[] = []
  // A loop gives the goods cart a second path. A spur has more frontage.
  // Compare both in the same search, never evict an earlier owner.
  function visit(origin: number, way: number[], cost: number) {
    const at = way.at(-1) ?? origin
    const nearby = grid[at].filter(i => roads.has(i) && i !== origin)
    if (way.length >= 1) {
      const service = grid[at].filter(i => free[i] && !way.includes(i))
      if (service.length) {
        const frontage = service.sort((a, b) => c.value[a] - c.value[b] || dist(lots[a], target) - dist(lots[b], target))[0]
        const extra = nearby.some(i => dx(lots[origin], lots[i]) >= 1)
        const aimCost = shop && aim >= 0 ? dx(lots[aim], lots[origin]) * 4 : 0
        const s = aimCost + cost + c.value[frontage] + 3 * dx(lots[at], target) +
          6 * Math.abs(way.length - (shop ? 2 : 3)) - (extra ? 7 : nearby.length ? 1 : 0) - service.length
        if (s < best) {
          best = s
          chosen = way.map(tile => ({ tile, type: '道路' }))
          chosen.push({ tile: frontage, type })
        }
      }
    }
    if (way.length >= 4) return
    for (const tile of grid[at]) {
      if (!free[tile] || way.includes(tile) || dx(lots[origin], lots[tile]) * 2 !== way.length + 1) continue
      visit(origin, [...way, tile], cost + c.value[tile])
    }
  }
  for (const i of c.road) visit(i, [], 0)
  if (!chosen.length) return
  const why = kind === '市街' ? '沿商旅来向开铺' : kind === '作坊街' ? '工坊旁增设装运货栈' :
    kind === '仓巷' ? '增辟公仓进货路' : '向出门人多、离街较远的院落延伸'
  return { title: kind, sites: chosen, note: t.pop + ' 人，' + why + '。' }
}

export function expansion(w: World, t: Town, c: City): Extension | undefined {
  if (w.tick % 4 || c.block >= 0 || c.warehouse < 0 || c.workshop < 0) return
  const u = c.urban!, deeds = c.projects ?? []
  const free = available(w, t, c)
  const demand: [number, District][] = [[34, '里巷'], [46, '市街'], [65, '作坊街'], [90, '里巷'], [116, '仓巷'], [150, '外街'], [195, '外街'], [260, '外街'], [360, '外街']]
  const served = new Map<District, number>()
  for (const [pop, kind] of demand) {
    const n = (served.get(kind) ?? 0) + 1
    served.set(kind, n)
    if (deeds.filter(d => d.title === kind).length >= n) continue
    if (t.pop < pop && !(kind === '仓巷' && t.pop >= 70 && u.delayed >= 10)) break
    const add = branch(w, t, c, kind, free)
    if (add) return add
  }
  // An established freight district with repeated delays can use spare
  // land to connect existing branches before filling the last frontage.
  if (t.pop >= 90 && u.delayed >= 16 && deeds.some(d => d.title === '仓巷') && !deeds.some(d => d.title === '联络巷')) {
    const link = missingLink(c, free)
    if (link) return {
      title: '联络巷',
      sites: link.tiles.map(tile => ({ tile, type: '道路' })),
      note: '货车累计让行 ' + u.delayed + ' 次，接通支路，给主街 #' + link.bypass + ' 留一条绕行路线。',
    }
  }
  if (c.houses < Math.min(20, Math.ceil(t.pop / 16))) {
    let best = Infinity, plot = -1
    for (const i of c.road) for (const j of grid[i]) {
      if (!free[j]) continue
      const left = grid[j].filter(k => free[k]).length
      const cost = c.value[j] * 2 + dx(lots[j], lots[31]) + left +
        (grid[j].some(k => k === c.workshop || k === c.warehouse) ? 6 : 0)
      if (cost < best) { best = cost; plot = j }
    }
    if (plot >= 0) return { title: '住宅', sites: [{ tile: plot, type: '住宅' }], note: t.pop + ' 人，沿已通街道添建第 ' + (c.houses + 1) + ' 栋住宅。' }
  }
  // Retain the founding house, workshop and warehouse. Upgrade occupied
  // plots one by one, with real material and wage entries.
  if (t.era && w.tick % 12 === 0) {
    const first = c.sites.find(s => s.type === '住宅')
    const deed = c.sites.find(s => s !== first && (s.type === '住宅' || s.type === '铺面' || s.type === '货栈') &&
      streetEra(c, s, t.era) < t.era && w.tick - (u.rebuilt.slice().reverse().find(a => a.tile === s.tile)?.tick ?? s.tick) >= 28)
    if (deed) return { title: '翻修', sites: [{ tile: deed.tile, type: deed.type }], note: '原址翻修，保留第 ' + deed.tick + ' 季的地契。' }
  }
}
