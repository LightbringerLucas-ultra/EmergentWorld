import type { Town, World } from '../core/types'
import { fieldAt, parcel } from '../core/streetPlan'
import { along, between, costField, footpaths } from './lanes'
import { cityRadius, type Streets, type Path } from './cityPlan'
import { urbanStreets } from './urbanPlan'
import type { C } from './draw'
import type { XY, Trip } from './travel'

// Work in the same local tile coordinates as homes and travelling parties.
// The camp stays put as population rises or residents leave the city.
const wet = (v: number) => v < 2 || v === 8
type Ground = {
  point: XY
  paths: Map<string, XY[]>
  links?: Int32Array
  arrivals?: { links: Int32Array; tail: XY[] }
  move: number
  actions: number
}
const camps = new WeakMap<object, Ground>()
function ground(w: World, t: Town): Ground {
  const u = w.industry.cities[t.id]?.urban
  const key = u ?? t
  const old = camps.get(key)
  if (
    old &&
    old.move === t.lastMove &&
    old.actions === w.actions.length &&
    !wet(fieldAt(w, t, old.point.x, old.point.y))
  )
    return old
  const lots = [...(u?.courts ?? []), ...(u?.pads ?? [])]
  let best = Infinity,
    point = { x: 0, y: 0 }
  // Prefer the outside of a residential neighbourhood with dry, level
  // ground for the tents and a clear approach from the town.
  for (const radius of [5.2, 5.65, 6.2, 4.85, 6.7, 4.45]) {
    for (let i = 0; i < 48; i++) {
      const a = (i * Math.PI) / 24
      const x = Math.cos(a) * radius,
        y = Math.sin(a) * radius
      const field = fieldAt(w, t, x, y)
      if (wet(field)) continue
      let score = Math.abs(radius - 5.35) * 2 + Math.abs(y) * 0.1 + (field === 2 ? 0 : 1)
      for (const dx of [-0.68, 0, 0.68])
        for (const dy of [-0.39, 0, 0.39]) if (wet(fieldAt(w, t, x + dx, y + dy))) score += 9
      for (const l of lots) {
        const d = Math.hypot(l.x - x, (l.y - y) * 1.3)
        if (d < 1.42) score += (1.42 - d) * 70
      }
      for (let j = 5; j <= 9; j++) if (wet(fieldAt(w, t, (x * j) / 10, (y * j) / 10))) score += 5
      const nearest = Math.min(7, ...(u?.courts ?? []).map((l) => Math.hypot(l.x - x, l.y + 0.4 - y)))
      score += Math.abs(nearest - 1.9) * 1.5
      if (score < best) {
        best = score
        point = { x, y }
      }
    }
  }
  const data = { point, move: t.lastMove, actions: w.actions.length, paths: new Map<string, XY[]>() }
  camps.set(key, data)
  return data
}
export const campOffset = (w: World, t: Town) => ground(w, t).point

// Join a real street or footpath, wherever the neighbourhood ends. The
// temporary access road belongs to the view, never to the city's deed book.
const access = new WeakMap<Streets, { point: XY; paths: Path[] }>()
export function campTrail(plan: Streets, point: XY) {
  const last = access.get(plan)
  if (last && last.point.x === point.x && last.point.y === point.y) return last.paths
  const roots: XY[] = []
  for (const p of plan.paths) {
    if (p.kind !== '小径' && p.kind !== '主街' && p.kind !== '支路') continue
    along(p, 0.1, (x, y) => {
      if (!wet(plan.terrain(x, y))) roots.push({ x, y })
    })
  }
  const paths: Path[] = []
  const radius = Math.max(plan.R, Math.hypot(point.x, point.y) + 0.5)
  if (roots.length) footpaths(radius, plan.terrain, plan.lots, paths, roots, [{ point, wide: 0.1 }])
  // A settlement on a separate islet must not have a dirt road across open water.
  let dry = true
  for (const p of paths)
    along(p, 0.047, (x, y) => {
      if (wet(plan.terrain(x, y))) dry = false
    })
  if (!dry) paths.length = 0
  access.set(plan, { point, paths })
  return paths
}
export function drawCampTrail(c: C, plan: Streets, point: XY) {
  const paths = campTrail(plan, point)
  if (!paths.length) return
  c.save()
  c.lineJoin = c.lineCap = 'round'
  c.beginPath()
  c.moveTo(point.x, point.y)
  for (const p of paths) c.quadraticCurveTo(p.control.x, p.control.y, p.b.x, p.b.y)
  c.lineWidth = 0.126
  c.strokeStyle = '#83512f66'
  c.stroke()
  c.lineWidth = 0.1
  c.strokeStyle = '#ddb66d'
  c.stroke()
  c.restore()
}

const h = 48,
  cols = 2 * h + 1
