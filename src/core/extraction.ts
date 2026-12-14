import type { World, Town, Emit } from './types'
import { current, mined } from './provision'
import { effort, type Person } from './people'
import { orderTime, planHaulTraffic, trafficDue, unloadGates } from './traffic'
import { grounds, workers, trace, type LandUse, type Carrier, type CarrierTime } from './landUse'
import { stockAt, withdraw, replenish, type Deposit } from './resources'
import { addStock } from './freight'
import { transfer } from './household'

type Cargo = NonNullable<LandUse['cargo']>
type Good = Cargo[number]['good']
const deposit: Record<Good, Deposit> = { 木材: '林木', 矿石: '矿石', 煤炭: '煤炭', 粮食: '鱼群', 草药: '药草', 纤维: '野麻' }
const sum = (cargo: Cargo) => cargo.reduce((s, c) => s + c.amount, 0)
const manifest = (cargo: Cargo) => cargo.map((c) => c.good + ' ' + c.amount).join('、')
const item = (good: Good, amount: number) => ({ good, amount })

export function backfill(w: World, t: Town, ore: number, coal = 0) {
  const sites = grounds(w, t)
  const tile = sites.ore?.at(-1) ?? t.x + w.map.width * t.y
  replenish(w, tile, '矿石', ore)
  replenish(w, tile, '煤炭', coal)
  return tile
}
function syncFish(w: World, t: Town, tile: number, caught = 0) {
  const pool = stockAt(w, tile, '鱼群')
  if (pool) t.eco.fish = { stock: pool.after, grew: pool.grew, max: pool.max, caught }
}

// A shared site can host multiple parties. Reserve only in the season's
// manifest; the deposit remains untouched until collection.
function choose(w: World, options: ({ tile: number } | number)[], wants: Cargo) {
  const others = w.landUse ?? []
  let best: { tile: number; cargo: Cargo; n: number } | undefined
  for (const choice of options) {
    const tile = typeof choice === 'number' ? choice : choice.tile
    const cargo: Cargo = []
    let full = true
    for (const { good, amount } of wants) {
      const stock = stockAt(w, tile, deposit[good])
      if (!stock || !stock.after) {
        full = false
        continue
      }
      let spare = stock.after
      for (const x of others)
        if (x.tile === tile && x.phase === '出发' && x.kind !== '狩猎')
          for (const c of x.cargo!) if (c.good === good) spare -= c.amount
      if (spare < Math.min(amount, stock.max)) full = false
      if (spare > 0) cargo.push(item(good, Math.min(spare, amount)))
    }
    const n = sum(cargo)
    if (n > (best?.n ?? 0)) best = { tile, cargo, n }
    if (full) break
  }
  return best
}

