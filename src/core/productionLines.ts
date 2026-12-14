import { assemble, unitLimit, unitCost, type Good } from './economy'
import { remember } from './people'
import { plantSurvey, placePlant } from './outskirts'
import { transfer } from './household'
import { fund, paid } from './lifeEvents'
import { addStock } from './freight'
import { collectFurnaceFuel, current, furnaceFed, metalGoal, metalLanded, mined, missFurnacePower,
  switchFurnaceFuel, waitForOre } from './provision'
import { grounds, trace } from './landUse'
import { deployed } from './campaign'
import { busyCarriers, orderTime } from './traffic'
import { stockAt, withdraw } from './resources'
import type { Emit, Job, Town, World } from './types'
import { disabledSite } from './warSites'
import { ongoing } from './plans'
import { activeSchool, handDown, prepareSchool, teachBeat, schoolHands, schoolReceipt, trainedShift, type School } from './apprenticeship'
import { adjustedCost, availableDrive, equipment, machineStep, upgradeFor, type Equipment, type Retrofit } from './equipment'
import { drawWater, fieldJob, fieldOperations, growCrop, reap, sow, type Crop, type FieldJob } from './terraces'

type Manifest = Partial<Record<Good, number>>
export type LineKind =
  '梯田' | '炭炉' | '灵圃' | '蒸汽工场' | '灵能工场' | '风场' | '芯片工坊' | '循环工场' | '机体装配线'
type Node = '家' | '公仓' | '现场'
type Stage =
  '待工' | '候料' | '去公仓' | '运料' | '踏勘' | '搭建' | '试作' | '加工' | '送仓' | '候卸' | '卸货' | '回家'
export interface ProductionLine {
  school?: School
  alumni?: School[]
  crop?: Crop
  lastCrop?: Crop
  fieldJob?: FieldJob
  drive?: Equipment
  fitting?: Retrofit
  upgrades?: Retrofit[]
  kind: LineKind
  tech: string
  tile: number
  worklot?: { x: number; y: number }
  route: number[]
  opened: number
  person?: number
  stage: Stage
  since: number
  until: number
  from: Node
  to: Node
  operation: string
  reason: string
  work: number
  need: number
  built: boolean
  commissioned?: number
  cycles: number
  delivered: number
  cargo: Manifest
  lastInput: Manifest
  lastOutput: Manifest
  lastDelivered?: number
  gate?: number
  rank?: number
  rankBefore?: number
  rankAt?: number
  residues: number
  reservedResidues: number
  lost?: Manifest
  shiftPerson?: number
  shiftTick?: number
  wage?: {
    person: number
    clan: number
    due: number
    paid: number
    at: number
    settled?: number
    recipient?: number
  }
  practice?: { person: number; job: Job; before: number; after: number }
  chassis?: boolean
  lastMachine?: number
  lostChassis?: number
  surveyed?: boolean
  natural?: { kind: string; tile: number; amount: number; left: number }
}
type Design = {
  kind: LineKind
  tech: string
  cost: Manifest
  fuel: Manifest
  job: Job
  steps: string[]
  demand: Good
  target: number
}
export const designs: Design[] = [
  {
    kind: '梯田',
    tech: '耕作',
    cost: { 木材: 2, 石料: 1 },
    fuel: { 粮食: 1 },
    job: '采集',
    steps: ['整地播种', '灌溉生长', '割穗脱粒'],
    demand: '粮食',
    target: 0,
  },
  {
    kind: '炭炉',
    tech: '冶炼',
    cost: { 石料: 2, 木材: 2 },
    fuel: { 木材: 2 },
    job: '生产',
    steps: ['拣取矿石', '焙烧矿料', '浇铸冷却'],
    demand: '金属',
    target: 42,
  },
  {
    kind: '灵圃',
    tech: '灵术',
    cost: { 木材: 2, 纤维: 1 },
    fuel: { 草药: 1 },
    job: '采集',
    steps: ['修枝引泉', '育苗结晶', '采晶分拣'],
    demand: '灵晶',
    target: 42,
  },
  {
    kind: '蒸汽工场',
    tech: '蒸汽动力',
    cost: { 金属: 2, 石料: 2 },
    fuel: { 金属: 2 },
    job: '生产',
    steps: ['从煤层取料', '加热蓄压', '驱动机床'],
    demand: '机件',
    target: 32,
  },
  {
    kind: '灵能工场',
    tech: '灵能机',
    cost: { 金属: 2, 灵晶: 1 },
    fuel: { 灵晶: 2, 金属: 2 },
    job: '研究',
    steps: ['装入晶阵', '校准共振', '驱动机床'],
    demand: '机件',
    target: 32,
  },
  {
    kind: '风场',
    tech: '风电',
    cost: { 机件: 1, 纤维: 2 },
    fuel: {},
    job: '生产',
    steps: ['张帆对风', '风轮蓄能', '装载储能'],
    demand: '能量',
    target: 110,
  },
  {
    kind: '芯片工坊',
    tech: '电子计算',
    cost: { 机件: 2, 石料: 2 },
    fuel: { 石料: 2, 金属: 1, 能量: 3 },
    job: '研究',
    steps: ['制取晶片', '刻写电路', '通电检测'],
    demand: '芯片',
    target: 14,
  },
  {
    kind: '机体装配线',
    tech: '机械生命',
    cost: { 机件: 2, 石料: 2 },
    fuel: {},
    job: '生产',
    steps: ['组装机架', '安装芯片', '加载程序', '校验机体'],
    demand: '机件',
    target: 0,
  },
  {
    kind: '循环工场',
    tech: '机械生命',
    cost: { 机件: 2, 芯片: 1 },
    fuel: { 能量: 2 },
    job: '生产',
    steps: ['扫描弃渣', '机械分选', '回熔整形'],
    demand: '金属',
    target: 80,
  },
]
function design(l: ProductionLine) {
  return designs.find((d) => d.kind === l.kind)!
}
const absolute = (w: World, phase: number) => (w.tick - 1) * 24 + phase
const entries = (m: Manifest) => Object.entries(m) as [Good, number][]
const qty = (t: Town, g: Good) => (g === '粮食' ? t.food : t.eco.stock[g])
function spend(t: Town, m: Manifest) {
  if (!entries(m).every(([g, n]) => qty(t, g) >= n)) return false
  for (const [g, n] of entries(m)) {
    if (g === '粮食') t.food -= n
    else t.eco.stock[g] -= n
  }
  return true
}
function set(
  l: ProductionLine,
  stage: Stage,
  now: number,
  duration: number,
  from: Node,
  to: Node,
  operation: string,
) {
  Object.assign(l, { stage, since: now, until: now + duration, from, to, operation })
}
export function lineTravel(line: ProductionLine, now: number) {
  return {
    from: line.from,
    to: line.to,
    progress: Math.min(1, Math.max(0, (now - line.since) / Math.max(1, line.until - line.since))),
  }
}
const transit = (l: ProductionLine) => Math.max(3, Math.ceil((l.route.length - 1) / 2) + 1)

