import type { Job, Town, World } from './types'
import type { Trip } from './migration'
import { effort, type Person } from './people'
import { carrierBusy, orderTime } from './traffic'
import { assignedResidents } from './assignments'

export type CarrierTime = {
  depart: number
  site: number
  pickup: number
  arrive: number
  home: number
}
export type Carrier = {
  person: number
  cargo: NonNullable<LandUse['cargo']>
  traffic?: import('./traffic').HaulTraffic
  schedule?: CarrierTime
  paid?: number
  status?: '待采' | '在途' | '已交' | '取消'
}

/** Season receipts, or in flow mode planned and in-transit deliveries. */
export type LandUse = {
  id: string
  tick: number
  town: number
  kind: '伐木' | '采矿' | '捕鱼' | '狩猎' | '海贸' | '补给' | '采集' | '陆运' | '采药' | '割麻'
  phase?: '出发' | '运回' | '入库'
  cargo?: { good: '木材' | '矿石' | '煤炭' | '粮食' | '纤维' | '草药'; amount: number }[]
  /** Named carriers and their individual shares of the manifest (2.6). */
  crew?: Carrier[]
  person?: number
  trip?: number
  event?: number
  tile: number
  route: number[]
  dock?: number
  amount: number
  unit: string
  detail: string
}

type SeaSite = { approach: number[]; boat: number[]; capacity: number }
type Field = { tile: number; score: number }
type Options = {
  parent: Map<number, number>
  wave: Map<number, number>
  plants: Field[]
  forest: Field[]
  rock: Field[]
  sea: number[]
}
type Sites = { wood?: number[]; ore?: number[]; hunt?: number[]; port?: SeaSite; options?: Options }
type Network = { sites: Map<number, Sites>; passages: Map<string, number[] | undefined> }
// terraform() replaces the map each season it edits it.
const cache = new WeakMap<World['map'], Network>()
function network(w: World) {
  let n = cache.get(w.map)
  if (!n) {
    n = { sites: new Map(), passages: new Map() }
    cache.set(w.map, n)
  }
  return n
}

const center = (w: World, t: Town) => t.x + t.y * w.map.width
function neighbours(w: World, k: number) {
  const width = w.map.width
  return [k % width ? k - 1 : -1, k % width === width - 1 ? -1 : k + 1, k - width, k + width].filter(
    (v) => v >= 0 && v < w.map.tiles.length,
  )
}
export function trace(parent: Map<number, number>, k: number) {
  const route = []
  for (let i = k; i !== -1; i = parent.get(i)!) route.push(i)
  return route.reverse()
}
export function grounds(w: World, t: Town): Sites {
  const start = center(w, t),
    memo = network(w).sites
  const existing = memo.get(start)
  if (existing && (!w.flow || existing.options)) return existing
  const out: Sites = {},
    tiles = w.map.tiles
  memo.set(start, out)
  if (tiles[start] < 2 || tiles[start] === 7) return out
  // Terrain is the only cached input. A town's woodland, ore and herd are
  // pooled reserves, not independent inventories at every map pixel.
  const parent = new Map([[start, -1]])
  const options: Options | undefined = w.flow
    ? { parent, wave: new Map(), plants: [], forest: [], rock: [], sea: [] }
    : undefined
  let frontier = [start]
  let grove = -1,
    rock = -1,
    prey = -1,
    water = -1,
    quay = -1
  let woodDist = Infinity,
    oreDist = Infinity,
    huntDist = Infinity
  for (let step = 0; step <= 32; step++) {
    const next: number[] = []
    for (const k of frontier) {
      const type = tiles[k],
        nearest = Math.abs(step - 13)
      if (step >= 3 && step <= 12 && (type === 2 || type === 3 || type === 4))
        options?.plants.push({ tile: k, score: Math.abs(step - 6) })
      if (step <= 20 && type === 4) options?.forest.push({ tile: k, score: nearest })
      if (step <= 20 && type === 4 && nearest < woodDist) {
        grove = k
        woodDist = nearest
      }
      if (type === 5 || type === 6) {
        const score = nearest + (type === 5 ? 21 : 0)
        options?.rock.push({ tile: k, score })
        if (score < oreDist) {
          rock = k
          oreDist = score
        }
      }
      if (step <= 18 && (type === 3 || type === 4) && Math.abs(step - 11) < huntDist) {
        prey = k
        huntDist = Math.abs(step - 11)
      }
      for (const n of neighbours(w, k)) {
        if (tiles[n] < 2) {
          if (water === -1 && step < 20) {
            quay = k
            water = n
          }
        } else if (tiles[n] !== 7 && !parent.has(n)) {
          parent.set(n, k)
          next.push(n)
        }
      }
    }
    frontier = next
  }
  if (grove >= 0) out.wood = trace(parent, grove)
  if (rock >= 0) out.ore = trace(parent, rock)
  if (prey >= 0) out.hunt = trace(parent, prey)
  if (water >= 0) {
    // Fish within four sea cells of the landing. Habitat size controls stock.
    const wave = new Map([[water, -1]])
    frontier = [water]
    let dest = water
    for (let step = 0; step < 4; step++) {
      const next: number[] = []
      for (const k of frontier)
        for (const n of neighbours(w, k))
          if (tiles[n] < 2 && !wave.has(n)) {
            wave.set(n, k)
            next.push(n)
            dest = n
          }
      frontier = next
    }
    out.port = { approach: trace(parent, quay), boat: trace(wave, dest), capacity: wave.size * 2 }
    if (options) {
      options.wave = wave
      options.sea = Array.from(wave.keys()).reverse()
    }
  }
  if (options) {
    options.plants.sort((a, b) => a.score - b.score)
    options.forest.sort((a, b) => a.score - b.score)
    options.rock.sort((a, b) => a.score - b.score)
    out.options = options
  }
  return out
}

