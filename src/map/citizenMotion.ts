import type { Town, World } from '../core/types'
import type { Person } from '../core/people'
import type { LandUse } from '../core/landUse'
import type { City } from '../core/industry'
import { squared, type Plan } from './cityPlan'
import type { XY } from './travel'
import { intention } from './activity'
import { doorstep, homeNumber } from './homes'
import { buildRoute } from './buildRoute'

export { homeAt, homeNumber } from './homes'
export function citizenHome(plan: Plan, p: Person) {
  return doorstep(plan.homes, p)
}

type Cargo = NonNullable<LandUse['cargo']>
export type CitizenPose = XY & {
  home: XY
  label: string
  moving: boolean
  back: boolean
  left: boolean
  work: boolean
  site: number
  boat: boolean
  task?: LandUse
  cargo?: Cargo
  building?: boolean
  hammer?: boolean
  material?: string
}
type Assignment = { task: LandUse; slot: number; place: number; cargo: Cargo }
type Track = { points: XY[]; distance: number[]; length: number }
type Leg = { end: number; path: Track; label: string; work?: boolean; hammer?: boolean; material?: string }
type Day = { home: XY; site: number; legs: Leg[] }

// The Worker can send a new manifest at a milestone. Read it separately
// from the itinerary: stock, cargo & delivery belong to the simulation.
const indexes = new WeakMap<LandUse[], { phase: number; workers: Map<number, Assignment> }>()
function lookup(w: World, id: number) {
  const list = w.landUse
  if (!list) return
  let idx = indexes.get(list)
  const phase = w.flow!.phase
  if (!idx || idx.phase !== phase) {
    idx = { phase, workers: new Map() }
    const places = w.towns.map(() => 0)
    for (const task of list) {
      if (!task.crew || task.tick !== w.tick) continue
      for (let i = 0; i < task.crew.length; i++) {
        const m = task.crew[i]
        idx.workers.set(m.person, { slot: i, place: places[task.town]++, task, cargo: m.cargo })
      }
    }
    indexes.set(list, idx)
  }
  return idx.workers.get(id)
}

function track(points: XY[]): Track {
  let length = 0
  const distance = [0]
  for (let i = 1; i < points.length; i++) {
    length += Math.sqrt(squared(points[i], points[i - 1]))
    distance.push(length)
  }
  return { points, distance, length }
}

// Walk every intermediate bend instead of cutting from checkpoint to checkpoint.
// Cumulative length keeps turning speed independent of the density of the grid.
function walk(path: Track, fraction: number, pose: CitizenPose) {
  const { points, distance, length } = path
  if (length < 1e-7) {
    pose.x = points[0].x
    pose.y = points[0].y
    return
  }
  const d = Math.max(0, Math.min(1, fraction)) * length
  let lo = 1,
    hi = points.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (distance[mid] < d) lo = mid + 1
    else hi = mid
  }
  const f = (d - distance[lo - 1]) / (distance[lo] - distance[lo - 1] || 1)
  const a = points[lo - 1],
    b = points[lo]
  pose.x = a.x + (b.x - a.x) * f
  pose.y = a.y + (b.y - a.y) * f
  let dx = b.x - a.x,
    dy = b.y - a.y
  // Round short street corners while leaving the actual work and delivery
  // endpoints untouched. This also makes a tracking camera turn gently.
  const j = f < 0.5 ? lo - 1 : lo
  if (j > 0 && j + 1 < points.length) {
    const prev = distance[j] - distance[j - 1],
      next = distance[j + 1] - distance[j]
    const r = Math.min(0.28, prev * 0.48, next * 0.48)
    if (Math.abs(d - distance[j]) < r) {
      const u = (d - distance[j] + r) / (2 * r)
      const a = points[j - 1],
        b = points[j],
        c = points[j + 1]
      const x0 = (b.x - a.x) / prev,
        y0 = (b.y - a.y) / prev
      const x1 = (c.x - b.x) / next,
        y1 = (c.y - b.y) / next
      const before = r * (1 - u) * (1 - u),
        after = r * u * u
      pose.x = b.x - before * x0 + after * x1
      pose.y = b.y - before * y0 + after * y1
      dx = (1 - u) * x0 + u * x1
      dy = (1 - u) * y0 + u * y1
    }
  }
  pose.back = dy < -Math.abs(dx) * 0.42
  pose.left = dx < 0
  pose.moving = true
}

