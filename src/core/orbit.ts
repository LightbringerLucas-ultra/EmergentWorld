import type { World, Town, Emit, Action } from './types'
import { observeCivic } from './civic'
import { fund, paid, baggage } from './lifeEvents'
import { initEco, goods } from './economy'
import { initPeople, resettle, live } from './people'
import { initPolity, found } from './polity'
import { plan, ongoing, conclude } from './plans'
import { assignedResidents } from './assignments'
import { households } from './migration'
import { assembly } from './council'
import { hash } from './random'
import type { Person } from './people'
import { starOrder, customsCleared } from './provision'
import { needsStarOre } from './provisionOrders'
import type { Resource } from './economy'

export const portId = 16
export interface Flight {
  id: number
  departed: number
  due: number
  from: number
  to: number
  people: Person[]
  food: number
  bank: number
  cash: number
  cargo: Partial<Record<Resource, number>>
  purpose: '移民' | '出口' | '进口'
}
const council = () => ({
  outage: 0,
  active: 0,
  delegate: 0,
  votes: [] as [number, number, string][],
  tick: 0,
  policy: '',
  seats: [0, 0, 0],
  note: '',
  anchor: -1,
  fee: 0,
})
export type ColonyVote = {
  tick: number
  id: number
  yes: number
  no: number
  reasons: string
  votes: { id: number; name: string; family: number; yes: boolean; text: string }[]
}
export type Module = '穹顶' | '水培' | '光伏' | '矿场' | '工厂'
export type Block = { type: Module; cell: number; tick: number }
export interface Orbit {
  customs: number[]
  blocks: Block[]
  log: string
  trade: number
  launches: number
  imports: number
  routeNote: string
  upkeep: number
  paused: boolean
  colony?: Town
  port: number
  flights: Flight[]
  seat: ReturnType<typeof council>[]
  independent: boolean
  poll?: ColonyVote
  halted: number
  mode: '灵航' | '光帆' | ''
  charge: number
  voyages: number
  milestone: number
  last: number
  recent: { tick: number; text: string }[]
  deposits: number
  mined: number
  received: number
  sold: number
  garden: number
  solar: number
  baseAge: number
}
export function initOrbit(): Orbit {
  return {
    customs: Array(16).fill(0),
    blocks: [],
    log: '',
    trade: 0,
    launches: 0,
    imports: 0,
    routeNote: '',
    upkeep: 0,
    paused: false,
    port: -1,
    flights: [],
    seat: Array.from({ length: 16 }, council),
    independent: false,
    halted: 0,
    mode: '',
    charge: 0,
    voyages: 0,
    milestone: -1,
    last: -1,
    recent: [],
    deposits: 0,
    mined: 0,
    received: 0,
    sold: 0,
    garden: 0,
    solar: 0,
    baseAge: -1,
  }
}
export function offworld(w: World, t?: Town): number {
  const o = w.orbit
  if (!o) return 0
  return (t?.id === portId ? 0 : (o.colony?.pop ?? 0)) + o.flights.reduce((s, f) => s + f.people.length, 0)
}
export function orbitalPeople(w: World): Person[] {
  const o = w.orbit
  if (!o) return []
  return (o.colony?.people.alive ?? []).concat(o.flights.flatMap((f) => f.people))
}
export function machineTask(w: World, t: Town, id: number): '农务' | '演算' | '制造' | undefined {
  const a = w.orbit?.seat[t.id]
  if (!a?.active) return
  if (t.food < t.pop && id % 3 !== 0) return '农务'
  if (a.policy === '保民') return t.food < 2 * t.pop && id % 2 === 0 ? '农务' : id % 4 === 1 ? '制造' : '演算'
  if (a.policy === '自立') return id % 3 === 0 ? '演算' : '制造'
  if (a.policy === '远航') return id % 3 === 1 ? '制造' : '演算'
}
export const programs = ['保民', '自立', '远航']
export function orbitPower(w: World, t: Town, a: Action) {
  const o = w.orbit,
    c = o.seat[t.id]
  switch (a.power) {
    case '磁暴':
      c.outage = 12
      return t.name + '的电网停用十二季，机体休眠，航线暂停充能。'
    case '复电':
      c.outage = 0
      return t.name + '的电网恢复接入。下季按实际燃料和存量供电。'
    case '封航':
      o.paused = true
      return '暂停新的双星航班，已起飞的航班照常飞行。'
    case '通航':
      o.paused = false
      return '重新开放双星航线。发射仍需满足能量与运载条件。'
    default:
      throw Error('无效星际操作')
  }
}
function line(w: World, text: string) {
  const list = w.orbit.recent
  list.push({ tick: w.tick, text })
  if (list.length > 32) list.shift()
}
function caucus(w: World, t: Town, emit: Emit) {
  const c = w.orbit.seat[t.id],
    e = t.eco
  if (!t.pop || !e.active || c.outage) {
    c.active = 0
    return
  }
  if (e.active < 4) {
    c.active = 0
    return
  }
  if (c.active && w.tick - c.tick < 16) return
  c.tick = w.tick
  c.seats = [0, 0, 0]
  c.votes = []
  const citizen = t.polity.council.policy
  for (const u of e.units) {
    if (u.task === '休眠') continue
    // Units retain a hardware specialization. Wear, energy, consent and food
    // pressure affect each choice. Only units that actually worked can vote.
    const spec = (u.id + t.id) % 3
    const scores = [
      (t.food < t.pop ? 36 : 0) + (citizen === '邻里互济' ? 4 : 0) + (t.polity.loyalty < 50 ? 4 : 0),
      (u.wear > 225 ? 18 : 0) + (e.active < t.machines ? 13 : 0) + (t.polity.machineLaw < 0 ? 4 : 0),
      (t.food >= t.pop ? 6 : 0) + (w.orbit.colony ? 1 : 5) + (citizen === '拓建家园' ? 6 : 0),
    ]
    scores[spec] += 13
    const decision = scores.indexOf(Math.max(...scores))
    c.seats[decision]++
    c.votes.push([u.id, decision, scores.join(' / ')])
  }
  c.active = c.votes.length
  if (!c.active) return
  const best = c.seats.indexOf(Math.max(...c.seats))
  c.policy = programs[best]
  c.delegate = c.votes.find((v) => v[1] === best)![0]
  observeCivic(w, t, { kind: '机器议会', policy: c.policy, tally: c.seats.slice(), delegate: c.delegate })
  c.note =
    '居民施政 ' + (citizen || '未定') + '，机体选择' + c.policy + '。各案 ' + c.seats.join(' / ') + ' 票。'
  if (c.anchor < 0)
    c.anchor = emit(t, '机器议会', t.name + '的机体组成自治议会', c.note, true, [
      t.eco.tech.机械生命 ?? -1,
      t.polity.machineLaw,
    ])
}
function buildPort(w: World, t: Town, emit: Emit) {
  const o = w.orbit,
    e = t.eco,
    s = e.stock,
    c = o.seat[t.id]
  const pending = w.plans?.find((p) => p.kind === '星港' && p.end === undefined)
  if (pending && (pending.town !== t.id || pending.due > w.tick || !t.pop || c.outage)) return
  const arc = pending
    ? pending.subject === '灵航'
    : w.setup.drive !== '光帆' && w.setup.magic && e.tech.灵能机 !== undefined && s.灵晶 >= 6
  if (!pending) {
    if (w.setup.drive === '灵航' && !arc) return
    if (
      t.era < 4 ||
      !c.active ||
      t.pop < 40 ||
      e.knowledge < 100 ||
      s.机件 < 4 ||
      !s.芯片 ||
      (!arc && (e.tech.风电 === undefined || s.纤维 < 8))
    )
      return
    e.knowledge -= 100
    s.机件 -= 4
    s.芯片--
    if (arc) s.灵晶 -= 6
    else s.纤维 -= 8
    if (w.progressive) {
      plan(
        w,
        t,
        '星港',
        arc ? '灵航' : '光帆',
        '投入知识 100、机件 4、芯片 1 和' +
          (arc ? '灵晶 6' : '纤维 8') +
          '。建设四季，有人值守且供电时验收。',
        4,
        emit,
      )
      return
    }
  } else conclude(w, pending, '星港通电启用')
  o.mode = arc ? '灵航' : '光帆'
  o.port = t.id
  o.milestone = emit(
    t,
    '星港',
    t.name + '建成' + o.mode + '星港',
    '耗费知识 100、机件 4、芯片 1 和' + (arc ? '灵晶 6' : '纤维 8') + '。航线连接母星与邻近恒星系的晨星。',
    true,
    [e.tech.机械生命 ?? -1, c.anchor, o.milestone, pending?.id ?? -1],
  )
  line(w, t.name + '建成' + o.mode + '星港。')
}
export const awaySeasons = 12
const flightCost = 60
function settlers(t: Town, w: World) {
  const absent = w.progressive ? assignedResidents(w) : undefined
  const groups = households(t).filter(
    (g) =>
      g.some((p) => p.age >= 64 && p.age < 170 && p.traits[4] >= 40) &&
      g.every(
        (p) =>
          !absent?.has(p.id) &&
          p.health > 32 &&
          p.id !== t.polity.leader &&
          p.order <= w.tick &&
          p.age + awaySeasons < p.life,
      ),
  )
  const choice: Person[] = []
  for (const g of groups) {
    if (
      choice.length + g.length >
      Math.min(20, Math.floor(t.pop / 3), Math.floor(t.food / (awaySeasons + 2)))
    )
      continue
    choice.push(...g)
  }
  return choice
}
function manifest(f: Flight) {
  return Object.entries(f.cargo)
    .map(([good, n]) => good + n)
    .join('、')
}
function launch(w: World, port: Town, emit: Emit) {
  const o = w.orbit,
    base = o.colony,
    s = port.eco.stock
  const f: Flight = {
    id: -1,
    from: port.id,
    to: portId,
    departed: w.tick,
    due: w.tick + awaySeasons,
    cash: 0,
    bank: 0,
    food: 0,
    cargo: {},
    people: [],
    purpose: '移民',
  }
  let text = ''
  if (!base || base.pop < 9) {
    const passengers = settlers(port, w),
      n = passengers.length
    if (n < 6 || !port.pop || s.机件 < 3 || s.纤维 < 8) {
      o.routeNote = '等待至少 6 名愿意同行的旅客、每人 14 份粮食、3 机件和 8 纤维。'
      return
    }
    f.people = passengers
    f.food = n * (awaySeasons + 2)
    f.bank = Math.floor((port.people.bank * n) / port.pop)
    f.cash = Math.floor((port.eco.cash * n) / port.pop)
    f.cargo = { 机件: 3, 纤维: 8 }
    s.机件 -= 3
    s.纤维 -= 8
    port.people.bank -= f.bank
    port.eco.cash -= f.cash
    port.food -= f.food
    const party = new Set(passengers)
    port.people.alive = port.people.alive.filter((r) => !party.has(r))
    port.pop -= n
    port.delta -= n
    port.departures += n
    resettle(port)
    text = port.name + '的 ' + n + ' 人离开母星，飞往晨星'
    o.launches++
  } else {
    const ore = base.eco.stock.矿石
    // An export contract pre-pays a single shipment into escrow. Imports
    // settle in the opposite direction. Goods remain aboard until arrival.
    if (
      ore >= 4 &&
      o.customs[port.id] < 8 &&
      port.eco.cash >= 4 &&
      (base.eco.cash < 6 || o.sold <= o.imports || s.机件 < 2 ||
        (w.macro?.provision && ore >= 8 && base.eco.stock.机件 >= 2 && needsStarOre(w,port)))
    ) {
      f.purpose = '出口'
      f.from = portId
      f.to = port.id
      f.cargo = { 矿石: 4 }
      base.eco.stock.矿石 -= 4
      port.eco.cash -= 4
      f.cash = 4
      text = '曙港向' + port.name + '出口矿石'
    } else if (s.机件 >= 2 && base.eco.cash >= 4 && base.eco.stock.机件 < 32) {
      f.purpose = '进口'
      f.cargo = { 机件: 2 }
      s.机件 -= 2
      base.eco.cash -= 4
      f.cash = 4
      text = '曙港从' + port.name + '进口机件'
    } else {
      o.routeNote = '买方金币或卖方货物不足，暂未成交。'
      return
    }
  }
  o.charge -= flightCost
  o.voyages++
  const detail =
    '货舱 ' +
    manifest(f) +
    '，粮 ' +
    f.food +
    '，金币 ' +
    f.cash +
    '，公账铜币 ' +
    f.bank +
    '，航期 ' +
    awaySeasons +
    ' 季。'
  f.id = emit(port, f.people.length ? '星际移民' : '星贸', text, detail, true, [
    o.milestone,
    o.last,
    w.catalysts[port.id],
  ])
  o.flights.push(f)
  if (w.macro?.provision) starOrder(w,f,f.id)
  observeCivic(w, port, { kind:'启航', flight:f.id, mode:o.mode, purpose:f.purpose, passengers:f.people.length, due:f.due })
  if (w.living) {
    const flight = fund(port, '飞船', f.id)
    if (f.purpose === '移民') baggage(w, port, flight, f.bank, f.cash, true, '星际携款')
    else paid(w, fund(f.from === portId ? port : base!, '国库'), flight, f.cash, '金', '星贸预付款')
  }
  o.last = f.id
  line(w, text + '。' + detail)
}
export function survey(w: World, k: number) {
  const h = hash(w.seed + '-dawn-' + k)
  return {
    water: 1 + (h % 4),
    light: 1 + ((h >>> 6) % 5),
    ore: 1 + ((h >>> 12) % 6),
    rock: (h >>> 18) % 7 === 0,
  }
}
function block(w: World, type: Module) {
  const o = w.orbit,
    center = o.blocks[0]?.cell ?? 53
  const used = new Set(o.blocks.map((x) => x.cell))
  let best = -Infinity,
    cell = 0
  for (let k = 0; k < 96; k++) {
    const r = survey(w, k)
    if (r.rock || used.has(k)) continue
    const far = Math.abs((k % 12) - (center % 12)) + Math.abs(Math.floor(k / 12) - Math.floor(center / 12))
    const utility =
      4 *
        (type === '矿场'
          ? r.ore
          : type === '光伏'
            ? r.light
            : type === '水培'
              ? r.water
              : r.water + r.light) -
      far
    if (utility > best) {
      best = utility
      cell = k
    }
  }
  o.blocks.push({ type, cell, tick: w.tick })
  const r = survey(w, cell)
  if (type === '光伏') o.solar += 4 + r.light
  if (type === '水培') o.garden += 16 + 4 * r.water
  if (type === '矿场') o.deposits += 100 * r.ore
  line(w, '在晨星 ' + cell + ' 号地块建成' + type + '。')
}
function colony(w: World, src: Town) {
  const o = w.orbit
  const t = {
    id: portId,
    name: '曙港',
    origin: src.id,
    x: 6,
    y: 4,
    site: '晨星盆地',
    fertility: 100,
    capacity: 32,
    founded: w.tick,
    settlers: 0,
    arrivals: 0,
    departures: 0,
    roadDeaths: 0,
    lastMove: w.tick,
    expedition: 0,
    pop: 0,
    food: 0,
    weather: '穹顶气候',
    harvest: 0,
    need: 0,
    delta: 0,
    era: 4,
    machines: 0,
    drought: 0,
    blessing: 0,
  } as Town
  t.polity = initPolity(w, t)
  t.polity.cult = src.polity.cult
  t.polity.system = '学者联邦'
  t.eco = initEco(w, t)
  t.eco.cash = 0
  t.eco.tech = { ...src.eco.tech }
  t.eco.ore = t.eco.coal = 0
  for (const k of goods) t.eco.stock[k] = 0
  t.people = initPeople(w, t)
  o.colony = t
  o.baseAge = w.tick
  return t
}
function dock(w: World, f: Flight, emit: Emit) {
  const o = w.orbit,
    port = w.towns[f.from === portId ? f.to : f.from]
  const t = o.colony ?? colony(w, port)
  let text = ''
  if (f.purpose === '移民') {
    const n = f.people.length
    t.people.alive.push(...f.people)
    t.people.bank += f.bank
    t.eco.cash += f.cash
    if (w.living) baggage(w, t, fund(port, '飞船', f.id), f.bank, f.cash, false, '星际交存')
    t.food += f.food
    t.pop += n
    t.arrivals += n
    t.lastMove = w.tick
    resettle(t)
    if (!t.settlers) {
      t.settlers = n
      for (const m of ['穹顶', '水培', '光伏', '矿场'] as const) block(w, m)
      found(w, t)
      text = '首批 ' + n + ' 人用运抵的 3 机件、8 纤维建成曙港'
    } else {
      text = n + ' 位新移民抵达曙港，用运抵的材料检修穹顶'
      o.upkeep = 0
    }
  } else {
    // Escrow is paid to the seller, never the buyer. Keep excess ore
    // in the port depot until it can enter the buyer's normal warehouse.
    if (f.from === portId) {
      t.eco.cash += f.cash
      o.customs[port.id] += f.cargo.矿石!
      o.sold++
    } else {
      port.eco.cash += f.cash
      t.eco.stock.机件 += f.cargo.机件!
      o.imports++
    }
    o.trade += f.cash
    if (w.living)
      paid(
        w,
        fund(port, '飞船', f.id),
        fund(f.from === portId ? t : port, '国库'),
        f.cash,
        '金',
        '星贸交割 ' + manifest(f),
      )
    text = '星贸交割 ' + manifest(f) + '，卖方收到 ' + f.cash + ' 金币'
  }
  const id = emit(
    port,
    f.purpose === '移民' ? '星殖' : '星贸',
    text,
    '航班 #' + f.id + ' 历时 ' + (w.tick - f.departed) + ' 季，落地余粮 ' + f.food + '。' +
      (w.macro?.provision && f.cargo.矿石 ? '星矿先入关仓，最早下季转入公仓。' : ''),
    true,
    [f.id],
  )
  if (w.macro?.provision) starOrder(w,f,id,true)
  if (t.polity.founder < 0) t.polity.founder = id
  observeCivic(w, port, {
    kind:'到港', flight:f.id, depart:f.departed, passengers:f.people.length, incoming:f.from===portId,
    result:text, food:f.food,
  })
  o.last = id
  line(w, text + '。')
}
function autonomy(w: World, t: Town, emit: Emit) {
  const o = w.orbit
  if (o.independent || w.tick - o.baseAge < 80 || (o.poll && w.tick - o.poll.tick < 64)) return
  const food = t.food >= t.pop ? 5 : -8
  const local = o.blocks.some((b) => b.type === '工厂') ? 5 : -5
  const imports = o.imports ? -3 : 0
  const reasons = '储粮 ' + food + '，本地制造 ' + local + '，母星供应 ' + imports
  const votes: ColonyVote['votes'] = []
  for (const g of households(t)) {
    const family = Math.min(...g.map((p) => p.id))
    for (const r of g) {
      if (r.age < 64) continue
      const home = r.id % 32 === 16 ? 9 : -4,
        traits = Math.floor((r.traits[4] - r.traits[3]) / 4)
      const score = food + local + imports + home + traits
      votes.push({
        id: r.id,
        name: r.name,
        family,
        yes: score > 0,
        text: '出生地 ' + home + '，性格 ' + traits + '，总分 ' + score,
      })
    }
  }
  if (!votes.length) return
  const yes = votes.filter((v) => v.yes).length,
    no = votes.length - yes
  o.independent = yes > no
  const text = o.independent ? '曙港独立成为晨星共和国' : '曙港继续接受母星管理'
  const id = emit(
    w.towns[o.port],
    '星宪',
    text,
    reasons + '。定居者赞成 ' + yes + '，反对 ' + no + '。独立后优先本地制造，双星通商保留。',
    true,
    [t.polity.founder, o.last, o.poll?.id ?? -1],
  )
  o.poll = { tick: w.tick, id, yes, no, reasons, votes }
  line(w, text + '。')
}
function sustain(w: World, t: Town, emit: Emit) {
  if (!t.pop) return
  const o = w.orbit,
    s = t.eco.stock
  const wind = w.tick % 4 === 3
  const builders = t.people.alive.filter((p) => p.age >= 64 && p.job === '生产').length
  const farmers = t.people.alive.filter((p) => p.age >= 64 && p.job === '采集').length
  const prepared = s.机件 > 0 || o.upkeep < 24
  if (++o.upkeep >= 24 && s.机件) {
    s.机件--
    o.upkeep = 0
  }
  const input = Math.min(120 - s.能量, Math.max(1, o.solar - (wind ? 3 : 0) - (prepared ? 0 : 2)))
  s.能量 += input
  const power = Math.min(s.能量, Math.ceil(o.garden / 16))
  s.能量 -= power
  t.harvest = Math.min(power * 16, o.garden, Math.floor(o.garden / 2) + farmers * 4 + (prepared ? 8 : 0))
  t.need = t.pop
  t.food += t.harvest
  const lack = Math.max(0, t.need - t.food)
  t.food = Math.min(t.capacity * 4, Math.max(0, t.food - t.need))
  const mine = Math.min(1 + builders, o.deposits, 120 - s.矿石, s.能量)
  o.deposits -= mine
  o.mined += mine
  s.矿石 += mine
  s.能量 -= mine
  const factory = o.blocks.some((b) => b.type === '工厂')
  const newPart = factory && builders > 0 && s.矿石 >= 2 && s.能量 >= 3 && s.机件 < (o.independent ? 12 : 4)
  if (newPart) {
    s.矿石 -= 2
    s.能量 -= 3
    s.机件++
  }
  o.log =
    '光伏 +' +
    input +
    '，水培用电 ' +
    power +
    '。收获 ' +
    t.harvest +
    '，需求 ' +
    t.need +
    '，采矿 ' +
    mine +
    '。' +
    (newPart ? '工厂用 2 矿石和 3 能量制成机件。' : '') +
    (prepared ? '' : '缺机件检修，设施减产。')
  t.weather = wind ? '风沙' : '晴空'
  const oldPop = t.pop
  const local: Emit = (_, k, txt, cause, perm, ids) =>
    emit(w.towns[o.port], k, '晨星 · ' + txt, cause, perm, [t.polity.founder, ...(ids ?? [])])
  live(w, t, lack, local)
  t.delta = t.pop - oldPop
  if (!t.pop) emit(w.towns[o.port], '星殖', '晨星暂时无人居住', o.log, true, [o.last])
  if (w.tick % 4 || !t.pop) return
  if (!t.people.alive.some((r) => r.id === t.polity.leader) || w.tick - t.polity.since >= 32) found(w, t)
  assembly(w, t, local)
  if (o.blocks.length < 38) {
    const type: Module | undefined = !factory
      ? '工厂'
      : o.deposits < 10
        ? '矿场'
        : o.solar < Math.ceil(o.garden / 12) + 5
          ? '光伏'
          : t.pop * 5 >= o.garden * 4 && o.garden < 185
            ? '水培'
            : undefined
    const pending = w.plans?.find((p) => p.kind === '晨星' && p.end === undefined)
    if (pending) {
      if (w.tick >= pending.due && t.pop) {
        block(w, pending.subject as Module)
        conclude(w, pending, '曙港启用' + pending.subject)
        emit(
          w.towns[pending.town],
          '落成',
          pending.result!,
          '晨星建设历时 ' + (w.tick - pending.start) + ' 季。',
          true,
          [pending.id],
        )
      }
    } else if (type && s.矿石 >= 6 && (type === '工厂' || s.机件)) {
      s.矿石 -= 6
      if (type !== '工厂') s.机件--
      if (w.progressive)
        plan(
          w,
          w.towns[o.port],
          '晨星',
          type,
          '曙港投料 6 矿石' + (type === '工厂' ? '' : '、1 机件') + '，四季后验收。',
          4,
          emit,
        )
      else block(w, type)
    }
  }
  t.capacity = Math.min(160, o.garden)
  autonomy(w, t, emit)
}

