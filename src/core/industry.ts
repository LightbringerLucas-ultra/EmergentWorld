import type { Action, Emit, Town, World } from './types'
import { carrierBusy, orderTime } from './traffic'
import { addStock } from './freight'
import { fund, paid } from './lifeEvents'
import { remember, type Person } from './people'
import { transfer } from './household'
import { hash } from './random'
import { disabledSite, type WarSite } from './warSites'
import { assignedResidents } from './assignments'
import { expansion, initialStreet, streetBook, type District, type StreetBook } from './streetPlan'
import { cartStop, interrupted } from './urban'

export type Building = '住宅' | '工坊' | '道路' | '仓库' | '货栈' | '铺面'
export type Site = {
  era?: number
  tile: number
  type: Building
  cost: number
  tick: number
  builder: number
  project?: number
}
export type Planned = Pick<Site, 'tile' | 'type' | 'cost'> & { work: number; need: number }
// The itinerary survives completion so the foreman and helpers can walk home.
export type Shift = {
  tick: number
  project: number
  people: number[]
  jobs: { phase: number; tile: number; person: number }[]
  supply?: { depot: number; wood: number; stone: number; unloaded: boolean }
  stopped?: boolean
}
export type Project = {
  id: number
  title: '主街' | '住宅' | '翻修' | '联络巷' | District
  sites: Planned[]
  stage: '选址' | '备料' | '施工' | '启用'
  pause: string
  builder: number
  done: number
  total: number
  wood: number
  stone: number
  cost: number
  paid: number
  log: { tick: number; until: number; text: string }[]
}
type Share = { id: number; name: string }
type Firm = {
  id: number
  opened: number
  holders: Share[]
  cash: number
  profit: number
  paid: number
  lease: number
  batches: number
}
export type Order = {
  id: number
  firm: number
  buyer: number
  tick: number
  worker: Share
  wages: number
  input: number
  quantity: number
  price: number
  escrow: number
  cell: number
  wait: number
  status: '在途' | '滞留' | '入库' | '退货'
  end: number
  batch: number
}
export type Note = {
  id: number
  firm: number
  tick: number
  principal: number
  interest: number
  due: number
  paid: number
  payments: [number, number][]
  writeoff: number
  end: number
}
export type City = {
  urban?: StreetBook
  warSites?: WarSite[]
  shift?: Shift
  project?: Project
  projects?: Project[]
  road: number[]
  sites: Site[]
  value: number[]
  ground: number[]
  block: number
  broken: number
  anchor: number
  supplies: number
  hiring: number
  warehouse: number
  workshop: number
  houses: number
  made: number
  used: number
  rescued: number
  stock: number
  batch: number
  firm: Firm | null
  orders: Order[]
  ledger: { tick: number; text: string }[]
  bank: number
  deposit: number
  notes: Note[]
  bad: number
  freeze: number
  status: string
  defaulted: number
}
export type Industry = { next: number; cities: City[] }
function local(w: World, t: Town): City {
  const ground: number[] = [],
    value: number[] = []
  const { width, height, tiles } = w.map
  for (let j = 0; j < 63; j++) {
    // Each parcel is within a town. Neighbouring landscape influences material
    // access and the cost of levelling the plot.
    const x = t.x + Math.round(((j % 9) - 4) / 2),
      y = t.y + Math.round((Math.floor(j / 9) - 3) / 2)
    const g = (ground[j] = x < 0 || y < 0 || x >= width || y >= height ? 1 : tiles[y * width + x])
    value[j] =
      1 + (hash(w.seed + '/' + t.id + '/' + j) % 3) + (g <= 1 || g === 7 ? 4 : g === 5 || g === 6 ? 2 : 0)
  }
  const city: City = {
    road: [],
    sites: [],
    value,
    ground,
    block: -1,
    broken: -1,
    anchor: -1,
    supplies: 0,
    hiring: 0,
    warehouse: -1,
    workshop: -1,
    houses: 0,
    made: 0,
    used: 0,
    rescued: 0,
    stock: 0,
    batch: 0,
    firm: null,
    orders: [],
    ledger: [],
    bank: 0,
    deposit: 0,
    notes: [],
    bad: 0,
    freeze: 0,
    status: '等待议会勘选地块',
    defaulted: 0,
  }
  if (w.flow?.urban) city.urban = streetBook(w, t, city)
  if (w.progressive === true && t.pop) plan(w, t, city)
  return city
}
export const initIndustry = (w: World): Industry => ({ next: 1, cities: w.towns.map((t) => local(w, t)) })
export const closed = (w: World, t: Town) => interrupted(w.industry?.cities[t.id])
export function industryPower(w: World, t: Town, a: Action) {
  const city = w.industry.cities[t.id]
  if (!city || !city.road.includes(a.target ?? -1)) throw Error('请在街区选中已建成的道路')
  if (a.power === '阻路') {
    if (city.block >= 0) throw Error('请先修复原先受损的道路')
    city.block = a.target!
    city.broken = w.tick
    if (interrupted(city)) {
      city.hiring = -6
      city.status = '街道中断，暂停接单和城际贸易'
    } else city.status = '局部封路，工坊至公仓仍通行'
  } else {
    if (a.power !== '修路' || a.target !== city.block) throw Error('请选择损坏的路段')
    city.block = -1
    city.hiring = 0
    city.status = '道路恢复，等待开工'
  }
  return record(w, city, '地块 ' + a.target + '，' + city.status + '。')
}
function record(w: World, c: City, text: string) {
  c.ledger.push({ tick: w.tick, text })
  if (c.ledger.length > 12) c.ledger.shift()
  return text
}
const share = (p: Person): Share => ({ id: p.id, name: p.name })
const adult = (p: Person) => p.age >= 64 && p.health >= 35
// Wealth cushions the four-coin risk. Cautious, poor residents abstain.
const investor = (p: Person) =>
  adult(p) && p.wealth >= 8 && p.traits[1] + p.traits[3] + Math.min(24, p.wealth) >= 84
