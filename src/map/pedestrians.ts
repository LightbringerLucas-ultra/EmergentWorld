import type { World, Town } from '../core/types'
import type { Person } from '../core/people'
import type { Plan } from './cityPlan'
import { citizenMotion, type CitizenPose } from './citizenMotion'
import { neighbourField, doorwayWeight, type Walker } from './avoidance'
import { footpathIndex } from './footpaths'

type Sample = {
  step: number
  weight: number
  delta: (i: number, full: boolean, index?: ReturnType<typeof footpathIndex>) => Float32Array
}
type Traffic = {
  snapshot: World
  tick: number
  phase: number
  actions: number
  alive: Person[]
  source: Person[]
  away: Set<number>
  byId: Map<number, number>
  samples: Sample[]
  bounds?: { beat: number; index: ReturnType<typeof footpathIndex> }
}

// A fixed time lattice makes the result independent of render rate, camera,
// pause duration and the order in which the player clicks on residents. Only
// the small avoidance correction is interpolated. Feet follow the true path.
export function pedestrianTraffic() {
  const states = new WeakMap<Plan, Traffic>()
  function sample(w: World, t: Town, plan: Plan, traffic: Traffic, step: number, intervals: number) {
    const previous = traffic.samples.find((s) => s.step === step)
    if (previous) return previous
    const at = step / intervals,
      weight = doorwayWeight(at)
    const rows = new Array<Walker>(traffic.alive.length)
    function walker(i: number) {
      if (!rows[i]) {
        const p = traffic.alive[i]
        const pose = citizenMotion(w, t, plan, p, at)
        rows[i] = {
          id: p.id,
          x: pose.x,
          y: pose.y,
          dx: pose.headingX ?? 0,
          dy: pose.headingY ?? 0,
          boat: pose.boat,
        }
      }
      return rows[i]
    }
    // The ideal gap follows the physical sprite size in the settlement's
    // map coordinates; zooming can never change someone's walking position.
    const diameter = (plan.district ? Math.min(.133,plan.d*1.16) : Math.min(0.185, plan.d * 0.56))
    // Index the town once per lattice point. A close-up and a camera probe
    // then solve only the neighbours of each resident that is actually needed.
    let field: ReturnType<typeof neighbourField> | undefined
    const districts = new Map<
      number,
      { people: Map<number, number>; field: ReturnType<typeof neighbourField> }
    >()
    const xy = new Float32Array(2 * traffic.alive.length),
      calculated = new Uint8Array(traffic.alive.length)
    function delta(i: number, full: boolean, index?: ReturnType<typeof footpathIndex>) {
      if (!weight || calculated[i]) return xy
      calculated[i] = 1
      let values: Float32Array,
        slot = i
      if (full || field || !index) {
        field ??= neighbourField(
          traffic.alive.map((_, j) => walker(j)),
          diameter,
        )
        values = field.evaluate(i)
      } else {
        const p = walker(i),
          key = index.bin(p.x, p.y)
        let district = districts.get(key)
        if (!district) {
          const group = index.bins.get(key) ?? []
          district = {
            people: new Map(group.map((member, j) => [member, j])),
            field: neighbourField(group.map(walker), diameter),
          }
          districts.set(key, district)
        }
        const local = district.people.get(i)
        if (local === undefined) {
          // A late itinerary change can invalidate the coarse envelope.
          field ??= neighbourField(
            traffic.alive.map((_, j) => walker(j)),
            diameter,
          )
          values = field.evaluate(i)
        } else {
          slot = local
          values = district.field.evaluate(local)
        }
      }
      xy[2 * i] = values[2 * slot]
      xy[2 * i + 1] = values[2 * slot + 1]
      return xy
    }
    const entry = { step, weight, delta }
    traffic.samples.push(entry)
    if (traffic.samples.length > 8) traffic.samples.shift()
    return entry
  }

  function bounds(w: World, t: Town, plan: Plan, traffic: Traffic, beat: number) {
    if (traffic.bounds?.beat !== beat) {
      const reach = (plan.district ? Math.min(.133,plan.d*1.16) : Math.min(0.185, plan.d * 0.56)) * 2.8
      traffic.bounds = { beat, index: footpathIndex(w, t, plan, traffic.alive, beat, reach) }
    }
    return traffic.bounds.index
  }
  function visible(
    w: World,
    t: Town,
    plan: Plan,
    remote: Set<number>,
    u: number,
    left: number,
    top: number,
    right: number,
    bottom: number,
  ) {
    const traffic = prepare(w, t, plan, remote)
    return bounds(w, t, plan, traffic, Math.floor(u)).residents(left, top, right, bottom)
  }
  function prepare(w: World, t: Town, plan: Plan, remote: Set<number>) {
    const phase = w.flow!.phase
    let traffic = states.get(plan)
    if (
      !traffic ||
      traffic.snapshot !== w ||
      traffic.tick !== w.tick ||
      traffic.phase !== phase ||
      traffic.actions !== w.actions.length
    ) {
      const source = t.people.alive
      const reuse = traffic?.source === source && traffic.away === remote
      const alive = reuse ? traffic!.alive : remote.size ? source.filter(p => !remote.has(p.id)) : source
      traffic = {
        snapshot: w,
        tick: w.tick,
        phase,
        actions: w.actions.length,
        alive,
        source, away: remote,
        byId: reuse ? traffic!.byId : new Map(alive.map((p, i) => [p.id, i])),
        samples: [],
      }
      states.set(plan, traffic)
    }
    return traffic
  }

  function correct(
    w: World,
    t: Town,
    plan: Plan,
    person: Person,
    u: number,
    pose: CitizenPose,
    remote: Set<number>,
    full = false,
  ) {
    if (!w.flow?.personal || pose.clearance === 0 || u >= 22 || u <= 0) return pose
    const traffic = prepare(w, t, plan, remote),
      i = traffic.byId.get(person.id)
    if (i === undefined) return pose
    const intervals = traffic.alive.length > 500 ? 4 : 8
    const exact = u * intervals,
      step = Math.floor(exact),
      f = exact - step
    const before = sample(w, t, plan, traffic, step, intervals)
    const after = f ? sample(w, t, plan, traffic, step + 1, intervals) : before
    const index = !full && traffic.alive.length > 500 ? bounds(w, t, plan, traffic, Math.floor(u)) : undefined
    const left = before.delta(i, full, index)
    const right = f ? after.delta(i, full, index) : left
    const wa = before.weight * (1 - f),
      wb = after.weight * f
    const clearance = pose.clearance ?? 1
    const offsetX = (left[2 * i] * wa + right[2 * i] * wb) * clearance
    const offsetY = (left[2 * i + 1] * wa + right[2 * i + 1] * wb) * clearance
    // Keep the feet on the same side of an unbridged shoreline. Only offsets
    // that cross a tile edge need a terrain lookup.
    let amount = 1
    const x = pose.x,
      y = pose.y,
      cellX = Math.round(x),
      cellY = Math.round(y)
    if (Math.round(x + offsetX) !== cellX || Math.round(y + offsetY) !== cellY) {
      const wet = (a: number, b: number) => {
        const tile = plan.terrain(a, b)
        return tile < 2 || tile === 8
      }
      if (wet(x, y) !== wet(x + offsetX, y + offsetY) && !plan.paved(x + offsetX, y + offsetY)) {
        if (offsetX)
          amount = Math.min(amount, Math.max(0, (cellX + Math.sign(offsetX) * 0.49999 - x) / offsetX))
        if (offsetY)
          amount = Math.min(amount, Math.max(0, (cellY + Math.sign(offsetY) * 0.49999 - y) / offsetY))
      }
    }
    pose.x += offsetX * amount
    pose.y += offsetY * amount
    if (pose.moving && amount * amount * (offsetX * offsetX + offsetY * offsetY) > 0.0025)
      pose.yielding = true
    return pose
  }
  return { correct, visible }
}
