import { fund, paid } from './lifeEvents'
import { dispatch } from './freight'
import { reserveTargets, reliefOffer, urgentAmount, priorityScore, protectSeller, purposeOf, pendingOre, bidResult, prepareBids, type Offer } from './provisionOrders'
import { freightLane } from './freightRoute'
import { draw, hash } from './random'
import { closed } from './industry'
import { embargo } from './social'
import { machineTask } from './orbit'
import { dispatchGrid, supplyTarget } from './macro'
import { fairOpen } from './competition'
import { coastTrade, fieldwork } from './landUse'
import { botanicalLabor, planGather, unload, backfill } from './extraction'
export { collect } from './extraction'
import { habitat, initNature, grow, settleNature, disperse, type Nature } from './ecology'
import { eras, type Town, type Labor, type World, type Emit } from './types'

export const goods = [
  '木材',
  '石料',
  '纤维',
  '草药',
  '矿石',
  '煤炭',
  '金属',
  '灵晶',
  '能量',
  '机件',
  '芯片',
] as const
export type Resource = (typeof goods)[number]
export type Good = '粮食' | Resource
type Cost = Partial<Record<Resource, number>>
type Task = '休眠' | '农务' | '演算' | '制造'
type Deal = {
  id: number
  tick: number
  partner: number
  good: Good
  quantity: number
  price: number
  woven: boolean
}
type Purpose = '水车' | '风轮' | '回收炉'
type Material = '石料' | '金属' | '灵晶'
type Invention = { id: number; name: string; material: Material }
type Loan = {
  id: number
  bank: number
  due: number
  principal: number
  rate: number
  total: number
  left: number
}
import { plan, ongoing, conclude } from './plans'
type Production = {
  labor: Labor
  units: ReturnType<typeof dispatchMachines>
  burned: number
  sky: number
  shield: boolean
  fishing: number
}
export interface Economy {
  receivingPaused?: boolean
  lines?: import('./productionLines').ProductionLine[]
  pending?: Production
  fish?: { stock: number; max: number; grew: number; caught: number }
  nature: Nature
  stock: Record<Resource, number>
  tech: Partial<Record<string, number>>
  units: { id: number; born: number; task: Task; wear: number }[]
  assembled: number
  retired: number
  inventions: Partial<Record<Purpose, Invention>>
  sails: number
  active: number
  cash: number
  credit: number
  loan: Loan | null
  borrowed: number
  freeze: number
  defaults: number
  crisisId: number
  creditNote: string
  knowledge: number
  gained: number
  trees: number
  forestMax: number
  animals: number
  herdMax: number
  ore: number
  coal: number
  spring: number
  shipping: number
  lastTrade: number
  deals: Deal[]
  foodNote: string
  generated: number
}
export const productionEffect: Readonly<Record<string,string>> = {
  耕作:'解锁梯田，工人携种、耕灌并送粮入仓',
  冶炼:'解锁炭炉，在矿层上建炉并运木，炼成金属后送仓',
  灵术:'可设林下灵圃，用林木、泉水、草药培育灵晶，并可用灵晶抵御灾害',
  蒸汽动力:'可在煤层建设蒸汽工场，用煤炭驱动机床并储能',
  灵能机:'可建灵能工场，以灵晶驱动机床',
  风电:'可在可达地块架设风轮，储能运抵后可用',
  电子计算:'可建设芯片工坊，实际投入石料、金属和能量',
  机械生命:'可建设机体装配线，用芯片、机件和能量组装机体，启用后可分选炭炉弃渣',
}
export interface Discovery {
  name: string
  era: number
  requires: string[] // all required; alternatives within an entry are separated by '|'
  people: number
  knowledge: number
  cost: Cost
  effect: string
  arcane?: boolean
}

export const discoveries: Discovery[] = [
  {
    name: '耕作',
    era: 1,
    requires: [],
    people: 4,
    knowledge: 18,
    cost: { 木材: 8, 石料: 5, 纤维: 3 },
    effect: '田地基础产量增加 35%',
  },
  {
    name: '驯养',
    era: 1,
    requires: ['耕作'],
    people: 6,
    knowledge: 20,
    cost: { 木材: 8, 草药: 4 },
    effect: '鹿食水充足时，基础繁殖率增加 4.5 个百分点',
  },
  {
    name: '文字',
    era: 1,
    requires: ['耕作'],
    people: 8,
    knowledge: 34,
    cost: { 纤维: 12, 石料: 6 },
    effect: '每季研究额外取得 1 点知识',
  },
  {
    name: '冶炼',
    era: 2,
    requires: ['耕作'],
    people: 12,
    knowledge: 50,
    cost: { 矿石: 12, 木材: 16, 石料: 15 },
    effect: '用木材与矿石冶炼金属',
  },
  {
    name: '灵术',
    era: 2,
    requires: ['耕作'],
    people: 12,
    knowledge: 39,
    cost: { 草药: 10, 灵晶: 8 },
    effect: '每季可消耗 1 灵晶抵御灾害',
    arcane: true,
  },
  {
    name: '蒸汽动力',
    era: 3,
    requires: ['冶炼', '文字'],
    people: 16,
    knowledge: 95,
    cost: { 金属: 15, 煤炭: 14 },
    effect: '燃煤供能，用金属和能量制造机件',
  },
  {
    name: '灵能机',
    era: 3,
    requires: ['冶炼', '灵术', '文字'],
    people: 16,
    knowledge: 86,
    cost: { 金属: 13, 灵晶: 16 },
    effect: '灵晶供能，用金属和能量制造机件',
    arcane: true,
  },
  {
    name: '风电',
    era: 3,
    requires: ['蒸汽动力|灵能机'],
    people: 18,
    knowledge: 65,
    cost: { 机件: 8, 纤维: 18 },
    effect: '每季获得 12 至 30 能量',
  },
  {
    name: '电子计算',
    era: 3,
    requires: ['蒸汽动力|灵能机'],
    people: 20,
    knowledge: 138,
    cost: { 机件: 12, 金属: 10, 能量: 12 },
    effect: '消耗金属、石料与能量制造芯片',
  },
  {
    name: '机械生命',
    era: 4,
    requires: ['电子计算'],
    people: 22,
    knowledge: 190,
    cost: { 芯片: 6, 机件: 16, 能量: 24 },
    effect: '启用首台机械，后续个体可自主制造',
  },
]
export const unitCost: Cost = { 芯片: 2, 机件: 4, 能量: 10 }
export const unitLimit = 48
export const reserve = 120
const prices: Record<Good, number> = {
  粮食: 1,
  木材: 2,
  石料: 2,
  纤维: 2,
  草药: 3,
  矿石: 3,
  煤炭: 3,
  金属: 6,
  灵晶: 5,
  能量: 2,
  机件: 8,
  芯片: 12,
}
export const known = (e: Economy, name: string) => e.tech[name] !== undefined
function path(e: Economy, entry: string) {
  return entry.split('|').find((name) => known(e, name))
}
function available(w: World, t: Town, d: Discovery) {
  return (!d.arcane || w.setup.magic) && !known(t.eco, d.name) && d.requires.every((r) => path(t.eco, r))
}
export function requirements(t: Town, d: Discovery): string[] {
  const e = t.eco
  const missing = d.requires.filter((r) => !path(e, r)).map((r) => r.replace('|', '或'))
  if (t.pop < d.people) missing.push(`人口 ${d.people - t.pop}`)
  if (!t.food) missing.push('余粮')
  if (e.knowledge < d.knowledge * (t.effort ?? 1))
    missing.push(`知识 ${d.knowledge * (t.effort ?? 1) - e.knowledge}`)
  for (const k of goods) {
    const short = (d.cost[k] ?? 0) - e.stock[k]
    if (short > 0) missing.push(k + ' ' + short)
  }
  return missing
}