function join(w: World, t: Town, p: Person, id: number, opening = false) {
  transfer(w, t, p, null, 4, 14, t.people, opening ? id : undefined)
  remember(w, p, '以 4 铜入股' + t.name + '工坊 #' + id + '，取得一半分配权。')
}
const builder = (t: Town, absent?: Set<number>) =>
  t.people.alive.find((p) => adult(p) && p.job === '生产' && !absent?.has(p.id)) ??
  t.people.alive.find((p) => adult(p) && !absent?.has(p.id))
function build(w: World, t: Town, c: City, p: Person, type: Building, tile: number) {
  const cost = c.value[tile]
  if (type === '住宅') transfer(w, t, null, p, cost, 13)
  c.sites.push({ tile, type, tick: w.tick, cost, builder: p.id })
}
function streetPlan(c: City, budget: number) {
  let best = Infinity,
    road: number[] = [],
    warehouse = -1,
    workshop = -1
  // Compare 48 plans. Opening at opposite ends keeps the street traversable.
  for (let y = 2; y <= 4; y++)
    for (let x = 1; x <= 2; x++)
      for (let z = 6; z <= 7; z++) {
        const r = Array.from({ length: z - x + 1 }, (_, i) => 9 * y + x + i)
        const cost = r.reduce((n, k) => n + c.value[k], 0)
        for (const a of [-9, 9])
          for (const b of [-9, 9]) {
            const f = r[0] + a,
              h = r[r.length - 1] + b,
              price = cost + c.value[f] + c.value[h]
            if (price + 12 > budget) continue
            const score = price + (z - x) - (c.ground[f] === 4 ? 5 : 0) - (c.ground[h] === 8 ? 5 : 0)
            if (score >= best) continue
            best = score
            road = r
            warehouse = h
            workshop = f
          }
      }
  return { road, warehouse, workshop, best }
}
function buildStreet(w: World, t: Town, c: City, emit: Emit) {
  const s = t.eco.stock
  c.status = '筹建主街，需木材 3、石料 3、成年居民与公库铜币'
  if (s.木材 < 3 || s.石料 < 3) return
  const p = builder(t)
  if (!p) return
  const { road, warehouse, workshop, best } = streetPlan(c, t.people.bank)
  if (!road.length) return
  c.road = road
  c.warehouse = warehouse
  c.workshop = workshop
  const pre = t.people.bank
  s.木材 -= 3
  s.石料 -= 3
  build(w, t, c, p, '仓库', warehouse)
  build(w, t, c, p, '工坊', workshop)
  for (const j of road) build(w, t, c, p, '道路', j)
  transfer(
    w,
    t,
    null,
    p,
    c.sites.reduce((sum, b) => sum + b.cost, 0),
    13,
  )
  const note = record(
    w,
    c,
    '议会取木材 3、石料 3，支付 ' +
      p.name +
      ' #' +
      p.id +
      ' 整地及建造费 ' +
      (pre - t.people.bank) +
      ' 铜。方案评分 ' +
      best +
      '，临林与临河各减 5。',
  )
  c.anchor = emit(t, '街区', t.name + '主街落成', note, true)
}
function housePlan(c: City) {
  let cost = Infinity,
    plot = -1
  for (const k of c.road)
    for (const tile of [k - 9, k + 9]) {
      if (c.sites.some((b) => b.tile === tile)) continue
      if (c.value[tile] < cost) {
        cost = c.value[tile]
        plot = tile
      }
    }
  return { plot, cost }
}
function housing(w: World, t: Town, c: City) {
  if (w.tick % 4 || t.eco.stock.木材 < 2 || c.houses >= 8 || t.pop <= c.houses * 20) return
  const p = builder(t)
  if (!p) return
  const { plot, cost } = housePlan(c)
  if (t.people.bank < cost + 12) return
  build(w, t, c, p, '住宅', plot)
  t.eco.stock.木材 -= 2
  c.houses++
  record(
    w,
    c,
    '议会用木材 2，按地价付 ' + p.name + ' #' + p.id + ' ' + cost + ' 铜，住宅落在地块 ' + plot + '。',
  )
}
function trace(w: World, p: Project, text: string) {
  const prior = p.log.at(-1)
  if (prior?.text === text && prior.until + 1 === w.tick) prior.until = w.tick
  else p.log.push({ tick: w.tick, until: w.tick, text })
}
function plan(w: World, t: Town, c: City) {
  const street = c.road.length === 0
  let title: Project['title'] = street ? '主街' : '住宅'
  const sites: Planned[] = []
  function add(type: Building, tile: number) {
    const cost = c.value[tile]
    const need = type === '道路' ? 2 + Math.floor(cost / 2) : (type === '住宅' ? 9 : 6) + cost
    sites.push({ type, tile, cost, need, work: 0 })
  }
  let note = ''
  if (street) {
    const pick = (budget: number) => c.urban ? initialStreet(w,t,c,budget) : streetPlan(c,budget)
    let d = pick(t.people.bank)
    if (!d.road.length) d = pick(Infinity)
    for (const tile of d.road) add('道路', tile)
    add('工坊', d.workshop)
    add('仓库', d.warehouse)
    note = c.urban
      ? '依地价、地形和林地择址，公仓朝向' + (c.urban.land.quay ? '岸线' : '农田') + '，留出街心和装卸场。'
      : '比较地价、路程及林河位置，选定方案 ' + d.best + ' 分。'
  } else if (c.urban) {
    const next = expansion(w,t,c)
    if (!next) return
    title = next.title
    for (const s of next.sites) add(s.type,s.tile)
    note = next.note
  } else {
    if (w.tick % 4 || c.block >= 0 || c.houses >= 8 || t.pop <= c.houses * 20) return
    const { plot } = housePlan(c)
    if (plot < 0) return
    add('住宅', plot)
    note = t.pop + ' 人，现有 ' + c.houses + ' 栋住宅，每栋按 20 人筹建，选择沿街最便宜的空地。'
  }
  const project: Project = {
    id: w.tick,
    title,
    sites,
    stage: '选址',
    pause: '',
    builder: 0,
    done: 0,
    total: sites.reduce((s, p) => s + p.need, 0),
    wood: 0,
    stone: 0,
    cost: sites.reduce((s, p) => s + p.cost, 0),
    paid: 0,
    log: [],
  }
  c.project = project
  if (street) c.status = '议会已选定主街地块'
  trace(
    w,
    project,
    '选址 · ' +
      note +
      sites.map((v) => v.type + ' #' + v.tile).join('、') +
      '。预算 ' +
      project.cost +
      ' 铜。',
  )
}
export function materials(p: Project) {
  if (p.title === '主街') return { wood: 3, stone: 3 }
  if (p.title === '住宅') return { wood: 2, stone: 0 }
  if (p.title === '联络巷') return { wood: 1, stone: 2 }
  return { wood: p.title === '翻修' ? 1 : 2, stone: 1 }
}
function construct(w: World, t: Town, c: City, emit: Emit) {
  const p = c.project!
  if (w.tick === p.id) return
  function pause(text: string) {
    p.pause = text
    trace(w, p, '停工 · ' + text)
    if (p.title === '主街') c.status = p.title + '停工 · ' + text
  }
  p.pause = ''
  const absent = assignedResidents(w, t.id)
  const worker =
    t.people.alive.find((r) => r.id === p.builder && adult(r) && !absent.has(r.id)) ?? builder(t, absent)
  p.builder = worker?.id ?? 0
  if (!worker) return pause(t.pop ? '缺少可在城内领工的健康成年人' : '城址无人，待复居')
  if (c.block >= 0) return pause('道路 #' + c.block + ' 阻断')
  // An unfinished street cannot hire shareholders or ship orders. Retain
  // a public reserve of twelve copper coins; transfer only on completion.
  if (t.people.bank < p.cost - p.paid + 12) return pause('民生公账需至少 ' + (p.cost - p.paid + 12) + ' 铜')
  const m = materials(p),
    s = t.eco.stock
  if (p.wood < m.wood || p.stone < m.stone) {
    p.stage = '备料'
    const wood = Math.min(m.wood - p.wood, s.木材, 2),
      stone = Math.min(m.stone - p.stone, s.石料, 2)
    if (!wood && !stone)
      return pause(
        '公仓缺' +
          [p.wood < m.wood ? '木材' : '', p.stone < m.stone ? '石料' : ''].filter(Boolean).join('与'),
      )
    s.木材 -= wood
    p.wood += wood
    s.石料 -= stone
    p.stone += stone
    const ready = p.wood === m.wood && p.stone === m.stone
    trace(w, p, '备料 · 从公仓领木材 ' + wood + '、石料 ' + stone + (ready ? '，下季可施工。' : '。'))
    if (p.title === '主街') c.status = ready ? '主街材料到齐' : '主街正在备料'
    return
  }
  p.stage = '施工'
  let skilled = 0
  for (const r of t.people.alive)
    if (adult(r) && r.job === '生产' && !absent.has(r.id) && ++skilled === 4) break
  const strain = t.food === 0 || worker.hunger > 60,
    proficient = worker.skill >= 24 && worker.job === '生产'
  const capacity = 2 + skilled + Number(proficient) + Math.min(2, t.era)
  const work = Math.min(p.total - p.done, strain ? Math.ceil(capacity / 2) : capacity)
  p.done += work
  worker.focus = Math.max(0, worker.focus - 2)
  const result: string[] = []
  for (let left = work; left > 0;) {
    const next = p.sites[0]
    const delta = Math.min(next.need - next.work, left)
    next.work += delta
    left -= delta
    const complete = next.work === next.need
    result.push(
      next.type + ' #' + next.tile + ' +' + delta + (complete ? '，验收付 ' + next.cost + ' 铜' : ''),
    )
    if (!complete) continue
    completeSite(w, t, c, p, worker)
  }
  trace(
    w,
    p,
    '施工 · ' +
      worker.name +
      ' #' +
      worker.id +
      ' 领工。基础 2、生产劳力 +' +
      skilled +
      (proficient ? '、熟练 +1' : '') +
      '、时代 +' +
      Math.min(2, t.era) +
      (strain ? '，粮食吃紧减半' : '') +
      '，本季完成 ' +
      work +
      ' 工。' +
      result.join('。') +
      '。',
  )
  finishProject(w, t, c, p, emit)
}

