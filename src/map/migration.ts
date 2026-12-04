import type { Move, World } from '../core/types'
import type { C } from './draw'

type XY = { x: number; y: number }
export type Trace = { move: Move; points: XY[] }
export function traces(w: World, selected: number | null, pinned?: number): Trace[] {
  const seen = new Set<string>(),
    paths: Trace[] = []
  const log = w.moves.slice().reverse()
  const entry = log.find((m) => m.id === pinned)
  if (entry) log.unshift(entry)
  for (const move of log) {
    const key = move.from + '/' + move.to
    if (selected !== null && selected !== move.from && selected !== move.to) continue
    if (seen.has(key) || !move.route || move.route.length < 2) continue
    const width = w.map.width
    const points = move.route.map((k) => ({ x: k % width, y: Math.floor(k / width) }))
    if (points[0].x !== w.towns[move.from].x || points[0].y !== w.towns[move.from].y) points.reverse()
    seen.add(key)
    paths.push({ move, points })
    if (paths.length >= (selected === null ? 12 : 30)) break
  }
  return paths
}

export function traceAt<T extends { points: XY[] }>(paths: T[], x: number, y: number, threshold: number) {
  let result: T | undefined,
    best = threshold * threshold
  for (const trace of paths) {
    const path = trace.points
    for (let j = 1; j < path.length; j++) {
      const a = path[j - 1],
        b = path[j]
      const dx = b.x - a.x,
        dy = b.y - a.y
      const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)))
      const d = (x - a.x - u * dx) ** 2 + (y - a.y - u * dy) ** 2
      if (d < best) {
        result = trace
        best = d
      }
    }
  }
  return result
}

export function migrations(
  c: C,
  paths: Trace[],
  point: (x: number, y: number) => XY,
  seconds: number,
  highlight?: Trace,
  opacity = 1,
) {
  c.save()
  const upper = paths
    .slice()
    .reverse()
    .filter((v) => v !== highlight)
  if (highlight) upper.push(highlight)
  for (const line of upper) {
    const { move, points } = line,
      bright = highlight === line,
      color = move.found ? '#ffcd70' : '#69e6e1'
    const n = points.length - 1
    const where = (i: number) => point(points[i].x, points[i].y)
    const start = where(0),
      end = where(n)
    c.globalAlpha = bright ? 1 : opacity * (highlight ? 0.52 : 1)
    c.beginPath()
    c.moveTo(start.x, start.y)
    let a = start
    for (let j = 1; j <= n; j++) {
      const b = where(j)
      c.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2)
      a = b
    }
    c.lineTo(end.x, end.y)
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.lineWidth = bright ? 8 : 6
    c.strokeStyle = '#12213afa'
    c.stroke()
    c.lineWidth = bright ? 4 : 2.5
    c.strokeStyle = color
    c.stroke()
    if (bright) {
      for (const pos of [start, end]) {
        c.beginPath()
        c.ellipse(pos.x, pos.y, 17, 10, 0, 0, 7)
        c.lineWidth = 3
        c.strokeStyle = color
        c.stroke()
      }
    }
    const progress = seconds ? (seconds / Math.max(3, n / 9) + move.from * 0.37) % 1 : 0.55
    const u = progress * n,
      k = Math.floor(u),
      d = u - k
    const p = where(k),
      q = where(Math.min(n, k + 1))
    const before = where(Math.max(0, k - 2)),
      after = where(Math.min(n, k + 2))
    c.save()
    c.translate(p.x + (q.x - p.x) * d, p.y + (q.y - p.y) * d)
    c.rotate(Math.atan2(after.y - before.y, after.x - before.x))
    c.beginPath()
    c.moveTo(7, 0)
    c.lineTo(-5, 5)
    c.lineTo(-2, 0)
    c.lineTo(-5, -5)
    c.closePath()
    c.lineWidth = 3
    c.strokeStyle = '#192135'
    c.stroke()
    c.fillStyle = '#fff6e0'
    c.fill()
    c.restore()
  }
  c.restore()
}