export function planGather(w: World, t: Town, loads: number, automated: boolean, g: number, space: number) {
  const e = t.eco,
    f = e.nature.flow,
    wood = f.wood,
    hunt = f.hunt
  f.wood = f.hunt = 0
  const sites = grounds(w, t),
    opts = sites.options
  delete e.fish
  if (!opts) return 0
  const worker = workers(w, t)
  function schedule(
    kind: LandUse['kind'],
    route: number[],
    cargo: Cargo,
    unit: string,
    by?: Person,
    dock?: number,
  ) {
    const amount = kind === '狩猎' ? sum(cargo) / 3 : sum(cargo)
    const who = by ? (w.flow?.individual ? by.name : by.job + '代表 ' + by.name) + ' #' + by.id : '制造机体'
    ;(w.landUse ??= []).push({
      id: t.id + ':' + kind + ':城' + (w.flow?.traffic ? ':' + w.tick : ''),
      kind,
      town: t.id,
      tick: w.tick,
      tile: route.at(-1)!,
      route,
      phase: '出发',
      cargo,
      amount,
      unit,
      ...(by ? { person: by.id } : {}),
      ...(dock !== undefined ? { dock } : {}),
      detail: who + '出发，计划带回' + manifest(cargo) + '。',
    })
  }
  // Take turns reserving scarce gatherers: keep food and timber professions viable
  // in a small settlement while still staffing the two material chains.
  const firstPlants = !!w.flow?.community && ((w.tick + t.id) % 3 !== 0)
  if (firstPlants) gatherPlants()
  if (wood > 0) {
    const found = choose(w, opts.forest, [item('木材', wood)])
    const p = found && worker('采集')
    if (found && p) schedule('伐木', trace(opts.parent, found.tile), found.cargo, '份木材', p)
  }
  if (hunt && sites.hunt) {
    const p = worker('采集')
    if (p) schedule('狩猎', sites.hunt.slice(), [item('粮食', hunt * 3)], '只鹿', p)
  }
  const ore = Math.min(loads, e.ore, 120 - e.stock.矿石)
  const coal = Math.min(loads, e.coal, 120 - e.stock.煤炭)
  if (ore || coal) {
    const core = t.x + t.y * w.map.width
    const options =
      w.flow!.resources[core]?.矿石 || w.flow!.resources[core]?.煤炭 ? [core, ...opts.rock] : opts.rock
    const found = choose(
      w,
      options,
      [item('矿石', ore), item('煤炭', coal)].filter((x) => x.amount > 0),
    )
    if (found) {
      const p = worker('生产')
      if (p || automated) schedule('采矿', trace(opts.parent, found.tile), found.cargo, '份矿产', p)
    }
  }
  const n = fish()
  if (w.flow?.community && !firstPlants) gatherPlants()
  if (w.flow?.individual) assignCarriers(w, t, worker)
  return n

  function gatherPlants() {
    if (!opts || !g) return
    const goods: ('草药' | '纤维')[] = (w.tick + t.id) % 2 ? ['草药', '纤维'] : ['纤维', '草药']
    for (const good of goods) {
      const herb = good === '草药'
      const target = herb ? 16 : 24
      const outstanding = (w.landUse ?? []).filter(a => a.town === t.id).reduce((total, a) => {
        for (const m of a.crew ?? []) if (m.status === '待采' || m.status === '在途')
          for (const c of m.cargo) if (c.good === good) total += c.amount
        return total
      }, 0)
      const need = target - e.stock[good] - outstanding
      if (need <= 0) continue
      const amount = Math.min(need, Math.max(1, Math.min(8, Math.ceil(g / (herb ? 6 : 4)))))
      const found = choose(w, opts.plants, [item(good, amount)])
      if (!found) continue
      const p = worker('采集')
      if (p) schedule(herb ? '采药' : '割麻', trace(opts.parent, found.tile), found.cargo, '份' + good, p)
    }
  }

  function fish() {
    if (!sites.port || !opts) return 0
    syncFish(w, t, opts.sea[0])
    if (!g || space < 1 || t.weather === '暴雨') return 0
    const p = worker('采集')
    if (!p) return 0
    const labor = Math.min(g, effort(p) / 100)
    const requested = Math.min(space, Math.ceil(labor * (w.tick % 4 === 3 ? 2 : 3)))
    const found = choose(w, opts.sea, [item('粮食', requested)])
    if (!found) return 0
    syncFish(w, t, found.tile)
    schedule(
      '捕鱼',
      sites.port.approach.concat(trace(opts.wave, found.tile)),
      found.cargo,
      '份粮',
      p,
      sites.port.approach.at(-1),
    )
    return labor
  }
}

