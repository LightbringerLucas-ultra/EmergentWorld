import { battle, noteCampaign } from './conflict'
import type { Campaign } from './campaign'
import { cease, type Dispute } from './social'
import { hash } from './random'
import { movementCost } from './territory'
import { remember } from './people'
import { chooseSite, repairSites, strikeSite, type WarSite } from './warSites'
import type { Emit, World } from './types'

import { beginStreet, closeStreet, streetTurn, type StreetSiege } from './streetSiege'
import { isWater, passage, planTravel, spanAt, spanStep, type TravelSpan } from './waterTravel'

type Side = 0 | 1
const sides = [0, 1] as const
type Leg = {
  from: number; to: number; start: number; end: number; origins?: Record<number, number>
  spans?: TravelSpan[]
  obstructed?: boolean
}
export type FieldCampaign = {
  transport?: boolean
  stage: '整队' | '出征' | '野外交锋' | '向城行进' | '城内争夺' | '撤回' | '解散' | '已归'
  since: number
  battle: number
  lead: Side | -1
  legs: [Leg, Leg]
  site?: WarSite
  atSiteSince?: number
  street?: StreetSiege
  occupied?: boolean
  reason?: string
  assemblyFraction?: number
}

export const fieldClock = (w: World, phase: number) => (w.tick - 1) * 24 + phase
const hold = (from: number, start: number): Leg => ({ from, to: from, start, end: start })
const bounded = (n: number) => Math.max(0, Math.min(1, n))

// These route indices are functions of world time. A season rollover, a fresh
// camera, loading a save and pausing all select exactly the same coordinate.
export function fieldStep(cm: Campaign, side: Side, clock: number, person?: number) {
  const leg = cm.field!.legs[side]
  if (leg.spans?.length) {
    const span = spanAt(leg.spans, clock)
    if (!span) return clock < leg.start ? leg.from : leg.to
    if (span.stage !== '陆行' || person === undefined) return spanStep(span, clock)
    // Distinct footfalls on land, but all seats share the actual boat clock.
    const progress = bounded((clock - span.start) / (span.end - span.start))
    const delay = ((Math.imul(person, 1597334677) >>> 0) / 4294967296) * 0.6
    return span.from + (span.to - span.from) * progress * (1 - delay * (1 - progress))
  }
  const origin = person === undefined ? leg.from : leg.origins?.[person] ?? leg.from
  if (leg.end <= leg.start) return leg.to
  const delay = person === undefined ? 0 : ((Math.imul(person, 1597334677) >>> 0) / 4294967296) * 0.85
  return origin + (leg.to - origin) * bounded((clock - leg.start - delay) / (leg.end - leg.start - delay))
}
export function fieldCrossing(w: World, cm: Campaign, side: Side, clock: number) {
  const leg = cm.field!.legs[side], boat = cm.sides[side].boat
  if (!boat || !leg.spans) return
  return passage(w, cm.route, boat, spanAt(leg.spans, clock), clock, fieldStep(cm, side, clock))
}

export function beginField(w: World, dispute: Dispute) {
  const cm = dispute.campaign!, last = cm.route.length - 1, now = fieldClock(w, w.flow!.phase)
  const options: number[] = [], land: number[] = []
  for (let i = 1; i < last; i++) {
    if (!movementCost(w.map.tiles[cm.route[i]]) || (w.flow?.seasons && isWater(w.map, cm.route[i]))) continue
    land.push(i)
    if (i >= last * 0.18 && i <= last * 0.82) options.push(i)
  }
  const candidates = options.length ? options : land
  const pick = hash(w.seed + '/field/' + dispute.id + '/' + w.tick)
  const meet = candidates.length ? candidates[pick % candidates.length]
    : w.flow?.seasons ? last : Math.min(last, Math.max(1, Math.floor(last / 2)))
  cm.field = { stage: '整队', since: now, battle: meet, lead: -1, legs: [hold(0, now), hold(last, now)] }
  if (w.flow?.seasons) cm.field.transport = true
}

function transit(cm: Campaign, w: World, i: Side, now: number, to: number, delay: number): Leg {
  const old = cm.field!.legs[i]
  const from = fieldStep(cm, i, now)
  const spans: TravelSpan[] = []
  // An interrupted march cannot drop a traveller mid-plank. Complete the
  // current cell safely, then reverse course. Copy its exact original span,
  // including the start time, to preserve the sub-tick pose of every seat.
  if (old.spans) {
    const current = spanAt(old.spans, now)
    if (current) {
      for (let j = old.spans.indexOf(current); j < old.spans.length; j++) {
        const span = old.spans[j]
        spans.push(span)
        if (!['备船', '登船', '靠岸', '下船'].includes(span.stage)) break
      }
    }
  }
  const cursor = spans.at(-1)?.to ?? from
  const begin = spans.at(-1)?.end ?? now + delay
  const unit = cm.sides[i]
  const next = planTravel(w, { cursor, route: cm.route, boat: unit.boat }, to, {
    pace: 42, passengers: unit.ids.length || 1, start: begin, end: Infinity,
  })
  spans.push(...next.spans!)
  const leg: Leg = { from, to: next.to, start: now + delay, end: spans.at(-1)?.end ?? begin, spans }
  if (next.obstructed) leg.obstructed = true
  return leg
}

