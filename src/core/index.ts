import { hash, draw } from './random'
import { buildTerrain, siteFor, type Terrain } from './terrain'

export type { Terrain } from './terrain'

export interface Town {
  id: number
  name: string
  x: number
  y: number
  pop: number
  food: number
  site: string
  fertility: number
  capacity: number
  weather: string
  harvest: number
  need: number
  delta: number
}

export interface Log {
  id: number
  tick: number
  town: number
  kind: 'settle' | 'yield' | 'growth' | 'loss'
  text: string
  cause: string
}

export interface World {
  version: 1
  seed: string
  tick: number
  rng: number
  nextId: number
  map: Terrain
  towns: Town[]
  events: Log[]
}

// Observers live outside serializable state and see a fully committed season.
type Listener = (entry: Readonly<Log>) => void
const buses = new WeakMap<World, Set<Listener>>()
export function subscribe(w: World, listener: Listener) {
  const bus = buses.get(w) ?? new Set<Listener>()
  buses.set(w, bus)
  bus.add(listener)
  return () => {
    bus.delete(listener)
  }
}

const LIMIT = 160
const names = ['云汀', '望舒', '青岚', '鹿鸣']
const seasons = ['春', '夏', '秋', '冬']
const production = [91, 122, 205, 39]
const skies = ['天候平稳', '风调雨顺', '干旱', '暴雨', '严寒']
const factors = [100, 121, 52, 62, 45]

function record(w: World, t: Town, kind: Log['kind'], text: string, cause: string) {
  w.events.push({ id: w.nextId++, town: t.id, tick: w.tick, kind, text, cause })
}

export function create(seed = 'AURORA-01'): World {
  if (typeof seed !== 'string' || !seed.trim() || seed.length > 64) throw new Error('种子需为 1 至 64 个字符')
  const rng = hash(seed)
  const w: World = {
    version: 1,
    seed,
    rng,
    tick: 0,
    nextId: 0,
    map: buildTerrain(rng),
    towns: [],
    events: [],
  }
  names.forEach((name, id) => {
    const pop = 48 + draw(w, 41)
    const t: Town = {
      id,
      name,
      ...siteFor(w.map, id),
      pop,
      food: pop + draw(w, 30),
      weather: skies[0],
      harvest: 0,
      need: 0,
      delta: 0,
    }
    w.towns.push(t)
    record(
      w,
      t,
      'settle',
      `${name}建村，${pop} 人定居`,
      `村址位于${t.site}，周围土地的肥力为 ${t.fertility}%，居民带来 ${t.food} 份粮食。`,
    )
  })
  return w
}

function advance(w: World, t: Town, season: number) {
  const roll = draw(w, 100)
  const sky = roll < 15 ? (season === 3 ? 4 : roll < 8 ? 2 : 3) : roll < 35 ? 1 : 0
  t.weather = skies[sky]
  t.need = t.pop
  const workers = Math.min(t.capacity, t.pop)
  t.harvest = Math.round((workers * production[season] * factors[sky] * t.fertility) / 1_000_000)
  const before = t.food
  const balance = before + t.harvest - t.need
  const excess = Math.max(0, balance - 3 * t.capacity)
  t.food = Math.max(0, balance - excess)
  const growth = t.food >= t.need ? 1 + draw(w, 3) : 0
  t.delta =
    balance < 0
      ? Math.max(1 - t.pop, -Math.ceil(-balance / 5))
      : growth
        ? Math.max(1, Math.floor((t.pop * growth) / 100))
        : 0
  t.pop += t.delta

  const kind = balance < 0 ? 'loss' : t.delta > 0 ? 'growth' : 'yield'
  const summary =
    balance < 0
      ? `缺粮 ${-balance} 份，人口减少 ${-t.delta} 人`
      : t.delta > 0
        ? `余粮充足，人口增加 ${t.delta} 人`
        : t.harvest < t.need
          ? `动用存粮 ${t.need - t.harvest} 份`
          : `收粮 ${t.harvest} 份`
  const reason =
    `${seasons[season]}季产量系数 ${production[season]}%，${t.weather}（${factors[sky]}%），` +
    `土地肥力 ${t.fertility}%，有效劳力 ${workers} 人。季初存粮 ${before} 份，产粮 ${t.harvest} 份，需粮 ${t.need} 份。` +
    (excess ? `超过仓容的 ${excess} 份未入库。` : '') +
    (balance < 0
      ? '每缺 5 份粮减少 1 人，缺额向上取整，至少保留 1 人。'
      : growth
        ? `余粮覆盖一季口粮，本季增长率为 ${growth}%，人数向下取整，至少增加 1 人。`
        : '余粮不足一季口粮，人口持平。')
  record(w, t, kind, t.name + summary, reason)
}