// First secure at least one worker per scheduled site, then share remaining
// workers fairly. The crew's cargo IS the city manifest split into shares.
// Neither harvest nor deposit is multiplied by the number of participants.
function assignCarriers(w: World, t: Town, worker: ReturnType<typeof workers>) {
  const trips = (w.landUse ?? []).filter(
    (x) => x.tick === w.tick && x.person !== undefined && x.town === t.id && x.phase === '出发' && x.cargo,
  )
  for (const x of trips) x.crew = [{ person: x.person!, cargo: [] }]
  if (!trips.length) return
  const queue = Array.from(trips)
  // Cycling the first task prevents the smallest party always being last.
  queue.push(...queue.splice(0, (w.tick - 1) % queue.length))
  // A single unloading bay serves at most 24 jobs in a season. The town
  // reserves space for unfinished orders before dispatching extra carriers.
  // Keep the lead worker for each staffed resource site even under pressure.
  const outstanding = w.flow?.traffic ? (w.landUse ?? []).filter(x => x.town === t.id && x.tick < w.tick)
    .reduce((n,x)=>n+(x.crew?.filter(m=>m.status === '待采' || m.status === '在途').length ?? 0),0) : 0
  const limit = w.flow?.traffic ? Math.max(trips.length, 24-outstanding) : Infinity
  let assigned = trips.length
  while (queue.length && assigned < limit) {
    const x = queue.shift()!
    const lots = sum(x.cargo!) / (w.flow?.personal && x.kind === '狩猎' ? 3 : 1)
    if (x.crew!.length >= lots) continue
    const p = worker(x.kind === '采矿' ? '生产' : '采集')
    if (!p) continue
    x.crew!.push({ person: p.id, cargo: [] })
    assigned++
    queue.push(x)
  }
  const roster = w.flow?.personal ? new Map(t.people.alive.map((p) => [p.id, p])) : undefined
  for (const x of trips) {
    shares(x, !!roster && x.kind === '狩猎' ? 3 : 1)
    if (roster)
      for (const member of x.crew!) {
        member.schedule = carrierTime(w.tick, x, roster.get(member.person)!, sum(member.cargo))
        member.status = '待采'
      }
    x.detail = x.crew!.length + ' 人出发，计划带回' + manifest(x.cargo!) + '。'
  }
  if (w.flow?.traffic) planHaulTraffic(w, trips)
}

function shares(x: LandUse, unit = 1) {
  const crew = x.crew
  if (!crew?.length) return
  for (const m of crew) m.cargo = []
  let next = 0
  for (const { good, amount } of x.cargo!) {
    const each = Math.floor(amount / unit / crew.length)
    const rest = (amount / unit) % crew.length
    for (let i = 0; i < crew.length; ++i) {
      const n = each + Number(i < rest)
      if (n) crew[(i + next) % crew.length].cargo.push(item(good, n * unit))
    }
    next = (next + rest) % crew.length
  }
}

// Measure an outing in world beats. The last integer boundary is when the
// carrier reaches their unloading spot. The camera samples this same timetable.
function carrierTime(tick: number, task: LandUse, person: Person, weight: number): CarrierTime {
  const clock = Math.imul(person.id + 17, 1597334677) + Math.imul(tick, 2246822519)
  const hash = Math.imul(clock ^ (clock >>> 16), 0x85ebca6b) >>> 0
  const depart = ((hash >>> 26) + 1 + person.phase * 2) / 12
  const stamina = Math.max(
    0.7,
    Math.min(
      1.35,
      0.72 +
        person.health / 400 +
        person.traits[0] / 270 +
        person.skill / 500 -
        (person.age >= 224 ? 0.16 : 0),
    ),
  )
  const distance = Math.min(5.5, 1.6 + (task.route.length - 1) * 0.17)
  const site = Math.min(9.75, depart + Math.round((8 * distance) / stamina) / 8)
  const pickup = Math.ceil(site + 0.55 + Math.min(1, weight * 0.12))
  const returnTime = (distance + 0.3 + Math.min(1.8, weight * 0.18)) / stamina
  const arrive = Math.min(16, pickup + Math.max(2, Math.ceil(returnTime)))
  return { depart, site, pickup, arrive, home: Math.min(21.5, arrive + 2.5 + ((hash >>> 12) % 13) / 8) }
}

export function botanicalLabor(w: World, t: Town) {
  const ids = new Set<number>()
  for (const task of w.landUse ?? []) {
    if (task.town !== t.id || (task.kind !== '采药' && task.kind !== '割麻')) continue
    for (const m of task.crew ?? []) ids.add(m.person)
  }
  return ids.size ? t.people.alive.reduce((n, p) => n + (ids.has(p.id) ? effort(p) / 100 : 0), 0) : 0
}

export function botanicalPayees(w: World, phase: number) {
  const people: { town: number; id: number }[] = []
  if (!w.flow?.community) return people
  for (const task of w.landUse ?? []) {
    if (task.kind !== '采药' && task.kind !== '割麻') continue
    const time = orderTime(w, task, phase)
    for (const m of task.crew ?? []) {
      if (m.status === '在途' && m.traffic?.start !== undefined && m.traffic.start + 1 <= time)
        people.push({ town: task.town, id: m.person })
    }
  }
  return people
}