function route(cm: Campaign, w: World, now: number, targets: [number,number], delay = 0) {
  const field = cm.field!
  const legs = sides.map(i => {
    if (field.transport) return transit(cm, w, i, now, targets[i], delay)
    const from = fieldStep(cm, i, now), to = targets[i]
    const leg: Leg = { from, to, start: now + delay, end: now + delay }
    const first = Math.round(from), direction = Math.sign(to - first)
    let cost = 0
    if (direction) for (let j = first + direction; j !== to + direction; j += direction)
      cost += movementCost(w.map.tiles[cm.route[j]]) || 3
    // Town-to-town distance, including the surface crossed, controls arrival.
    if (from !== to) leg.end += Math.max(2, Math.ceil((cost + Math.abs(from-first)) / 4))
    const origins: Record<number, number> = {}
    for (const id of cm.sides[i].ids) {
      const at = fieldStep(cm, i, now, id)
      if (Math.abs(at - from) > 0.00001) origins[id] = at
    }
    if (Object.keys(origins).length) leg.origins = origins
    return leg
  })
  field.legs = [legs[0], legs[1]]
}

function announce(w: World, c: Dispute, emit: Emit, kind: string, title: string, cause: string, side: Side) {
  noteCampaign(w, c, cause)
  c.campaign!.last = c.log = emit(w.towns[c.sides[side].town], kind, title, cause, true, [c.id,c.log])
}

function withdraw(w: World, c: Dispute, now: number, emit: Emit, why: string, settle: boolean) {
  const cm = c.campaign!, f = cm.field!
  if (f.stage === '整队') f.assemblyFraction = bounded((now - f.since) / 6)
  if (f.street && f.street.closed === undefined) closeStreet(w,f.street,now,'停战')
  route(cm, w, now, [0, cm.route.length - 1], f.street ? 7 : f.atSiteSince === undefined ? 0 : 3)
  f.stage = '撤回'
  f.since = now
  cease(w, c, emit, why, settle)
}

function objective(w: World, c: Dispute, now: number, emit: Emit, why: string, settle: boolean) {
  const cm = c.campaign!, f = cm.field!, [a,b] = c.sides
  if (!settle || a.score === b.score || Math.max(a.score, b.score) * 10 < Math.min(a.score,b.score) * 11) {
    withdraw(w,c,now,emit,why + '双方退回，城门归属不变。',settle)
    return
  }
  const lead: Side = a.score > b.score ? 0 : 1
  const town = w.towns[c.sides[1-lead].town]
  f.lead = lead
  f.reason = why
  const goal = lead === 0 ? cm.route.length-1 : 0
  route(cm,w,now,[goal,goal])
  f.stage = '向城行进'
  f.since = now
  announce(w,c,emit,'行军','两支队伍转向' + town.name,
    why + town.name + '队伍退向本城，野外胜方随后推进，城内资产和国家归属尚未改变。',lead)
}

function blocked(w: World, cm: Campaign, i: Side, now: number) {
  if (cm.field!.legs[i].obstructed) return true
  const old = cm.sides[i].cursor, next = Math.round(fieldStep(cm,i,now))
  const dir = Math.sign(next - old)
  if (dir) for (let j = old + dir; j !== next + dir; j += dir) {
    const tile = w.map.tiles[cm.route[j]]
    if (!movementCost(tile) && !(tile < 2 && cm.sea)) return true
  }
  return false
}

