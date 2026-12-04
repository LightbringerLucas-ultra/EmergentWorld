import type { World, Town } from './types'
import { effort, type Person } from './people'
import { grounds, workers, trace, type LandUse } from './landUse'
import { stockAt, withdraw, replenish, type Deposit } from './resources'
import { addStock } from './freight'

type Cargo = NonNullable<LandUse['cargo']>
type Good = Cargo[number]['good']
const deposit: Record<Good, Deposit> = { 木材: '林木', 矿石: '矿石', 煤炭: '煤炭', 粮食: '鱼群' }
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
      id: t.id + ':' + kind + ':城',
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
  if (w.flow?.individual) assignCarriers(w, t, worker)
  return n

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
    (x) => x.person !== undefined && x.town === t.id && x.phase === '出发' && x.cargo,
  )
  for (const x of trips) x.crew = [{ person: x.person!, cargo: [] }]
  if (!trips.length) return
  const queue = Array.from(trips)
  // Cycling the first task prevents the smallest party always being last.
  queue.push(...queue.splice(0, (w.tick - 1) % queue.length))
  while (queue.length) {
    const x = queue.shift()!
    if (x.crew!.length >= sum(x.cargo!)) continue
    const p = worker(x.kind === '采矿' ? '生产' : '采集')
    if (!p) continue
    x.crew!.push({ person: p.id, cargo: [] })
    queue.push(x)
  }
  for (const x of trips) {
    shares(x)
    x.detail = x.crew!.length + ' 人出发，计划带回' + manifest(x.cargo!) + '。'
  }
}

function shares(x: LandUse) {
  const crew = x.crew
  if (!crew?.length) return
  for (const m of crew) m.cargo = []
  let next = 0
  for (const { good, amount } of x.cargo!) {
    const each = Math.floor(amount / crew.length)
    const rest = amount % crew.length
    for (let i = 0; i < crew.length; ++i) {
      const n = each + Number(i < rest)
      if (n) crew[(i + next) % crew.length].cargo.push(item(good, n))
    }
    next = (next + rest) % crew.length
  }
}

export function collect(w: World) {
  if (w.flow?.phase !== 8) return
  for (const x of w.landUse ?? []) {
    if (x.phase !== '出发' || !x.cargo || x.tick !== w.tick) continue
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

// Delivered food enters t.harvest in finishProduction, once alongside crops.
export function unload(w: World, t: Town) {
  let fish = 0
  for (const x of w.landUse ?? []) {
    if (x.town !== t.id || x.tick !== w.tick || x.phase !== '运回' || !x.cargo) continue
    x.phase = '入库'
    let extra = 0
    for (const c of x.cargo) {
      if (c.good !== '粮食') extra += addStock(w, t, c.good, c.amount)
      if (x.kind === '捕鱼') fish += c.amount
    }
    x.detail += x.amount ? '第 12 刻已入库。' : '第 12 刻返回。'
    if (extra) x.detail += '仓满暂存栈房 ' + extra + ' 份。'
  }
  return fish
}