function lanes(plan: Plan) {
  const fields = new Map<number, Uint16Array>()
  const spots = new Map<number, number[]>()
  const days = new Map<number, Day>()
  const homes = plan.homes.map((pt) => plan.nearest({ x: pt.x, y: pt.y + 0.48 }))
  // A shared distance field for each doorway. Walk backwards when leaving
  // home, so 2,500 residents don't need 2,500 searches.
  function path(from: number, to: number, salt: number): XY[] {
    let distances = fields.get(to)
    if (!distances) {
      if (fields.size > 64) fields.clear()
      distances = plan.field(to)
      fields.set(to, distances)
    }
    let k = from
    const pts = [plan.pts[k]]
    while (k !== to) {
      let best = k,
        cost = Infinity
      for (const step of plan.dirs) {
        const j = k + step
        if (distances[j] >= distances[k] || !plan.allowed[j]) continue
        const score = squared(plan.pts[j], plan.pts[to]) + (((j ^ salt) & 15) - 8) * plan.d * 0.095
        if (score < cost) {
          cost = score
          best = j
        }
      }
      if (best === k) break
      pts.push(plan.pts[best])
      k = best
    }
    return pts
  }
  function seat(site: number, id: number, sequential = false) {
    let options = spots.get(site)
    if (!options) {
      const target = plan.hubs[site]
      const radius = site === 10 ? 1.02 : Math.max(1.14, Math.min(2.1, plan.R - 4.8))
      options = plan.open.filter((k) => squared(plan.pts[k], target) < radius * radius)
      if (site === 10) options.sort((a, b) => squared(plan.pts[a], target) - squared(plan.pts[b], target))
      if (!options.length) options = [plan.nearest(target)]
      spots.set(site, options)
    }
    return options[(sequential ? id : Math.imul(id, 2654435769) >>> 8) % options.length]
  }
  return { homes, path, seat, days, tick: -1, actions: -1 }
}
type Lanes = ReturnType<typeof lanes>
const streets = new WeakMap<Plan, Lanes>()
const stay = (end: number, a: XY, label: string, work = false): Leg => ({
  end,
  label,
  work,
  path: track([a]),
})
const go = (end: number, points: XY[], label: string): Leg => ({ end, label, path: track(points) })
const jitter = (id: number) => (Math.imul(id, 1597334677) >>> 0) / 4294967296

function ordinary(t: Town, plan: Plan, g: Lanes, p: Person, home: XY): Day {
  const job = intention(p, t),
    station = g.seat(job.site, p.id),
    spread = jitter(p.id)
  if (p.age < 16 || job.site === 6)
    return { home, site: 6, legs: [stay(16, home, p.age < 16 ? '在家成长' : job.label)] }
  const at = plan.pts[station]
  // Residents at a large shared facility use different places, even if
  // their nearest walkable grid cell is the same.
  const end = { x: at.x + (spread - 0.5) * plan.d * 0.6, y: at.y + (jitter(p.id * 7) - 0.5) * plan.d * 0.56 }
  const back = [end, ...g.path(station, g.homes[homeNumber(p)], p.id), home]
  return {
    home,
    site: job.site,
    legs: [
      stay(0.15 + spread * 1.6, home, '准备出门'),
      go(4.3 + spread * 2, back.slice().reverse(), '出门 · ' + job.label),
      stay(9.45 + spread * 1.7, end, job.label, job.work),
      go(14.5 + spread * 1.25, back, '回家'),
    ],
  }
}

function outing(w: World, t: Town, plan: Plan, g: Lanes, p: Person, home: XY, a: Assignment): Day {
  const task = a.task,
    route = task.route,
    width = w.map.width,
    spread = jitter(p.id)
  const door = g.homes[homeNumber(p)],
    shelf = g.seat(10, a.place, true)
  const pt = (k: number): XY => ({ x: (k % width) - t.x, y: Math.floor(k / width) - t.y })
  // The town's connected street grid leads to the last interior tile of
  // the surveyed extraction route. Never shortcut a coast or water leg.
  let i = 0
  while (i + 1 < route.length) {
    const next = pt(route[i + 1])
    if (Math.hypot(next.x, next.y) > plan.R - 0.46 || w.map.tiles[route[i + 1]] < 2) break
    i++
  }
  const gate = plan.nearest(pt(route[i]))
  // Staggered start, side of path and work position all belong to this
  // named carrier. Endpoints stay within the actual resource tile.
  const ox = ((a.slot * 0.754877666 + 0.17) % 1) - 0.5
  const oy = ((a.slot * 0.569840291 + 0.76) % 1) - 0.5
  const outside = route.slice(i).map((k, j, list) => {
    const pos = pt(k),
      span = j === list.length - 1 ? 0.85 : 0.45
    return { x: pos.x + ox * span, y: pos.y + oy * span }
  })
  const site = outside[outside.length - 1]
  const out = [home, ...g.path(gate, door, p.id).reverse(), ...outside]
  const end = {
    x: plan.pts[shelf].x + (spread - 0.5) * plan.d * 0.3,
    y: plan.pts[shelf].y + (jitter(p.id * 7) - 0.5) * plan.d * 0.3,
  }
  const carry = [...outside.slice().reverse(), ...g.path(shelf, gate, p.id).reverse(), end]
  return {
    home,
    site: task.kind === '采矿' ? 1 : 0,
    legs: [
      stay(0.05 + 0.68 * spread, home, '准备' + task.kind),
      go(4.9 + spread, out, '前往' + task.kind + '地'),
      stay(8, site, task.kind, true),
      go(11.35 + spread * 0.57, carry, '运往仓库'),
      stay(12, end, '抵达仓库'),
      stay(12.35, end, '交货'),
      go(15.6 + spread * 0.35, [end, ...g.path(shelf, door, p.id), home], '回家'),
    ],
  }
}