export function initEco(w: World, t: Town): Economy {
  const { forestMax, herdMax, rocks } = habitat(w, t)
  // Regional geology extends beyond the village's agricultural catchment.
  const belt = (t.id + hash(w.seed)) % 4
  const stock = {
    木材: 0,
    石料: 0,
    纤维: 0,
    草药: 0,
    矿石: 0,
    煤炭: 0,
    金属: 0,
    灵晶: 0,
    能量: 0,
    机件: 0,
    芯片: 0,
  }
  return {
    stock,
    nature: initNature(w, t),
    tech: {},
    units: [],
    assembled: 0,
    retired: 0,
    inventions: {},
    sails: 0,
    active: 0,
    // Founders bring their share of the parent treasury. No new money is minted.
    cash: t.id < 4 ? 240 : 0,
    knowledge: 0,
    gained: 0,
    credit: 70,
    loan: null,
    borrowed: 0,
    freeze: 0,
    defaults: 0,
    crisisId: -1,
    creditNote: '暂无借款记录。',
    trees: forestMax,
    forestMax,
    animals: herdMax,
    herdMax,
    ore: 60 + rocks * 12 + (belt < 2 ? 980 : 0),
    coal: belt % 2 ? 640 : 0,
    spring: w.setup.magic && !(belt % 2) ? 1 : 0,
    shipping: 0,
    lastTrade: -1,
    deals: [],
    foodNote: '建村时居民携入粮食。',
    generated: 0,
  }
}

export function gift(w: World, t: Town, power: '矿脉' | '灵泉'): string {
  if (power === '矿脉') {
    t.eco.ore += 360
    t.eco.coal += 240
    if (w.flow) {
      const k = backfill(w, t, 360, 240)
      return (
        '在 (' +
        (k % w.map.width) +
        ', ' +
        Math.floor(k / w.map.width) +
        ') 补入矿石 360 和煤炭 240，下次开工可采。'
      )
    }
    return '地下新增矿石 360 和煤炭 240，生产者可逐季开采。'
  }
  if (!w.setup.magic) throw Error('这个世界没有魔法')
  t.eco.spring++
  return '新增一眼灵泉，每季可采集 2 枚灵晶。'
}

function pay(e: Economy, cost: Cost) {
  for (const k of goods) if (e.stock[k] < (cost[k] ?? 0)) return false
  for (const k of goods) e.stock[k] -= cost[k] ?? 0
  return true
}

// Power is dispatched before autonomous tasks. Priority rotates during shortages.
function dispatchMachines(w: World, t: Town) {
  const e = t.eco,
    s = e.stock
  if ((w.orbit?.seat[t.id]?.outage ?? 0) > 0) {
    e.active = e.generated = 0
    for (const u of e.units) u.task = '休眠'
    return { 农务: 0, 演算: 0, 制造: 0, 休眠: e.units.length }
  }
  const demand = Math.min(reserve - s.能量, Math.max(0, 64 + t.machines - s.能量))
  const wind =
    [21, 12, 30, 24][w.tick % 4] + (e.inventions.风轮 ? 8 : 0) + (e.sails ? 5 : 0) + variants(e, '金属') * 2
  const physical = w.flow?.transitions && t.id !== 16
  e.generated = !physical && known(e, '风电') ? Math.min(demand, wind) : 0
  for (const [tech, fuel, value] of [
    ['灵能机', '灵晶', 10],
    ['蒸汽动力', '煤炭', 8],
  ] as const) {
    if (physical || !known(e, tech)) continue
    const burn = Math.min(s[fuel], 4, Math.floor((demand - e.generated) / value))
    s[fuel] -= burn
    e.generated += burn * value
  }
  s.能量 += e.generated
  e.active = Math.min(s.能量, e.units.length)
  s.能量 -= e.active
  const counts = { 农务: 0, 演算: 0, 制造: 0, 休眠: 0 }
  for (let i = 0; i < e.units.length; i++) {
    const unit = e.units[(i + w.tick) % e.units.length]
    unit.task =
      i >= e.active
        ? '休眠'
        : (machineTask(w, t, unit.id) ??
          (t.food < t.pop && i % 3 !== 2 ? '农务' : i % 2 === 0 && t.machines < unitLimit ? '制造' : '演算'))
    counts[unit.task]++
    if (unit.task !== '休眠') unit.wear++
  }
  return counts
}

