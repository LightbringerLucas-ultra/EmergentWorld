import type { World } from './types'
import { homeNumber } from './housing'
import { front, parcel, type Point } from './streetPlan'
import { assignedResidents } from './assignments'
import { busyCarriers } from './traffic'
import type { Person } from './people'

export type Room = { tile: number; gate: Point; occupants: number[] }
export const dwelling = (rooms: Room[] | undefined, id: number) => rooms?.find(r => r.occupants.includes(id))

export function doorIndex(rooms: Room[] | undefined, p: Pick<Person, 'id' | 'clan'>) {
  const i = rooms?.findIndex(r => r.occupants.includes(p.id)) ?? -1
  return i < 0 ? homeNumber(p) : 8 + i
}

export function stoop(room: Room, id: number) {
  const a = parcel(room.tile), dx = room.gate.x - a.x, dy = room.gate.y - a.y
  const pos = room.occupants.indexOf(id)
  const f = (pos % 3 - 1) * .48 + .12 * Math.sin(id * 1.1), k = (pos >= 3 ? 1.29 : .96) + .1 * Math.sin(id * .23)
  return { x: a.x + k * dx - f * dy, y: a.y + k * dy + f * dx }
}

// A street house opens on the next morning, never halfway through a
// scheduled walk. Preserve each family's original courtyard as its lineage
// address and keep a stable door for every person in the new building.
export function openAddresses(w: World) {
  for (const t of w.towns) {
    const c = w.industry.cities[t.id], u = c?.urban
    if (!u) continue
    for (const s of c.sites) {
      if (s.type !== '住宅' || s.tick <= (u.inherited ?? -1) || u.rooms.some(r => r.tile === s.tile)) continue
      const edge = front(c, s.tile)
      if (edge === undefined) continue
      const a = parcel(s.tile), b = parcel(edge)
      u.rooms.push({ tile: s.tile, gate: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, occupants: [] })
    }
    if (!u.rooms.length) continue
    const here = new Set(t.people.alive.map(p => p.id))
    const housed = new Set<number>()
    for (const r of u.rooms) {
      r.occupants = r.occupants.filter(id => here.has(id))
      for (const id of r.occupants) housed.add(id)
    }
    if (housed.size === u.rooms.length * 6) continue
    const busy = assignedResidents(w, t.id)
    for (const i of busyCarriers(w, t.id, 24)) busy.add(i)
    for (const r of t.housing?.shift?.workers ?? []) busy.add(r.person)
    const pools = Array.from({ length: 8 }, () => [] as Person[])
    for (const p of t.people.alive) {
      if (housed.has(p.id) || busy.has(p.id)) continue
      const n = homeNumber(p)
      if (t.housing && t.housing.lots.find(l => l.plot === n)?.finished === undefined) continue
      pools[n].push(p)
    }
    for (const r of u.rooms) {
      while (r.occupants.length < 6) {
        const pool = pools.reduce((a, b) => a.length >= b.length ? a : b)
        // A vacant doorway is preferable to emptying a family courtyard.
        if (pool.length <= Math.max(3, t.pop / (8 + u.rooms.length))) break
        const i = pool.findIndex(p => p.age >= 64)
        if (i < 0) { pool.length = 0; continue }
        const [adult] = pool.splice(i, 1)
        const kids = pool.filter(p => p.age < 64 && (p.mother === adult.id || p.father === adult.id))
        if (r.occupants.length + kids.length >= 6) continue
        r.occupants.push(adult.id)
        for (const child of kids) {
          r.occupants.push(child.id)
          pool.splice(pool.indexOf(child), 1)
        }
      }
    }
  }
}