// Every station has a walkable route surveyed from its own town. Competing
// towns may draw on the same deposit, but never build on an occupied plot.
function findSite(w: World, t: Town, d: Design, used: Set<number>) {
  const o = grounds(w, t).options
  if (!o) return
  if (d.kind === '循环工场') return scrap(t)?.route.slice()
  if (d.kind === '机体装配线') return t.eco.lines?.find((l) => l.kind === '芯片工坊')?.route.slice()
  const origin = t.x + t.y * w.map.width
  const cells =
    d.kind === '炭炉' || d.kind === '蒸汽工场'
      ? o.rock.map((x) => x.tile)
      : d.kind === '灵圃'
        ? o.forest.map((x) => x.tile)
        : o.parent.keys()
  let best: number[] | undefined
  const plot = w.flow?.urban ? plantSurvey(w,t,d.kind) : undefined
  let cost = Infinity
  for (const tile of cells) {
    if (used.has(tile) || tile === origin) continue
    const terrain = w.map.tiles[tile]
    if (d.kind === '梯田' && terrain !== 3 && terrain !== 2) continue
    if (d.kind === '风场' && terrain !== 5 && terrain !== 3) continue
    if (d.kind === '炭炉' && !stockAt(w, tile, '矿石')?.after) continue
    if (d.kind === '蒸汽工场' && !stockAt(w, tile, '煤炭')?.after) continue
    if (d.kind === '灵圃' && !stockAt(w, tile, '林木')?.after) continue
    const r = trace(o.parent, tile)
    if (r.length > 22) continue
    const value = r.length*2 + (plot?.(tile) ?? 0)
    if (value < cost) { cost=value; best=r }
    if (!plot && best && best.length <= 4) break
    if (plot && cost <= 8) break
  }
  if (
    !best &&
    ((d.kind === '炭炉' && t.eco.stock.矿石 >= 4) || (d.kind === '蒸汽工场' && t.eco.stock.煤炭 >= 2))
  ) {
    // Imported feedstock makes a town-edge workshop possible even when the
    // region has no vein. The warehouse must still issue each batch in full.
    for (const tile of o.parent.keys()) {
      if (tile !== origin && !used.has(tile)) return trace(o.parent, tile)
    }
  }
  return best
}
function reserved(w: World, t: Town) {
  const occupied = deployed(w, t.id)
  schoolHands(t, occupied, w.tick)
  for (const id of busyCarriers(w, t.id, 0)) occupied.add(id)
  for (const id of t.eco.lines ?? []) if (id.person !== undefined) occupied.add(id.person)
  for (const a of t.housing?.shift?.workers ?? []) occupied.add(a.person)
  const city = w.industry?.cities[t.id]
  for (const id of city?.shift?.people ?? []) occupied.add(id)
  if (city?.project?.builder) occupied.add(city.project.builder)
  for (const o of city?.orders ?? []) if (o.end < 0) occupied.add(o.worker.id)
  return occupied
}
function scrap(t: Town) {
  return t.eco.lines?.find((l) => l.kind === '炭炉')
}
function isWorkshop(d: Design) {
  return !['梯田', '灵圃', '风场'].includes(d.kind)
}
function supplies(w: World, t: Town, l: ProductionLine, d: Design): Manifest {
  if (!l.built) return d.cost
  if (l.fitting) return equipment[l.fitting.model].cost
  if (l.fieldJob === '夏灌') return l.drive === '灌溉泵' ? { 能量: 1 } : {}
  if (l.fieldJob === '秋收') return {}
  if (d.kind === '机体装配线') return unitCost
  const fuel = adjustedCost(l.drive, d.fuel)
  if (d.kind === '炭炉' && (!t.eco.ore || !stockAt(w, l.tile, '矿石')?.after)) return { ...fuel, 矿石: 4 }
  if (d.kind === '蒸汽工场' && (!t.eco.coal || !stockAt(w, l.tile, '煤炭')?.after))
    return adjustedCost(l.drive, { ...fuel, 煤炭: 2 })
  return fuel
}
export function lineRequirements(w: World, t: Town, line: ProductionLine) {
  if (line.crop && !line.fieldJob) return {}
  return supplies(w, t, line, design(line))
}
function blocked(w: World, t: Town, l: ProductionLine, d: Design, retrofit = false) {
  if (isWorkshop(d) && disabledSite(w.industry.cities[t.id], '工坊')) return '本城工坊受损，等待修复'
  if (l.wage && l.wage.paid < l.wage.due) return '前班工钱未清'
  if (!l.built || retrofit || (l.crop && l.fieldJob)) return ''
  if (l.crop) return '在田生长，等待农时'
  if (w.flow?.seasons && d.kind === '梯田' && !l.fieldJob) return '休耕保墒，待春播种'
  if (d.kind === '机体装配线') {
    if (t.machines >= unitLimit) return '机体名册已满'
    if (t.machines && !t.eco.units.some((u) => u.task === '制造')) return '现有机体未下达制造任务'
    return ''
  }
  if (d.kind === '循环工场' && (scrap(t)?.residues ?? 0) < 2) return '等待炭炉的两份弃渣'
  // Do not report stoppage when a well-supplied furnace has no work.
  if (w.macro?.provision && d.kind === '炭炉' && l.delivered && qty(t,d.demand) >= metalGoal(w,t,l))
    return qty(t,d.demand) >= d.target ? '公仓储备充足' : '金属够用，留矿待需'
  if (
    d.kind === '炭炉' &&
    Math.min(t.eco.ore, stockAt(w, l.tile, '矿石')?.after ?? 0) < 1 &&
    t.eco.stock.矿石 < 4
  )
    return '矿层已耗尽，等待送来矿石'
  if (
    d.kind === '蒸汽工场' &&
    Math.min(t.eco.coal, stockAt(w, l.tile, '煤炭')?.after ?? 0) < 1 &&
    t.eco.stock.煤炭 < (l.drive === '热交换器' ? 1 : 2)
  )
    return '煤层已耗尽，等待送来煤炭'
  if (d.kind === '灵圃' && (!t.eco.spring || !stockAt(w, l.tile, '林木')?.after || !t.eco.trees))
    return '等待林木与灵泉恢复'
  if (d.kind === '梯田' && !stockAt(w, l.tile, '地力')?.after) return '休耕恢复土力'
  if (d.kind === '循环工场' && !t.eco.active) return '等待可工作的机械'
  if (
    l.delivered &&
    qty(t, d.demand) >= (d.kind === '梯田' ? t.pop * 3 + 6 : d.target) &&
    !(d.kind.endsWith('能工场') || d.kind === '蒸汽工场')
  )
    return '公仓储备充足'
  if (
    l.delivered &&
    (d.kind === '蒸汽工场' || d.kind === '灵能工场') &&
    t.eco.stock.机件 >= d.target &&
    t.eco.stock.能量 >= 64
  )
    return '机件与储能充足'
  return ''
}
export function planLines(w: World) {
  if (!w.flow?.transitions) return
  const now = absolute(w, 0),
    used = new Set(w.towns.flatMap((t) => (t.eco.lines ?? []).map((l) => l.tile)))
  for (const t of w.towns) {
    const research = w.flow.community ? ongoing(w,t.id,'研究') : undefined
    for (const d of designs) {
      const known = t.eco.tech[d.tech] !== undefined
      if ((!known && research?.subject !== d.tech) || !t.pop) continue
      const lines = (t.eco.lines ??= [])
      let l = lines.find((s) => s.kind === d.kind)
      if (!l) {
        const route = findSite(w, t, d, used)
        if (!route) continue
        const tile = route.at(-1)!
        used.add(tile)
        l = {
          kind: d.kind,
          tech: d.tech,
          tile,
          route,
          opened: now,
          stage: '待工',
          operation: '准备踏勘',
          since: now,
          until: now,
          from: '家',
          to: '家',
          reason: '',
          work: 0,
          need: 3,
          built: false,
          cycles: 0,
          delivered: 0,
          cargo: {},
          lastInput: {},
          lastOutput: {},
          residues: 0,
          reservedResidues: 0,
        }
        if (w.flow.urban) placePlant(w,t,l)
        lines.push(l)
      }
      if (l.person !== undefined) {
        l.shiftTick = w.tick
        l.shiftPerson = l.person
        continue
      }
      if (w.flow.seasons) handDown(w, t, l, () => reserved(w,t))
      if (w.flow.community && (!l.school || l.school.stage !== '已归')) {
        prepareSchool(w,t,l,d.job,reserved(w,t))
        continue
      }
      if (!known || l.stage !== '待工') continue
      // Never refit a working line or plough through a standing crop. Old
      // snapshots may also have a 2.10 batch in flight; let it finish first.
      const upgrade = w.flow.seasons && !(l.kind === '梯田' && w.tick % 4 === 0)
        ? upgradeFor(t, l) : undefined
      let woodShift=false
      if (w.flow.seasons && l.built) {
        const job = !upgrade && l.kind === '梯田' ? fieldJob(w.tick, l) : undefined
        if (job) l.fieldJob = job
        else delete l.fieldJob
        const drive = !upgrade ? availableDrive(t, l) : undefined
        woodShift=!!w.macro?.provision && drive==='鼓风箱' && switchFurnaceFuel(w,t)
        if (drive && !woodShift) l.drive = drive
        else delete l.drive
      }
      l.reason = blocked(w, t, l, d, !!upgrade)
      if (l.reason) continue
      const recipe = upgrade?.kit.cost ?? supplies(w, t, l, d)
      const short = entries(recipe).filter(([g, n]) => qty(t, g) < n)
      if (short.length && !(w.flow.community && short.every(([g]) => g === '草药' || g === '纤维'))) {
        l.reason = '公仓缺少' + short.map(([g, n]) => g + ' ' + (n - qty(t, g))).join('、')
        continue
      }
      const absent = reserved(w, t)
      const graduate = l.school?.graduate
      const job = upgrade?.kit.job ?? (l.drive === '灌溉泵' ? '生产' : d.job)
      const candidate =
        (graduate !== undefined ? t.people.alive.find(p=>p.id===graduate && p.job===job && !absent.has(p.id)) : undefined) ??
        t.people.alive.find((p) => p.age >= 64 && p.job === job && !absent.has(p.id)) ??
        t.people.alive.find((p) => p.age >= 64 && p.job !== '采集' && !absent.has(p.id))
      if (!candidate) {
        l.reason = '等待空闲成年人'
        continue
      }
      l.person = candidate.id
      l.shiftPerson = candidate.id
      l.shiftTick = w.tick
      if(woodShift) current(w,t)!.woodShift=true
      l.work = 0
      l.need = l.built ? d.steps.length : 3
      if (upgrade) {
        l.fitting = { model: upgrade.model, tech: upgrade.tech, installer: candidate.id, ordered: now }
        l.need = upgrade.kit.parts.length
        set(l, '去公仓', now, 2, '家', '公仓', '领取' + upgrade.model + '构件')
      } else if (l.fieldJob && !entries(recipe).length) {
        set(l, '运料', now, transit(l) + 2, '家', '现场', '前往梯田' + l.fieldJob)
      } else {
        set(l, '去公仓', now, 2, '家', '公仓', '前去领取' +
          (l.fieldJob === '春播' ? '种粮' : l.drive === '灌溉泵' ? '泵灌储能' : l.built ? '原料' : '建材'))
      }
    }
  }
}

