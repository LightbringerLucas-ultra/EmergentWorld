import type { Town, World } from './types'
import type { TravelLeg } from './travelLeg'
import { movementCost } from './territory'
import { localSeason } from './phenology'

/** The generated river network (8) is a waterway too. Coordinates of town
 * centres and map actors are integer-centred, not top-left tile corners. */
export function isWater(map: World['map'], tile: number) {
  const terrain = map.tiles[tile]
  return terrain === 0 || terrain === 1 || terrain === 8
}
export function waterAt(map: World['map'], x: number, y: number) {
  const i = Math.round(x), j = Math.round(y)
  return i >= 0 && i < map.width && j >= 0 && j < map.height && isWater(map, i + j * map.width)
}

export type Vessel = {
  kind: '木筏' | '桨船' | '帆船' | '蒸汽船' | '电动艇' | '自航艇'
  /** Phases per berth operation, and open-water cells per sixteen travel phases. */
  board: number
  land: number
  speed: number
  hulls: number
  coal: number
  power: number
  parts: number
}
/** Reserve a class at departure. A discovery in the capital cannot upgrade
 * an expedition at sea. Without fuel or machinery a mature town can still
 * commission sails, and a pre-agricultural raft can navigate rivers only. */
export function vesselFor(t: Town, passengers = 1): Vessel {
  const { tech, stock } = t.eco, hulls = Math.ceil(passengers / 6)
  function craft(kind: Vessel['kind'], board: number, land: number, speed: number,
    coal = 0, power = 0, parts = 0): Vessel {
    return { kind, board, land, speed, hulls, coal, power, parts }
  }
  if (stock.机件 >= hulls) {
    if (tech.电子计算 !== undefined && stock.能量 >= 2 * hulls) {
      return tech.机械生命 !== undefined
        ? craft('自航艇', 1, 1, 36, 0, 2 * hulls, hulls)
        : craft('电动艇', 1.25, 1, 31, 0, 2 * hulls, hulls)
    }
    if (tech.蒸汽动力 !== undefined && stock.煤炭 >= hulls)
      return craft('蒸汽船', 1.5, 1.25, 27, hulls, 0, hulls)
  }
  if (tech.文字 !== undefined && (tech.冶炼 !== undefined || tech.灵术 !== undefined))
    return craft('帆船', 1.75, 1.5, 22)
  if (t.era >= 1) return craft('桨船', 2, 1.75, 17)
  return craft('木筏', 2.5, 2, 12)
}
export function canPack(t: Town, passengers: number) {
  const n = Math.ceil(passengers / 6)
  return t.eco.stock.木材 >= n * 4 && t.eco.stock.纤维 >= n * 2
}
/** A pre-2.11 expedition at sea already carried its hulls. Upgrading a save
 * cannot debit it twice or silently grant a newly researched motor. */
export function carriedVessel(passengers: number): Vessel {
  return { kind: '桨船', board: 2, land: 1.75, speed: 17, hulls: Math.ceil(passengers / 6),
    coal: 0, power: 0, parts: 0 }
}
/** Physical kits accompany their owners on land. Reassembling a boat after
 * a portage does not charge the home warehouse a second time. */
export function packVessel(t: Town, passengers: number): Vessel {
  if (!canPack(t, passengers)) throw Error('渡船材料不足')
  const boat = vesselFor(t, passengers), stock = t.eco.stock
  stock.木材 -= boat.hulls * 4
  stock.纤维 -= boat.hulls * 2
  stock.机件 -= boat.parts
  stock.煤炭 -= boat.coal
  stock.能量 -= boat.power
  return boat
}
export function manifest(boat: Vessel) {
  return `${boat.hulls} 艘${boat.kind}的船料，木材 ${boat.hulls * 4}、纤维 ${boat.hulls * 2}` +
    (boat.parts ? `、机件 ${boat.parts}` : '') + (boat.coal ? `、煤炭 ${boat.coal}` : '') +
    (boat.power ? `、能量 ${boat.power}` : '')
}

export type Stage = '陆行' | '备船' | '登船' | '离岸' | '航行' | '靠岸' | '下船' | '收船' | '停泊'
export type TravelSpan = {
  stage: Stage
  from: number
  to: number
  start: number
  end: number
  /** A stationary launch/mooring and the adjacent piece of dry shore. */
  dock?: number
  bank?: number
}

type Party = {
  leg?: TravelLeg
  route: number[]
  cursor: number
  boat?: Vessel
}
type Plan = {
  pace: number
  passengers: number
  hungry?: boolean
  start?: number
  end?: number
}
const clamp = (n: number) => Math.min(1, Math.max(0, n))
const quantize = (n: number) => Math.max(0.25, Math.round(16 * n) / 16)

/** A crossing consumes actual travel time. Only commit complete cell-to-cell
 * manoeuvres to this leg, so even the last ferry of a season has time to
 * collect every passenger before breaking camp. Coordinates are on the
 * recorded route, including the two fractional berths inside a water cell. */
