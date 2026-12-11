import type { World } from '../core/types'
import type { Person } from '../core/people'
import type { LandUse } from '../core/landUse'
import { location, atStep, type XY } from './travel'
import { units } from './processData'
import { colors } from './draw'
import { freightActs, type FreightAct } from './freightActs'
import { nextCursor } from '../core/freightProgress'
export type Activity = {
  log: LandUse
  representative?: Person
  hue: string
  origin: string
  points: XY[]
  site: XY
  dockIndex: number
  workIndex: number
  water: boolean[]
  river: boolean[]
  fishLeft: boolean
  beat?: number
  shipment?: FreightAct['shipment']
}
export type Kind = LandUse['kind']
export const clamp = (a: number) => Math.min(1, Math.max(0, a))

export function active(w: World): Activity[] {
  const records = [...(w.landUse ?? []), ...freightActs(w)].filter(
    (e) => (e.tick === w.tick || (w.flow?.traffic && e.crew?.some(m => m.traffic))) && (e.amount > 0 || (w.flow && e.phase)) && w.towns[e.town],
  )
  if (!records.length) return []
  const away = new Set(units(w).flatMap((v) => v.members.map((person) => person.id)))
  const needed = new Set(records.filter((e) => e.person != null && e.trip == null).map((e) => e.person))
  const representatives = new Map<number, { person: Person; town: number }>()
  for (const t of w.towns) {
    if (!records.some((e) => e.town === t.id && e.person != null)) continue
    for (const p of t.people.alive)
      if (needed.has(p.id) && !away.has(p.id)) representatives.set(p.id, { person: p, town: t.id })
  }
  return records.map((log) => {
    const town = w.towns[log.town]
    const r = log.trip == null && log.person != null ? representatives.get(log.person) : undefined
    const representative = r?.town === town.id ? r.person : undefined
    if (representative) representatives.delete(representative.id)
    const route = log.route.length ? log.route : [log.tile]
    const shipment = 'shipment' in log ? (log as FreightAct).shipment : undefined
    return {
      log,
      shipment,
      beat: w.flow?.phase,
      representative,
      hue: colors[town.polity.nation] ?? colors[town.id],
      origin: town.name,
      points: route.map((k) => location(k, w.map.width)),
      site: location(log.tile, w.map.width),
      workIndex: Math.max(0, route.lastIndexOf(log.tile)),
      dockIndex: log.dock == null ? -1 : route.indexOf(log.dock),
      water: route.map((k, i) =>
        shipment ? i >= shipment.boarding && i < shipment.landing : w.map.tiles[k] < 2,
      ),
      river: route.map((k) => w.map.tiles[k] === 8),
      fishLeft:
        log.kind === '捕鱼' &&
        log.tile % w.map.width > 0 &&
        w.map.tiles[log.tile - 1] < 2 &&
        w.map.tiles[log.tile + 1] >= 2,
    }
  })
}

export function motion(a: Activity, progress: number) {
  if (a.beat != null) return realtime(a, progress)
  const p = clamp(progress),
    last = a.points.length - 1,
    trade = a.log.kind === '海贸',
    travellers = a.log.trip != null
  const work = clamp((p - 0.28) / 0.4)
  const step = travellers
    ? a.workIndex
    : trade
      ? last * clamp(p / 0.96)
      : p >= 0.96
        ? 0
        : last * (clamp(p / 0.28) - clamp((p - 0.68) / 0.28))
  const q = atStep(a.points, step)
  const returning = !trade && p > 0.68
  const moving = !travellers && p > 0 && p < 0.96 && (trade || p < 0.28 || returning)
  const harvesting = !trade && p >= 0.28 && p <= 0.68
  const loaded = trade || p > 0.68
  const delivered = p >= 0.96
  const sailing = a.water[Math.round(step)] && (a.log.kind === '捕鱼' || trade)
  const right = step < last ? Math.floor(step) + 1 : last,
    left = Math.max(0, right - 1)
  const dx = (a.points[right].x - a.points[left].x) * (returning ? -1 : 1)
  const dy = (a.points[right].y - a.points[left].y) * (returning ? -1 : 1)
  const phase = delivered
    ? '交付'
    : travellers
      ? '途中' + a.log.kind
      : trade
        ? sailing
          ? '运货'
          : '转运'
        : harvesting
          ? a.log.kind
          : returning
            ? sailing
              ? '归航'
              : '送回'
            : sailing
              ? '出航'
              : '前往'
  return { p, work, step, q, sailing, moving, harvesting, delivered, loaded, dx, dy, phase }
}