function completeSite(w: World, t: Town, c: City, p: Project, worker: Person) {
  const { tile, type, cost } = p.sites.shift()!
  transfer(w, t, null, worker, cost, 13)
  p.paid += cost
  if (p.title === '翻修') {
    c.urban!.rebuilt.push({tile, tick:w.tick, era:t.era, project:p.id})
    return
  }
  c.sites.push({ tile, type, cost, tick: w.tick, builder: worker.id, project: p.id, ...(c.urban ? {era:t.era} : {}) })
  if (type === '道路') c.road.push(tile)
  if (type === '住宅') c.houses++
  if (type === '仓库') c.warehouse = tile
  if (type === '工坊') c.workshop = tile
}
function finishProject(w: World, t: Town, c: City, p: Project, emit: Emit) {
  if (p.title === '主街') c.status = '主街施工 ' + p.done + ' / ' + p.total + ' 工'
  if (p.sites.length) return
  p.stage = '启用'
  const summary =
    '第 ' +
    p.id +
    ' 季选址，第 ' +
    w.tick +
    ' 季验收。投入木材 ' +
    p.wood +
    '、石料 ' +
    p.stone +
    '，完成 ' +
    p.done +
    ' 工，实付 ' +
    p.paid +
    ' 铜。'
  trace(w, p, '启用 · ' + summary)
  record(w, c, p.title + '落成。' + summary)
  const event = emit(t, p.title === '主街' ? '街区' : '落成', t.name + p.title + '落成', summary, true, [
    c.anchor,
    t.polity.founder,
  ])
  if (p.title === '主街') {
    c.anchor = event
    c.status = '主街已启用，下季招募工坊业主'
  }
  ;(c.projects ??= []).push(p)
  delete c.project
}
function suspend(w: World, c: City, reason: string) {
  const p = c.project!
  if (c.shift) c.shift.stopped = true
  p.pause = reason
  if (p.title === '主街') c.status = '主街停工 · ' + reason
  trace(w, p, '停工 · ' + reason)
}
function obstacle(t: Town, c: City) {
  if (c.block >= 0) return '道路 #' + c.block + ' 阻断'
  const reserve = c.project!.cost - c.project!.paid + 12
  if (t.people.bank < reserve) return '民生公账需至少 ' + reserve + ' 铜'
}