function industry(t: Town, workers: number, delivered = false, physical = false) {
  if (!workers) return
  const e = t.eco,
    s = e.stock
  const loads = Math.ceil(workers / 2)
  if (!delivered) {
    const mine = Math.min(loads, e.ore, Math.max(0, reserve - s.矿石))
    const coal = Math.min(loads, e.coal, Math.max(0, reserve - s.煤炭))
    e.ore -= mine
    e.coal -= coal
    s.矿石 += mine
    s.煤炭 += coal
    e.nature.flow.extraction = mine + coal
  }
  s.石料 = Math.min(reserve, s.石料 + loads)
  if (physical) return
  if (known(e, '冶炼')) {
    const metal = Math.min(s.矿石, s.木材, loads, Math.max(0, 36 - s.金属))
    s.矿石 -= metal
    s.木材 -= metal
    s.金属 += metal
    e.nature.flow.foundry = metal
  }
  if (known(e, '蒸汽动力') || known(e, '灵能机')) {
    const parts = Math.min(s.金属, Math.floor(s.能量 / 2), loads, Math.max(0, 20 - s.机件))
    s.金属 -= parts
    s.能量 -= parts * 2
    s.机件 += parts
  }
  if (known(e, '电子计算')) {
    const chips = Math.min(s.石料, s.金属, Math.floor(s.能量 / 3), loads, Math.max(0, 8 - s.芯片))
    s.石料 -= chips
    s.金属 -= chips
    s.能量 -= chips * 3
    s.芯片 += chips
  }
}

function retire(t: Town, emit: Emit) {
  const e = t.eco
  const worn = e.units.filter((u) => u.wear >= 320)
  if (!worn.length) return
  const recovered = worn.length * (e.inventions.回收炉 ? 6 : 5)
  const deposit = Math.min(recovered, reserve - e.stock.金属)
  e.stock.金属 += deposit
  e.ore += recovered - deposit
  e.units = e.units.filter((u) => u.wear < 320)
  e.retired += worn.length
  t.machines -= worn.length
  const ids = worn.map((u) => '#' + u.id).join('、')
  emit(
    t,
    '机械',
    t.name + '回收 ' + worn.length + ' 台机械',
    ids + ' 服役满 320 季。回收金属 ' + deposit + '，回填矿区 ' + (recovered - deposit) + '。',
    false,
    [e.tech['机械生命']!, e.inventions.回收炉?.id ?? -1],
  )
}

function variants(e: Economy, material: Material) {
  return Object.values(e.inventions).filter((v) => v?.material === material).length
}
export function produce(w: World, t: Town, labor: Labor, emit: Emit): void {
  const e = t.eco,
    s = e.stock,
    g = labor.采集
  const openingOre = e.ore
  retire(t, emit)
  if (w.flow && t.id !== 16 && e.ore > openingOre) backfill(w, t, e.ore - openingOre)
  const fuel = s.煤炭
  const units = dispatchMachines(w, t)
  if (w.macro && t.id < 16) dispatchGrid(w, t, emit)
  const burned = fuel - s.煤炭
  const season = w.tick % 4
  const weather = draw(w, 100)
  const bad = w.setup.climate === '严酷' ? 35 : 13
  const hazard = t.drought > 0 || weather < bad
  const shield = hazard && known(e, '灵术') && s.灵晶 > 0
  if (shield) s.灵晶--
  t.weather = t.drought
    ? '干旱'
    : hazard
      ? season === 3
        ? '严寒'
        : weather % 2
          ? '干旱'
          : '暴雨'
      : weather >= 80
        ? '风调雨顺'
        : '天候平稳'
  const sky = hazard ? (shield ? 83 : t.drought ? 26 : 54) : weather >= 80 ? 119 : 100
  grow(w, t, labor)
  const production = { labor, units, burned, sky, shield, fishing: 0 }
  if (w.flow && t.id !== 16) {
    const equipped = t.pop > 0 && (w.industry?.cities[t.id]?.supplies ?? 0) > 0
    const loads = Math.ceil((labor.生产 + units.制造 * 2 + (equipped ? 2 : 0)) / 2)
    const space = Math.max(t.pop, t.capacity) * 4 + t.pop - t.food - e.nature.flow.hunt * 3 - units.农务 * 5
    production.fishing = planGather(w, t, loads, units.制造 > 0, g, space)
    if (w.flow.community)
      production.labor = { ...labor, 采集: Math.max(0, g - botanicalLabor(w, t)) }
    e.pending = production
    t.harvest = e.shipping = e.gained = 0
    t.need = t.pop
    e.foodNote = w.flow.personal
      ? '渔获和猎物由居民各自运回，粮仓随到随收。'
      : '本季作业正在进行，第 12 刻结算收获。'
    return
  }
  finishProduction(w, t, emit, production)
}

export function deliver(w: World, emit: Emit) {
  if (w.flow?.phase !== 12) return
  for (const t of w.towns) {
    if (!t.eco.pending) continue
    const fish = unload(w, t)
    finishProduction(w, t, emit, t.eco.pending, fish)
    delete t.eco.pending
  }
}