export function hasCarrierWork(w: World, phase: number) {
  return (
    !!w.flow?.personal &&
    !!w.landUse?.some(
      (task) => w.flow?.traffic && task.crew?.some(m => trafficDue(m,orderTime(w,task,phase))) ||
        task.tick === w.tick &&
        task.crew?.some((m) => m.schedule?.pickup === phase || m.schedule?.arrive === phase),
    )
  )
}

function harvestLoad(w: World, t: Town, task: LandUse, member: Carrier, emit?: Emit) {
  const e = t.eco,
    nature = e.nature.flow
  const cargo: Cargo = []
  for (const planned of member.cargo) {
    const good = planned.good
    let n: number
    if (task.kind === '狩猎') {
      const deer = Math.min(e.animals, planned.amount / 3)
      e.animals -= deer
      nature.hunt += deer
      n = deer * 3
    } else {
      const quota =
        good === '木材' ? e.trees : good === '矿石' ? e.ore : good === '煤炭' ? e.coal : planned.amount
      n = withdraw(w, task.tile, deposit[good], Math.min(quota, planned.amount))
      if (good === '木材') {
        e.trees -= n
        nature.wood += n
      }
      if (good === '矿石') {
        e.ore -= n
        nature.extraction += n
        if (w.macro?.provision) mined(w,t,task.tile,n,emit)
      }
      if (good === '煤炭') {
        e.coal -= n
        nature.extraction += n
      }
      if (task.kind === '捕鱼') syncFish(w, t, task.tile, (e.fish?.caught ?? 0) + n)
    }
    if (n > 0) cargo.push(item(good, n))
  }
  member.cargo = cargo
}

function describeCrew(task: LandUse) {
  const crew = task.crew!
  let waiting = 0,
    onRoad = 0,
    delivered = 0,
    stopped = 0
  const total = new Map<Good, number>()
  for (const m of crew) {
    if (m.status === '待采') waiting++
    else if (m.status === '在途') onRoad++
    else if (m.status === '已交') delivered++
    else if (m.status === '取消') stopped++
    for (const c of m.cargo) total.set(c.good, (total.get(c.good) ?? 0) + c.amount)
  }
  task.cargo = Array.from(total, ([good, n]) => item(good, n))
  task.amount = sum(task.cargo) / (task.kind === '狩猎' ? 3 : 1)
  task.phase = waiting === crew.length ? '出发' : onRoad || waiting ? '运回' : '入库'
  task.detail =
    '待采 ' +
    waiting +
    ' 人，返程 ' +
    onRoad +
    ' 人，已到仓 ' +
    delivered +
    ' 人。' +
    (stopped ? '缺席 ' + stopped + ' 人。' : '')
}

export function advanceCarriers(w: World, phase: number, emit?: Emit) {
  if (!w.flow?.personal) return
  const changed = new Set<LandUse>()
  for (const task of w.landUse ?? []) {
    if ((!w.flow.traffic && task.tick !== w.tick) || !task.crew?.length || task.phase === '入库') continue
    const time = orderTime(w,task,phase)
    const t = w.towns[task.town]
    let touched = false
    // Natural deaths, departures and changes of job settle after the
    // last delivery. A missing worker at pickup never removes stock.
    let alive: Set<number> | undefined
    for (const m of task.crew) {
      if (!m.schedule) continue
      if (m.status === '待采' && m.schedule.pickup === time) {
        alive ??= new Set(t.people.alive.map((p) => p.id))
        if (alive.has(m.person)) {
          harvestLoad(w, t, task, m, emit)
          if (m.traffic && !m.cargo.length) {
            m.traffic.empty = true
            m.schedule.home = m.traffic.gate + m.traffic.walkHome
          }
          m.status = '在途'
        } else {
          m.cargo = []
          m.status = '取消'
        }
        touched = true
      } else if (!m.traffic && m.status === '在途' && m.schedule.arrive === time) {
        deliverCarrier(w,task,m)
        touched = true
      }
    }
    if (touched) changed.add(task)
  }
  if (w.flow.traffic) unloadGates(w,phase,(task,m)=>deliverCarrier(w,task,m),changed)
  for (const task of changed) describeCrew(task)
}