function plotInput(w: World, t: Town, l: ProductionLine, emit: Emit) {
  if ((l.kind === '炭炉' && l.cargo.矿石) || (l.kind === '蒸汽工场' && l.cargo.煤炭)) return true
  let deposit: '矿石' | '煤炭' | '地力' | '林木'
  let wanted: number
  switch (l.kind) {
    case '炭炉':
      deposit = '矿石'
      wanted = Math.min(4, t.eco.ore)
      break
    case '蒸汽工场':
      deposit = '煤炭'
      wanted = Math.min(trainedShift(l) || l.drive === '热交换器' ? 1 : 2, t.eco.coal)
      break
    case '灵圃':
      if (l.drive === '育苗架') {
        if (!drawWater(t)) return false
        l.natural = { kind: '水分', tile: l.tile, amount: 1, left: t.eco.nature.water }
        return true
      }
      deposit = '林木'
      wanted = Math.min(1, t.eco.trees)
      break
    case '梯田':
      deposit = '地力'
      wanted = (trainedShift(l) ? 2 : 3) - Number(l.drive === '铁犁')
      break
    case '循环工场': {
      const source = scrap(t)
      if (!source || source.residues < 2 || source.tile !== l.tile || !t.eco.active) return false
      source.residues -= 2
      l.reservedResidues = 2
      l.natural = { kind: '弃渣', tile: source.tile, amount: 2, left: source.residues }
      return true
    }
    default:
      return true
  }
  const n = withdraw(w, l.tile, deposit, wanted)
  if (!n) return false
  l.natural = { kind: deposit, tile: l.tile, amount: n, left: stockAt(w, l.tile, deposit)!.after }
  if (deposit === '矿石') {
    t.eco.ore -= n
    t.eco.nature.flow.extraction += n
    if (w.macro?.provision) mined(w,t,l.tile,n,emit)
  }
  if (deposit === '煤炭') {
    t.eco.coal -= n
    t.eco.nature.flow.extraction += n
  }
  if (deposit === '林木') {
    t.eco.trees -= n
    t.eco.nature.flow.wood += n
  }
  return true
}
// Trained operators can perform the final check in one beat. A substitute needs both beats.
function operationTime(l: ProductionLine, step: number, total: number) {
  if (machineStep(l.drive, step)) return 1
  return trainedShift(l) && step === total - 1 && l.kind !== '梯田' ? 1 : 2
}