function builder(city: City, plan: Plan, g: Lanes, p: Person, home: XY): Day | undefined {
  const points = buildRoute(city, p.id)
  if (!points.length) return
  const door = g.homes[homeNumber(p)]
  const entry = (pt: XY) => [pt, ...g.path(plan.nearest(pt), door, p.id), home]
  const legs = [go(points[0].phase, entry(points[0]).reverse(), '前往工地')]
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i],
      b = points[i + 1]
    legs.push({ ...go(b.phase, [a, b], a.label), hammer: a.hammer, work: a.hammer, material: a.cargo })
  }
  legs.push(go(20.5, entry(points[points.length - 1]), '收工回家'))
  return { home, site: 1, legs }
}

/** Phase is the displayed fractional beat of the acknowledged world clock.
 *  Drawing, selecting or zooming never changes this itinerary. */
export function citizenMotion(w: World, t: Town, plan: Plan, p: Person, phase: number): CitizenPose {
  let g = streets.get(plan)
  if (!g) {
    g = lanes(plan)
    streets.set(plan, g)
  }
  if (g.tick !== w.tick || g.actions !== w.actions.length) {
    g.days.clear()
    g.tick = w.tick
    g.actions = w.actions.length
  }
  let day = g.days.get(p.id)
  const home = day?.home ?? citizenHome(plan, p)
  const pose: CitizenPose = {
    ...home,
    home,
    label: '在家',
    site: 6,
    moving: false,
    back: false,
    left: false,
    work: false,
    boat: false,
  }
  if (phase >= 22) return pose
  const city = w.industry?.cities[t.id]
  const build = city?.shift?.people.includes(p.id)
  if (phase >= 16 && !build) {
    const yard = (phase - 16) / 6
    const swing = Math.sin(Math.PI * yard)
    pose.x += (jitter(p.id) - 0.5) * 0.22 * swing
    pose.y += Math.sin(2 * Math.PI * yard) * 0.055
    return pose
  }
  const a = lookup(w, p.id)
  // Spread route construction across the actual departures. A season can
  // open with 10,000 people, most of whom are still in their courtyard.
  if (!build && !a && phase < 0.15 + jitter(p.id) * 1.6) return pose
  if (build && city) day = builder(city, plan, g, p, home)
  if (!day) {
    day = a ? outing(w, t, plan, g, p, home, a) : ordinary(t, plan, g, p, home)
    g.days.set(p.id, day)
  }
  let start = 0
  for (const leg of day.legs) {
    if (phase < leg.end) {
      walk(leg.path, (phase - start) / (leg.end - start), pose)
      pose.label = leg.label
      pose.work = !!leg.work
      pose.site = day.site
      if (build) {
        pose.building = true
        pose.material = leg.material
        pose.hammer = leg.hammer
      }
      if (a) {
        pose.task = a.task
        if (phase >= 8 && phase < 12) {
          if (a.cargo.length) pose.cargo = a.cargo
          else pose.label = '空手返回'
        }
        const tile = t.x + Math.round(pose.x) + (t.y + Math.round(pose.y)) * w.map.width
        pose.boat =
          (a.task.kind === '捕鱼' && w.map.tiles[tile] < 2 && a.task.route.includes(tile)) ||
          (w.map.tiles[tile] === 8 && !plan.paved(pose.x, pose.y))
      }
      return pose
    }
    start = leg.end
  }
  return pose
}