function deliverCarrier(w:World, task:LandUse, m:Carrier){
  const t=w.towns[task.town]
  for(const c of m.cargo){
    const held = addStock(w,t,c.good,c.amount)
    if (w.macro?.provision && c.good === '矿石') {
      const row = current(w,t)
      if (row) row.local += c.amount - held
    }
    if(c.good==='粮食') t.harvest+=c.amount
  }
  if (w.flow?.community && (task.kind === '采药' || task.kind === '割麻')) {
    const person = t.people.alive.find(p => p.id === m.person)
    const paid = Math.min(t.people.bank, sum(m.cargo))
    if (person && paid) transfer(w, t, null, person, paid, 18)
    m.paid = person ? paid : 0
  }
  m.status='已交'
}

export function collect(w: World, emit?: Emit) {
  if (w.flow?.phase !== 8) return
  for (const x of w.landUse ?? []) {
    if (x.phase !== '出发' || !x.cargo || x.tick !== w.tick || (w.flow?.personal && x.crew)) continue
    const t = w.towns[x.town],
      e = t.eco,
      f = e.nature.flow
    x.phase = '运回'
    if (x.crew) {
      // Never collect in the name of a missing resident. Redistribute the
      // actual pickup among the workers who made it to the site.
      const here = new Set(t.people.alive.map((p) => p.id))
      x.crew = x.crew.filter((m) => here.has(m.person))
      if (x.crew.length) x.person = x.crew[0].person
    }
    if (x.person !== undefined && !t.people.alive.some((p) => p.id === x.person)) {
      x.cargo = []
      x.amount = 0
      x.detail += x.crew ? '居民已离开，停止作业。' : '代表已离开名册，停止作业。'
      continue
    }
    for (const c of x.cargo) {
      if (x.kind === '狩猎') {
        f.hunt = Math.min(e.animals, c.amount / 3)
        e.animals -= f.hunt
        c.amount = f.hunt * 3
        continue
      }
      const quota =
        c.good === '木材' ? e.trees : c.good === '矿石' ? e.ore : c.good === '煤炭' ? e.coal : c.amount
      const n = withdraw(w, x.tile, deposit[c.good], Math.min(quota, c.amount))
      c.amount = n
      if (c.good === '木材') {
        e.trees -= n
        f.wood += n
      }
      if (c.good === '矿石') {
        e.ore -= n
        if (w.macro?.provision) mined(w,t,x.tile,n,emit)
        f.extraction += n
      }
      if (c.good === '煤炭') {
        e.coal -= n
        f.extraction += n
      }
      if (x.kind === '捕鱼') syncFish(w, t, x.tile, n)
    }
    shares(x)
    x.amount = x.kind === '狩猎' ? sum(x.cargo) / 3 : sum(x.cargo)
    x.detail += '第 8 刻' + (x.amount ? '装载' + manifest(x.cargo) + '。' : '无收获，空手返回。')
  }
}

// Group-mode deliveries enter t.harvest alongside crops; personal receipts posted on arrival bypass this path.
export function unload(w: World, t: Town) {
  let fish = 0
  for (const x of w.landUse ?? []) {
    if (x.town !== t.id || x.tick !== w.tick || x.phase !== '运回' || !x.cargo) continue
    if (w.flow?.personal && x.crew) continue
    x.phase = '入库'
    let extra = 0
    for (const c of x.cargo) {
      if (c.good !== '粮食') {
        const held = addStock(w, t, c.good, c.amount)
        extra += held
        if (w.macro?.provision && c.good === '矿石') {
          const row = current(w,t)
          if (row) row.local += c.amount - held
        }
      }
      if (x.kind === '捕鱼') fish += c.amount
    }
    x.detail += x.amount ? '第 12 刻已入库。' : '第 12 刻返回。'
    if (extra) x.detail += '仓满暂存栈房 ' + extra + ' 份。'
  }
  return fish
}