function startOperation(l: ProductionLine, d: Design, now: number) {
  const field = fieldOperations(l)?.[l.work]
  const drain = l.fieldJob === '夏灌' && l.work === 1 && (l.crop?.moisture ?? 0) >= 76
  const task = drain ? '疏沟排涝' : field?.[0] ?? machineStep(l.drive, l.work) ?? d.steps[l.work]
  const beats = field?.[1] ?? operationTime(l, l.work, l.need)
  set(l, '加工', now, beats, '现场', '现场', task)
}

function output(w: World, t: Town, l: ProductionLine): Manifest {
  const n = l.natural?.amount ?? l.lastInput.矿石 ?? l.lastInput.煤炭 ?? 0
  switch (l.kind) {
    case '梯田': {
      const weather = t.weather === '干旱' || t.weather === '严寒' ? 1 : t.weather === '风调雨顺' ? 4 : 3
      const fertile = n + Number(trainedShift(l) && n >= 2)
      return { 粮食: fertile * (weather + Number(t.eco.nature.water >= 60)) + 1 }
    }
    case '炭炉': {
      // Slag and cast metal together account for the withdrawn ore.
      const residue = Math.floor(n / (trainedShift(l) ? 3 : 2))
      l.residues += residue
      t.eco.nature.pollution = Math.min(100, t.eco.nature.pollution + 1)
      return { 金属: n - residue }
    }
    case '灵圃':
      return { 草药: 2 + n, 灵晶: Math.min(5, t.eco.spring * 2 + n) }
    case '蒸汽工场':
      t.eco.nature.pollution = Math.min(100, t.eco.nature.pollution + n)
      if (l.drive === '热交换器') return { 机件: 2, 能量: n * (trainedShift(l) ? 20 : 16) }
      return { 机件: 2, 能量: n * (trainedShift(l) && l.natural?.kind === '煤炭' ? 16 : 8) }
    case '灵能工场':
      return { 机件: 2, 能量: 16 }
    case '风场':
      return { 能量: Math.floor([18, 12, 24, 10][w.tick % 4] * (l.drive === '变桨器' ? 1.25 : 1)) }
    case '芯片工坊':
      return { 芯片: 2 }
    case '机体装配线':
      l.chassis = true
      return {}
    case '循环工场':
      l.reservedResidues = 0
      return { 金属: 2 }
  }
}
function sendHome(l: ProductionLine, now: number, where: Node) {
  set(l, '回家', now, where === '现场' ? transit(l) + 2 : 2, where, '家', '收工回家')
}
function sendToStore(l: ProductionLine, now: number) {
  const duration = transit(l)
  l.gate = now + duration
  set(
    l,
    '送仓',
    now,
    duration,
    '现场',
    '公仓',
    l.reason ? '将未用物料运回' : '运送' + (l.chassis ? '待验机体' : Object.keys(l.cargo).join('、')),
  )
}
export const lineAtGate = (l: ProductionLine, now: number) =>
  l.person !== undefined &&
  l.gate !== undefined &&
  ((l.stage === '送仓' && now >= l.until) || l.stage === '候卸' || (l.stage === '卸货' && now < l.until))