// Sea lanes must connect both harbours without crossing land. Bound the
// search and cache misses as well as hits, especially across inland seas.
function passage(w: World, start: number, end: number) {
  if (start === end) return
  const paths = network(w).passages,
    key = start + ':' + end
  if (paths.has(key)) return paths.get(key)
  const parent = new Map([[start, -1]])
  let frontier = [start]
  for (let step = 0; frontier.length && step < 320; step++) {
    const next: number[] = []
    for (const k of frontier)
      for (const n of neighbours(w, k)) {
        if (w.map.tiles[n] >= 2 || parent.has(n)) continue
        parent.set(n, k)
        if (n === end) {
          const found = trace(parent, n)
          paths.set(key, found)
          return found
        }
        next.push(n)
      }
    frontier = next
  }
  paths.set(key, undefined)
}

type Work = Omit<LandUse, 'id' | 'town' | 'tick'>
function add(w: World, t: Town, work: Work, by?: Person) {
  if (by) {
    work.person = by.id
    work.detail += by.job + '作业代表 ' + by.name + ' #' + by.id + '。'
  }
  const id = t.id + ':' + work.kind + ':' + (work.event ?? work.trip ?? '城')
  ;(w.landUse ??= []).push({ id, town: t.id, tick: w.tick, ...work })
}
export function workers(w: World, t: Town) {
  const busy = assignedResidents(w, t.id),
    city = w.industry?.cities[t.id]
  for (const x of w.landUse ?? []) {
    if (x.tick !== w.tick && w.flow?.traffic) {
      for (const m of x.crew ?? []) if (carrierBusy(m, orderTime(w,x,0))) busy.add(m.person)
    } else {
      if (x.person) busy.add(x.person)
      for (const member of x.crew ?? []) busy.add(member.person)
    }
  }
  for (const worker of t.housing?.shift?.workers ?? []) busy.add(worker.person)
  if (city?.project?.builder) busy.add(city.project.builder)
  if (city?.orders.length) busy.add(city.orders.at(-1)!.worker.id)
  // City construction usually hires the first producer. Prefer other workers.
  const next: Partial<Record<Job, number>> = {}
  return (job: Job) => {
    for (let i = next[job] ?? t.people.alive.length - 1; i >= 0; i--) {
      const p = t.people.alive[i]
      if (p.job === job && p.age >= 64 && !busy.has(p.id) && effort(p) > 0) {
        if (w.flow?.individual) next[job] = i - 1
        busy.add(p.id)
        return p
      }
    }
  }
}

/** Called during production. Only fishing adds a new yield. Timber, deer,
 * coal and ore records use quantities already moved out of town reserves. */