// 2.6: commit a season's roster after extraction has reserved its workers.
// Only the beats listed in jobs can change materials, land or balances.
export function planShifts(w: World) {
  for (const t of w.towns) {
    const c = w.industry.cities[t.id]
    if (!c) continue
    delete c.shift
    const p = c.project
    if (!p || w.tick <= p.id) continue
    p.pause = ''
    const absent = assignedResidents(w, t.id)
    for (const a of t.housing?.shift?.workers ?? []) absent.add(a.person)
    for (const x of w.landUse ?? []) {
      if (x.town !== t.id) continue
      if (x.tick !== w.tick) {
        if (w.flow?.traffic) for (const m of x.crew ?? []) if (carrierBusy(m,orderTime(w,x,0))) absent.add(m.person)
        continue
      }
      if (x.person !== undefined) absent.add(x.person)
      for (const m of x.crew ?? []) absent.add(m.person)
    }
    const crew: Person[] = []
    const leader =
      t.people.alive.find((r) => r.id === p.builder && adult(r) && !absent.has(r.id)) ?? builder(t, absent)
    p.builder = leader?.id ?? 0
    if (!leader) {
      suspend(w, c, t.pop ? '缺少能出工的成年人' : '城址无人，待复居')
      continue
    }
    const issue = obstacle(t, c)
    if (issue) {
      suspend(w, c, issue)
      continue
    }
    crew.push(leader)
    for (const r of t.people.alive) {
      if (adult(r) && !absent.has(r.id) && r.id !== leader.id && r.job === '生产') crew.push(r)
      if (crew.length === 4) break
    }
    // Two base units can be shared even in a hamlet where all skilled
    // workers are away mining. Prefer a trader for the second carrying job.
    if (crew.length === 1) {
      const available = (r: Person) => adult(r) && !absent.has(r.id) && r.id !== leader.id
      const carrier =
        t.people.alive.find((r) => r.job === '贸易' && available(r)) ?? t.people.alive.find(available)
      if (carrier) crew.push(carrier)
    }
    const s: Shift = { tick: w.tick, project: p.id, people: [], jobs: [] }
    c.shift = s
    const m = materials(p)
    if (p.wood < m.wood || p.stone < m.stone) {
      p.stage = '备料'
      const depot = c.warehouse >= 0 ? c.warehouse : p.sites.find((v) => v.type === '仓库')!.tile
      s.supply = { depot, wood: 0, stone: 0, unloaded: false }
      const n = p.wood < m.wood && p.stone < m.stone ? 2 : 1
      s.people = crew.slice(0, n).map((r) => r.id)
      for (const person of s.people) {
        s.jobs.push({ phase: 12, tile: depot, person }, { phase: 14, tile: p.sites[0].tile, person })
      }
      if (p.title === '主街') c.status = '主街正在备料'
      continue
    }
    p.stage = '施工'
    const skilled = crew.filter((r) => r.job === '生产').length
    const capacity = 2 + skilled + Number(leader.skill >= 24 && leader.job === '生产') + Math.min(2, t.era)
    const strain = t.food === 0 || leader.hunger > 60
    const work = Math.min(p.total - p.done, strain ? Math.ceil(capacity / 2) : capacity)
    s.people = crew.slice(0, work).map((r) => r.id)

    // Up to five sessions. Never cross between sites during a single session.
    // Each unit belongs to a named worker. All members attend the current site.
    let i = 0,
      remaining = p.sites[0].need - p.sites[0].work
    const blocks = Math.min(5, work)
    for (let j = 0; j < blocks && s.jobs.length < work; j++) {
      const phase = blocks === 1 ? 10 : 6 + 2 * Math.round((4 * j) / (blocks - 1))
      const n = Math.min(remaining, Math.ceil((work - s.jobs.length) / (blocks - j)))
      for (let k = 0; k < n; k++) {
        const person = s.people[s.jobs.length % s.people.length]
        s.jobs.push({ phase, tile: p.sites[i].tile, person })
      }
      remaining -= n
      if (remaining === 0) remaining = p.sites[++i]?.need ?? 0
    }
  }
}