function finishProduction(w: World, t: Town, emit: Emit, p: Production, landed?: number) {
  const { labor, units, burned, sky, shield } = p
  const season = w.tick % 4,
    e = t.eco,
    s = e.stock,
    g = labor.采集
  const { hunt } = e.nature.flow
  const fieldPlants = !!w.flow?.community && t.id !== 16
  if (!fieldPlants) {
    s.纤维 = Math.min(reserve, s.纤维 + Math.ceil(g / 6))
    s.草药 = Math.min(reserve, s.草药 + Math.ceil((g * e.trees) / e.forestMax / 9))
  }
  const physical = !!w.flow?.transitions && t.id !== 16
  if (g > 0 && !(physical && known(e,'灵术'))) s.灵晶 = Math.min(reserve, s.灵晶 + 2 * e.spring)
  const equipped = t.pop > 0 && (w.industry?.cities[t.id]?.supplies ?? 0) > 0
  const ore = e.ore,
    coal = e.coal
  industry(t, labor.生产 + units.制造 * 2 + (equipped ? 2 : 0), landed !== undefined, physical)
  settleNature(w, t, labor, emit, burned)
  const personal = !!w.flow?.personal && t.id !== 16 && landed !== undefined
  // Early catches are already in t.food. Leave room for the actual remaining manifests.
  const fieldReserve = personal
    ? (w.landUse ?? []).reduce((n, task) => {
        if (task.tick !== w.tick || task.town !== t.id || !task.crew) return n
        for (const member of task.crew) {
          if (member.status !== '待采' && member.status !== '在途') continue
          for (const c of member.cargo) if (c.good === '粮食') n += c.amount
        }
        return n
      }, 0)
    : hunt * 3
  const space = Math.max(t.pop, t.capacity) * 4 + t.pop - t.food - fieldReserve - units.农务 * 5
  const fish =
    landed !== undefined
      ? { food: landed, labor: p.fishing }
      : w.living
        ? fieldwork(w, t, ore - e.ore, coal - e.coal, g, space)
        : undefined
  const catchFood = fish?.food ?? 0
  const fieldLabor = g - (fish?.labor ?? 0)
  const base = Math.round(fieldLabor * 2.5 + labor.生产 * 1.2 + labor.贸易 * 0.3 + labor.守护 * 0.5)
  const farming =
    (!physical && known(e, '耕作') ? 135 : 100) + (e.inventions.水车 ? 9 : 0) + (e.sails ? 5 : 0) + variants(e, '石料') * 2
  if (e.sails) e.sails--
  const field = Math.min((t.capacity * w.setup.limit) / 500, base)
  const climate = [99, 115, 151, 58][season]
  const blessing = t.blessing ? 130 : 100
  const potential = Math.round(
    (((field * farming * climate * t.fertility * sky * blessing) / 1e10) * e.nature.multiplier) / 100,
  )
  const room = space - catchFood
  const crops = Math.min(potential, Math.max(0, room))
  const flax = fieldPlants ? 0 : Math.min(reserve - s.纤维, Math.floor((potential - crops) / 12))
  s.纤维 += flax
  const newFood = crops + (personal ? 0 : hunt * 3) + units.农务 * 5 + catchFood
  t.harvest = (personal ? t.harvest : 0) + newFood
  t.need = t.pop
  t.food += newFood
  e.foodNote =
    `田地基数 ${field}，农法 ${farming}% × 季节 ${climate}% × 肥力 ${t.fertility}% × 天候 ${sky}%` +
    (shield ? '（灵术抵灾）' : '') +
    (t.blessing ? ' × 繁荣 130%' : '') +
    ` × 生态 ${e.nature.multiplier}%` +
    (e.nature.flow.conserved ? '（休养山林）' : '') +
    (personal
      ? `。田地产粮 ${crops}，机械 ${units.农务 * 5}。渔获和猎物按个人到仓时间计入。`
      : `。田地产粮 ${crops}，狩猎 ${hunt * 3}，机械 ${units.农务 * 5}。`) +
    (catchFood ? `另有近海渔获 ${catchFood} 份。` : '') +
    (crops < potential ? (fieldPlants ? `按仓容减种 ${potential - crops} 份。` : `按仓容减种 ${potential - crops} 份，兼作纤维 ${flax}。`) : '')
  e.gained =
    Math.round(Math.sqrt(labor.研究)) +
    units.演算 +
    (known(e, '文字') ? 1 : 0) +
    variants(e, '灵晶') +
    e.nature.flow.study
  e.knowledge += e.gained
  e.shipping = closed(w, t) ? 0 : Math.ceil((3 * labor.贸易 + (equipped ? 2 : 0)) * (e.credit < 50 ? 0.5 : 1))
}

function quantity(t: Town, k: Good) {
  return k === '粮食' ? t.food : t.eco.stock[k]
}
function transfer(t: Town, k: Good, n: number) {
  if (k === '粮食') {
    t.food += n
    t.eco.foodNote += n > 0 ? `购粮 ${n}。` : `售粮 ${-n}。`
  } else t.eco.stock[k] += n
}
function targets(w: World, t: Town) {
  const e = t.eco
  const wanted: Partial<Record<Good, number>> = w.macro?.provision ? reserveTargets(w,t) : { 粮食: t.need }
  // Real purchases only. Food has first claim, then a city in prolonged
  // shortage can order enough energy for one limited restart.
  const power = w.macro && supplyTarget(w, t)
  if (power) wanted.能量 = power
  for (const d of discoveries) {
    if (!available(w, t, d) || t.pop < d.people) continue
    for (const k of goods) if (d.cost[k]) wanted[k] = Math.max(wanted[k] ?? 0, d.cost[k]!)
  }
  if (t.era >= 2 && e.ore === 0 && e.stock.金属 < 8 && t.machines < unitLimit)
    wanted.矿石 = Math.max(w.macro?.provision ? 8 - pendingOre(w,t) : 8, wanted.矿石 ?? 0)
  if (t.era >= 3 && e.stock.能量 < 10) {
    if (known(e, '蒸汽动力') && !e.coal) wanted.煤炭 = Math.max(4, wanted.煤炭 ?? 0)
    if (known(e, '灵能机') && !e.spring) wanted.灵晶 = Math.max(4, wanted.灵晶 ?? 0)
  }
  return wanted
}

