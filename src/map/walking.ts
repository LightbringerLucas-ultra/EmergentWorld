import type { Town } from '../core/types'
import { hash } from '../core/random'

export type Point = { x: number; y: number }
export const hubs: Point[] = [
  { x: -113, y: -28 },
  { x: 112, y: -26 },
  { x: -3, y: -43 },
  { x: 84, y: 48 },
  { x: -80, y: 49 },
  { x: 0, y: 14 },
  { x: 145, y: 58 },
  { x: -151, y: 44 },
  { x: 143, y: -6 },
  { x: 80, y: -30 },
  { x: -146, y: -15 },
  { x: -169, y: 66 }, // wolves
  { x: -183, y: -30 }, // woodland
  { x: -130, y: 37 }, // pasture
  { x: -55, y: 111 }, // water and soil
]

// Research, market and watch move between districts as a town develops.
// Works and granaries stay close to their respective resource depots.
export function districts(seed: string, t: Pick<Town, 'id' | 'site' | 'era'>) {
  const places = hubs.map((p) => ({ ...p }))
  const n = hash(seed + t.id + t.site)
  const rotation = (n + t.era) % 3
  const slots = [
    { x: (n % 41) - 20, y: -38 - ((n >>> 9) % 12) },
    { x: 68 + ((n >>> 4) % 20), y: 42 + ((n >>> 15) % 18) },
    { x: -68 - ((n >>> 7) % 22), y: 43 + ((n >>> 13) % 15) },
  ]
  for (let i = 0; i < 3; i++) {
    places[i + 2] = slots[(rotation + i * (n % 2 ? 1 : 2)) % 3]
  }
  if (!['河谷', '海湾'].includes(t.site)) places[14] = { x: 45, y: -44 }
  return places
}
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
type Box = { l: number; r: number; b: number; t: number }
export function network(hubs: Point[]) {
  // Obstacles include a small clearance for feet. Boundaries are open.
  const boxes: Box[] = hubs.slice(0, 7).map((p, i) => {
    const span = i === 5 ? 14 : i === 6 ? 20 : 29
    return { l: p.x - span, r: p.x + span, b: p.y + 5, t: p.y - (i === 5 ? 19 : i === 6 ? 26 : 41) }
  })
  boxes.push({ l: 65, r: 90, b: -25, t: -53 }, { l: -154, r: -126, b: -15, t: -31 })
  function walkable(a: Point) {
    return (
      Math.abs(a.x) <= 159 &&
      a.y >= -38 &&
      a.y <= 76 &&
      !boxes.some((b) => a.x > b.l && a.x < b.r && a.y > b.t && a.y < b.b)
    )
  }

  // A segment enters the rectangle if its parametric X/Y intervals overlap.
  function visible(a: Point, f: Point) {
    if (!walkable(a) || !walkable(f)) return false
    const dx = f.x - a.x,
      dy = f.y - a.y
    for (const { l, r, t, b } of boxes) {
      if (
        Math.max(a.x, f.x) <= l ||
        Math.min(a.x, f.x) >= r ||
        Math.max(a.y, f.y) <= t ||
        Math.min(a.y, f.y) >= b
      )
        continue
      const u = dx > 0 ? (l - a.x) / dx : dx < 0 ? (r - a.x) / dx : -Infinity
      const v = dy > 0 ? (t - a.y) / dy : dy < 0 ? (b - a.y) / dy : -Infinity
      const s = dx > 0 ? (r - a.x) / dx : dx < 0 ? (l - a.x) / dx : Infinity
      const e = dy > 0 ? (b - a.y) / dy : dy < 0 ? (t - a.y) / dy : Infinity
      if (Math.min(1, s, e) > Math.max(0, u, v)) return false
    }
    return true
  }
  const corners = boxes
    .flatMap(({ l, r, b, t }) => [l - 0.1, r + 0.1].flatMap((x) => [b + 0.1, t - 0.1].map((y) => ({ x, y }))))
    .filter(walkable)
  const weight = (a: Point, b: Point) => (visible(a, b) ? distance(a, b) : Infinity)
  const links = corners.map((a) => corners.map((b) => weight(a, b)))

  function nearest(point: Point) {
    const p = { x: clamp(point.x, -159, 159), y: clamp(point.y, -38, 76) }
    if (walkable(p)) return p
    const edges = boxes.flatMap(({ l, r, b, t }) => [
      { x: p.x, y: b },
      { x: p.x, y: t },
      { x: l, y: p.y },
      { x: r, y: p.y },
    ])
    return [...corners, ...edges].filter(walkable).reduce((a, b) => (distance(a, p) < distance(b, p) ? a : b))
  }

  // Find the shortest path in the visibility graph with two temporary endpoints.
  function pathTo(start: Point, goal: Point): Point[] {
    const target = nearest(goal)
    if (visible(start, target)) return [target]
    const nodes = [...corners, target],
      end = corners.length
    const cost = nodes.map((n) => weight(start, n)),
      parent = nodes.map(() => -1)
    const seen = new Set<number>()
    while (true) {
      let v = -1,
        best = Infinity
      cost.forEach((d, i) => {
        if (d < best && !seen.has(i)) {
          best = d
          v = i
        }
      })
      if (v < 0) return []
      if (v === end) break
      seen.add(v)
      for (let i = 0; i <= end; i++) {
        const d = best + (i === end ? weight(nodes[v], target) : links[v][i])
        if (d < cost[i]) {
          cost[i] = d
          parent[i] = v
        }
      }
    }
    const output = []
    for (let v = end; v !== -1; v = parent[v]) output.push(nodes[v])
    return output.reverse()
  }
  return { pathTo, nearest, walkable, visible }
}

export const { pathTo, nearest, walkable, visible } = network(hubs)

export function walk(body: Point, path: Point[], stride: number) {
  while (path.length) {
    const pt = path[0],
      gap = distance(pt, body)
    if (gap <= stride) {
      body.x = pt.x
      body.y = pt.y
      path.shift()
      stride -= gap
    } else {
      body.x += ((pt.x - body.x) * stride) / gap
      body.y += ((pt.y - body.y) * stride) / gap
      return
    }
  }
}