export function planTravel(w: World, party: Party, goal: number, plan: Plan): TravelLeg {
  const { cursor, boat, route } = party
  const { start = 2, end = 18, passengers } = plan
  const step = Math.sign(goal - cursor), spans: TravelSpan[] = []
  const leg: TravelLeg = { tick: w.tick, from: cursor, to: cursor, spans }
  if (!Number.isInteger(cursor) || !Number.isInteger(goal) || goal < 0 || goal >= route.length ||
    cursor < 0 || cursor >= route.length) return { ...leg, obstructed: true }
  const queue = Math.min(1.5, Math.floor((passengers - 1) / 3) / 4)
  let clock = start
  function add(stage: Stage, from: number, to: number, time: number, dock?: number, bank?: number) {
    const action: TravelSpan = { stage, from, to, start: clock, end: clock + quantize(time) }
    if (dock !== undefined) action.dock = dock
    if (bank !== undefined) action.bank = bank
    spans.push(action)
    clock = action.end
  }
  for (let i = cursor; i !== goal; i += step) {
    const j = i + step
    const here = isWater(w.map, route[i]), there = isWater(w.map, route[j])
    const target = w.map.tiles[route[j]]
    const before = spans.length
    if (there && (!boat || (target < 2 && boat.kind === '木筏')) || !there && !movementCost(target)) {
      leg.obstructed = true
      break
    }
    const season = plan.start === undefined ? w.tick + clock / 24 : 1 + clock / 24
    const y = Math.floor(route[j] / w.map.width), x = route[j] % w.map.width
    const weather = Math.floor(season) === w.tick
      ? w.towns.find(t => Math.abs(t.x - x) + Math.abs(t.y - y) <= 7)?.weather : undefined
    const sky = localSeason(w.map.height, y, target, season, w.setup.climate, weather)
    const exposure = Math.max(0, sky.rain - 0.4) * 0.45 +
      (there ? Math.max(0, 8 - sky.temperature) * 0.018 : sky.snow * 0.42 + sky.melt * 0.24)
    const delay = (plan.hungry ? 1.25 : 1) * (1 + exposure * (there && boat?.parts ? 0.55 : 1))
    if (!here && !there) {
      add('陆行', i, j, delay * 16 * movementCost(target) / plan.pace)
    } else if (!here) {
      const dock = i + 0.9375 * step
      add('备船', i, i, boat!.board * delay, dock, i)
      add('登船', i, dock, boat!.board + queue, dock, i)
      add('离岸', dock, j, 1, undefined, i)
    } else if (there) {
      add('航行', i, j, delay * 16 * (target === 8 ? 1.25 : 1) / boat!.speed)
    } else {
      const dock = i + 0.0625 * step
      add('靠岸', i, dock, 1, undefined, j)
      add('下船', dock, j, (boat?.land ?? 2) + queue, dock, j)
      add('收船', j, j, boat?.land ?? 2, dock, j)
    }
    if (clock > end) {
      spans.length = before
      break
    }
    leg.to = j
  }
  return leg
}

export function spanAt(spans: TravelSpan[], phase: number) {
  let a = 0, b = spans.length
  while (a < b) {
    const mid = (a + b) >>> 1
    if (spans[mid].end <= phase) a = mid + 1
    else b = mid
  }
  const span = spans[a]
  return span && phase >= span.start ? span : undefined
}
export function spanProgress(s: TravelSpan, phase: number) {
  return clamp((phase - s.start) / (s.end - s.start))
}
export function spanStep(s: TravelSpan, phase: number) {
  return s.from + (s.to - s.from) * spanProgress(s, phase)
}

export type Crossing = {
  stage: Exclude<Stage, '陆行'>
  progress: number
  cursor: number
  ship: number
  bank?: number
  kind: Vessel['kind']
  hulls: number
  speed: number
  river: boolean
}
export function passage(w: World, route: number[], boat: Vessel, s: TravelSpan | undefined,
  phase: number, cursor: number): Crossing | undefined {
  if (s?.stage === '陆行') return
  const ship = s?.dock ?? cursor
  const index = route[Math.round(ship)]
  if (!isWater(w.map, index)) return
  return { stage: s?.stage ?? '停泊', progress: s ? spanProgress(s, phase) : 1, cursor, ship,
    bank: s?.bank, kind: boat.kind, hulls: boat.hulls, speed: boat.speed, river: w.map.tiles[index] === 8 }
}
export function crossingAt(w: World, party: Party, phase = w.flow?.phase ?? 24) {
  if (!w.flow?.seasons || !party.boat) return
  const leg = party.leg?.tick === w.tick ? party.leg : undefined
  const s = leg?.spans && spanAt(leg.spans, phase)
  const cursor = s ? spanStep(s, phase)
    : leg?.spans?.length ? (phase < leg.spans[0].start ? leg.from : leg.to) : party.cursor
  return passage(w, party.route, party.boat, s, phase, cursor)
}

/** Each berth has its own place in the queue. Keep waiting passengers on dry
 * land and boarded ones on deck, with a continuous path over the gangplank. */
export function onDeck(crossing: Crossing, ordinal: number, size: number) {
  if (crossing.stage === '备船' || crossing.stage === '收船') return 0
  if (crossing.stage !== '登船' && crossing.stage !== '下船') return 1
  const rank = size <= 1 ? 0 : ordinal / (size - 1)
  const spread = size <= 1 ? 0 : 0.52
  const progress = clamp((crossing.progress - spread * rank) / (1 - spread))
  return crossing.stage === '登船' ? progress : 1 - progress
}