export const interest = (t: Town) => 5 + Math.ceil((100 - t.eco.credit) / 5)

export function repay(w: World, t: Town, amount: number) {
  const debt = t.eco.loan
  if (!debt) return
  const payment = Math.min(amount, debt.left, t.eco.cash)
  t.eco.cash -= payment
  w.towns[debt.bank].eco.cash += payment
  if (w.living) paid(w, fund(t, '国库'), fund(w.towns[debt.bank], '国库'), payment, '金', '公库还款')
  debt.left -= payment
}
function settle(w: World, t: Town, emit: Emit) {
  const e = t.eco
  const debt = e.loan
  if (!debt) return
  if (w.tick < debt.due && debt.left) return
  repay(w, t, e.cash)
  const bank = w.towns[debt.bank]
  const note = `借自${bank.name}，本金 ${debt.principal}，本息合计 ${debt.total} 币，已还 ${debt.total - debt.left} 币。`
  const links = w.events.some((entry) => entry.id === debt.id) || e.borrowed === 1 ? [debt.id] : []
  e.loan = null
  if (debt.left === 0) {
    e.credit = Math.min(100, e.credit + 8)
    e.freeze = w.tick + 24
    e.creditNote = note + '信用升至 ' + e.credit + '。'
    emit(t, '借贷', t.name + '还清借款', e.creditNote, false, links)
  } else {
    const penalty = 25 + Math.ceil((55 * debt.left) / debt.total)
    t.polity.unity = Math.max(0, t.polity.unity - penalty)
    bank.polity.relations[t.id] = t.polity.relations[bank.id] = Math.max(
      -100,
      t.polity.relations[bank.id] - 25,
    )
    e.defaults++
    e.credit = Math.max(0, e.credit - 35)
    e.freeze = w.tick + 96
    e.creditNote =
      note +
      `到期违约，核销 ${debt.left} 币债权。信用降至 ${e.credit}，凝聚力减少 ${penalty}，双边关系下降 25，暂停借款至少 96 季。`
    e.crisisId = emit(t, '金融危机', t.name + '债务违约，公库告急', e.creditNote, true, links)
  }
}
function creditor(w: World, t: Town, active: Town[]) {
  const e = t.eco
  if (e.loan || w.tick < e.freeze || e.credit < 55 || w.towns.some((v) => v.eco.loan?.bank === t.id)) return
  // Require 4/3 of average founding capital per city after expansion.
  const threshold = Math.ceil(1280 / Math.max(4, active.length))
  let lender: Town | undefined
  for (const v of active) {
    if (
      v === t ||
      v.eco.cash < threshold ||
      embargo(w, t, v) ||
      v.eco.loan ||
      t.polity.contacts[v.id] < 2 ||
      Math.min(t.polity.relations[v.id], v.polity.relations[t.id]) < 15
    )
      continue
    if (!lender || v.eco.cash > lender.eco.cash) lender = v
  }
  return lender
}
function borrow(w: World, t: Town, bank: Town, g: Good, amount: number, emit: Emit) {
  const e = t.eco,
    rate = interest(t)
  const total = amount + Math.ceil((amount * rate) / 100)
  e.cash += amount
  bank.eco.cash -= amount
  if (w.living) paid(w, fund(bank, '国库'), fund(t, '国库'), amount, '金', '公库借贷')
  e.borrowed++
  e.creditNote = `为购买${g}借入 ${amount} 币。双边关系 ${t.polity.relations[bank.id]}，信用 ${e.credit}，四年单利 ${rate}%，到期共还 ${total} 币。`
  const id = emit(
    t,
    '借贷',
    t.name + '向' + bank.name + '借入 ' + amount + ' 币',
    e.creditNote,
    e.borrowed === 1,
    [t.polity.anchor, bank.polity.anchor],
  )
  e.loan = { id, bank: bank.id, principal: amount, rate, total, left: total, due: w.tick + 16 }
}

