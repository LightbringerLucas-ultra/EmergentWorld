import type { World, Town } from '../core/types'
import type { C } from './draw'
import { allied } from '../core/campaign'

export function connection(a: Town, b: Town, tick: number, world?: World) {
  if (!a.pop || !b.pop) return
  const bond = a.polity.relations[b.id]
  const kind =
    a.polity.nation === b.polity.nation
      ? 'federal'
      : (world?.progressive ? allied(world, a, b) : bond >= 60)
        ? 'allied'
        : bond < -50
          ? 'embargo'
          : a.polity.contacts[b.id] || a.polity.treaties[b.id]
            ? 'contact'
            : null
  if (!kind) return
  let direction = 0,
    newest = -1
  if (kind !== 'embargo') {
    // The two trade books may retain different rows. Use the newest real trade
    // from either book, with direction from seller to buyer.
    for (const [source, to, sign] of [
      [a, b, 1],
      [b, a, -1],
    ] as const) {
      for (const deal of source.eco.deals) {
        if (deal.partner !== to.id || tick - deal.tick >= 4 || deal.tick > tick || deal.id <= newest) continue
        newest = deal.id
        direction = sign * (deal.quantity < 0 ? 1 : -1)
      }
    }
  }
  return { kind, direction } as const
}

const palette = {
  federal: { color: '#ffcd70', dash: [], width: 3 },
  allied: { color: '#69e6c0', dash: [8, 6], width: 2.6 },
  embargo: { color: '#ff817c', dash: [4, 6], width: 2.6 },
  contact: { color: '#cff0ffd8', dash: [1, 6], width: 2 },
}
export function links(w: World, selected: number | null) {
  const edges = []
  for (const a of w.towns)
    for (const b of w.towns) {
      if (a.id >= b.id || (selected !== null && a.id !== selected && b.id !== selected)) continue
      const status = connection(a, b, w.tick, w)
      if (!status) continue
      if (
        selected === null &&
        status.kind === 'federal' &&
        a.id !== a.polity.nation &&
        b.id !== b.polity.nation
      )
        continue
      const rank =
        status.kind === 'federal'
          ? 5
          : status.kind === 'embargo'
            ? 4
            : status.direction
              ? 3
              : status.kind === 'allied'
                ? 2
                : 1
      edges.push({ a, b, status, rank, d: Math.hypot(a.x - b.x, a.y - b.y) })
    }
  return edges
    .sort((a, b) => b.rank - a.rank || a.d - b.d)
    .slice(0, 20)
    .reverse()
}
export function relations(
  c: C,
  edges: ReturnType<typeof links>,
  point: (x: number, y: number) => { x: number; y: number },
  seconds: number,
) {
  c.save()
  c.lineCap = 'round'
  for (const { a, b, status } of edges) {
    const { color, dash, width } = palette[status.kind]
    const p = point(a.x, a.y),
      q = point(b.x, b.y)
    const dx = q.x - p.x,
      dy = q.y - p.y
    const curve = a.id + b.id === 4 || (a.id === 0 && b.id === 1) ? -0.15 : 0.15
    const x = (p.x + q.x) / 2 - curve * dy,
      y = (p.y + q.y) / 2 + curve * dx
    c.beginPath()
    c.moveTo(p.x, p.y)
    c.quadraticCurveTo(x, y, q.x, q.y)
    c.setLineDash([])
    c.strokeStyle = '#142332a1'
    c.lineWidth = width + 3
    c.stroke()
    c.setLineDash(dash)
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
    if (!status.direction) continue
    const alpha = seconds ? (seconds / 5 + a.id * 0.31 + b.id * 0.2) % 1 : 0.5
    const u = status.direction > 0 ? alpha : 1 - alpha,
      v = 1 - u
    const angle = Math.atan2((q.y - y) * u + (y - p.y) * v, (q.x - x) * u + (x - p.x) * v)
    c.save()
    c.translate(v * v * p.x + 2 * v * u * x + u * u * q.x, v * v * p.y + 2 * v * u * y + u * u * q.y)
    c.rotate(angle + (status.direction > 0 ? 0 : Math.PI))
    c.beginPath()
    c.moveTo(6, 0)
    c.lineTo(-4, 4)
    c.lineTo(-2, 0)
    c.lineTo(-4, -4)
    c.closePath()
    c.setLineDash([])
    c.lineWidth = 3
    c.strokeStyle = '#203447'
    c.stroke()
    c.fillStyle = '#fff7d4'
    c.fill()
    c.restore()
  }
  c.restore()
}
