import { busyCarriers } from './traffic'
import { advanceSiteCrew, keepSiteCrew, siteTime, startSiteCrew, type BuildingRun } from './housingRuns'
import type { Person } from './people'
import { assignedResidents } from './assignments'
import { addStock } from './freight'
import { stride, type World, type Town, type Emit } from './types'

export const houseCost = { wood: 3, stone: 1, work: 5 } as const
export type HomePlot = { plot: number; wood: number; stone: number; work: number; finished?: number }
export type HomeWorker = {
  person: number
  ready: number
  depart?: number
  arrive?: number
  wood: number
  stone: number
  unloaded?: boolean
  started?: number
  runs?: BuildingRun[]
  stopped?: boolean
}
export type Housing = { lots: HomePlot[]; shift?: { tick: number; plot: number; workers: HomeWorker[] } }

export function homeNumber(p: Pick<Person, 'clan'>) {
  return (Math.floor(p.clan / stride) + (p.clan % stride)) % 8
}

// A courtyard is a shared dwelling for residents at the same lineage address.
// The four established capitals and dwellings built before the upgrade retain their homes.
export function registerPlots(t: Town) {
  const h = t.housing
  if (!h) return
  const known = new Set(h.lots.map((l) => l.plot))
  for (const p of t.people.alive) {
    const plot = homeNumber(p)
    if (known.has(plot)) continue
    h.lots.push({ plot, wood: 0, stone: 0, work: 0 })
    known.add(plot)
  }
}

export function planHousing(w: World) {
  for (const t of w.towns) {
    const h = t.housing
    if (!h) continue
    registerPlots(t)
    if (w.flow?.traffic && keepSiteCrew(t, siteTime(w.tick, 0))) {
      h.shift!.tick = w.tick
      continue
    }
    delete h.shift
    const occupied = new Set(t.people.alive.map(homeNumber))
    const lot = h.lots.find((l) => l.finished === undefined && occupied.has(l.plot))
    if (!lot) continue
    const absent = assignedResidents(w, t.id)
    if (w.flow?.traffic) {
      for (const id of busyCarriers(w, t.id, 0)) absent.add(id)
      for (const order of w.industry.cities[t.id]?.orders ?? [])
        if (order.status === '在途' || order.status === '滞留') absent.add(order.worker.id)
    }
    const candidates = t.people.alive.filter((p) => p.age >= 64 && !absent.has(p.id))
    // Leave gatherers available to bring timber into a village with an empty depot.
    const priority = (p: Person) => (p.job === '采集' ? 8 : 0) + (p.job === '生产' ? 4 : 0) + Number(homeNumber(p) !== lot.plot)
    candidates.sort((a, b) => priority(a) - priority(b) || a.id - b.id)
    const count = candidates.length > 2 ? 2 : 1
    const workers = candidates.slice(0, count).map((p, i) => ({
      person: p.id, ready: 4 + i + ((Math.floor(p.id / stride) + w.tick) % 3), wood: 0, stone: 0,
    }))
    h.shift = { tick: w.tick, plot: lot.plot, workers }
    if (w.flow?.traffic) startSiteCrew(h.shift, siteTime(w.tick, 0))
  }
}

export function housingDue(w: World, phase: number) {
  return (w.flow?.traffic ? phase > 0 : phase >= 4 && phase <= 19) && w.towns.some((t) => t.housing?.shift?.tick === w.tick && (w.flow?.traffic || !!t.housing.shift.workers.length))
}

export function housingBeat(w: World, phase: number, emit: Emit) {
  if (!w.flow?.traffic && (phase < 4 || phase > 19)) return
  for (const t of w.towns) {
    const h = t.housing, s = h?.shift
    if (!s || s.tick !== w.tick) continue
    const lot = h!.lots.find((l) => l.plot === s.plot)!
    if (w.flow?.traffic) {
      advanceSiteCrew(w, t, s, lot, phase, emit)
      continue
    }
    if (lot.finished !== undefined) continue
    for (const a of s.workers) {
      if (a.stopped || phase < a.ready) continue
      const person = t.people.alive.find((p) => p.id === a.person)
      if (!person) {
        if (!a.unloaded) {
          addStock(w, t, '木材', a.wood)
          addStock(w, t, '石料', a.stone)
        }
        a.stopped = true
        continue
      }
      if (a.depart === undefined) {
        if (phase > 13) continue
        let wood = houseCost.wood - lot.wood, stone = houseCost.stone - lot.stone
        for (const b of s.workers) {
          if (b.stopped || b.unloaded) continue
          wood -= b.wood
          stone -= b.stone
        }
        const stock = t.eco.stock
        a.wood = Math.min(wood, stock.木材, 2)
        a.stone = Math.min(stone, stock.石料, 2 - a.wood)
        if ((wood || stone) && !a.wood && !a.stone) continue
        stock.木材 -= a.wood
        stock.石料 -= a.stone
        a.depart = phase
        a.arrive = phase + 3 + (Math.floor(a.person / stride) % 2)
      }
      if (phase === a.arrive && !a.unloaded) {
        lot.wood += a.wood
        lot.stone += a.stone
        a.unloaded = true
      }
      if (!a.unloaded || phase <= a.arrive! || lot.wood < houseCost.wood || lot.stone < houseCost.stone) continue
      a.started ??= phase
      if ((phase - a.started) % 2) continue
      lot.work++
      if (lot.work === houseCost.work) {
        lot.finished = (w.tick - 1) * 24 + phase
        const sponsors = s.workers.filter((worker) => worker.started !== undefined)
          .map((worker) => t.people.alive.find((p) => p.id === worker.person)?.name).filter(Boolean)
        emit(t, '建屋', t.name + '的第' + (lot.plot + 1) + '院可以入住', sponsors.join('、') + '在第' + phase + '刻完成最后一道工序。工地实收木材 ' + lot.wood + '、石料 ' + lot.stone + '，累计 ' + lot.work + ' 工。', true, [t.polity.founder])
        break
      }
    }
  }
}
