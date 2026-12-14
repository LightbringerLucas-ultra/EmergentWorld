import { assignedResidents } from './assignments'
import { busyCarriers } from './traffic'
import { doorIndex } from './address'
import { intention } from './intention'
import { stride, type Town, type World } from './types'

// An exit serves one pedestrian at a time. Larger yards have more parallel
// openings. Its opening roster is fixed so loading a mid-season save yields
// the same turn even if a resident has already changed job or left town.
export const crossingTime = 0.4
export const lastDeparture = 8.4
export const walkRhythm = (id: number, tick: number) =>
  ((Math.imul(id, 1597334677) + Math.imul(tick, 2246822519)) >>> 0) / 4294967296
export const streetArrival = (id: number, tick: number) => 0.7 + walkRhythm(id, tick) * 1.6
export type Passage = { arrival: number; enter: number; ahead: number }
export type ExitTurn = Passage & { lane: number; inbound?: Passage }
export const outboundArrival = (enter: number, rhythm: number) => enter + crossingTime + 2.15 + rhythm
export const leaveWork = (enter: number, rhythm: number) => Math.max(outboundArrival(enter, rhythm) + 0.45, 9.45 + rhythm * 1.7)

export function planStreetExits(w: World) {
  const busy = assignedResidents(w)
  for (const town of w.towns) {
    for (const id of busyCarriers(w, town.id, 0)) busy.add(id)
    for (const person of w.industry.cities[town.id]?.shift?.people ?? []) busy.add(person)
    for (const worker of town.housing?.shift?.workers ?? []) busy.add(worker.person)
    const lanes = Math.min(16, Math.max(1, Math.round(Math.sqrt(town.pop / 18))))
    const rooms=w.industry.cities[town.id]?.urban?.rooms
    const exits: number[][] = Array.from({ length: (8+(rooms?.length??0)) * lanes }, () => [])
    for (const p of town.people.alive) {
      if (p.age < 16 || busy.has(p.id) || intention(p, town).site === 6) continue
      const spot = ((p.id / (stride * 8)) * 0.754877666) % 1
      exits[doorIndex(rooms,p) * lanes + Math.floor(spot * lanes)].push(p.id)
    }
    for (const line of exits) line.sort((a,b) => streetArrival(a, w.tick) - streetArrival(b,w.tick) || a-b)
    town.streetExits = exits
  }
}
export function exitTurns(town: Town, tick: number) {
  const turns = new Map<number, ExitTurn>()
  for (const [lane, line] of (town.streetExits ?? []).entries()) {
    let nextFree = 0, served = 0
    const release: number[] = []
    const returning: { id: number; arrival: number }[] = []
    for (const id of line) {
      const arrival = streetArrival(id, tick)
      while (served < release.length && release[served] <= arrival) served++
      const enter = Math.max(arrival, nextFree)
      turns.set(id, { lane, arrival, enter, ahead: release.length - served })
      nextFree = enter + crossingTime
      release.push(nextFree)
      if (enter <= lastDeparture) {
        const rhythm = walkRhythm(id, tick)
        returning.push({ id, arrival: leaveWork(enter, rhythm) + 2.2 + rhythm * 0.6 })
      }
    }
    returning.sort((a, b) => a.arrival - b.arrival || a.id - b.id)
    nextFree = 0
    served = release.length = 0
    for (const { id, arrival } of returning) {
      while (served < release.length && release[served] <= arrival) served++
      const enter = Math.max(arrival, nextFree)
      turns.get(id)!.inbound = { arrival, enter, ahead: release.length - served }
      nextFree = enter + crossingTime
      release.push(nextFree)
    }
  }
  return turns
}

