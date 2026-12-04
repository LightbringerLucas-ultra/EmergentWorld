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
