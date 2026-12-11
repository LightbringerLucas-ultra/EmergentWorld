import { deployed } from './campaign'
import { busyCarriers } from './traffic'
import { addStock } from './freight'
import type { City } from './industry'
import type { World, Emit } from './types'

export type WarSite = {
  town: number
  tile: number
  kind: '工坊' | '仓库' | '道路' | '住宅'
  damage: number
  max: number
  ruined?: boolean
  repair?: {
    person: number; from: number; start: number; load: number; arrive: number; finish: number; home: number
    carried: boolean; delivered: boolean; worked: boolean
  }
}

export function disabledSite(city: City | undefined, kind: WarSite['kind']) {
  return city?.warSites?.some(s => s.kind === kind && s.ruined) ?? false
}

export function chooseSite(w: World, town: number, pick: number): WarSite | undefined {
  const city = w.industry.cities[town]
  if (!city) return
  const sites = city.sites.filter(s =>
    (s.type === '工坊' || s.type === '仓库' || s.type === '道路') &&
    !city.warSites?.some(r => r.tile === s.tile && r.ruined))
  // A town with only roads can still lose access to its actual freight street.
  const buildings = sites.filter(s => s.type !== '道路')
  const pool = buildings.length ? buildings : sites
  if (!pool.length) return
  const chosen = pool[pick % pool.length]
  const old = city.warSites?.find(s => s.tile === chosen.tile)
  return old ? { ...old } : { town, tile: chosen.tile, kind: chosen.type as WarSite['kind'], damage: 0, max: 3 }
}

export function strikeSite(w: World, site: WarSite) {
  const city = w.industry.cities[site.town]
  if (!city.sites.some(s => s.tile === site.tile && s.type === site.kind)) return
  const scars = city.warSites ??= []
  let scar = scars.find(s => s.tile === site.tile)
  if (!scar) scars.push(scar = { ...site })
  scar.damage = Math.min(scar.max, scar.damage + 1)
  if (scar.damage === scar.max && !scar.ruined) {
    scar.ruined = true
    if(scar.kind==='住宅')city.houses=Math.max(0,city.houses-1)
  }
  Object.assign(site, scar)
}

export function repairSites(w: World, now: number, emit: Emit) {
  for (const t of w.towns) {
    const city = w.industry.cities[t.id]
    const scars = city?.warSites
    if (!scars?.length) continue
    const site = scars.find(s => s.repair) ?? scars.find(s => s.damage > 0)
    if (!site) continue
    const good = site.kind === '道路' ? '石料' : '木材'
    const run = site.repair
    if (run) {
      if (!t.people.alive.some(p => p.id === run.person)) {
        if (run.carried || (run.delivered && !run.worked)) addStock(w,t,good,1)
        delete site.repair
        continue
      }
      if (now === run.load) {
        if (t.eco.stock[good] > 0) {
          t.eco.stock[good]--
          run.carried = true
        } else {
          run.arrive = run.finish = run.load
          run.home = run.load + 3
        }
      }
      if (now === run.arrive && run.carried) {
        run.carried = false
        run.delivered = true
      }
      if (now === run.finish && run.delivered) {
        run.worked = true
        site.damage = Math.max(0,site.damage-1)
        if (!site.damage) {
          if(site.kind==='住宅' && site.ruined)city.houses++
          delete site.ruined
          const source = w.society.cases.slice().reverse().find(c => {
            const f=c.campaign?.field
            return f?.site?.town===t.id && f.site.tile===site.tile || f?.street?.town===t.id && f.street.strikes.some(a=>a.tile===site.tile)
          })
          emit(t, '修复', t.name + '的' + site.kind + '恢复使用',
            '维修工 #' + run.person + ' 在 #' + site.tile + ' 号地块修好最后一处损伤。',true,source ? [source.log] : [])
        }
      }
      if (now >= run.home) delete site.repair
      continue
    }
    if (w.flow!.phase !== 22 || t.eco.stock[good] < 1 || !t.pop) continue
    const active = w.society.cases.some(c => c.stage === '战事' && c.sides.some(s => s.town === t.id))
    if (active) continue
    const away = deployed(w,t.id)
    for (const id of busyCarriers(w,t.id,22)) away.add(id)
    for (const line of t.eco.lines ?? []) if (line.person) away.add(line.person)
    for (const id of city.shift?.people ?? []) away.add(id)
    for (const hand of t.housing?.shift?.workers ?? []) if (!hand.stopped) away.add(hand.person)
    for (const o of city.orders) if (o.status === '在途' || o.status === '滞留') away.add(o.worker.id)
    const hand = t.people.alive.find(p => p.age >= 64 && p.health > 30 && !away.has(p.id))
    if (hand) site.repair = { person: hand.id, from: city.warehouse, start: now, load: now+2, arrive: now+5,
      finish: now+9, home: now+12, carried: false, delivered: false, worked: false }
  }
}