function advanceField(w: World, c: Dispute, now: number, emit: Emit) {
  const cm = c.campaign!, f = cm.field!
  const elapsed = now - f.since
  if (f.stage === '已归') return
  if (c.stage === '战事') {
    const changed = c.sides.some(s => !w.towns[s.town].pop || w.towns[s.town].polity.nation !== s.nation)
    const push = f.lead
    const absent = push === -1
      ? cm.sides.some(s => !s.ids.length)
      : !cm.sides[push].ids.some(id => !c.sides[push].hurt.includes(id) &&
        w.towns[c.sides[push].town].people.alive.some(p => p.id === id))
    if (changed || c.peace || absent) {
      const why = c.peace ? '双方接受和谈。' : changed ? '城址已空或国家边界改变。' : '队伍已无能够继续推进的居民。'
      withdraw(w,c,now,emit,why,false)
      return
    }
    if ((f.stage === '出征' || f.stage === '向城行进') && sides.some(i => blocked(w,cm,i,now))) {
      withdraw(w,c,now,emit,'前方地形已改变，队伍折返。',false)
      return
    }
  }
  for (const i of sides) cm.sides[i].cursor = Math.round(fieldStep(cm, i, now))
  const arrived = f.legs.every(l => now >= l.end)
  if (f.stage === '整队' && elapsed >= 6) {
    route(cm,w,now,[f.battle,f.battle])
    f.stage = '出征'
    f.since = now
    cm.phase = '行军'
  } else if (f.stage === '出征' && arrived) {
    cm.phase = '交锋'
    f.stage = '野外交锋'
    f.since = now
    announce(w,c,emit,'会合','两队抵达同一地块', '双方抵达大陆地块 #' + cm.route[f.battle] + '，下一轮将在 3 刻后结算。',0)
  } else if (f.stage === '野外交锋' && elapsed > 0 && elapsed % 3 === 0) {
    battle(w,c,emit,(why,settle) => objective(w,c,now,emit,why,settle))
  } else if (f.stage === '向城行进' && arrived && f.lead !== -1) {
    const town = w.towns[c.sides[1 - f.lead].town]
    f.stage = '城内争夺'
    f.since = f.atSiteSince = now
    if(w.flow?.community) {
      f.street=beginStreet(w,c,now)
      announce(w,c,emit,'抵城',town.name+'守军在街口迎战','守军集合迎敌，街坊将安排避难。此刻尚无建筑受损。',f.lead)
      return
    }
    const site = chooseSite(w,town.id,hash(w.seed+'/site/'+c.id))
    if (site) f.site = site
    announce(w,c,emit,'抵城','两队进入' + town.name,
      site ? '队伍由城门进入 #' + site.tile + ' 号' + site.kind + '地块，尚未造成损伤。' : '当地尚无建成的主街设施，队伍进入城门驻留。',f.lead)
  } else if (f.stage === '城内争夺' && f.lead !== -1) {
    if(f.street) {
      const result=streetTurn(w,c,now,(kind,title,cause)=>announce(w,c,emit,kind,title,cause,f.lead as Side))
      if(result) {
        closeStreet(w,f.street,now,result)
        f.occupied=result==='失守'
        f.reason=f.occupied?'来军抵达议事处，街区失守，议会交接归属。':'守军在街区接战，来军耗尽继续推进的余力，撤回本城。'
        withdraw(w,c,now,emit,f.reason,!!f.occupied)
      }
      return
    }
    const site = f.site
    if (site && elapsed >= 6 && elapsed <= 12 && elapsed % 3 === 0 && site.damage < site.max) {
      strikeSite(w,site)
      announce(w,c,emit,'建筑受损',w.towns[site.town].name + site.kind + (site.ruined ? '停用' : '受损'),
        '城内交锋波及 #' + site.tile + ' 号' + site.kind + '。损伤 ' + site.damage + '/' + site.max + '。',f.lead)
    }
    if (elapsed >= 16) {
      f.occupied = true
      withdraw(w,c,now,emit,(f.reason ?? '') + '胜方已进入城门并驻留 16 刻，议会交接归属。',true)
    }
  } else if (f.stage === '撤回' && arrived) {
    if (f.legs.some(l => l.obstructed)) {
      // A removed return road is not a reason to reappear at the doorstep.
      // Keep the real roster outside town and retry on the next season.
      if (now % 24 === 2) route(cm, w, now, [0, cm.route.length - 1])
      return
    }
    f.stage = '解散'
    f.since = now
  } else if (f.stage === '解散' && elapsed >= 6) {
    for (const i of sides) {
      const town = w.towns[c.sides[i].town], ids = new Set(cm.sides[i].ids)
      for (const p of town.people.alive) if (ids.has(p.id)) remember(w,p,'战事 #' + c.id + ' · 返回' + town.name + '家中')
      cm.sides[i].ids = []
    }
    f.stage = '已归'
    f.since = now
  }
}

export function fieldRosterDirty(w: World, phase: number) {
  const now = fieldClock(w,phase)
  return w.society.cases.some(c => {
    const f = c.campaign?.field
    if (!f) return false
    const elapsed = now - f.since
    return (f.stage === '野外交锋' && elapsed > 0 && elapsed % 3 === 0) || (f.stage === '解散' && elapsed >= 6)
  })
}

export function fieldBeat(w: World, phase: number, emit: Emit) {
  const now = fieldClock(w,phase)
  for (const c of w.society.cases) if (c.campaign?.field && c.stage !== '结束') advanceField(w,c,now,emit)
  repairSites(w,now,emit)
}
