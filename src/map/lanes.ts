import type { Path, Lot } from './cityPlan'
import type { XY } from './travel'

export const between = (a: XY, b: XY, t = .5) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
export function curve(p: Path, t: number) {
  return between(between(p.a, p.control, t), between(p.control, p.b, t), t)
}
export function segment(paths: Path[], a: XY, b: XY, wide: number, kind: Path['kind'], control = between(a, b)) {
  if (Math.hypot(a.x - b.x, a.y - b.y) > .004) paths.push({ a, b, wide, kind, control })
}
export function along(p: Path, step: number, visit: (x: number, y: number) => void) {
  const n = Math.max(1, Math.ceil((Math.hypot(p.a.x - p.control.x, p.a.y - p.control.y) +
    Math.hypot(p.b.x - p.control.x, p.b.y - p.control.y)) / step))
  for (let i = 0; i <= n; i++) {
    const a = curve(p, i / n)
    visit(a.x, a.y)
  }
}

// Multi-source Dijkstra on a bounded grid, using small integer costs.
// Diagonals are reserved for laying out trails, never used to cut the
// corner between two buildings. A walk field uses the four real exits.
export function costField(cols: number, cost: Uint8Array, goals: number[], prev?: Int32Array) {
  const dist = new Uint16Array(cost.length).fill(65535)
  const todo: number[][] = [[]]
  for (const i of goals) {
    if (cost[i] && dist[i]) { dist[i] = 0; todo[0].push(i) }
  }
  relax(cols, cost, dist, todo, prev)
  return dist
}

function relax(cols: number, cost: Uint8Array, dist: Uint16Array, todo: number[][], prev?: Int32Array) {
  const dirs = prev ? [1, cols, -1, -cols, cols + 1, cols - 1, 1 - cols, -cols - 1] : [1, cols, -1, -cols]
  for (let n = 0; n < todo.length; n++) {
    const row = todo[n]
    if (!row) continue
    for (const i of row) {
      if (dist[i] !== n) continue
      for (let k = 0; k < dirs.length; k++) {
        const step = dirs[k], j = i + step
        if (!cost[j]) continue
        const v = n + cost[j] + (k >= 4 ? Math.ceil(cost[j] * .4) : 0)
        if (v >= dist[j]) continue
        if (k >= 4) {
          const y = step > 0 ? cols : -cols
          if (!cost[i + y] || !cost[j - y]) continue
        }
        dist[j] = v
        if (prev) prev[j] = i
          ; (todo[v] ??= []).push(j)
      }
    }
  }
}

