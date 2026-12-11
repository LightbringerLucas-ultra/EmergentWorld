import { assignedResidents } from './assignments'
import { busyCarriers } from './traffic'
import { intention } from './intention'
import { crossingTime, exitTurns, lastDeparture } from './streetExits'
import { addStock } from './freight'
import { houseCost, type HomePlot, type HomeWorker, type Housing } from './housing'
import { stride, type Emit, type Town, type World } from './types'

export type BuildingStop = '家' | '公仓' | '工地'
export type BuildingRun = {
  from: BuildingStop
  to: BuildingStop
  start: number
  end: number
  wood: number
  stone: number
  received?: boolean
  originOffset?: { x: number; y: number }
  // A fetch order only earmarks carrying capacity. Stock stays in the public
  // store until a worker actually gets there and picks it up.
  request?: { wood: number; stone: number }
}
type Shift = NonNullable<Housing['shift']>

export const siteTime = (tick: number, phase: number) => (tick - 1) * 24 + phase

export function keepSiteCrew(t: Town, at: number) {
  const h = t.housing,
    shift = h?.shift
  if (!h || !shift || !shift.workers.some((a) => a.runs && !a.stopped)) return false
  const lot = h.lots.find((l) => l.plot === shift.plot)!
  if (
    lot.finished !== undefined &&
    shift.workers.every((a) => {
      const move = a.runs?.at(-1)
      return a.stopped || (move?.to === '家' && move.end <= at)
    })
  )
    return false
  // The last completed movement establishes a worker's current position.
  // Keep it and ongoing/recent movements while dropping past seasons.
  for (const a of shift.workers) {
    const runs = a.runs!
    while (runs.length > 1 && runs[1].end <= at) runs.shift()
  }
  return true
}

function travel(a: HomeWorker, to: BuildingStop, now: number, duration: number, wood = 0, stone = 0) {
  const runs = a.runs!
  const move: BuildingRun = {
    from: runs.at(-1)?.to ?? '家',
    to,
    start: now,
    end: now + duration,
    wood,
    stone,
  }
  runs.push(move)
  return move
}

export function startSiteCrew(shift: Shift, at: number) {
  for (const a of shift.workers) {
    a.runs = []
    travel(a, '公仓', at, a.ready)
  }
}

function removeAbsent(w: World, t: Town, a: HomeWorker) {
  const m = a.runs!.at(-1)
  if (m?.to === '工地' && !m.received) {
    if (m.wood) addStock(w, t, '木材', m.wood)
    if (m.stone) addStock(w, t, '石料', m.stone)
  }
  a.stopped = true
}

// The same doorstep motion is used by the map before hiring and by the
// first pickup leg afterwards, so a resident in the courtyard stays put at handoff.
export function courtyardOffset(person: number, phase: number) {
  const yard = (phase - 16) / 6
  const spread = (Math.imul(person, 1597334677) >>> 0) / 4294967296
  return { x: (spread - 0.5) * 0.22 * Math.sin(Math.PI * yard), y: Math.sin(2 * Math.PI * yard) * 0.055 }
}

function callFromHome(w: World, t: Town, shift: Shift, phase: number, wood: number, stone: number) {
  if (!wood && !stone) return
  const occupied = assignedResidents(w, t.id)
  for (const id of busyCarriers(w, t.id, phase)) occupied.add(id)
  for (const a of shift.workers) occupied.add(a.person)
  for (const id of w.industry.cities[t.id]?.shift?.people ?? []) occupied.add(id)
  for (const order of w.industry.cities[t.id]?.orders ?? [])
    if (order.status === '在途' || order.status === '滞留') occupied.add(order.worker.id)
  const returns = new Set<number>()
  for (const task of w.landUse ?? [])
    if (task.town === t.id) {
      for (const a of task.crew ?? []) returns.add(a.person)
    }
  const turns = t.streetExits ? exitTurns(t, w.tick) : undefined
  // Roster order is deterministic. Recruit only someone already at their own
  // home or courtyard. A commuter in the street or on an assigned job cannot be summoned.
  for (const p of t.people.alive) {
    if (p.age < 64 || p.health <= 0 || occupied.has(p.id)) continue
    const turn = turns?.get(p.id)
    const settled =
      returns.has(p.id) ||
      (turn
        ? turn.enter > lastDeparture
          ? phase >= lastDeparture + 0.7
          : !!turn.inbound && phase >= turn.inbound.enter + crossingTime + 0.55
        : intention(p, t).site === 6 ||
          phase >= 14.5 + 1.25 * ((Math.imul(p.id, 1597334677) >>> 0) / 4294967296))
    if (!settled) continue
    const a: HomeWorker = { person: p.id, ready: phase + 3, wood: 0, stone: 0, runs: [] }
    shift.workers.push(a)
    const pickWood = Math.min(2, wood)
    const pickStone = Math.min(2 - pickWood, stone)
    const move = travel(a, '公仓', siteTime(w.tick, phase), 3)
    move.request = { wood: pickWood, stone: pickStone }
    if (!returns.has(p.id) && !t.streetExits && phase >= 16 && phase < 22)
      move.originOffset = courtyardOffset(p.id, phase)
    wood -= pickWood
    stone -= pickStone
    if (!wood && !stone) return
  }
}