export function trade(w: World, emit: Emit): void {
  if (w.flow && w.flow.phase !== 12) return
  disperse(w, emit)
  for (const t of w.towns) settle(w, t, emit)
  const active = w.towns.filter((t) => t.pop && !closed(w, t))
  if (active.length < 2) return
  const wanted = w.towns.map((t) => targets(w, t))
  // Rotate market priority and fill at most one buy order per town per season.
  for (let i = 0; i < active.length; i++) {
    const buyer = active[(i + w.tick) % active.length]
    const be = buyer.eco
    const pending = w.flow?.shipments.filter((s) => s.to === buyer.id)
    if (w.macro?.provision && pending) prepareBids(w,buyer,wanted[buyer.id],pending)
    if (pending && (pending.length >= 2 || pending.some((s) => s.start === (w.tick - 1) * 24 + 12))) continue
    if (w.macro?.provision && !pending?.some(s => s.good === '粮食')) {
      const aid = reliefOffer(w,buyer,active)
      if (aid) {
        dispatch(w,aid.seller,buyer,'粮食',aid.n,0,false,aid.lane!,emit,'济粮')
        bidResult(w,buyer,'粮食',aid.seller.name+'无偿送出 '+aid.n+' 份')
        if (be.stock.矿石<(wanted[buyer.id].矿石??0) && !pending?.some(s=>s.good==='矿石'))
          bidResult(w,buyer,'矿石','优先接收济粮，本季未再下单')
        continue
      }
    }
    const orders: { k: Good; woven: boolean }[] = []
    for (const k of Object.keys(wanted[buyer.id]) as Good[])
      if (wanted[buyer.id][k]! > quantity(buyer, k)) orders.push({ k, woven: false })
    if ((known(be, '文字') || w.flow) && be.cash >= 40 && be.stock.纤维 >= 6 && !be.sails)
      orders.push({ k: '纤维', woven: true })
    if (!orders.length) continue
    const bank = be.cash < 12 ? creditor(w, buyer, active) : undefined
    if (!be.cash && !bank) {
      if (w.macro?.provision) for(const {k} of orders) if(!pending?.some(s=>s.good===k))
        bidResult(w,buyer,k,'国库无现款，也无可用信贷')
      continue
    }
    const exports = bank
      ? be.deals.reduce(
          (n, d) => n + (w.tick - d.tick <= 16 && d.quantity < 0 ? -d.quantity * d.price : 0),
          0,
        )
      : 0
    market: for (const { k, woven } of orders) {
      if (pending?.some((s) => s.good === k)) continue
      const target = woven ? 6 : wanted[buyer.id][k]!
      const short = woven ? 6 : target - quantity(buyer, k)
      if (short <= 0) continue
      const limit = Math.min(48, Math.max(!be.borrowed && k === '粮食' ? 24 : 0, Math.floor(exports / 2)))
      const stocking = w.macro?.provision && ((k === '粮食' && buyer.food >= buyer.need) ||
        (k === '矿石' && buyer.eco.stock.矿石 >= 4 && !!purposeOf(w,buyer,k)))
      const budget = stocking ? Math.max(0,be.cash-8) : be.cash + (bank ? Math.min(bank.eco.cash, limit) : 0)
      if (!budget) {
        if(w.macro?.provision) bidResult(w,buyer,k,stocking?'须留 8 金应急，暂停额外采购':'没有可用的采购预算')
        continue
      }
      const urgency = urgentAmount(w,buyer,k)
      let best: Offer | undefined
      let partner=false, surplus=false, capacity=false, affordable=false
      for (const seller of active) {
        if (
          seller === buyer ||
          embargo(w, buyer, seller) ||
          !seller.pop ||
          buyer.polity.relations[seller.id] < -50 ||
          seller.polity.relations[buyer.id] < -50
        )
          continue
        partner=true
        const floor =
          k === '粮食'
            ? 2 * seller.need
            : Math.max(wanted[seller.id][k] ?? 0, k === '能量' ? seller.machines : 3)
        const spare = quantity(seller, k) - (w.macro?.provision ? protectSeller(w,seller,k,floor) : floor)
        if (spare <= 0) continue
        surplus=true
        if(be.shipping+seller.eco.shipping>0) capacity=true
        // Local textile guilds charge less when they have less currency in reserve.
        const price = woven
          ? 2 + Math.min(3, Math.floor(seller.eco.cash / 120))
          : Math.max(1, prices[k] + (short > spare ? 1 : spare > 2 * target ? -1 : 0))
        const n = Math.min(short, spare, be.shipping + seller.eco.shipping, Math.floor(budget / price))
        if(n>0) affordable=true
        if (woven && n !== 6) continue
        // An active fair wins a price tie. It cannot evade an embargo,
        // underbid a cheaper seller, duplicate inventory or extend credit.
        const priority = w.macro && best && price === best.price
          ? Number(fairOpen(w, buyer, seller)) - Number(fairOpen(w, buyer, best.seller)) : 0
        if (urgency && n > 0 && w.flow) {
          const lane = freightLane(w,seller,buyer)
          if (!lane) continue
          const candidate = { seller,n,price,spare,lane }
          const diff = best ? priorityScore(candidate,urgency) - priorityScore(best,urgency) : 1
          if (diff) {
            if (diff > 0) best = candidate
            continue
          }
        }
        if (
          n > 0 &&
          (!best ||
            price < best.price ||
            (price === best.price && (priority > 0 || (priority === 0 &&
              (n > best.n || (n === best.n && seller.eco.cash < best.seller.eco.cash))))))
        ) {
          const lane = w.flow ? freightLane(w, seller, buyer) : undefined
          if (w.flow && (!lane || (woven && !known(be, '文字') && !lane.sea))) continue
          best = { seller, n, price, spare, lane }
        }
      }
      if (!best) {
        if(w.macro?.provision) bidResult(w,buyer,k,!partner?'没有互通的贸易伙伴':!surplus?'贸易伙伴没有可出售的余量':
          !capacity?'双方本季运力已用尽':!affordable?'可用预算不足以购买一份':'有货，但没有通行的运输路线')
        continue
      }
      const { seller, n, price, spare } = best
      const funded = bank && be.cash < price * n
      if (funded) borrow(w, buyer, bank, k, price * n - be.cash, emit)
      if (w.flow) {
        dispatch(w, seller, buyer, k, n, price, woven, best.lane!, emit, purposeOf(w,buyer,k))
        if (w.macro?.provision) {
          bidResult(w,buyer,k,'向'+seller.name+'订 '+n+' 份，托管 '+price*n+' 金')
          if (k==='粮食' && be.stock.矿石<(wanted[buyer.id].矿石??0) && !pending?.some(s=>s.good==='矿石'))
            bidResult(w,buyer,'矿石','本季先买粮，未再下单')
        }
        break market
      }
      transfer(buyer, k, n)
      transfer(seller, k, -n)
      if (woven) {
        be.stock.纤维 -= 12
        be.sails = 8
      }
      be.cash -= price * n
      seller.eco.cash += price * n
      if (w.living)
        paid(w, fund(buyer, '国库'), fund(seller, '国库'), price * n, '金', '购' + k + ' ' + n + ' 份')
      if (!seller.eco.loan && seller.eco.credit < 70)
        seller.eco.credit = Math.min(70, seller.eco.credit + Math.ceil((price * n) / 4))
      repay(w, seller, price * n)
      const used = Math.min(be.shipping, n)
      be.shipping -= used
      seller.eco.shipping -= n - used
      const id = emit(
        buyer,
        '贸易',
        `${buyer.name}向${seller.name}买入${k} ${n}` + (woven ? ' 合织帆材' : ''),
        woven
          ? `按织坊报价 ${price} 支付 ${price * n} 币。本地和异地各用纤维 6，合织的帆可用 8 季，农法系数加 5 个百分点，风电每季最多多产 5。`
          : `买方缺额 ${short}，卖方可售 ${spare}。按供需从基价 ${prices[k]} 调为 ${price}，成交 ${n}，支付 ${price * n} 币。`,
        false,
        [
          buyer.polity.anchor,
          seller.polity.anchor,
          woven ? be.tech['文字']! : -1,
          funded ? be.loan!.id : -1,
        ].filter((v) => v >= 0),
      )
      const book = (t: Town, other: Town, amount: number) => {
        t.polity.contacts[other.id]++
        t.eco.lastTrade = id
        t.eco.deals.push({ id, tick: w.tick, good: k, partner: other.id, quantity: amount, price, woven })
        if (t.eco.deals.length > 8) t.eco.deals.shift()
      }
      book(buyer, seller, n)
      book(seller, buyer, -n)
      if (w.living) coastTrade(w, seller, buyer, id, k, n, price * n)
      break market
    }
  }
}