export function fieldwork(w: World, t: Town, ore: number, coal: number, available: number, room: number) {
  const e = t.eco,
    { wood, hunt } = e.nature.flow
  const zero = { food: 0, labor: 0 }
  if (!w.living || t.id === 16) return zero
  const sites = grounds(w, t),
    worker = workers(w, t)
  function report(
    kind: Work['kind'],
    route: number[] | undefined,
    amount: number,
    unit: string,
    detail: string,
    job: Job,
  ) {
    if (amount > 0 && route)
      add(w, t, { kind, tile: route.at(-1)!, route: route.slice(), amount, unit, detail }, worker(job))
  }
  report(
    '伐木',
    sites.wood,
    wood,
    '份木材',
    `本城林木减 ${wood}，木材入库 ${wood}。树木余 ${e.trees}。`,
    '采集',
  )
  report(
    '狩猎',
    sites.hunt,
    hunt,
    '只鹿',
    `居民猎获 ${hunt} 只鹿，计粮 ${hunt * 3} 份。本城鹿群余 ${e.animals} 只。`,
    '采集',
  )
  report(
    '采矿',
    sites.ore,
    ore + coal,
    '份矿产',
    `开采矿石 ${ore}、煤炭 ${coal}。本城地下储量分别余 ${e.ore}、${e.coal}。`,
    '生产',
  )
  const port = sites.port
  if (!port) {
    delete e.fish
    return zero
  }
  const max = port.capacity
  const pool = (e.fish ??= { stock: max, max, grew: 0, caught: 0 })
  pool.max = max
  pool.stock = Math.min(pool.stock, max)
  pool.grew = Math.min(max - pool.stock, Math.max(1, Math.floor((max * (100 - e.nature.pollution)) / 1400)))
  pool.stock += pool.grew
  pool.caught = 0
  if (!pool.stock || available <= 0 || room < 1 || t.weather === '暴雨') return zero
  const p = worker('采集')
  if (!p) return zero
  const labor = Math.min(available, effort(p) / 100)
  const take = Math.min(pool.stock, room, Math.ceil(labor * (w.tick % 4 === 3 ? 2 : 3)))
  if (!take) return zero
  pool.stock -= take
  pool.caught = take
  add(
    w,
    t,
    {
      kind: '捕鱼',
      tile: port.boat.at(-1)!,
      route: port.approach.concat(port.boat),
      dock: port.approach.at(-1)!,
      amount: take,
      unit: '份粮',
      detail: `田地劳力调出 ${labor.toFixed(2)}。近海鱼群恢复 ${pool.grew}，捕获 ${take}，余 ${pool.stock}。渔获按一比一计入粮仓。`,
    },
    p,
  )
  return { food: take, labor }
}

// Freight can use other landings on the same coast as well as the fishing pier.
export { passage as seaPassage }

export function coastTrade(
  w: World,
  seller: Town,
  buyer: Town,
  event: number,
  good: string,
  amount: number,
  paid: number,
) {
  if (!w.living || !amount) return
  const a = grounds(w, seller).port,
    b = grounds(w, buyer).port
  if (!a || !b) return
  const sea = passage(w, a.boat[0], b.boat[0])
  if (!sea) return
  add(
    w,
    seller,
    {
      kind: '海贸',
      tile: sea[Math.floor(sea.length / 2)],
      route: a.approach.concat(sea, b.approach.slice().reverse()),
      dock: a.approach.at(-1)!,
      event,
      amount,
      unit: '份' + good,
      detail: `${seller.name}运往${buyer.name}，本季交付${good} ${amount}，成交 ${paid} 金币。海路 ${sea.length} 格。`,
    },
    workers(w, seller)('贸易'),
  )
}

export function waystation(
  w: World,
  r: Trip,
  kind: '捕鱼' | '补给' | '采集',
  amount: number,
  detail: string,
  event?: number,
) {
  if (!w.living || !amount) return
  const tile = r.route[r.cursor]
  add(w, w.towns[r.from], {
    kind,
    trip: r.id,
    tile,
    route: [tile],
    amount,
    unit: '份粮',
    detail: r.leaderName + '一行在此' + detail,
    ...(event === undefined ? {} : { event }),
  })
}
