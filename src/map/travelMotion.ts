import { legCursor } from '../core/travelLeg'
import { names } from '../core/rules'
import type { World } from '../core/types'
import type { Mission } from '../core/campaign'
import type { Person } from '../core/people'
import type { Trip, XY } from './travel'
import { homeAt } from './homes'
import { spacing } from './cityPlan'
import { departureGate, meetup } from './muster'

// time is in game seconds, driven by the shared map clock, never wall time.
export function travelPhase(w: World, time: number) {
  const p = w.flow!.phase
  return Math.max(p, Math.min(p + 1, 24, (time - 1) / 0.65 - (w.tick - 1) * 24))
}

export function walkingCursor(w: World, party: Trip | Mission, phase: number) {
  const { leg, cursor } = party
  const step = w.flow?.individual && leg?.tick === w.tick ? legCursor(leg, phase) : cursor
  if (step < 8 && 'tag' in party && !party.musterThrough) {
    const gate = departureGate(w, party)
    if (gate && step < gate.end) return gate.start + step * (gate.end - gate.start) / gate.end
  }
  return step
}

function smooth(t: number) {
  t = Math.max(0, Math.min(1, t))
  return t * t * (3 - 2 * t)
}

function envoyApproach(w: World, m: Mission, phase: number) {
  const at = (w.tick - 1) * 24 + phase
  const leave = m.leaving
  const last = leave === undefined ? -1 : Math.ceil(leave / 24) * 24 + 2
  let near = 0
  if (leave !== undefined && at < last) near = 1 - smooth((at - leave) / (last - leave))
  else if (m.phase === '返程' && m.cursor === 0) near = smooth((phase - 18) / 4)
  return near
}

export function envoySize(w: World, m: Mission, phase: number) {
  const near = envoyApproach(w, m, phase)
  const home = Math.min(0.018, spacing(w.towns[m.from]) * 0.055) / (0.01 * 2.2)
  return 0.86 + (home - 0.86) * near
}

export function envoyPosition(w: World, m: Mission, p: Person, base: XY, phase: number) {
  const near = envoyApproach(w, m, phase)
  if (!near) return base
  const h = homeAt(w, w.towns[m.from], p)
  return { x: base.x + h.x * near, y: base.y + h.y * near }
}

// The packed cart is part of the camp until the group steps out.
// From then on it follows the same walk to the gate as the roster.
export function cartOffset(w: World, r: Trip, phase: number) {
  if (!w.macro || !r.kit || r.departed < w.macro.start || r.tag !== '开拓') return
  if (!r.musterThrough) return { x: .49, y: 0 }
  const age = (w.tick - r.departed) * 24 + phase - 22
  if (age <= 19) return
  const zero = {x:0, y:0}
  const a = meetup(w, w.towns[r.from], zero, zero, age, 0, departureGate(w, r)?.point)
  return { x: a.x + .49, y: a.y - .127 * Math.max(0,(28-age)/9) }
}

// Walk to the rendezvous and disperse from the destination square one by
// one. The exact same doorway is used by town residents before and after.
export function tripOffset(w: World, t: Trip, p: Person, seat: XY & { size: number }, phase: number) {
  const elapsed = (w.tick - t.departed) * 24 + phase - 22
  const delay = (p.id % 9) * 0.09
  if (t.musterThrough && elapsed >= 0 && !t.returning) {
    const town = w.towns[t.from]
    const pos = meetup(w, town, homeAt(w, town, p), seat, elapsed, delay, departureGate(w, t)?.point)
    const size = Math.min(1.42, spacing(town) * 5.5) * (p.age < 64 ? .78 : 1)
    // Ease a large party into a tighter walking scale as the lines fill.
    // Keep the doorway scale while the household is still near home.
    const fill = Math.max(0, Math.min(1, (elapsed-7)/8))
    const formation = size * (1 - fill * (1 - Math.min(1, Math.sqrt(12 / t.people.length))))
    const blending = Math.max(0, Math.min(1, (28-elapsed)/7))
    return { ...pos, size: seat.size+(formation-seat.size)*blending, waiting: elapsed >= 15 && elapsed <= 19 }
  }
  const leaving = elapsed >= 0 && elapsed < 4
  const arriving =
    t.cursor === t.route.length - 1 &&
    !t.blocked &&
    (t.returning || (t.survey !== undefined && t.survey < w.tick))
  const near = leaving
    ? 1 - smooth((elapsed - delay) / (4 - delay))
    : arriving
      ? smooth((phase - 18 - delay) / (4 - delay))
      : 0
  if (!near) return seat
  let city = w.towns[leaving ? t.from : t.to]
  if (!city) {
    const earlier = w.trips
      .slice(0, w.trips.indexOf(t))
      .filter((r) => r.to < 0 && !r.blocked && r.survey !== undefined && r.survey < w.tick)
    const name = names[w.towns.length + earlier.length]
    if (!name) return seat
    city = { ...w.towns[t.from], name, founded: w.tick, pop: t.people.length }
  }
  const h = homeAt(w, city, p)
  const size = Math.min(0.018, spacing(city) * 0.055) * 100 * (p.age < 64 ? 0.78 : 1)
  return {
    x: seat.x + (h.x - seat.x) * near,
    y: seat.y + (h.y - seat.y) * near,
    size: seat.size + (size - seat.size) * near,
  }
}
