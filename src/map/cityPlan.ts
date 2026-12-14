import type { Town, World } from '../core/types'
import type { XY } from './travel'
import { rng } from './draw'
import type { Building } from '../core/industry'
import { apronScale, courtyards } from './homes'
import { urbanStreets, type Neighbourhood } from './urbanPlan'
import { parcel } from '../core/streetPlan'
import { costField, walkingCost } from './lanes'

// Geometry is in continent tiles relative to the town, centered at (0,0).
export const cityRadius = (t: Town) => (t.pop < 140 ? 5.5 : t.pop < 360 ? 6.25 : t.pop < 1100 ? 7.4 : 8.85)
export const cityZoom = (t: Town) => (t.pop > 5000 ? 250 : t.pop < 360 ? 100 : t.pop < 1100 ? 125 : 175)
export const spacing = (t: Town) =>
  t.pop < 140
    ? 0.32
    : t.pop < 360
      ? 0.3
      : t.pop < 1100
        ? 0.26
        : t.pop <= 2900
          ? 0.21
          : t.pop <= 5000
            ? 0.16
            : 0.105
const pos = (x: number, y: number) => ({ x, y })
export const parcelPos = parcel
export const squared = (a: XY, b: XY) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2
export type Lot = XY & {
  site: number
  hx: number
  hy: number
  parcel?: number
  pending?: boolean
  crates?: boolean
  kind?: Building
  tree?: boolean
  field?: boolean
  use?: '院落' | '集市' | '装卸' | '广场' | '菜圃' | '生产' | '码头' | '果园'
  entry?: XY
  builtEra?: number
  pioneer?: boolean
}
export type Path = {
  a: XY; b: XY; wide: number; control: XY
  kind?: '主街' | '支路' | '小径' | '门前' | '院前' | '码头' | '放线'
}
export type Streets = {
  R: number
  terrain: (x:number,y:number)=>number
  paved: (x:number,y:number)=>boolean
  hubs: XY[]
  paths: Path[]
  lots: Lot[]
  homes: XY[]
  district?: Neighbourhood
}