export function orbit(w: World, emit: Emit) {
  const o = w.orbit
  for (const t of w.towns) {
    const a = o.seat[t.id]
    caucus(w, t, emit)
    if (!a.outage && o.port < 0) buildPort(w, t, emit)
    if (o.customs[t.id] && !(w.macro?.provision && t.eco.receivingPaused)) {
      const amount = Math.min(o.customs[t.id], 120 - t.eco.stock.矿石)
      t.eco.stock.矿石 += amount
      o.customs[t.id] -= amount
      if (w.macro?.provision) customsCleared(w,t,amount,emit)
    }
  }
  const port = w.towns[o.port]
  if (port) {
    if (o.colony) sustain(w, o.colony, emit)
    for (const f of o.flights) {
      for (const r of f.people) {
        r.age++
        r.hunger = Math.max(0, r.hunger - 20)
        r.health = Math.min(100, r.health + 2)
      }
      f.food -= f.people.length
      if (f.due === w.tick) dock(w, f, emit)
    }
    o.flights = o.flights.filter((f) => f.due > w.tick)
    const a = o.seat[port.id],
      s = port.eco.stock
    if (!port.pop && !o.flights.length) {
      o.routeNote = '原星港无人值守，等待其他城市接手。'
      for (const t of w.towns)
        if (t.pop) {
          buildPort(w, t, emit)
          if (o.port !== port.id) {
            o.charge = 0
            break
          }
        }
    } else if (o.paused) o.routeNote = '航线暂停发射。'
    else if (a.outage) o.routeNote = '磁暴导致星港断电。'
    else if (o.charge < flightCost) {
      const arc = o.mode === '灵航' && s.灵晶 > 0
      const charge = Math.min(
        flightCost - o.charge,
        arc ? 9 : s.能量,
        a.active && a.policy === '远航' ? 9 : 5,
      )
      if (arc) s.灵晶--
      else s.能量 -= charge
      o.charge += charge
      if (charge) observeCivic(w,port,{kind:'充能',prior:o.charge-charge,amount:charge,arc})
      o.routeNote =
        '本季' +
        (arc ? '用一份灵晶' : o.mode === '灵航' ? '缺灵晶，改用电网' : '电网供能') +
        '，充能 ' +
        charge +
        '。'
    } else if (o.flights.length) o.routeNote = '等待上一航班交割。'
    else if (w.tick % 4 === 0) {
      o.routeNote = '星港已就绪。'
      launch(w, port, emit)
    }
  }
  for (const a of o.seat) if (a.outage) a.outage--
}
