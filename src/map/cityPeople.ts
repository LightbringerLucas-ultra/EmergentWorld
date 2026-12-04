import { intention } from './activity'
import type { Person } from '../core/people'
import type { Town } from '../core/types'
import type { XY } from './travel'
import { squared, type Plan } from './cityPlan'

export type Body = XY & {
  person: Person
  frameKey: string
  cell: number
  old: number
  start: number
  end: number
  back: boolean
  site: number
  work: boolean
  sequence: number
}
type Wish = ReturnType<typeof intention>
const directions: Record<string, number> = { d: 0, a: 1, s: 2, w: 3 }

// A flow field per occupational goal, with a reservation at both ends of each
// current step. Dynamic agent-to-agent obstacles do not require all-pairs path search.
export function crowd(plan: Plan) {
  const { pts, open, dirs, hubs, d } = plan
  const members = new Map<number, Body>(),
    occupied = new Int32Array(pts.length).fill(-1)
  const fields = new Map<number, Uint16Array>()
  let version = 0,
    group = 0,
    then = 0,
    pending = false
  let player: number | undefined
  let route: Uint16Array | undefined
  const down = new Set<string>()
  const wants = new Map<string, Wish>()
  function wish(person: Person, t: Town) {
    const code = [person.age < 64, person.plan, person.job, person.phase, t.eco.animals > 0].join('/')
    let order = wants.get(code)
    if (!order) {
      order = intention(person, t)
      wants.set(code, order)
    }
    return order
  }
  function seat(p: Person, goal: XY) {
    let state = p.id * 37,
      best = -1,
      score = Infinity
    for (let k = 0; k < 31; k++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      const j = open[state % open.length]
      if (occupied[j] >= 0) continue
      const v = squared(goal, pts[j])
      if (v < score) {
        score = v
        best = j
      }
    }
    if (best === -1) {
      best = open.find((j) => occupied[j] === -1) ?? -1
      if (best === -1) {
        // A newly arrived party may need slots reserved by unfinished steps.
        for (const b of members.values()) arrive(b)
        best = open.find((j) => occupied[j] === -1)!
      }
    }
    return best
  }
  function arrive(b: Body) {
    if (b.old !== b.cell) occupied[b.old] = -1
    b.old = b.cell
    b.x = pts[b.cell].x
    b.y = pts[b.cell].y
  }
  function refresh(t: Town, previous?: Map<number, Body>, driver?: number, away?: Set<number>) {
    version++
    pending = true
    for (const p of t.people.alive) {
      const b = members.get(p.id)
      if (b && !away?.has(p.id)) b.sequence = version
    }
    for (const [id, b] of members)
      if (b.sequence !== version) {
        occupied[b.old] = occupied[b.cell] = -1
        members.delete(id)
      }
    const oldDriver = driver === undefined ? undefined : previous?.get(driver)
    const assign = (person: Person) => {
      if (away?.has(person.id)) return
      const target = wish(person, t)
      let b = members.get(person.id)
      if (!b) {
        const old = previous?.get(person.id)
        const near = old && plan.nearest(old)
        const cell =
          near !== undefined && occupied[near] === -1 ? near : seat(person, old ?? hubs[target.site])
        occupied[cell] = person.id
        b = {
          ...pts[cell],
          person,
          cell,
          old: cell,
          sequence: version,
          site: target.site,
          work: target.work,
          start: 0,
          end: 0,
          back: false,
          frameKey: '',
        }
        members.set(person.id, b)
      }
      b.person = person
      b.site = target.site
      b.work = target.work
      b.frameKey = [
        person.species,
        person.id % 5,
        Math.floor(person.id / 32) % 4,
        person.sex,
        person.job,
        person.age < 64,
        person.age > 240,
      ].join('/')
    }
    // Keep the controlled actor in place when a road or residence appears.
    if (oldDriver && t.people.alive.some((v) => v.id === driver)) assign(oldDriver.person)
    t.people.alive.forEach(assign)
  }
  function go(b: Body, cell: number, at: number, duration: number) {
    if (cell === b.cell || !plan.allowed[cell]) return
    const person = b.person.id
    if (occupied[cell] >= 0) {
      if (person !== player) return
      // Let the resident step aside without ever sharing a slot.
      const other = members.get(occupied[cell])!
      arrive(other)
      if (other.cell === cell) {
        other.cell = other.old = b.cell
        occupied[b.cell] = other.person.id
        other.x = pts[b.cell].x
        other.y = pts[b.cell].y
        b.old = b.cell = cell
        b.x = pts[cell].x
        b.y = pts[cell].y
        occupied[cell] = person
        b.start = at
        b.end = at + duration
        return
      }
    }
    b.old = b.cell
    b.cell = cell
    occupied[cell] = person
    b.start = at
    b.end = at + duration
    b.back = cell - b.old === -plan.cols
  }
  function auto(b: Body, at: number, instant: boolean) {
    let grid = fields.get(b.site)
    if (!grid) {
      grid = plan.field(plan.nearest(hubs[b.site]))
      fields.set(b.site, grid)
    }
    let k = (Math.imul(group + 29, b.person.id | 1) ^ 0x9e3779b9) >>> 0
    // Leave breathing room around a workplace instead of queuing at a single door.
    const dist = 1 + (((b.person.id % 19) / 18) * Math.min(3.8, 0.37 + 0.046 * Math.sqrt(members.size))) / d
    if (grid[b.cell] <= dist && k % 5) return
    let best = b.cell,
      score = Infinity
    for (const m of dirs) {
      const j = b.cell + m
      if (!plan.allowed[j] || occupied[j] >= 0) continue
      k = (Math.imul(k, 1664525) + 1013904223) >>> 0
      const v = Math.abs(grid[j] - dist) + (k % 120) * 0.01
      if (v < score) {
        score = v
        best = j
      }
    }
    if (best === b.cell || (grid[best] > grid[b.cell] && k % 3)) return
    go(b, best, at, instant ? 0 : 0.26 + (k % 9) * 0.019)
    if (instant) arrive(b)
  }
  function pose(b: Body, at: number) {
    if (b.old === b.cell) return
    const f = Math.max(0, (at - b.start) / (b.end - b.start))
    if (f >= 1) {
      arrive(b)
      return
    }
    b.x = pts[b.old].x * (1 - f) + pts[b.cell].x * f
    b.y = pts[b.old].y * (1 - f) + pts[b.cell].y * f
  }
  function steer(at: number, reduced: boolean) {
    const b = player === undefined ? undefined : members.get(player)
    if (!b) return
    pose(b, at)
    if (at < b.end) return
    let dest = -1
    if (down.size) {
      route = undefined
      for (const k of down) {
        const j = b.cell + dirs[directions[k]]
        if (plan.allowed[j]) {
          dest = j
          break
        }
      }
    } else if (route) {
      for (const delta of dirs) {
        const j = b.cell + delta
        if (route[j] < route[b.cell]) {
          dest = j
          break
        }
      }
      if (dest < 0) route = undefined
    }
    if (dest < 0) return
    go(b, dest, at, d / 1.6)
    if (reduced) arrive(b)
  }
  function update(at: number, driver: number | undefined, reduced: boolean, near: boolean) {
    if (player !== driver) {
      player = driver
      route = undefined
      const b = driver === undefined ? undefined : members.get(driver)
      if (b) {
        arrive(b)
        b.end = 0
      }
      if (driver === undefined) down.clear()
    }
    const step = reduced ? pending : at - then >= (near ? 0.2 : 0.42)
    pending = false
    if (near || step) {
      if (step) {
        group++
        then = at
      }
      for (const b of members.values()) {
        if (b.person.id === driver) continue
        if (reduced) arrive(b)
        else pose(b, at)
        if (step && b.cell === b.old && (reduced || Math.floor(b.person.id / 32) % 3 === group % 3))
          auto(b, at, reduced || !near)
      }
    }
    steer(at, reduced)
    return step
  }
  function key(k: string, held: boolean) {
    if (held && Object.hasOwn(directions, k)) down.add(k)
    else if (k === '') down.clear()
    else down.delete(k)
  }
  function target(p: XY) {
    route = plan.field(plan.nearest(p))
  }
  return { members, occupied, refresh, update, key, target }
}
export type Crowd = ReturnType<typeof crowd>
