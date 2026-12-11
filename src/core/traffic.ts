import { disabledSite } from './warSites'
import type { Carrier, LandUse } from './landUse'
import type { World } from './types'
import { lineAtGate } from './productionLines'

// All times are relative to the order's opening season, including later seasons.
// A road pass is [arrival at the narrow section, actual entry, actual exit].
export type Pass = [number, number, number]
export type HaulTraffic = {
  out: Pass
  back: Pass
  gate: number
  walkHome: number
  joined?: number
  rank?: number
  prev?: number
  moved?: number
  start?: number
  done?: number
  lost?: boolean
  empty?: boolean
}

export function orderTime(w: World, task: LandUse, phase: number) {
  return (w.tick - task.tick) * 24 + phase
}

export function carrierBusy(m: Carrier, time: number) {
  return (
    !!m.traffic &&
    (m.status === '取消'
      ? !!m.traffic.empty && time < m.schedule!.home
      : m.status !== '已交' || time < m.schedule!.home)
  )
}

export function busyCarriers(w: World, town: number, phase: number) {
  const ids = new Set<number>()
  if (!w.flow?.traffic) return ids
  for (const task of w.landUse ?? []) {
    if (task.town !== town) continue
    const time = orderTime(w, task, phase)
    for (const m of task.crew ?? []) if (carrierBusy(m, time)) ids.add(m.person)
  }
  return ids
}

export function carryOverTraffic(w: World) {
  return (w.landUse ?? []).filter((t) => t.crew?.some((m) => carrierBusy(m, orderTime(w, t, 0))))
}

// Single-file access to the actual surveyed resource tile. Boats use the landing
// instead. Both traffic directions reserve the very same undirected edge.
export function narrowEdge(t: LandUse) {
  const r = t.route
  if (r.length < 2) return 0
  if (t.dock !== undefined) return Math.max(0, Math.min(r.length - 2, r.indexOf(t.dock) - 1))
  return r.length - 2
}

type Interval = [number, number]
type Runner = {
  member: Carrier
  task: LandUse
  edge: string
  back: boolean
  at: number
  pickup: number
  gate: number
}
const roadKey = (t: LandUse) => {
  const i = narrowEdge(t),
    a = t.route[i],
    b = t.route[i + 1] ?? a
  return Math.min(a, b) + '/' + Math.max(a, b)
}
function reserve(intervals: Interval[], at: number, length: number): Pass {
  let enter = at,
    i = 0
  for (; i < intervals.length; i++) {
    const [start, end] = intervals[i]
    if (enter + length <= start) break
    enter = Math.max(enter, end)
  }
  intervals.splice(i, 0, [enter, enter + length])
  return [at, enter, enter + length]
}

export function planHaulTraffic(w: World, trips: LandUse[]) {
  const roads = new Map<string, Interval[]>()
  const queue: Runner[] = []
  // Include still-occupied passages from an earlier season or another town.
  for (const t of w.landUse ?? []) {
    for (const m of t.crew ?? []) {
      if (!m.traffic || m.status === '取消') continue
      const shift = (t.tick - w.tick) * 24,
        key = roadKey(t)
      for (const p of [m.traffic.out, m.traffic.back]) {
        if (p[2] + shift <= 0) continue
        const intervals = roads.get(key) ?? []
        intervals.push([p[1] + shift, p[2] + shift])
        roads.set(key, intervals)
      }
    }
  }
  for (const intervals of roads.values()) intervals.sort((a, b) => a[0] - b[0])
  for (const task of trips)
    for (const member of task.crew!) {
      const s = member.schedule!
      queue.push({
        member,
        task,
        edge: roadKey(task),
        back: false,
        at: s.depart + (s.site - s.depart) * 0.58,
        pickup: s.pickup,
        gate: s.arrive,
      })
    }
  // Each carrier requests their return crossing only after the outward pass
  // and harvesting are scheduled. Stable person IDs break simultaneous ties.
  while (queue.length) {
    queue.sort((a, b) => b.at - a.at || b.member.person - a.member.person)
    const r = queue.pop()!,
      s = r.member.schedule!
    const intervals = roads.get(r.edge) ?? []
    roads.set(r.edge, intervals)
    const duration = r.task.route.length < 2 ? 0 : Math.min(0.625, ((r.back ? r.gate : s.site) - r.at) * 0.8)
    const pass = reserve(intervals, r.at, duration)
    if (r.back) {
      const f = r.member.traffic!
      f.back = pass
      f.gate = r.gate + (pass[1] - pass[0])
      s.arrive = Math.ceil(f.gate) + 1
      s.home = s.arrive + f.walkHome
    } else {
      const wait = pass[1] - pass[0],
        walkHome = s.home - s.arrive
      s.site += wait
      s.pickup = Math.ceil(s.pickup + wait)
      r.gate += s.pickup - r.pickup
      r.member.traffic = { out: pass, back: [0, 0, 0], gate: r.gate, walkHome }
      r.at = s.pickup + (r.gate - s.pickup) * 0.22
      r.back = true
      queue.push(r)
    }
  }
}

