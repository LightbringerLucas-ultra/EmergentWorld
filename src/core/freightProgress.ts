import type { Shipment } from './freight'
import type { Lane } from './freightRoute'

const knots = 4
export function duration(q: Lane) {
  const water = q.landing - q.boarding
  return q.route.length - 1 - water + Math.ceil(water / knots)
}
export function nextCursor(q: Shipment) {
  if (q.status !== '在途') return q.cursor
  const step = q.cursor + 1
  if (step >= q.boarding && step < q.landing) return Math.min(q.landing - 1, q.cursor + knots)
  return Math.min(q.route.length - 1, step)
}

// Fractional position for both the shipment close-up and the world map.
// The escrow, unloading and official cursor advance only at a simulation beat.
export function freightCursor(q: Shipment, beat: number, position: number) {
  if (beat >= 24 || q.status !== '在途') return q.cursor
  const u = Math.max(0, Math.min(0.99999, position - beat))
  return q.cursor + (nextCursor(q) - q.cursor) * u
}