export function buildBeat(w: World, phase: number, emit: Emit) {
  if (phase < 6 || phase > 14 || phase % 2) return
  for (const t of w.towns) {
    const c = w.industry.cities[t.id],
      s = c?.shift,
      p = c?.project
    if (!s || s.stopped || !p || s.project !== p.id) continue
    const jobs = s.jobs.filter((j) => j.phase === phase)
    if (!jobs.length) continue
    const cart = s.supply,
      stock = t.eco.stock
    const staff = s.people.map((id) => t.people.alive.find((a) => a.id === id && adult(a)))
    const issue = obstacle(t, c) ?? (staff.some((r) => !r) ? '本季有人无法继续出工' : '')
    if (issue) {
      if (cart && !cart.unloaded) {
        addStock(w, t, '木材', cart.wood)
        addStock(w, t, '石料', cart.stone)
        cart.wood = cart.stone = 0
      }
      suspend(w, c, issue)
      continue
    }
    if (cart) {
      if (phase === 12) {
        const m = materials(p)
        cart.wood = Math.min(m.wood - p.wood, stock.木材, 2)
        cart.stone = Math.min(m.stone - p.stone, stock.石料, 2)
        if (!cart.wood && !cart.stone) {
          suspend(w, c, '仓内缺少所需材料')
          continue
        }
        stock.木材 -= cart.wood
        stock.石料 -= cart.stone
        trace(w, p, '第 12 刻从仓库领木材 ' + cart.wood + '、石料 ' + cart.stone + '。')
      } else {
        cart.unloaded = true
        p.wood += cart.wood
        p.stone += cart.stone
        trace(w, p, '第 14 刻 ' + staff.map((r) => r!.name).join('、') + ' 将材料送到工地。')
      }
      continue
    }
    const site = p.sites[0]
    site.work += jobs.length
    p.done += jobs.length
    if (phase === s.jobs[0].phase) for (const a of staff) a!.focus = Math.max(0, a!.focus - 2)
    const complete = site.work === site.need
    const leader = staff[0]!
    trace(
      w,
      p,
      '第 ' +
        phase +
        ' 刻 ' +
        site.type +
        ' #' +
        site.tile +
        ' · ' +
        jobs.map((j) => staff[s.people.indexOf(j.person)]!.name + ' +1 工').join('、') +
        (complete ? '，验收付领工 ' + leader.name + ' ' + site.cost + ' 铜。' : '。'),
    )
    if (complete) completeSite(w, t, c, p, leader)
    finishProject(w, t, c, p, emit)
  }
}