export function costLabel(cost: Cost) {
  return Object.entries(cost)
    .map(([k, n]) => k + ' ' + n)
    .join('、')
}
export const purposes: Record<Purpose, { base: string; cost: Cost; effect: string }> = {
  水车: { base: '文字', cost: { 木材: 18, 纤维: 8 }, effect: '农法系数增加 9 个百分点' },
  风轮: { base: '风电', cost: { 木材: 12, 纤维: 22 }, effect: '风电每季最多增加 8 能量' },
  回收炉: { base: '机械生命', cost: { 石料: 20, 能量: 16 }, effect: '每台机械退役时多回收 1 金属' },
}
export const materials: Record<Material, { base: string; title: string; effect: string }> = {
  石料: { base: '耕作', title: '石制', effect: '农法系数增加 2 个百分点' },
  金属: { base: '冶炼', title: '合金', effect: '风电每季最多增加 2 能量' },
  灵晶: { base: '灵术', title: '灵晶', effect: '每季多获得 1 知识' },
}
// Try only recipes whose components have been discovered. Choose a material
// by availability, local geology and the most immediate production bottleneck.
function invent(w: World, t: Town, emit: Emit) {
  const e = t.eco
  if (!t.food || e.knowledge < 64 || Object.keys(e.inventions).length === 3) return
  for (const p of Object.keys(purposes) as Purpose[]) {
    const spec = purposes[p]
    if (e.inventions[p] || !known(e, spec.base)) continue
    let best: { material: Material; score: number; cost: Cost } | undefined
    for (const m of Object.keys(materials) as Material[]) {
      if (!known(e, materials[m].base)) continue
      const cost = { ...spec.cost, [m]: (spec.cost[m] ?? 0) + 6 }
      if (goods.some((k) => e.stock[k] < (cost[k] ?? 0))) continue
      const score =
        Math.min(12, e.stock[m]) +
        (m === '石料'
          ? t.food < t.pop * 2
            ? 10
            : 0
          : m === '金属'
            ? e.active < t.machines || p === '风轮'
              ? 9
              : e.ore > 300
                ? 3
                : 0
            : e.spring
              ? 5
              : 1)
      if (!best || score > best.score) best = { material: m, score, cost }
    }
    if (!best) continue
    const { material, cost } = best
    const component = materials[material]
    pay(e, cost)
    e.knowledge -= 64
    const name = component.title + p
    const id = emit(
      t,
      '发明',
      t.name + '发明' + name,
      '结合' +
        spec.base +
        '与' +
        component.base +
        '。按库存、供能与粮食压力选用' +
        material +
        '，投入知识 64、' +
        costLabel(cost) +
        '。' +
        spec.effect +
        '，' +
        component.effect +
        '。',
      true,
      [e.tech[spec.base]!, e.tech[component.base]!, w.catalysts[t.id]],
    )
    e.inventions[p] = { name, id, material }
    return
  }
}

