import type { World } from '../core/types'
import type { Person } from '../core/people'
import type { LandUse } from '../core/landUse'
import { location, atStep, type XY } from './travel'
import { units } from './processData'
import { colors } from './draw'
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
}
export type Kind = LandUse['kind']
export const clamp = (a: number) => Math.min(1, Math.max(0, a))

export function active(w: World): Activity[] {
  const records = w.landUse?.filter((e) => e.tick === w.tick && e.amount > 0 && w.towns[e.town]) ?? []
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
    return {
      log,
      representative,
      hue: colors[town.polity.nation] ?? colors[town.id],
      origin: town.name,
      points: route.map((k) => location(k, w.map.width)),
      site: location(log.tile, w.map.width),
      workIndex: Math.max(0, route.lastIndexOf(log.tile)),
      dockIndex: log.dock == null ? -1 : route.indexOf(log.dock),
      water: route.map((k) => w.map.tiles[k] < 2),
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
export type ActionFrame = ReturnType<typeof motion>