const at = (p: XY) => Math.round(p.x * 5) + h + (Math.round(p.y * 5) + h) * cols
const grid = (i: number) => ({ x: ((i % cols) - h) / 5, y: (Math.floor(i / cols) - h) / 5 })
function field(w: World, t: Town, camp: XY, plan?: Streets) {
  const city = w.industry.cities[t.id],
    u = city?.urban
  const cost = new Uint8Array(cols * cols),
    links = new Int32Array(cols * cols).fill(-1)
  for (let i = 0; i < cost.length; i++) {
    const p = grid(i)
    if (Math.abs(p.x) >= h / 5 || Math.abs(p.y) >= h / 5) continue
    cost[i] = wet(fieldAt(w, t, p.x, p.y)) ? 65 : 4
  }
  for (const lot of [...(u?.courts ?? []), ...(u?.pads ?? [])]) {
    const base = at(lot)
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) cost[base + y * cols + x] = 38
  }
  for (const s of city?.sites ?? []) {
    const base = at(parcel(s.tile))
    if (s.type === '道路') {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) cost[base + i + j * cols] = 2
    } else cost[base] = 36
  }
  if (plan) {
    for (const path of plan.paths) {
      if (path.kind === '放线' || path.kind === '码头') continue
      along(path, 0.1, (x, y) => {
        const k = at({ x, y })
        if (cost[k] && cost[k] < 65) cost[k] = 1
      })
    }
    // Waterfront homes have plank walkways. Prefer those planks over
    // unpaved water even when a waterfront building overlaps a parcel.
    for (let k = 0; k < cost.length; k++) {
      if (!cost[k]) continue
      const { x, y } = grid(k)
      if (wet(plan.terrain(x, y))) cost[k] = plan.paved(x, y) ? 2 : 240
    }
  }
  costField(cols, cost, [at(camp)], links)
  return links
}

// A single entrance for the entire roster, computed from the same streets
// used by the painter. Outbound travel joins its own gate on the world route.
function approach(w: World, t: Town, post: XY) {
  const plan = w.industry.cities[t.id]?.urban ? urbanStreets(w, t, cityRadius(t)) : undefined
  const road = plan ? campTrail(plan, post) : []
  const tail: XY[] = []
  for (const p of road.slice().reverse()) {
    along({ ...p, a: p.b, b: p.a }, 0.05, (x, y) => {
      const prev = tail.at(-1)
      if (!prev || Math.hypot(prev.x - x, prev.y - y) >= 0.165) tail.push({ x, y })
    })
  }
  return { links: field(w, t, tail[0] ?? post, plan), tail }
}
export function campPath(w: World, t: Town, from: XY, leaving = false) {
  const g = ground(w, t),
    key = (leaving ? 'out/' : 'in/') + from.x + '/' + from.y
  let path = g.paths.get(key)
  if (!path) {
    path = [from]
    const lane = leaving ? undefined : (g.arrivals ??= approach(w, t, g.point))
    const chain = lane?.links ?? (g.links ??= field(w, t, g.point))
    for (let i = chain[at(from)]; i >= 0 && path.length < 180; i = chain[i]) path.push(grid(i))
    if (lane?.tail.length) path.push(...lane.tail)
    path.push(g.point)
    g.paths.set(key, path)
  }
  return path
}
// World routes measure distance from town centres. In town view, let an
// assembled party join the outbound road at the nearest gate. The short
// first stretch only covers dry ground in the home town. Never project
// ahead onto water or change the cursor, phase, provisions or route.
export function departureGate(w: World, r: Trip) {
  if (
    !w.macro ||
    r.tag !== '开拓' ||
    r.returning ||
    r.departed < w.macro.start ||
    r.cursor >= 8 ||
    r.route.length < 4
  )
    return
  const t = w.towns[r.from],
    width = w.map.width
  if (r.route[0] !== t.y * width + t.x) return
  const camp = campOffset(w, t)
  let end = 0,
    start = 0,
    point = { x: 0, y: 0 }
  let best = Math.hypot(camp.x, camp.y)
  for (let k = 1; k <= Math.min(8, r.route.length - 2); k++) {
    const tile = r.route[k]
    if (wet(w.map.tiles[tile])) break
    end = k
  }
  for (let k = 1; k <= Math.min(5, end - 2); k++) {
    const tile = r.route[k],
      x = (tile % width) - t.x,
      y = Math.floor(tile / width) - t.y
    const d = Math.hypot(camp.x - x, camp.y - y)
    if (d + 0.1 < best) {
      point = { x, y }
      start = k
      best = d
    }
  }
  if (start) return { point, start, end }
}

export function meetup(
  w: World,
  t: Town,
  home: XY,
  seat: XY,
  elapsed: number,
  delay: number,
  gate: XY = { x: 0, y: 0 },
) {
  const { x, y } = campOffset(w, t)
  const end = { x: x + seat.x * 1.12, y: y + 0.127 + seat.y * 1.04 }
  if (elapsed >= 15 && elapsed <= 19) return end
  const leaving = elapsed > 19
  const f = Math.min(
    1,
    Math.max(0, leaving ? (28 - elapsed) / (9 - delay) : (elapsed - delay * 5) / (15 - 0.72 * 5)),
  )
  const path = campPath(w, t, leaving ? gate : home, leaving)
  const v = f * (path.length - 1),
    i = Math.floor(v)
  const p = between(path[i], path[i + 1] ?? path[i], v - i)
  if (leaving)
    return {
      x: p.x + seat.x * (1 + 0.12 * f),
      y: p.y + 0.127 * f + seat.y * (1 + 0.04 * f),
    }
  const spread = Math.max(0, (f - 0.84) / 0.16)
  return { x: p.x + (end.x - x) * spread, y: p.y + (end.y - y) * spread }
}
