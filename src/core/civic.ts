import type { World, Town } from './types'
import { maxTowns, stride } from './types'
import { hash } from './random'

// These are observations, not simulation state. Do not put the journal in
// World, the recipe, the event queue or the sequence used for random draws.
export type PublicAction =
  | { kind: '口粮'; people: number; missed: number; roster: number[] }
  | { kind: '议政'; policy: string; tally: number[]; prior: string }
  | { kind: '公学'; fibre: number }
  | { kind: '义仓'; guild: string; prior: number; change: number; stock: number }
  | { kind: '粮援'; from: number; amount: number; left: number; stock: number }
  | { kind: '结社'; name: string; founder: string; custom: string }
  | { kind: '社员变动'; moves: [number, number, number][] }
  | { kind: '推举'; leader: string; system: string; prior: string }
  | { kind: '机器议会'; policy: string; tally: number[]; delegate: number }
  | { kind: '充能'; prior: number; amount: number; arc: boolean }
  | { kind: '启航'; mode: string; flight: number; purpose: string; passengers: number; due: number }
  | {
      kind: '到港'
      flight: number
      depart: number
      passengers: number
      incoming: boolean
      result: string
      food: number
    }
export type CivicRecord = PublicAction & { tick: number; phase: number; town: number }
export type CivicLog = readonly CivicRecord[]
const empty: CivicLog = []
const logs = new WeakMap<World, CivicLog>()

export type Meal = Extract<CivicRecord, { kind: '口粮' }>
// Residents are numbered in strides by birth town. Store consecutive
// recipients as [first ID, signed length]. A negative run missed a ration.
// This captures the actual roster before births, departures and deaths.
export function observeMeal(w: World, t: Town, missed: number, offset: number) {
  if (!w.flow || (t.id >= maxTowns && t !== w.orbit.colony)) return
  const people = t.people.alive,
    n = people.length
  const roster: number[] = []
  let last = -1
  for (let i = 0; i < n; i++) {
    const id = people[i].id
    const sign = missed && (i - offset + n) % n < missed ? -1 : 1
    const tail = roster.length - 1
    if (tail >= 0 && last + stride === id && roster[tail] * sign > 0) roster[tail] += sign
    else roster.push(id, sign)
    last = id
  }
  observeCivic(w, t, { kind: '口粮', people: n, missed, roster })
}
export function mealOf(w: World, town: number) {
  return civicLog(w).find((r): r is Meal => r.kind === '口粮' && r.town === town && r.tick === w.tick)
}
export function received(meal: Meal, id: number) {
  for (let i = 0; i < meal.roster.length; i += 2) {
    const offset = (id - meal.roster[i]) / stride
    const run = meal.roster[i + 1]
    if (offset >= 0 && Number.isInteger(offset) && offset < Math.abs(run)) return run > 0
  }
}

export function civicLog(w: World): CivicLog {
  return logs.get(w) ?? empty
}

// Immutable arrays let an action fork and a displayed frame share a prefix.
// A speculative season uses its own World and can never publish its rows.
export function observeCivic(w: World, t: Town, action: PublicAction) {
  if (!w.flow || (t.id >= maxTowns && t !== w.orbit.colony)) return
  const prior = civicLog(w)
  let start = 0
  while (start < prior.length && prior[start].tick <= w.tick - 4) start++
  const next = prior.slice(start)
  next.push({ tick: w.tick, phase: w.flow.phase, town: t.id, ...action })
  logs.set(w, next)
}

export function withCivicLog(w: World, rows: CivicLog = empty) {
  if (rows.length && w.flow) logs.set(w, rows)
  else logs.delete(w)
  return w
}

// IndexedDB may cache the read-only notes beside a local snapshot. Portable
// files never supply them: re-executing the original recipe rebuilds them.
export type LocalSnapshot = World & { mapNotes?: { format: 1; rows: CivicLog; check: number } }
export function localSnapshot(w: World, digest: string): LocalSnapshot {
  const rows = civicLog(w)
  return w.flow ? { ...w, mapNotes: { format: 1, rows, check: hash(digest + JSON.stringify(rows)) } } : w
}
export function unpackLocal(snapshot: LocalSnapshot, digest: string): World | undefined {
  if (!snapshot.mapNotes) return snapshot
  const {
    mapNotes: { format, rows, check },
    ...world
  } = snapshot
  if (format !== 1 || !Array.isArray(rows) || check !== hash(digest + JSON.stringify(rows))) return
  return withCivicLog(world, rows)
}