// Sub-tick interpolation is only for motion on the next recorded edge.
// Collection, embarkation, sale and delivery respect the committed state.
function realtime(a: Activity, progress: number) {
  const now = a.beat!,
    h = now + Math.min(0.99999, clamp(progress - now))
  const last = a.points.length - 1,
    shipment = a.shipment,
    trip = a.log.trip != null
  // At a shared site the work animation follows a resident who is actually
  // working there. Once everyone leaves, use the most recent real pickup.
  const people = a.log.crew?.[0]?.schedule ? a.log.crew : undefined
  const atSite = people?.find((m) => m.schedule && m.status === '待采' && h >= m.schedule.site)
  const recent = people?.reduce<typeof atSite>((last, m) => {
    if (!m.schedule || m.status === '待采' || m.status === '取消') return last
    return !last || m.schedule.pickup > last.schedule!.pickup ? m : last
  }, undefined)
  const timing = (atSite ?? recent ?? people?.[0])?.schedule
  const siteAt = timing?.site ?? 4,
    pickup = timing?.pickup ?? 8,
    arrive = timing?.arrive ?? 12
  const taken = people ? !!recent && !atSite : a.log.phase === '运回'
  const delivered = shipment ? shipment.status !== '在途' : trip || a.log.phase === '入库'
  const loaded = shipment ? shipment.status !== '退还' : a.log.amount > 0 && (taken || delivered)
  const harvesting = !shipment && !taken && !delivered && h >= siteAt && !trip
  const unloading = taken && loaded && h < pickup + 0.65
  const turn = clamp((h - pickup - 0.65) / (arrive - pickup - 0.65))
  const work = !a.log.amount
    ? 0
    : delivered
      ? 1
      : unloading
        ? 0.67 + 0.33 * clamp((h - pickup) / 0.65)
        : taken
          ? 1
          : 0.67 * clamp((h - siteAt) / (pickup - siteAt))
  const step = shipment
    ? shipment.cursor + (nextCursor(shipment) - shipment.cursor) * (delivered || now >= 24 ? 0 : h - now)
    : trip
      ? a.workIndex
      : delivered
        ? 0
        : taken
          ? last * (1 - turn)
          : last * clamp(h / siteAt)
  const q = atStep(a.points, step)
  const right = step < last ? Math.floor(step) + 1 : last,
    left = Math.max(0, right - 1)
  const dx = (a.points[right].x - a.points[left].x) * (taken ? -1 : 1)
  const dy = (a.points[right].y - a.points[left].y) * (taken ? -1 : 1)
  const sailing = a.water[Math.round(step)] && (!!shipment || a.log.kind === '捕鱼')
  const phase = shipment
    ? delivered
      ? shipment.status
      : sailing
        ? '海运'
        : '陆运'
    : trip
      ? '补给'
      : !a.log.amount
        ? '空返'
        : delivered
          ? '入库'
          : unloading
            ? '装运'
            : taken
              ? sailing
                ? '归航'
                : '送回'
              : harvesting
                ? a.log.kind
                : sailing
                  ? '出航'
                  : '前往'
  // Maintain the existing gesture clock for worker sprites and track style.
  const p = shipment
    ? step / Math.max(last, 1)
    : delivered
      ? 1
      : taken
        ? 0.68 + 0.28 * turn
        : harvesting
          ? 0.28 + work * 0.4
          : 0.28 * clamp(h / siteAt)
  return {
    p,
    work,
    step,
    q,
    sailing,
    moving: !trip && !delivered && !harvesting && !unloading,
    harvesting: harvesting || unloading,
    delivered,
    loaded,
    dx,
    dy,
    phase,
  }
}
export type ActionFrame = ReturnType<typeof motion>