// Public deposits back the street bank in full. One note is shared by debtor
// and creditor. Cash in escrow or the bank is never part of council cash.
function incorporate(w: World, t: Town, c: City, emit: Emit) {
  c.status = w.tick < c.freeze ? '清算后暂停出租' : '待两名愿冒险的居民各入股 4 铜，公库需 28 铜'
  if (t.people.bank < 28 || w.tick < c.freeze) return
  const owners: Person[] = []
  for (const p of t.people.alive)
    if (investor(p)) {
      owners.push(p)
      if (owners.length === 2) break
    }
  if (owners.length < 2) return
  const id = w.industry.next++
  const firm = (c.firm = {
    id,
    opened: w.tick,
    holders: owners.map(share),
    cash: 8,
    profit: 0,
    paid: 0,
    lease: 6,
    batches: 0,
  })
  for (const p of owners) join(w, t, p, id, true)
  t.people.bank -= 8
  t.people.bank += 6
  firm.cash -= 6
  c.deposit = 12
  t.people.bank -= 12
  c.bank = 12
  const n: Note = {
    id: w.industry.next++,
    firm: id,
    tick: w.tick,
    principal: 10,
    interest: c.defaulted ? 2 : 1,
    due: w.tick + 20,
    paid: 0,
    payments: [],
    writeoff: 0,
    end: -1,
  }
  c.notes.push(n)
  if (c.notes.length > 4) c.notes.shift()
  c.bank -= 10
  firm.cash += 10
  if (w.living) {
    const company = fund(t, '企业', id),
      bank = fund(t, '银行'),
      city = fund(t, '公账')
    paid(w, company, city, 6, '铜', '厂房租权')
    paid(w, city, bank, 12, '铜', '银行存款')
    paid(w, bank, company, 10, '铜', '工坊借款 #' + n.id)
  }
  const note = record(
    w,
    c,
    '工坊 #' +
      id +
      '，' +
      owners.map((p) => p.name + ' #' + p.id).join('、') +
      ' 各出资 4，付公库租权 6。公库存 12，银行贷 10，借据 #' +
      n.id +
      '。',
  )
  emit(t, '企业', t.name + '工坊 #' + id + ' 开业', note, c.notes.length === 1, [c.anchor])
}
function settleDeposit(w: World, t: Town, c: City, n: Note) {
  n.end = w.tick
  n.writeoff = n.principal + n.interest - n.paid
  record(
    w,
    c,
    '借据 #' +
      n.id +
      ' 收 ' +
      n.paid +
      '，核销 ' +
      n.writeoff +
      '。公库取回存款及净收益共 ' +
      c.bank +
      ' 铜。',
  )
  c.bad += n.writeoff
  t.people.bank += c.bank
  if (w.living) paid(w, fund(t, '银行'), fund(t, '公账'), c.bank, '铜', '银行兑付')
  c.bank = c.deposit = 0
}
function payNote(w: World, c: City, n: Note, available: number) {
  const f = c.firm!
  const amount = Math.min(Math.max(available, 0), n.principal + n.interest - n.paid)
  if (!amount) return
  n.payments.push([w.tick, amount])
  f.profit -= Math.max(0, n.paid + amount - Math.max(n.principal, n.paid))
  f.cash -= amount
  n.paid += amount
  c.bank += amount
  if (w.living) {
    const t = w.towns[w.industry.cities.indexOf(c)]
    paid(w, fund(t, '企业', f.id), fund(t, '银行'), amount, '铜', '工坊还款 #' + n.id)
  }
}
const latest = (c: City) => c.orders[c.orders.length - 1]
function giveBack(w: World, t: Town, c: City, o: Order) {
  o.status = '退货'
  o.end = w.tick
  t.people.bank += o.escrow
  if (w.living) paid(w, fund(t, '托管', o.id), fund(t, '公账'), o.escrow, '铜', '退货退款')
  o.escrow = 0
  c.stock += o.quantity
  c.batch = o.batch
  o.cell = c.workshop
  record(w, c, '订单 #' + o.id + ' 撤回，货归工坊，公库收回 ' + o.price + ' 铜预付款。')
}
function liquidate(w: World, t: Town, c: City, n: Note, emit: Emit) {
  const f = c.firm!,
    o = latest(c)
  if (o?.escrow) giveBack(w, t, c, o)
  const buyout = Math.min(t.people.bank, 2 + c.stock / 2)
  t.people.bank -= buyout
  f.cash += buyout
  if (w.living) paid(w, fund(t, '公账'), fund(t, '企业', f.id), buyout, '铜', '回购租权与余货')
  c.supplies += c.stock
  c.rescued += c.stock
  c.stock = 0
  if (n.end < 0) {
    payNote(w, c, n, f.cash)
    settleDeposit(w, t, c, n)
    if (n.writeoff) c.defaulted++
  }
  distribute(w, t, c, f.cash)
  const note = record(
    w,
    c,
    '公库以 ' +
      buyout +
      ' 铜回购租权和余货。借据 #' +
      n.id +
      ' 核销 ' +
      n.writeoff +
      '，余款归股东，空置份额归公库。',
  )
  c.firm = null
  c.freeze = w.tick + 32
  c.hiring = -6
  c.status = '清算完毕，公库接管厂房'
  emit(t, '清算', t.name + '工坊 #' + f.id + ' 清算', note, true, [c.anchor, w.catalysts[t.id]])
}
// Shares are cooperative membership seats. A departed member's seat reverts
// to the council at the next dividend; joining residents purchase it at par.
function distribute(w: World, t: Town, c: City, amount: number) {
  const f = c.firm!
  f.cash -= amount
  f.paid += amount
  t.people.bank += amount
  for (let j = 0; j < 2; j++) {
    const h = f.holders[j],
      part = Math.floor((amount + j) / 2)
    let p = t.people.alive.find((a) => a.id === h.id)
    if (!p) {
      if (h.id) record(w, c, '#' + h.id + ' 已离开本城或去世，社员席位转公库。')
      f.holders[j] = { id: 0, name: '公库' }
      if (f.cash) {
        p = t.people.alive.find((a) => investor(a) && a.id !== f.holders[1 - j].id)
        if (p) {
          join(w, t, p, f.id)
          f.holders[j] = share(p)
          record(w, c, p.name + ' #' + p.id + ' 付 4 铜认购空置席位。')
        }
      }
    }
    if (p) transfer(w, t, null, p, part, 16, t.people, f.id)
    else if (w.living) paid(w, fund(t, '企业', f.id), fund(t, '公账'), part, '铜', '空置席位分配')
  }
  if (amount)
    record(
      w,
      c,
      '工坊 #' +
        f.id +
        ' 分配 ' +
        amount +
        ' 铜予 ' +
        f.holders.map((h) => h.name + ' #' + h.id).join('、') +
        '。',
    )
}
function receive(w: World, t: Town, c: City, o: Order) {
  if (disabledSite(c, '仓库') || disabledSite(c, '道路')) {
    o.status = '滞留'
    if (++o.wait >= 6) giveBack(w, t, c, o)
    return
  }
  if (c.urban) {
    if (cartStop(c)) {
      o.status = '滞留'
      if (++o.wait >= 6) giveBack(w,t,c,o)
      return
    }
    if (o.cell !== c.urban.trunk.at(-1)) return
    if (t.eco.receivingPaused) {
      o.status = '滞留'
      c.status = '货车在公仓外候卸'
      return
    }
  } else if (c.block >= o.cell && c.block <= o.cell + 2) {
    o.cell = Math.max(o.cell, c.block - 1)
    o.status = '滞留'
    if (++o.wait >= 6) giveBack(w, t, c, o)
    return
  }
  if (!c.urban && t.eco.receivingPaused && o.cell + 2 >= c.road[c.road.length - 1]) {
    o.cell = c.road[c.road.length - 1]
    o.status = '滞留'
    c.status = '货车在公仓外候卸'
    return
  }
  if (!c.urban) {
    o.status = '在途'
    o.cell += 2
    if (o.cell < c.road[c.road.length - 1]) return
  }
  o.cell = c.warehouse
  o.status = '入库'
  o.end = w.tick
  const f = c.firm!
  f.cash += o.escrow
  if (w.living) paid(w, fund(t, '托管', o.id), fund(t, '企业', f.id), o.escrow, '铜', '工料入库')
  f.profit += o.escrow
  o.escrow = 0
  c.supplies += o.quantity
  record(w, c, '订单 #' + o.id + ' 入库，工坊 #' + f.id + ' 收 ' + o.price + ' 铜。')
}
function order(w: World, t: Town, c: City) {
  const f = c.firm!
  if (disabledSite(c, '工坊') || disabledSite(c, '仓库') || disabledSite(c, '道路')) {
    c.status = '战损停工，等待实际修复'
    return
  }
  if (interrupted(c)) {
    c.status = '街道中断，新单暂停'
    return
  }
  if (latest(c)?.escrow) {
    c.status = c.urban
      ? (c.urban.flow?.stop ?? (latest(c).status === '滞留' ? '货车候卸' : '工料运往公仓'))
      : '等候议会验收'
    return
  }
  if (c.supplies >= 5) {
    c.status = '议会备货充足'
    return
  }
  if (t.people.bank < 11) {
    c.status = '公库采购资金不足'
    return
  }
  if (!c.stock && (t.eco.stock.纤维 < 2 || f.cash < 7)) {
    c.status = '需纤维 2 和周转金 7 铜'
    return
  }
  const old = latest(c)
  let worker: Share
  const input = c.stock ? 0 : 2
  if (input) {
    const all = t.people.alive
    const away = w.progressive ? assignedResidents(w, t.id) : undefined
    if (w.flow?.traffic) {
      for (const a of t.housing?.shift?.workers ?? []) if (!a.stopped) away?.add(a.person)
    }
    let employee: Person | undefined
    for (let i = 0; i < all.length; i++) {
      const p = all[(i + f.batches) % all.length]
      if (adult(p) && (p.job === '生产' || p.job === '贸易') && !away?.has(p.id)) {
        employee = p
        break
      }
    }
    if (!employee) {
      c.status = '招募生产或贸易工人'
      return
    }
    worker = share(employee)
    t.eco.stock.纤维 -= 2
    f.cash -= 7
    f.profit -= 7
    t.people.bank += 7
    if (w.living) paid(w, fund(t, '企业', f.id), fund(t, '公账'), 2, '铜', '购纤维 2 份')
    transfer(w, t, null, employee, 5, 15, t.people, f.id)
    f.batches++
    if (f.batches === 1)
      remember(w, employee, '为工坊 #' + f.id + ' 加工首批工料，订单 #' + w.industry.next + '，实收 5 铜。')
    c.batch = w.industry.next
    c.made += 4
  } else worker = old.worker
  t.people.bank -= 11
  const o: Order = {
    id: w.industry.next++,
    firm: f.id,
    buyer: t.id,
    tick: w.tick,
    worker,
    wages: input ? 5 : 0,
    input,
    quantity: 4,
    price: 11,
    escrow: 11,
    cell: c.road[0],
    wait: 0,
    status: '在途',
    end: -1,
    batch: c.batch,
  }
  c.orders.push(o)
  if (w.living) paid(w, fund(t, '公账'), fund(t, '托管', o.id), o.escrow, '铜', '工料预付款')
  if (c.orders.length > 6) c.orders.shift()
  c.stock = 0
  c.status = '发货，公库已付托管金'
  record(
    w,
    c,
    '订单 #' +
      o.id +
      '，工坊付公库 ' +
      input +
      ' 铜购料，付 #' +
      worker.id +
      ' 工资 ' +
      o.wages +
      ' 铜，公库托管 11 铜。',
  )
}
function cityTurn(w: World, t: Town, c: City, emit: Emit) {
  if (t.pop && c.supplies) {
    c.used++
    c.supplies--
  }
  if (!w.progressive && !c.road.length) {
    if (t.pop) buildStreet(w, t, c, emit)
    if (!c.road.length) return
  }
  if (c.block >= 0 && w.tick - c.broken >= 28 && t.eco.stock.石料 >= 2 && t.people.bank >= 4) {
    const b = builder(t, w.progressive ? assignedResidents(w, t.id) : undefined)
    if (b) {
      t.eco.stock.石料 -= 2
      transfer(w, t, null, b, 4, 13)
      record(w, c, '议会调石料 2、付 #' + b.id + ' 4 铜修复 #' + c.block + '。')
      c.block = -1
    }
  }
  if (w.progressive === true) {
    if (t.pop && !c.project && !c.shift) plan(w, t, c)
    const street = c.project?.title === '主街'
    if (c.project && !w.flow?.individual) construct(w, t, c, emit)
    if (c.shift && !c.project && c.projects?.at(-1)?.title === '主街') return
    if (street || !c.road.length) return
  }
  if (!interrupted(c) && t.pop) {
    if (!w.progressive) housing(w, t, c)
    if (!c.firm && !disabledSite(c, '工坊')) incorporate(w, t, c, emit)
  }
  const f = c.firm
  if (!f) {
    c.hiring = interrupted(c) || w.tick < c.freeze ? -6 : 0
    return
  }
  const o = latest(c),
    n = c.notes[c.notes.length - 1]
  if (!t.pop) {
    liquidate(w, t, c, n, emit)
    return
  }
  if (o?.escrow) receive(w, t, c, o)
  if (n.end < 0) {
    const due = w.tick >= n.due
    if (due || f.profit > 0) payNote(w, c, n, due ? f.cash : Math.max(0, f.cash - 8))
    if (n.paid === n.principal + n.interest) settleDeposit(w, t, c, n)
    else if (w.tick >= n.due + 4) {
      liquidate(w, t, c, n, emit)
      return
    }
  }
  if (n.end >= 0) {
    if (f.cash < 7 && !latest(c)?.escrow && !c.stock) {
      liquidate(w, t, c, n, emit)
      return
    }
    if (f.cash >= 16) distribute(w, t, c, 2 * Math.floor((f.cash - 10) / 2))
  }
  order(w, t, c)
  c.hiring =
    interrupted(c) ? -6 : c.status.startsWith('招募') ? 8 : w.tick - (latest(c)?.tick ?? -100) <= 6 ? 5 : 0
}
export function industry(w: World, emit: Emit) {
  const state = w.industry
  for (const t of w.towns) {
    const c = state.cities[t.id] ?? (state.cities[t.id] = local(w, t))
    cityTurn(w, t, c, emit)
    const o = latest(c),
      n = c.notes[c.notes.length - 1]
    if (c.made !== c.supplies + c.used + c.stock + (o?.escrow ? o.quantity : 0))
      throw Error('工料的库存、在途与领用数量不符')
    if (n && n.end < 0 && c.deposit !== c.bank + n.principal - n.paid) throw Error('借据与银行流水不符')
  }
}