export function assemble(w: World, t: Town) {
  t.machines++
  t.eco.units.push({ id: ++t.eco.assembled, born: w.tick, task: '休眠', wear: 0 })
}
export function develop(w: World, t: Town, emit: Emit): void {
  const pending = ongoing(w, t.id, '研究')
  const e = t.eco
  if (t.food > 0)
    for (const d of discoveries) {
      if (pending && (pending.subject !== d.name || w.tick < pending.due || t.pop < d.people)) continue
      if (
        !pending &&
        (!available(w, t, d) ||
          t.pop < d.people ||
          e.knowledge < d.knowledge * (t.effort ?? 1) ||
          !pay(e, d.cost))
      )
        continue
      if (!pending) {
        e.knowledge -= d.knowledge * (t.effort ?? 1)
        if (w.progressive) {
          plan(
            w,
            t,
            '研究',
            d.name,
            '投入知识 ' +
              d.knowledge * (t.effort ?? 1) +
              ' 和' +
              costLabel(d.cost) +
              '。试验两季，需余粮和至少 ' +
              d.people +
              ' 位居民才能推广。',
            2,
            emit,
          )
          return
        }
      } else {
        if(w.flow?.community && t.id!==16 && productionEffect[d.name] &&
          !t.eco.lines?.some(l=>l.tech===d.name && l.school?.qualified!==undefined)) continue
        conclude(w, pending, '已推广 · ' + d.effect)
      }
      const unlock = t.era < d.era
      t.era = Math.max(t.era, d.era)
      const parents = d.requires.map((r) => e.tech[path(e, r)!]!)
      if (pending) parents.push(pending.id)
      const deal = e.deals
        .slice()
        .reverse()
        .find((x) => !x.woven && x.quantity > 0 && x.good in d.cost)
      if (deal && w.events.some((item) => item.id === deal.id)) parents.push(deal.id)
      if (w.catalysts[t.id] >= 0) parents.push(w.catalysts[t.id])
      const source = d.requires.map((r) => path(e, r)).join('、')
      e.tech[d.name] = emit(
        t,
        '科技',
        t.name + '掌握' + d.name + (unlock ? '，进入' + eras[t.era] + (t.era === 2 ? '' : '时代') : ''),
        (source ? '已有' + source + '。' : '') +
          `余粮 ${t.food}，人口 ${t.pop}，投入知识 ${d.knowledge * (t.effort ?? 1)} 和${costLabel(d.cost)}。` +
          (w.flow?.transitions && t.id !== 16 && productionEffect[d.name] ? productionEffect[d.name] : d.effect) +
          '。',
        true,
        parents,
      )
      if (d.name === '机械生命' && !(w.flow?.transitions && t.id !== 16)) assemble(w, t)
      return
    }
  invent(w, t, emit)
  if (w.flow?.transitions && t.id !== 16) return
  const restart = t.era === 4 && !t.machines && t.pop > 0
  if ((restart || e.units.some((u) => u.task === '制造')) && t.machines < unitLimit && pay(e, unitCost)) {
    assemble(w, t)
    emit(
      t,
      '机械',
      t.name + '装配第 ' + e.assembled + ' 台机械',
      (restart ? '村民重启装配，消耗' : '制造个体消耗') + costLabel(unitCost) + '，新个体下季参与任务分配。',
      false,
      [e.tech['机械生命']!],
    )
  }
}

export function checkEco(w: World, t: Town): void {
  const e = t.eco
  function check(value: boolean) {
    if (!value) throw new Error('资源、科技或机械记录有误')
  }
  function integer(n: number, min = 0, max = Number.MAX_SAFE_INTEGER) {
    check(Number.isSafeInteger(n) && n >= min && n <= max)
  }
  check(!!e && !!e.stock && !!e.tech && !Array.isArray(e.tech) && typeof e.tech === 'object')
  for (const k of goods) integer(e.stock[k], 0, reserve)
  for (const value of [e.knowledge, e.gained, e.shipping, e.ore, e.coal, e.spring, e.cash]) integer(value)
  integer(e.forestMax, 24, 508)
  integer(e.herdMax, 18, 139)
  integer(e.trees, 0, e.forestMax)
  integer(e.animals, 0, e.herdMax)
  const n = e.nature
  for (const v of [n.water, n.soil, n.pollution]) integer(v, 0, 100)
  integer(n.grass, 0, n.grassMax)
  integer(n.wolves, 0, n.wolfMax)
  integer(n.wet, 0, 4)
  integer(n.multiplier, 40, 110)
  integer(n.trend.length, 1, 16)
  for (const v of [n.deerBirth, n.wolfBirth, n.deerDeath, n.wolfDeath]) integer(v, 0, 999)
  integer(e.generated, 0, reserve)
  integer(e.lastTrade, -1, w.nextId - 1)
  integer(e.crisisId, -1, w.nextId - 1)
  integer(e.credit, 0, 100)
  integer(e.borrowed)
  integer(e.defaults, 0, e.borrowed)
  if (e.loan) {
    integer(e.loan.principal, 1, 48)
    integer(e.loan.bank, 0, w.towns.length - 1)
    integer(e.loan.rate, 5, 25)
    integer(e.loan.left, 0, e.loan.total)
    check(
      e.loan.bank !== t.id &&
        e.loan.total === e.loan.principal + Math.ceil((e.loan.principal * e.loan.rate) / 100),
    )
  }
  check(typeof e.foodNote === 'string' && e.foodNote.length < 512)
  if (!w.setup.magic) check(!e.spring && !e.stock.灵晶)
  let era = 0
  for (const [name, id] of Object.entries(e.tech)) {
    const d = discoveries.find((d) => d.name === name)
    check(!!d && (!d.arcane || w.setup.magic) && d.requires.every((r) => !!path(e, r)))
    integer(id!, 0, w.nextId - 1)
    era = Math.max(era, d!.era)
  }
  check(era === t.era)
  if (w.flow?.transitions && t.id !== 16) check(!e.assembled || known(e,'机械生命'))
  else check(e.assembled > 0 === known(e, '机械生命'))
  integer(e.assembled)
  integer(e.retired)
  integer(e.sails, 0, 8)
  check(e.assembled - e.retired === t.machines)
  for (const key of Object.keys(e.inventions) as Purpose[]) {
    const innovation = e.inventions[key]!
    check(Object.hasOwn(purposes, key) && Object.hasOwn(materials, innovation.material))
    check(known(e, purposes[key].base) && known(e, materials[innovation.material].base))
    integer(innovation.id, 0, w.nextId - 1)
  }
  integer(t.machines, 0, unitLimit)
  check(Array.isArray(e.units) && e.units.length === t.machines)
  for (const unit of e.units) {
    integer(unit.born, 0, w.tick)
    integer(unit.id, 1, e.assembled)
    integer(unit.wear, 0, 320)
    check(['农务', '演算', '制造', '休眠'].includes(unit.task))
  }
  check(e.active === e.units.filter((u) => u.task !== '休眠').length)
  check(Array.isArray(e.deals) && e.deals.length <= 8)
  for (const deal of e.deals) {
    integer(deal.id, 0, w.nextId - 1)
    integer(deal.tick, 0, w.tick)
    integer(deal.partner, 0, w.towns.length - 1)
    integer(deal.price, 1, 13)
    integer(deal.quantity, -1e6, 1e6)
    check(deal.partner !== t.id && !!deal.quantity && Object.hasOwn(prices, deal.good))
  }
}