function earlier(a: number, i: number, b: number, j: number) {
  return a < b || (a === b && i < j)
}
function doorRank(w: World, t: Town, l: ProductionLine, phase: number) {
  const now = absolute(w, phase)
  let count = 0
  for (const other of t.eco.lines ?? []) {
    if (
      other !== l &&
      lineAtGate(other, now) &&
      (other.stage === '卸货' || earlier(other.gate!, other.person!, l.gate!, l.person!))
    )
      count++
  }
  for (const task of w.landUse ?? []) {
    if (task.town !== t.id) continue
    const time = orderTime(w, task, phase)
    for (const m of task.crew ?? []) {
      const f = m.traffic
      if (!f || m.status !== '在途' || f.empty || time < Math.ceil(f.gate)) continue
      if (f.start !== undefined || earlier((task.tick - 1) * 24 + f.gate, m.person, l.gate!, l.person!))
        count++
    }
  }
  return count
}
function claimant(w: World, t: Town, claim: NonNullable<ProductionLine['wage']>) {
  const original = t.people.alive.find((p) => p.id === claim.person)
  if (original) return { town: t, person: original }
  for (const current of w.towns) {
    const migrant = current.people.alive.find((p) => p.id === claim.person)
    if (migrant) return { town: current, person: migrant }
  }
  // Travellers retain their claim until they next reach a town.
  if (
    w.trips.some((trip) => trip.people.some((p) => p.id === claim.person)) ||
    w.orbit?.flights.some((f) => f.people.some((p) => p.id === claim.person)) ||
    w.orbit?.colony?.people.alive.some((p) => p.id === claim.person)
  )
    return
  const heir =
    t.people.alive.find((p) => p.mother === claim.person || p.father === claim.person) ??
    t.people.alive.find((p) => p.clan === claim.clan)
  if (heir) return { town: t, person: heir }
}
function settleWage(w: World, t: Town, l: ProductionLine, now: number) {
  const claim = l.wage!
  const n = Math.min(t.people.bank, claim.due - claim.paid)
  if (n <= 0) return
  const dst = claimant(w, t, claim)
  if (!dst) return
  if (dst.town !== t) {
    t.people.bank -= n
    dst.town.people.bank += n
    paid(w, fund(t, '公账'), fund(dst.town, '公账'), n, '铜', '转付迁居工人工钱')
  }
  transfer(w, dst.town, null, dst.person, n, 17)
  claim.paid += n
  claim.recipient = dst.person.id
  if (claim.paid === claim.due) claim.settled = now
}
function finishShift(w: World, t: Town, l: ProductionLine, now: number, service?: { name: string; job: Job; pay: number }) {
  const worker = t.people.alive.find((p) => p.id === l.person)!
  const before = worker.skill,
    job = service?.job ?? design(l).job
  // A specialist practices their current occupation. Do not attribute a
  // grower's experience to a substitute's unrelated occupational skill.
  if (worker.job === job) worker.skill = Math.min(48, before + 2)
  l.practice = { person: worker.id, job: worker.job, before, after: worker.skill }
  const due = service?.pay ?? (l.kind === '机体装配线' ? 6 : l.kind === '梯田' || l.kind === '灵圃' ? 3 : 4)
  l.wage = { person: worker.id, clan: worker.clan, due, paid: 0, at: now }
  settleWage(w, t, l, now)
  remember(
    w,
    worker,
    (service?.name ?? l.kind + '交付') + '，应得 ' + due + ' 铜，实收 ' + l.wage.paid + ' 铜，熟练 ' + before + '→' + worker.skill,
  )
}
// Called before a worker pulse. The client needs the real roster and purse
// of every town whose worker can be paid or acquire practice this beat.
export function linePeopleTowns(w: World, phase: number) {
  const towns = new Set<number>()
  if (!w.flow?.transitions) return []
  const now = absolute(w, phase)
  for (const t of w.towns)
    for (const l of t.eco.lines ?? []) {
      if (l.stage === '卸货' && l.until <= now) towns.add(t.id)
      if (l.until <= now && ((l.fitting && l.stage === '试作') ||
          (l.fieldJob && l.stage === '加工' && l.work + 1 === l.need))) towns.add(t.id)
      if(l.school?.stage==='独立复做' && l.school.practice>=2) towns.add(t.id)
      if (phase === 2 && l.wage && l.wage.paid < l.wage.due && t.people.bank > 0) {
        towns.add(t.id)
        const dst = claimant(w, t, l.wage)
        if (dst) towns.add(dst.town.id)
      }
    }
  return [...towns]
}
function change(w: World, t: Town, l: ProductionLine, phase: number, emit: Emit) {
  const now = absolute(w, phase)
  if (l.person === undefined || now < l.until) return
  const d = design(l)
  if (!t.people.alive.some((p) => p.id === l.person)) {
    if (entries(l.cargo).length) l.lost = { ...l.cargo }
    if (l.fitting?.started !== undefined) l.lost = { ...equipment[l.fitting.model].cost }
    delete l.fitting
    delete l.fieldJob
    if (l.chassis) {
      l.lostChassis = now
      delete l.chassis
    }
    l.cargo = {}
    l.reservedResidues = 0
    delete l.person
    delete l.gate
    delete l.rank
    delete l.rankBefore
    delete l.rankAt
    l.reason = '当班人员离开，途中物资记为损失'
    set(l, '待工', now, 0, '家', '家', '等待重新派工')
    return
  }
  if (l.fitting && ['踏勘','搭建','试作'].includes(l.stage) && disabledSite(w.industry.cities[t.id], '工坊')) {
    l.reason = '工坊受损，保留改装进度'
    l.until = now + 1
    return
  }
  switch (l.stage) {
    case '去公仓':
    case '候料': {
      const m = supplies(w, t, l, d)
      if (l.fieldJob && l.fieldJob !== fieldJob(w.tick, l)) {
        l.reason = '缺料误农时，本次收工'
        sendHome(l, now, '公仓')
        return
      }
      if (w.flow?.seasons && disabledSite(w.industry.cities[t.id], '仓库')) {
        l.reason = '仓库待修，暂不能领料'
        set(l, '候料', now, 1, '公仓', '公仓', l.reason)
        return
      }
      if (!spend(t, m)) {
        const missing = entries(m).filter(([g, n]) => qty(t, g) < n)
        if (w.macro?.provision && l.kind==='炭炉' && l.built && !l.fitting && l.drive==='鼓风箱' &&
          missing.length===1 && missing[0][0]==='能量') missFurnacePower(w,t,emit)
        if (w.macro?.provision && l.kind === '炭炉' && l.built && !l.fitting && missing.some(([g])=>g==='矿石'))
          waitForOre(w,t,emit)
        if (w.flow?.community && missing.length && missing.every(([g]) => g === '纤维' || g === '草药')) {
          l.reason = '公仓待收' + missing.map(([g, n]) => g + ' ' + (n - qty(t, g))).join('、')
          set(l, '候料', now, 1, '公仓', '公仓', l.reason)
          return
        }
        l.reason = '领料时库存不足'
        delete l.fitting
        sendHome(l, now, '公仓')
        return
      }
      if (w.flow?.community) l.reason = ''
      l.cargo = { ...m }
      if(w.macro?.provision && l.kind==='炭炉' && l.built) collectFurnaceFuel(w,t,l,emit)
      if (l.fitting) l.fitting.issued = now
      set(l, '运料', now, transit(l), '公仓', '现场',
        l.fitting ? '运送' + l.fitting.model + '构件' :
          l.fieldJob === '春播' ? '携种下田' : l.built ? '运料进场' : '运建材去选址')
      return
    }
    case '运料': {
      if (l.fitting) {
        set(l, '踏勘', now, 2, '现场', '现场', '测量' + l.fitting.model + '安装位置')
        return
      }
      if (!l.built) {
        set(l, '踏勘', now, 2, '现场', '现场', '实地放线')
        return
      }
      // Only an installed, staffed site can start consuming the batch.
      const revisit = l.fieldJob === '夏灌' || l.fieldJob === '秋收'
      if (!revisit) delete l.natural
      if ((l.fieldJob && l.fieldJob !== fieldJob(w.tick, l)) ||
          (isWorkshop(d) && disabledSite(w.industry.cities[t.id], '工坊')) ||
          (revisit ? !l.crop : !plotInput(w, t, l, emit))) {
        l.reason = '工地或原料不可用'
        if (entries(l.cargo).length) sendToStore(l, now)
        else sendHome(l, now, '现场')
        return
      }
      if (!revisit) l.lastInput = { ...l.cargo }
      else if (l.cargo.能量) l.lastInput.能量 = l.cargo.能量
      if (w.macro?.provision && l.kind === '炭炉') furnaceFed(w,t,l,emit)
      l.cargo = {}
      l.work = 0
      if (l.fieldJob === '秋收' && l.crop?.mature === undefined) {
        set(l, '踏勘', now, 1, '现场', '现场', '察看谷穗成熟度')
        return
      }
      startOperation(l, d, now)
      return
    }
    case '踏勘':
      if (l.fieldJob === '秋收') {
        if (l.crop?.mature !== undefined) startOperation(l, d, now)
        else if (w.tick % 4 === 3) {
          l.reason = '入冬前未成熟，本季失收'
          sendHome(l, now, '现场')
        } else l.until = now + 1
        return
      }
      if (l.fitting) {
        l.reason = ''
        l.fitting.started = now
        l.cargo = {}
        set(l, '搭建', now, 2, '现场', '现场', equipment[l.fitting.model].parts[0])
        return
      }
      l.surveyed = true
      l.lastInput = { ...l.cargo }
      l.cargo = {}
      set(l, '搭建', now, 1, '现场', '现场', '搭设' + l.kind)
      return
    case '搭建':
      if (l.fitting) {
        l.reason = ''
        if (++l.work < l.need) {
          set(l, '搭建', now, 2, '现场', '现场', equipment[l.fitting.model].parts[l.work])
        } else {
          l.fitting.testing = now
          set(l, '试作', now, 3, '现场', '现场', '带载校准' + l.fitting.model)
        }
        return
      }
      if (++l.work < l.need) {
        l.until = now + 1
        return
      }
      set(l, '试作', now, 2, '现场', '现场', '空载试运')
      return
    case '试作':
      if (l.fitting) {
        const fit = l.fitting, kit = equipment[fit.model]
        l.reason = ''
        fit.accepted = now
        ;(l.upgrades ??= []).push(fit)
        delete l.fitting
        finishShift(w, t, l, now, { name: '安装' + fit.model, job: kit.job, pay: 3 })
        emit(t, '生产', t.name + l.kind + '装妥' + fit.model,
          '居民 #' + fit.installer + ' 运料、装配和校准。' + kit.effect + '。', false, [t.eco.tech[fit.tech]!])
        sendHome(l, now, '现场')
        return
      }
      l.built = true
      l.commissioned = now
      emit(
        t,
        '生产',
        t.name + '的' + l.kind + '试作完成',
        '由居民 #' + l.person + ' 实地安装，下一班可投料生产。',
        false,
        [t.eco.tech[l.tech]!],
      )
      sendHome(l, now, '现场')
      return
    case '加工': {
      if (isWorkshop(d) && disabledSite(w.industry.cities[t.id], '工坊')) {
        l.reason = '工坊受损，原料在制，等待修复'
        l.until = now + 1
        return
      }
      l.reason = ''
      if (++l.work < l.need) {
        startOperation(l, d, now)
        return
      }
      if (l.fieldJob === '春播' || l.fieldJob === '夏灌') {
        if (l.fieldJob === '春播') sow(t, l, now)
        else {
          l.crop!.watered = now
          l.crop!.tender = l.person
          l.crop!.pump = l.drive === '灌溉泵'
        }
        finishShift(w, t, l, now, { name: '梯田' + l.fieldJob, job: l.drive === '灌溉泵' ? '生产' : '采集', pay: 1 })
        sendHome(l, now, '现场')
        return
      }
      l.cargo = l.fieldJob === '秋收' ? reap(l, now) : output(w, t, l)
      l.lastOutput = { ...l.cargo }
      l.cycles++
      sendToStore(l, now)
      return
    }
    case '送仓':
    case '候卸': {
      const rank = doorRank(w, t, l, phase)
      if (rank !== l.rank) {
        l.rankBefore = l.rank
        l.rankAt = now
        l.rank = rank
      }
      if (t.eco.receivingPaused || disabledSite(w.industry.cities[t.id], '仓库')) {
        set(l, '候卸', now, 1, '公仓', '公仓', t.eco.receivingPaused ? '暂缓收货，持货等候' : '仓库待修，持货等候')
        return
      }
      if (l.rank) set(l, '候卸', now, 1, '公仓', '公仓', '前有' + l.rank + '人，持货候卸')
      else set(l, '卸货', now, 1, '公仓', '公仓', '进仓卸货')
      return
    }
    case '卸货': {
      if (t.eco.receivingPaused || disabledSite(w.industry.cities[t.id], '仓库')) {
        set(l, '候卸', now, 1, '公仓', '公仓', t.eco.receivingPaused ? '暂缓收货，保留未卸货物' : '仓库待修，保留未卸货物')
        return
      }
      const batch = entries(l.cargo)
      for (const [g, n] of batch) {
        const held = addStock(w, t, g, n)
        if (w.macro?.provision && l.kind==='炭炉' && !l.reason && g === '金属') metalLanded(w,t,l,n,held,emit)
        if (!l.reason && g === '粮食') t.harvest += n
        if (!l.reason && g === '能量') t.eco.generated = Math.min(120, t.eco.generated + n)
      }
      if (!l.reason) {
        if (l.chassis) {
          assemble(w, t)
          delete l.chassis
          l.lastMachine = t.eco.assembled
          emit(
            t,
            '机械',
            t.name + '验收机体 #' + l.lastMachine,
            '装配线经过组装、加载及检测，由 #' + l.person + ' 运到公仓验收。机体待下一季分配任务。',
            false,
            [t.eco.tech['机械生命']!],
          )
        }
        l.delivered++
        l.lastDelivered = now
        finishShift(w, t, l, now)
        schoolReceipt(l,now)
        if (l.delivered === 1)
          emit(
            t,
            '生产',
            t.name + '首批' + l.kind + '产品入库',
            (l.kind === '机体装配线'
              ? '机体 #' + l.lastMachine
              : batch.map(([g, n]) => g + ' ' + n).join('、')) +
              '，居民 #' +
              l.person +
              ' 卸毕。',
            false,
            [t.eco.tech[l.tech]!],
          )
      }
      l.cargo = {}
      delete l.rank
      delete l.rankBefore
      delete l.rankAt
      delete l.gate
      sendHome(l, now, '公仓')
      return
    }
    case '回家':
      delete l.person
      delete l.fieldJob
      set(l, '待工', now, 0, '家', '家', l.crop ? '在田生长' : l.built ? '等待下一班' : '等待备料')
  }
}
export function advanceLines(w: World, phase: number, emit: Emit) {
  if (!w.flow?.transitions) return
  for (const t of w.towns)
    for (const l of t.eco.lines ?? []) {
      if (l.crop) growCrop(w, t, l, absolute(w, phase))
      if (phase === 2 && l.wage && l.wage.paid < l.wage.due) settleWage(w, t, l, absolute(w, phase))
      if (l.school && activeSchool(l.school)) teachBeat(w,t,l,phase,emit)
      change(w, t, l, phase, emit)
    }
}