function touches(a: XY, { a: u, b: v, wide }: Path, pad: number) {
  const dx = v.x - u.x,
    dy = v.y - u.y
  const f = Math.max(0, Math.min(1, ((a.x - u.x) * dx + (a.y - u.y) * dy) / (dx * dx + dy * dy || 1)))
  return (a.x - u.x - dx * f) ** 2 + (a.y - u.y - dy * f) ** 2 < (wide / 2 + pad) ** 2
}
export const water = (tile: number) => tile < 2 || tile === 8
function streets(w: World, t: Town): Streets {
  if (w.industry?.cities[t.id]?.urban) return urbanStreets(w,t,cityRadius(t))
  const R = cityRadius(t),
    b = w.industry?.cities[t.id],
    rand = rng(w.seed + t.name)
  const flip = rand() < 0.5 ? -1 : 1,
    angle = (rand() - 0.5) * 0.33
  const turn = (x: number, y: number) =>
    pos(x * flip * Math.cos(angle) - y * Math.sin(angle), y * Math.cos(angle) + x * flip * Math.sin(angle))
  const { x: tx, y: ty } = t,
    { width, tiles } = w.map
  const terrain = (x: number, y: number) => {
    const i = Math.round(x) + tx,
      j = Math.round(y) + ty
    if (i < 0 || i >= width) return 0
    return tiles[i + j * width] ?? 0
  }
  const construction = b?.project?.sites ?? []
  const warehouse = b && b.warehouse >= 0 ? b.warehouse : construction.find((v) => v.type === '仓库')?.tile
  const main = b?.road.length || construction.some((s) => s.type === '道路')
  const hubs = [
    turn(-2.64, -2.2),
    turn(1.74, 2.51),
    turn(-0.3, -2.83),
    turn(3.13, -0.1),
    turn(2.58, -2.42),
    main ? pos(-0.29, 1.79) : pos(0, 0),
    turn(-1.23, 2.82),
    turn(-3.62, 1.17),
    turn(2.72, 2.28),
    turn(1.05, 3.52),
    warehouse !== undefined ? parcelPos(warehouse) : turn(-1.49, -1.48),
    turn(-2.99, 2.46),
    turn(-3.58, -0.52),
    turn(-2.73, 0.24),
    pos(0.6, -1.67),
  ]
  const lots: Lot[] = [],
    paths: Path[] = []
  const link = (a: XY, b: XY, wide = 0.15) => {
    const curve = 0.37 * (rand() - 0.5)
    paths.push({
      a,
      b,
      wide,
      control: pos((a.x + b.x) / 2 + (a.y - b.y) * curve, (a.y + b.y) / 2 - (a.x - b.x) * curve),
    })
  }
  const lot = (i: number, hx: number, hy: number) => lots.push({ ...hubs[i], site: i, hx, hy })
  for (const i of [0, 1, 2, 3, 4, 6]) lot(i, 0.49, 0.5)
  lot(5, 0.45, 0.44)
  lot(14, 0.21, 0.22)
  lot(9, 0.22, 0.18)
  lot(8, 0.29, 0.26)
  lot(7, 0.55, 0.41)
  lot(11, 0.38, 0.31)
  lot(12, 0.35, 0.33)
  lot(13, 0.25, 0.22)
  if (warehouse === undefined) {
    lot(10, 0.32, 0.29)
    if (w.progressive) lots[lots.length - 1].crates = true
  }
  for (const entry of [...(b?.sites ?? []), ...construction]) {
    const parcel = entry.tile,
      kind = entry.type
    lots.push({
      ...parcelPos(parcel),
      site: { 仓库: 10, 道路: 5, 工坊: 1, 住宅: 6, 铺面: 3, 货栈: 9 }[kind],
      parcel,
      pending: construction.some((v) => v.tile === parcel),
      kind,
      hx: kind === '道路' ? 0.246 : 0.217,
      hy: kind === '道路' ? 0.19 : 0.213,
    })
  }
  const mainParcel =
    b?.road[0] ?? (w.flow?.individual ? construction.find((v) => v.type === '道路')?.tile : undefined)
  const y = mainParcel === undefined ? 0 : parcelPos(mainParcel).y
  const west = pos(-1.83 * flip, y),
    east = pos(1.83 * flip, y)
  link(west, pos(0, y), 0.24)
  link(east, pos(0, y), 0.24)
  link(west, hubs[0], 0.18)
  link(west, hubs[6])
  link(east, hubs[3], 0.18)
  link(hubs[5], hubs[6], 0.18)
  link(hubs[5], hubs[1], 0.18)
  if (y !== hubs[5].y) link(hubs[5], east, 0.19)
  link(hubs[2], hubs[14])
  link(hubs[14], pos(0.6, y))
  const north = [0, 2, 4, 3, 1]
  north.slice(1).forEach((j, i) => link(hubs[j], hubs[north[i]], 0.14))
  const homes = w.flow?.individual ? courtyards(w.seed, t.name) : []
  const yardScale = apronScale(w,t)
  for (const a of homes) {
    lots.push({ ...a, site: 6, hx: 0.32, hy: 0.3 })
    const door = pos(a.x, a.y + 0.49)
    link(
      door,
      hubs.reduce((u, v) => (squared(u, door) < squared(v, door) ? u : v)),
      0.15,
    )
    link(pos(door.x - 0.48, door.y), pos(door.x + 0.48, door.y), 0.2)
  }
  // Extra gardens and residential courtyards. Only the 63 surveyed plots own a parcel ID.
  function vacant(a: XY, space: number) {
    if (homes.some((b) => Math.abs(a.x - b.x) < 0.55 + space && Math.abs(a.y - b.y - 0.55) < 0.3 + space))
      return false
    if (yardScale>1 && homes.some(b=>Math.abs(a.x-b.x)<.54*yardScale+space && a.y>b.y+.3-space && a.y<b.y+.4+.45*yardScale+space))
      return false
    return !lots.some((r) => Math.abs(r.x - a.x) < r.hx + space && Math.abs(r.y - a.y) < r.hy + space)
  }
  const enter: XY[] = []
  for (const [x, y, site] of [
    [-0.68, -1.94, 6],
    [-1.72, -2.41, 0],
    [2.47, -1.1, 6],
    [0.64, 2.88, 6],
    [2.52, 1.22, 0],
    [-2.02, 1.56, 0],
  ]) {
    const pt = pos(flip * x, y)
    if (vacant(pt, 0.42)) lots.push({ ...pt, site, hx: 0.37, hy: 0.33, field: site === 0 })
  }
  for (let level = 0; 4.15 + level * 1.65 < R - 0.45; level++) {
    const radius = 4.15 + level * 1.65
    const n = level ? Math.floor(radius * 4.5) : t.pop > 100 ? 18 : 9
    const points: XY[] = []
    for (let j = 0; j < n; j++) {
      const theta = (2 * Math.PI * j) / n + angle
      const dist = radius + rand() * 0.39
      const pt = pos(Math.cos(theta) * dist, Math.sin(theta) * dist)
      if (!vacant(pt, 0.43) || water(terrain(pt.x, pt.y))) continue
      const field = rand() < 0.25
      const spot = { ...pt, hx: field ? 0.41 : 0.31, hy: field ? 0.37 : 0.33, site: field ? 0 : 6, field }
      lots.push(spot)
      const from = pos((pt.x * (dist - 0.45)) / dist, (pt.y * (dist - 0.45)) / dist)
      points.push(from)
      link(from, pt, 0.16)
      const options = level && enter.length ? enter : hubs
      const close = options.reduce((a, b) => (squared(a, from) < squared(b, from) ? a : b))
      link(from, close, 0.16)
    }
    points.forEach((a, j) => {
      const b = points[(j + 1) % points.length]
      if (squared(a, b) < 4 && a !== b) link(a, b, 0.13)
    })
    enter.push(...points)
  }
  // Preserve water unless a building, street or crossing requires a timber deck.
  const deck = new Set<number>()
  const board = (x: number, y: number) => Math.floor(x * 2) + Math.floor(y * 2) * 80
  const half = Math.ceil(R) * 2
  for (let x = -half; x < half; x++)
    for (let y = -half; y < half; y++) {
      const a = pos(x * 0.5 + 0.25, y * 0.5 + 0.25)
      if (!water(terrain(a.x, a.y)) || a.x * a.x + a.y * a.y > R * R) continue
      if (!vacant(a, 0.4) || paths.some((r) => touches(a, r, 0.48))) deck.add(board(a.x, a.y))
    }
  const paved = (x: number, y: number) => deck.has(board(x, y))
  for (let i = 0; i < R * R * 16; i++) {
    const pt = pos(R * (rand() * 2 - 1), R * (rand() * 2 - 1))
    const d = Math.hypot(pt.x, pt.y),
      g = terrain(pt.x, pt.y)
    if (water(g) || d > R - 0.18 || d < 0.9 || (d < R - 1.4 && rand() > (g === 4 ? 0.51 : 0.27))) continue
    if (vacant(pt, 0.21) && !paths.some((v) => touches(pt, v, 0.15)))
      lots.push({ ...pt, site: 12, hx: 0.153, hy: 0.21, tree: true })
  }
  return { R, terrain, paved, hubs, paths, lots, homes }
}