// All houses, plants and farm beds are obstacles BEFORE any lane is
// traced. Paths end at the sill. Only a coast without a land approach
// needs a boardwalk. Shared stretches are drawn once at a junction.
export function footpaths(R: number, terrain: (x: number, y: number) => number, lots: Lot[], paths: Path[],
  roots: XY[], stops: { point: XY; wide: number }[]) {
  const h = Math.ceil(R * 10) + 2, cols = h * 2 + 1, count = cols * cols
  const cost = new Uint8Array(count), prev = new Int32Array(count).fill(-1)
  const at = (a: XY) => Math.round(a.x * 10) + h + (Math.round(a.y * 10) + h) * cols
  const pt = (k: number) => ({ x: (k % cols - h) / 10, y: (Math.floor(k / cols) - h) / 10 })
  for (let i = 0; i < count; i++) {
    const { x, y } = pt(i)
    if (x * x + y * y > (R - .09) ** 2) continue
    const g = terrain(x, y)
    const d = Math.cos(x * 2.1 + y * .9) + Math.sin(y * 2.7 - x * 1.3)
    cost[i] = g < 2 || g === 8 ? 92 : 11 + Math.round(d * 2.85) + (g >= 6 ? 25 : g === 5 ? 5 : g === 4 ? 2 : 0)
  }
  for (const lot of lots) {
    if (lot.kind === '道路' || lot.use === '装卸' || lot.use === '码头') continue
    const a = at(lot), dx = Math.ceil(10 * (lot.hx + .18)), dy = Math.ceil(10 * (lot.hy + .18))
    for (let i = -dx; i <= dx; i++) for (let j = -dy; j <= dy; j++) {
      const k = a + i + j * cols
      if (!cost[k]) continue
      const p = pt(k), gap = Math.max(Math.abs(p.x - lot.x) - lot.hx, Math.abs(p.y - lot.y) - lot.hy)
      if (gap < .061) cost[k] = 0
      else if (gap < .125) cost[k] += 5
    }
  }
  const linked = new Map<number, XY>()
  for (const p of roots) {
    cost[at(p)] = 1
    linked.set(at(p), p)
  }
  const dist = costField(cols, cost, [...linked.keys()], prev)
  for (const { point, wide } of stops) {
    let start = -1, best = Infinity
    const centre = at(point)
    for (let r = 1; r < 18 && start < 0; r += 2) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        const k = centre + i + j * cols
        if (!cost[k] || dist[k] === 65535) continue
        const d = pt(k)
        const score = 12 * Math.hypot(d.x - point.x, d.y - point.y) + dist[k] * .002
        if (score < best) { best = score; start = k }
      }
    }
    if (start < 0) continue
    const chain: number[] = []
    let i = start
    while (i >= 0 && !linked.has(i)) {
      chain.push(i)
      i = prev[i]
    }
    if (i < 0) continue
    const dest = linked.get(i)!
    if (!chain.length) { segment(paths, point, dest, wide, '小径'); continue }
    const line = [point, ...chain.slice(1).map(pt), dest]
    const centreline = line.map((a, j) => {
      if (j === 0 || j === line.length - 1) return a
      const avg = between(a, between(line[j - 1], line[j + 1]), .62)
      if (cost[at(a)] > 16) return avg
      const k = Math.min(1, j / 4, (line.length - 1 - j) / 4)
      const x = avg.x + k * .039 * Math.sin(avg.y * 5.2 - avg.x * 1.5 + 1.3)
      const y = avg.y + k * .039 * Math.sin(avg.x * 4.6 + avg.y * 2.4)
      return { x, y }
    })
    // Established paths cost less to follow. Update only the cells where the
    // new junction gives a shorter walk. Nearby courtyards share a stretch of
    // path without all being pulled towards the same town entrance.
    const updates: number[][] = []
    for (let j = chain.length - 1; j >= 0; j--) {
      const k = chain[j]
      linked.set(k, centreline[j])
      const v = dist[prev[k]] + Math.max(3, Math.round(cost[k] * .38))
      if (v >= dist[k]) continue
      dist[k] = v
        ; (updates[v] ??= []).push(k)
    }
    relax(cols, cost, dist, updates, prev)
    let before = point
    for (let j = 1; j < centreline.length - 1; j++) {
      const next = centreline[j + 1], b = centreline[j]
      const end = j === centreline.length - 2 ? dest : between(b, next)
      segment(paths, before, end, wide, '小径', b)
      before = end
    }
    segment(paths, before, dest, wide, '小径')
  }
}

// Rasterise the same quadratic strokes used by the painter. Only their
// outer margin is a little wider so two pedestrians can pass each other.
export function walkingCost(paths: Path[], cols: number, d: number, allowed: Uint8Array, pts: XY[]) {
  const h = (cols - 1) / 2, costs = Uint8Array.from(allowed, v => v ? 12 : 0)
  for (const p of paths) {
    const r = p.wide * .5 + .86 * d, n = Math.ceil(r / d)
    along(p, d * .45, (x, y) => {
      const k = Math.round(x / d) + h + (Math.round(y / d) + h) * cols
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
        const s = k + i + j * cols
        if (!allowed[s] || costs[s] === 1) continue
        const dist = (x - pts[s].x) ** 2 + (y - pts[s].y) ** 2
        if (dist < r * r) {
          const lane = dist < (p.wide * .5 + .26 * d) ** 2 ? 1 : 3
          costs[s] = Math.min(costs[s], lane)
        }
      }
    })
  }
  return costs
}
