import type { City } from './industry'
import { streetBook } from './streetPlan'
import { freightRoute } from './streetNetwork'
import type { World } from './types'
import { placePlant } from './outskirts'
import { disabledSite } from './warSites'

export function adoptStreets(w: World) {
  for (const t of w.towns) {
    const c = w.industry.cities[t.id]
    if (c && !c.urban) c.urban = streetBook(w, t, c, true)
    for (const line of t.eco.lines ?? []) if (!line.worklot) placePlant(w, t, line)
  }
}

export { freightRoute } from './streetNetwork'

export function interrupted(c?: City) {
  return !!c && c.block >= 0 && (!c.urban || !freightRoute(c).length)
}

// Reserve cart turns after assigning real pedestrian exits and carrying
// jobs. The roster and capacity are frozen for the season. Blocking a tile
// or reopening it still affects the next move immediately.
export function scheduleCarts(w: World) {
  for (const t of w.towns) {
    const c = w.industry.cities[t.id], u = c?.urban
    if (!u) continue
    const people = t.streetExits?.reduce((s, list) => s + list.length, 0) ?? 0
    let loads = c.shift?.supply ? c.shift.people.length : 0
    for (const job of w.landUse ?? []) {
      if (job.town !== t.id) continue
      for (const p of job.crew ?? []) if (p.status === '待采' || p.status === '在途') loads++
    }
    for (const l of t.eco.lines ?? []) {
      if (l.person !== undefined && (l.from === '公仓' || l.to === '公仓' || l.stage === '候卸' || l.stage === '卸货')) loads++
    }
    const lanes = Math.max(0, c.road.length - u.trunk.length - Number(c.block >= 0 && !u.trunk.includes(c.block)))
    const capacity = 34 + lanes * 4 + c.sites.filter(s => s.type === '货栈').length * 14
    const demand = people + loads * 2
    const waits = demand > capacity * 2 ? 2 : demand > capacity ? 1 : 0
    const o = c.orders.at(-1)
    const cart = o?.escrow ? { cart: o.id, route: [o.cell] } : { route: [] }
    u.flow = { tick: w.tick, people, loads, capacity, waits, ...cart, moved: 0 }
  }
}

export function cartStop(c: City) {
  if (disabledSite(c, '仓库') || disabledSite(c, '道路')) return '通路待修'
  const o = c.orders.at(-1)
  if (!o?.escrow) return
  if (!freightRoute(c, o.cell).length) return '道路中断'
}

export function driveCarts(w: World, phase: number) {
  for (const t of w.towns) {
    const c = w.industry.cities[t.id], u = c?.urban, f = u?.flow, o = c?.orders.at(-1)
    if (!f || !u || !o?.escrow || o.id !== f.cart) continue
    f.beat = phase
    const reason = cartStop(c)
    if (reason) {
      f.stop = reason
      o.status = '滞留'
      continue
    }
    const path = freightRoute(c, o.cell)
    if (path.length === 1) {
      if (t.eco.receivingPaused) {
        o.status = '滞留'
        f.stop = '仓门暂停收货'
      } else {
        delete f.stop
        o.status = '在途'
      }
      continue
    }
    if (phase <= 6 * f.waits) {
      f.stop = '路口让行'
      u.delayed++
      o.status = '滞留'
      continue
    }
    delete f.stop
    o.status = '在途'
    o.cell = path[1]
    f.moved++
    f.route.push(o.cell)
  }
}