function grid(plan: ReturnType<typeof streets>, d: number, block: number) {
  const { R, terrain, paved, lots } = plan
  const h = Math.ceil(R / d),
    cols = h * 2 + 1
  const length = cols * cols,
    allowed = new Uint8Array(length)
  const near = (a: XY) =>
    Math.min(2 * h, Math.max(0, Math.round(a.x / d) + h)) +
    Math.min(2 * h, Math.max(0, Math.round(a.y / d) + h)) * cols
  const q = rng('footsteps')
  const pts = Array.from({ length }, (_, i) => {
    const x = (i % cols) - h,
      y = Math.floor(i / cols) - h
    if (plan.district) return pos(x*d,y*d)
    return pos(
      (x + 0.43 * Math.sin(y * 0.42) + 0.44 * q() - 0.22) * d,
      (y + 0.43 * Math.sin(x * 0.39) + 0.36 * q() - 0.18) * d,
    )
  })
  pts.forEach(({ x, y }, i) => {
    if (x * x + y * y < (R - 0.22) ** 2 && (!water(terrain(x, y)) || paved(x, y))) allowed[i] = 1
  })
  for (const lot of lots) {
    // A surveyed road retains a pedestrian lane while being paved. Opening
    // it to freight must not reroute all pedestrians partway through a walk.
    if (lot.use === '装卸' || lot.use === '码头') continue
    if (lot.kind === '道路' && lot.parcel !== block && (!lot.pending || plan.homes.length)) continue
    const v = near(pos(lot.x - lot.hx - 1.1 * d, lot.y - lot.hy - 1.1 * d))
    const u = near(pos(lot.x + lot.hx + 1.1 * d, lot.y + lot.hy + 1.1 * d))
    for (let y = Math.floor(v / cols); y <= Math.floor(u / cols); y++)
      for (let x = v % cols; x <= u % cols; x++) {
        const i = y * cols + x,
          r = pts[i]
        if (Math.abs(r.x - lot.x) < lot.hx + d * 0.34 && Math.abs(r.y - lot.y) < lot.hy + d * 0.4)
          allowed[i] = 0
      }
  }
  const dirs = [1, -1, cols, -cols]
  // Keep the largest connected component so neither player nor NPC spawns on an isolated islet.
  const seen = new Uint8Array(length)
  let open: number[] = []
  for (let i = 0; i < length; i++) {
    if (!allowed[i] || seen[i]) continue
    const next = [i]
    seen[i] = 1
    for (let k = 0; k < next.length; k++)
      for (const step of dirs) {
        const j = next[k] + step
        if (allowed[j] && !seen[j]) {
          seen[j] = 1
          next.push(j)
        }
      }
    if (next.length > open.length) open = next
  }
  allowed.fill(0)
  for (const i of open) allowed[i] = 1
  // Resource access points, warehouse doors and queue lanes recur across
  // carriers. The street grid is immutable for the lifetime of this plan.
  const nearestByPoint = new Map<string, number>()
  function nearest(p: XY) {
    const key = p.x + ',' + p.y
    const previous = nearestByPoint.get(key)
    if (previous !== undefined) return previous
    const best = findNearest(p)
    if (nearestByPoint.size >= 4096) nearestByPoint.clear()
    nearestByPoint.set(key, best)
    return best
  }
  function findNearest(p: XY) {
    const n = near(p)
    let best = open[0],
      score = Infinity
    for (let j = -2; j <= 2; j++)
      for (let k = -2; k <= 2; k++) {
        const i = n + j * cols + k
        if (!allowed[i]) continue
        const v = squared(pts[i], p)
        if (v < score) {
          score = v
          best = i
        }
      }
    if (score < d * d * 2.5) return best
    for (const i of open) {
      const v = squared(pts[i], p)
      if (v < score) {
        score = v
        best = i
      }
    }
    return best
  }
  const queue = new Int32Array(length)
  const lanes = plan.district ? walkingCost(plan.paths,cols,d,allowed,pts) : undefined
  function field(goal: number) {
    if (lanes) return costField(cols,lanes,[goal])
    const vals = new Uint16Array(length).fill(65535)
    queue[0] = goal
    vals[goal] = 0
    let n = 1
    for (let i = 0; i < n; i++) {
      const node = queue[i]
      for (const k of dirs) {
        const j = node + k
        if (!allowed[j] || vals[j] !== 65535) continue
        vals[j] = vals[node] + 1
        queue[n++] = j
      }
    }
    return vals
  }
  return { nearest, open, dirs, allowed, pts, d, field, cols, lanes }
}

export function cityPlan(w: World, t: Town) {
  const plan = streets(w, t),
    block = w.industry?.cities[t.id]?.block ?? -1
  let g = grid(plan, plan.district ? Math.min(.125,spacing(t)) : spacing(t), block)
  // Floods shrink traversable space. Subdivide as needed; never discard a resident.
  while (g.open.length < t.people.alive.length * 1.15 + 4) g = grid(plan, g.d * 0.83, block)
  return { ...plan, ...g, apronScale: apronScale(w,t) }
}
export type Plan = ReturnType<typeof cityPlan>