export function advanceSiteCrew(w: World, t: Town, shift: Shift, lot: HomePlot, phase: number, emit: Emit) {
  const now = siteTime(w.tick, phase)
  const absent = assignedResidents(w, t.id)
  const stock = t.eco.stock
  const atStore: HomeWorker[] = [],
    atSite: HomeWorker[] = []
  let approaching = 0
  let inWood = 0,
    inStone = 0,
    requestedWood = 0,
    requestedStone = 0
  for (const a of shift.workers) {
    if (a.stopped) continue
    if (absent.has(a.person) || !t.people.alive.some((p) => p.id === a.person)) {
      removeAbsent(w, t, a)
      continue
    }
    const move = a.runs!.at(-1)!
    if (move.end > now) {
      if (move.to === '工地') {
        inWood += move.wood
        inStone += move.stone
      } else if (move.to === '公仓' && !move.request) {
        approaching += 2
      } else if (move.request) {
        requestedWood += move.request.wood
        requestedStone += move.request.stone
      }
      continue
    }
    if (move.to === '工地' && !move.received) {
      lot.wood += move.wood
      lot.stone += move.stone
      move.received = true
    }
    if (move.to === '工地') atSite.push(a)
    if (move.to === '公仓') atStore.push(a)
  }
  if (lot.finished === undefined) {
    let wood = Math.max(0, houseCost.wood - lot.wood - inWood)
    let stone = Math.max(0, houseCost.stone - lot.stone - inStone)
    const carryTime = (a: HomeWorker) => 3 + (Math.floor(a.person / stride) % 2)
    // People already at the store can load immediately. Keeping stock and
    // cargo on separate accounts prevents duplicate pickups and deliveries.
    for (const a of atStore) {
      const timber = Math.min(wood, stock.木材, 2)
      const rock = Math.min(stone, stock.石料, 2 - timber)
      if (!timber && !rock && (wood || stone)) continue
      stock.木材 -= timber
      stock.石料 -= rock
      wood -= timber
      stone -= rock
      travel(a, '工地', now, carryTime(a), timber, rock)
    }
    // A free builder can leave the site for another load the same moment
    // the public store receives timber. A second builder only goes if
    // material and unmet site demand remain after pending fetch orders.
    const available = {
      wood: Math.max(0, Math.min(wood, stock.木材) - requestedWood),
      stone: Math.max(0, Math.min(stone, stock.石料) - requestedStone),
    }
    // The originally rostered builders who are already walking to the
    // warehouse have first claim on up to two units each.
    const setWood = Math.min(approaching, available.wood)
    available.wood -= setWood
    available.stone -= Math.min(approaching - setWood, available.stone)
    for (const a of atSite) {
      const timber = Math.min(2, available.wood)
      const rock = Math.min(2 - timber, available.stone)
      if (!timber && !rock) break
      available.wood -= timber
      available.stone -= rock
      travel(a, '公仓', now, 2).request = { wood: timber, stone: rock }
    }
    if (available.wood || available.stone) callFromHome(w, t, shift, phase, available.wood, available.stone)
    if (lot.wood >= houseCost.wood && lot.stone >= houseCost.stone) {
      for (const a of atSite) {
        if (a.runs!.at(-1)!.end >= now) continue
        a.started ??= now
        if ((now - a.started) % 2) continue
        if (++lot.work < houseCost.work) continue
        lot.finished = now
        const names = shift.workers
          .filter((b) => b.started !== undefined)
          .map((b) => t.people.alive.find((p) => p.id === b.person)?.name)
          .filter(Boolean)
        emit(
          t,
          '建屋',
          t.name + '的第' + (lot.plot + 1) + '院可以入住',
          names.join('、') +
            '在第' +
            phase +
            '刻完成屋顶，工地实收' +
            lot.wood +
            '木' +
            lot.stone +
            '石，累计' +
            lot.work +
            '工。',
          true,
          [t.polity.founder],
        )
        break
      }
    }
  }
  if (lot.finished !== undefined) {
    for (const a of [...atStore, ...atSite]) {
      if (a.runs!.at(-1)!.end <= now) travel(a, '家', now, 3)
    }
  }
}

export function siteCarrier(worker: HomeWorker) {
  const m = worker.runs?.at(-1)
  return !worker.stopped && m?.to === '工地' && !m.received ? m : undefined
}