export function trafficDue(m: Carrier, time: number) {
  const f = m.traffic
  return (
    !!f &&
    ((m.status === '待采' && m.schedule!.pickup === time) ||
      (m.status === '在途' && time >= Math.ceil(f.gate)))
  )
}

type Hauler = { task: LandUse; m: Carrier; f: HaulTraffic; time: number; arrival: number }

// Visible gate attendance admits actual in-transit loads. One resident can use
// the receiving doorway at once. A vacancy can serve the next arrival this beat.
export function unloadGates(
  w: World,
  phase: number,
  deliver: (task: LandUse, m: Carrier) => void,
  changed: Set<LandUse>,
) {
  const gates = new Map<number, Hauler[]>()
  for (const task of w.landUse ?? []) {
    const time = orderTime(w, task, phase)
    for (const m of task.crew ?? []) {
      const f = m.traffic
      if (!f || m.status !== '在途' || time < Math.ceil(f.gate)) continue
      const list = gates.get(task.town) ?? []
      list.push({ task, m, f, time, arrival: (task.tick - 1) * 24 + f.gate })
      gates.set(task.town, list)
    }
  }
  for (const [town, list] of gates) {
    const living = new Set(w.towns[town].people.alive.map((p) => p.id))
    const closed = !!w.towns[town].eco.receivingPaused || disabledSite(w.industry.cities[town], '仓库')
    // Receipt order never depends on order of jobs in landUse.
    list.sort((a, b) => a.arrival - b.arrival || a.m.person - b.m.person)
    const standing: Hauler[] = []
    for (const r of list) {
      const { f, time, m, task } = r
      if (!living.has(m.person)) {
        m.status = '取消'
        f.lost = true
        changed.add(task)
        continue
      }
      if (f.empty) {
        m.status = '取消'
        f.done = time
        changed.add(task)
        continue
      }
      if (closed && f.start !== undefined) {
        delete f.start
        changed.add(task)
      }
      if (f.start !== undefined && time >= f.start + 1) {
        deliver(task, m)
        f.done = time
        changed.add(task)
        continue
      }
      if (f.joined === undefined) {
        f.joined = time
        changed.add(task)
      }
      standing.push(r)
    }
    const now = (w.tick - 1) * 24 + phase
    const lines = w.flow?.transitions ? w.towns[town].eco.lines?.filter(l => lineAtGate(l, now)) : undefined
    for (let j = 0; j < standing.length; j++) {
      const { f, time, m, task, arrival } = standing[j]
      // Plant products and raw loads share one receiving doorway. Keep their
      // fractional arrival order even when one of the two types arrives alone.
      const before = lines?.filter(l => l.stage === '卸货' || l.gate! < arrival ||
        l.gate === arrival && l.person! < m.person).length ?? 0
      const i = j + before
      if (f.rank !== i) {
        f.prev = f.rank
        f.rank = i
        f.moved = time
        changed.add(task)
      }
      if (!closed && i === 0 && f.start === undefined) {
        f.start = time
        changed.add(task)
      }
      // Forecast only for the open manifest. Stock is touched solely above,
      // when the person completes unloading and remains at this warehouse.
      m.schedule!.arrive = time + i + 1 + Number(closed)
      m.schedule!.home = m.schedule!.arrive + f.walkHome
    }
  }
}
