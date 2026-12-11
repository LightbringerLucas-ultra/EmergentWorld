import type { XY } from './travel'

export type Walker = XY & { id: number; dx: number; dy: number; boat: boolean }
type Bucket = { rows: number[]; x: number; y: number; dx: number; dy: number }
const key = (x: number, y: number, boat: boolean) => (x * 65536 + y) * 2 + Number(boat)
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => x * x * (3 - 2 * x)
const bucketLimit = 12

// Compute bounded local corrections to the desired route. A resident looks
// ahead, keeps right on meeting someone and gives the person in front room.
// Both banks and ships have separate neighbour sets.
export function neighbourField(walkers: Walker[], diameter: number) {
  const reach = diameter * 2.8
  const buckets = new Map<number, Bucket>()
  for (let i = 0; i < walkers.length; i++) {
    const p = walkers[i]
    const k = key(Math.floor(p.x / reach), Math.floor(p.y / reach), p.boat)
    let cell = buckets.get(k)
    if (!cell) buckets.set(k, (cell = { rows: [], x: 0, y: 0, dx: 0, dy: 0 }))
    cell.rows.push(i)
    cell.x += p.x
    cell.y += p.y
    cell.dx += p.dx
    cell.dy += p.dy
  }
  const offsets = new Float32Array(2 * walkers.length)
  const visited = new Uint8Array(walkers.length)
  function evaluate(i: number) {
    if (visited[i]) return offsets
    visited[i] = 1
    const p = walkers[i]
    const cx = Math.floor(p.x / reach),
      cy = Math.floor(p.y / reach)
    const dx = p.dx,
      dy = p.dy
    const salt = Math.imul(p.id, -1640531511) >>> 0
    // A private, stable tie break for bodies standing on exactly the same point.
    const biasX = ((salt & 255) / 255 - 0.5) * diameter * 0.13
    const biasY = (((salt >>> 8) & 255) / 255 - 0.5) * diameter * 0.13
    let pushX = 0,
      pushY = 0,
      side = 0,
      brake = 0
    function react(x: number, y: number, vx: number, vy: number, weight: number) {
      const rx = x - p.x,
        ry = y - p.y
      const d2 = rx * rx + ry * ry
      if (d2 >= reach * reach) return
      const distance = Math.sqrt(d2)
      const close = clamp(1 - distance / (1.25 * diameter))
      if (close > 0) {
        const nx = biasX - rx,
          ny = biasY - ry
        const force = (close * weight * 0.58) / Math.max(0.035 * diameter, Math.hypot(nx, ny))
        pushX += nx * force
        pushY += ny * force
      }
      const ahead = (dx * rx + dy * ry) / diameter
      if (ahead < -0.65 || dx * dx + dy * dy < 0.01) return
      const lateral = (dx * ry - dy * rx) / diameter
      const forward = clamp((ahead + 0.65) / 0.65)
      const threat =
        ease(clamp((reach - distance) / (1.6 * diameter))) * ease(clamp(1.2 - Math.abs(lateral))) * forward
      const aligned = vx * dx + vy * dy
      if (aligned < 0.45) side += threat * weight * 0.82
      if (aligned > -0.4) brake += threat * weight * clamp(ahead + 0.15) * 0.78
    }
    for (let col = cx - 1; col <= cx + 1; col++)
      for (let row = cy - 1; row <= cy + 1; row++) {
        const cell = buckets.get(key(col, row, p.boat))
        if (!cell) continue
        const count = cell.rows.length
        if (count <= bucketLimit) {
          for (const j of cell.rows) {
            if (j === i) continue
            const other = walkers[j]
            react(other.x, other.y, other.dx, other.dy, 1)
          }
        } else {
          // Dense entrances have hundreds of people. The cell average supplies
          // local pressure in bounded time even if they all share a waypoint.
          const me = Number(col === cx && row === cy),
            n = count - me
          react(
            (cell.x - me * p.x) / n,
            (cell.y - me * p.y) / n,
            (cell.dx - me * dx) / n,
            (cell.dy - me * dy) / n,
            Math.min(8, Math.sqrt(n)),
          )
        }
      }
    const steer = Math.min(1.16, side),
      yieldStep = Math.min(0.9, brake)
    const ox = pushX - dy * steer - dx * yieldStep,
      oy = pushY + dx * steer - dy * yieldStep
    const scale = diameter * Math.min(1, 1.55 / Math.max(0.01, Math.hypot(ox, oy)))
    offsets[i * 2] = ox * scale
    offsets[i * 2 + 1] = oy * scale
    return offsets
  }
  return { evaluate, offsets }
}

export function avoidNeighbours(walkers: Walker[], diameter: number) {
  const { evaluate, offsets } = neighbourField(walkers, diameter)
  for (let i = 0; i < walkers.length; i++) evaluate(i)
  return offsets
}

export function doorwayWeight(phase: number) {
  return ease(clamp(phase * 1.4)) * ease(clamp((22 - phase) * 1.5))
}
