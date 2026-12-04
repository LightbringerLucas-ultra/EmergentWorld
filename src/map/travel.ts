import { travelPhase, walkingCursor } from './travelMotion'
import type { World } from '../core/types'
export type Trip = World['trips'][number]
export type XY = { x: number; y: number }
export const location = (k: number, width: number): XY => ({ x: k % width, y: Math.floor(k / width) })
export function destination(w: World, t: Trip) {
  return t.returning ? '返回' + w.towns[t.from].name : t.to >= 0 ? w.towns[t.to].name : '新村址'
}
export const tripColor = (t: Trip) => (t.to < 0 ? '#ffcd70' : '#69e6e1')

export function itineraries(w: World) {
  return w.trips.map((trip) => ({ trip, points: trip.route.map((k) => location(k, w.map.width)) }))
}
export type Itinerary = ReturnType<typeof itineraries>[number]

// Tween along consecutive recorded tiles, never across a bend in the route.
export function atStep(route: XY[], step: number) {
  const k = Math.floor(step),
    a = route[k],
    b = route[k + 1] ?? a
  return { x: a.x + (b.x - a.x) * (step - k), y: a.y + (b.y - a.y) * (step - k) }
}

export function timing() {
  const history = new Map<number, { previous: number; cursor: number; time: number }>()
  return (paths: Itinerary[], now: number, w?: World) => {
    if (w?.flow?.individual)
      return paths.map((path) => ({ ...path, step: walkingCursor(w, path.trip, travelPhase(w, now)) }))
    for (const key of history.keys()) if (!paths.some((p) => p.trip.id === key)) history.delete(key)
    return paths.map((path) => {
      const { cursor, id } = path.trip
      let current = history.get(id)
      if (!current || current.cursor !== cursor) {
        const old = current?.cursor ?? cursor
        const previous = now && cursor > old && cursor - old <= 24 ? old : cursor
        current = { previous, cursor, time: now }
        history.set(id, current)
      }
      // A paused game stays at the exact tile once the short transition finishes.
      const t = now ? Math.min(1, Math.max(0, (now - current.time) / 0.3)) : 1
      const step = current.previous + (cursor - current.previous) * t
      return { ...path, step }
    })
  }
}