export function step(w: World): void {
  w.tick++
  for (const t of w.towns) advance(w, t, w.tick % 4)
  if (w.events.length > LIMIT) w.events.splice(0, w.events.length - LIMIT)
  const bus = buses.get(w)
  if (bus?.size) {
    const listeners = Array.from(bus)
    for (const e of w.events.slice(-4)) {
      for (const listener of listeners) listener({ ...e })
    }
  }
}

function check(value: unknown): asserts value {
  if (!value) throw new Error('存档格式、版本或内容有误')
}
function integer(n: number, min: number, max: number) {
  check(Number.isSafeInteger(n) && n >= min && n <= max)
}

// Reconstruct immutable data from the seed and copy only known fields.
// Dynamic bounds are checked without replaying an untrusted number of turns.
export function validate(data: unknown): World {
  const s = data as World
  check(s?.version === 1 && typeof s.seed === 'string')
  integer(s.tick, 0, 1e12)
  integer(s.rng, 0, 0xffffffff)
  check(s.nextId === 4 * (s.tick + 1))
  check(Array.isArray(s.towns) && s.towns.length === 4)
  check(Array.isArray(s.events) && s.events.length === Math.min(LIMIT, s.nextId))
  const w = create(s.seed)
  check(
    s.map?.width === w.map.width &&
      s.map.height === w.map.height &&
      Array.isArray(s.map.tiles) &&
      s.map.tiles.length === w.map.tiles.length &&
      w.map.tiles.every((value, i) => s.map.tiles[i] === value),
  )
  for (const t of w.towns) {
    const saved = s.towns[t.id]
    check(saved)
    for (const key of ['id', 'name', 'x', 'y', 'site', 'fertility', 'capacity'] as const)
      check(t[key] === saved[key])
    const { pop, food, weather, harvest, need, delta } = saved
    integer(pop, 1, 4 * t.capacity)
    integer(food, 0, 3 * t.capacity)
    integer(harvest, 0, 3 * t.capacity)
    integer(need, s.tick ? 1 : 0, 4 * t.capacity)
    integer(delta, -need, need)
    check(skies.includes(weather))
    if (s.tick) check(pop === need + delta)
    else
      check(
        pop === t.pop &&
          food === t.food &&
          weather === t.weather &&
          harvest === 0 &&
          need === 0 &&
          delta === 0 &&
          w.rng === s.rng,
      )
    Object.assign(t, { pop, food, weather, harvest, need, delta })
  }
  w.tick = s.tick
  w.rng = s.rng
  w.nextId = s.nextId
  w.events = Array.from(s.events, (entry, i) => {
    check(entry)
    const { id, town, tick, kind, text, cause } = entry
    check(id === s.nextId - s.events.length + i && town === id % 4 && tick === Math.floor(id / 4))
    check(tick ? ['yield', 'loss', 'growth'].includes(kind) : kind === 'settle')
    for (const str of [text, cause]) check(typeof str === 'string' && str.length > 0 && str.length < 512)
    return { id, town, tick, kind, text, cause }
  })
  return w
}
