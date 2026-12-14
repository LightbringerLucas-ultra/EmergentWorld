import { baggage, fund, paid } from './lifeEvents'
import { registerPlots } from './housing'
import { addStock } from './freight'
import { mirror, record, type Staging } from './macro'
import { legCursor, type TravelLeg } from './travelLeg'
import { carriedVessel, crossingAt, isWater, manifest, packVessel, planTravel, type Vessel } from './waterTravel'
import { assignedResidents } from './assignments'
import { waystation } from './landUse'
import { withdraw } from './resources'
import { siteAt } from './continent'
import { initEco } from './economy'
import { attach } from './nations'
import { initPeople, resettle, buryTraveler, localSpace, type Person } from './people'
import { found, initPolity } from './polity'
import { brushes, names } from './rules'
import { movementCost, territory } from './territory'
import { maxTowns, type Emit, type Town, type World } from './types'

type Site = ReturnType<typeof siteAt>
export type Trip = {
  musterThrough?: number
  boat?: Vessel
  riverSteps?: number
  riverAnchor?: number
  seaAnchor?: number
  kit?: { wood: number; stone: number }
  leg?: TravelLeg
  seats?: number[]
  survey?: number
  notes?: { tick: number; text: string }[]
  id: number
  from: number
  to: number
  people: Person[]
  cash: number
  bank: number
  food: number
  route: number[]
  cursor: number
  mode: '陆行' | '渡河' | '渡海' | '补给' | '扎营'
  departed: number
  sea: boolean
  returning: boolean
  seaSteps: number
  tag: '开拓' | '复居' | '避旱' | '移居'
  reason: string
  note: string
  lead: number
  leaderName: string
  stored: number
  ate: number
  supply: number
  gathered: number
  used: number
  received: number
  short: number
  hunger: number
  blocked: boolean
  losses: number
  anchor: number
  lastShop: number
  checked: number
  skills: Record<string, number>
}
const tile = (w: World, t: Pick<Site, 'x' | 'y'>) => t.x + w.map.width * t.y
const maximum = 300
type Roads = {
  dist: Uint16Array
  prior: Int32Array
  blue: Uint16Array
  sites?: { site: Site; value: number }[]
  settled?: number
}
// Derived only from terrain and source coordinates. Restoring/cloning a world
// or editing its geography cannot reuse stale shortest paths.
const caches = new WeakMap<World['map'], { actions: number; roads: Map<number, Roads> }>()
function fleet(t: Town, raft = false) {
  return t.era >= 1 || raft ? Math.min(Math.floor(t.eco.stock.木材 / 4), Math.floor(t.eco.stock.纤维 / 2)) * 6 : 0
}
function routeCost(type: number, origin: number, sea: boolean) {
  if (type < 2 && sea) return 1 + (origin >= 2 ? 3 : 0)
  return movementCost(type)
}
function roads(w: World, t: Town, sea = fleet(t) > 0, start?: number,
  river = !w.flow?.seasons || fleet(t, true) > 0): Roads {
  const map = w.map,
    src = start ?? tile(w, t)
  const key = src * 8 + Number(!!w.flow?.seasons) * 4 + Number(sea) * 2 + Number(river)
  let memo = caches.get(map)
  if (!memo) {
    memo = { actions: 0, roads: new Map() }
    caches.set(map, memo)
  }
  for (; memo.actions < w.actions.length; memo.actions++) {
    if (brushes.includes(w.actions[memo.actions].power)) memo.roads.clear()
  }
  const cached = memo.roads.get(key)
  if (cached) return cached
  const n = map.tiles.length,
    width = map.width
  const dist = new Uint16Array(n).fill(65535),
    prior = new Int32Array(n).fill(-1)
  const blue = new Uint16Array(n)
  const levels: number[][] = Array.from({ length: maximum + 1 }, () => [])
  // A stranded party can leave its current tile even if a brush submerged it.
  if (start !== undefined || movementCost(map.tiles[src])) {
    levels[0].push(src)
    dist[src] = 0
  }
  for (let value = 0; value <= maximum; value++)
    for (const k of levels[value]) {
      if (dist[k] !== value) continue
      for (let direction = 0; direction < 4; direction++) {
        if ((direction === 0 && !(k % width)) || (direction === 1 && k % width === width - 1)) continue
        const j = k + (direction === 0 ? -1 : direction === 1 ? 1 : direction === 2 ? -width : width)
        if (!river && map.tiles[j] === 8) continue
        const cost = routeCost(map.tiles[j], map.tiles[k], sea)
        if (!cost || value + cost > maximum || dist[j] <= value + cost) continue
        dist[j] = value + cost
        prior[j] = k
        blue[j] = blue[k] + (map.tiles[j] < 2 || (w.flow?.seasons && map.tiles[j] === 8) ? 1 : 0)
        levels[value + cost].push(j)
      }
    }
  const grid = { dist, prior, blue }
  if (start === undefined) memo.roads.set(key, grid)
  return grid
}
export function journey(w: World, t: Town, to: Pick<Site, 'x' | 'y'>, awaitRaft = false) {
  const grid = awaitRaft ? roads(w, t, undefined, undefined, true) : roads(w, t)
  return trace(grid, tile(w, to))
}
/** Both parties must be able to travel the same corridor, including the
 * journey home. Missing ferries force an inland detour where one exists. */
export function jointJourney(w: World, a: Town, b: Town) {
  const rafts = Math.min(fleet(a, true), fleet(b, true))
  const sea = !!Math.min(fleet(a), fleet(b))
  const path = trace(roads(w, a, sea, undefined, !!rafts), tile(w, b))
  return path && { ...path, seats: path.water ? rafts : 24 }
}
/** Rebuild a route after a terrain change from the actual, possibly offshore
 * current cell. An absent crew cannot obtain better ships back in its home. */
export function homeward(w: World, town: Town, from: number, boat?: Vessel) {
  const grid = roads(w, town, !!boat && boat.kind !== '木筏', from, !!boat)
  return trace(grid, tile(w, town))?.route
}
function trace(grid: Roads, dst: number) {
  const cost = grid.dist[dst]
  if (!(cost <= maximum)) return
  const route: number[] = []
  for (let i = dst; i >= 0; i = grid.prior[i]) route.push(i)
  return { cost, route: route.reverse(), water: grid.blue[dst] }
}
function candidates(w: World, src: Town) {
  const grid = roads(w, src),
    width = w.map.width
  if (grid.sites) {
    if (w.towns.length !== grid.settled) {
      const added = w.towns.slice(grid.settled)
      grid.sites = grid.sites.filter(
        ({ site }) => !added.some((v) => (site.x - v.x) ** 2 + (site.y - v.y) ** 2 < 19 ** 2),
      )
      grid.settled = w.towns.length
    }
    return grid.sites
  }
  const found: { site: Site; value: number }[] = []
  // Sample a staggered grid spanning the reachable basin. Seat locations
  // remain fixed after settlement; growth later changes only their borders.
  for (let y = 5; y < w.map.height - 5; y += 3) {
    for (let x = 5 + (y % 2); x < width - 5; x += 3) {
      const i = y * width + x,
        terrain = w.map.tiles[i]
      if ((terrain !== 3 && terrain !== 4) || grid.dist[i] > 140) continue
      if (w.towns.some((v) => (v.x - x) ** 2 + (v.y - y) ** 2 < 19 ** 2)) continue
      const candidate = siteAt(w.map, w.towns.length, x, y)
      const score =
        (candidate.fertility - 90) * 3 +
        Math.floor(candidate.capacity / 8) +
        (candidate.site === '河谷' ? 14 : 0) +
        (grid.blue[i] >= 5 ? 54 : 0) -
        Math.floor(grid.dist[i] / 3)
      found.push({ site: candidate, value: score })
    }
  }
  grid.settled = w.towns.length
  return (grid.sites = found.sort((a, b) => b.value - a.value))
}
function newSite(w: World, src: Town, owners: Int16Array) {
  let best = -Infinity,
    site: Site | undefined
  for (const entry of candidates(w, src)) {
    if (entry.value + 12 <= best) break
    const owner = owners[tile(w, entry.site)]
    if (owner >= 0 && w.towns[owner].polity.nation !== src.polity.nation) continue
    if (
      w.trips.some((r) => {
        if (r.to !== -1) return false
        const end = r.route[r.route.length - 1]
        return (
          (entry.site.x - (end % w.map.width)) ** 2 + (entry.site.y - Math.floor(end / w.map.width)) ** 2 <
          19 ** 2
        )
      })
    )
      continue
    const score = entry.value + (owner === -1 ? 12 : 0)
    if (score > best) {
      best = score
      site = entry.site
    }
  }
  return site
}

// Connected components of minors and all of their surviving local parents.
// Moving a family is all-or-nothing, including children of previous partners.
export function households(t: Town): Person[][] {
  const all = t.people.alive
  const byId = new Map<number, number>()
  const root = all.map((p, i) => {
    byId.set(p.id, i)
    return i
  })
  const find = (i: number) => {
    while (root[i] !== i) {
      root[i] = root[root[i]]
      i = root[i]
    }
    return i
  }
  for (let i = 0; i < all.length; i++) {
    const p = all[i]
    if (p.age >= 64) continue
    for (const id of [p.mother, p.father]) {
      const parent = byId.get(id)
      if (parent !== undefined) root[find(parent)] = find(i)
    }
  }
  const groups = new Map<number, Person[]>()
  for (let i = 0; i < all.length; i++) {
    const id = find(i),
      g = groups.get(id)
    if (g) g.push(all[i])
    else groups.set(id, [all[i]])
  }
  return [...groups.values()]
}

const density = (t: Town) => Math.min(250, Math.floor((100 * t.pop) / Math.max(1, t.capacity)))
const short = (t: Town) => t.food < t.pop
const hardship = (t: Town) => (short(t) ? (t.drought ? 46 : 23) : 0)
const opportunity = (t: Town) =>
  Math.floor(t.fertility / 3) +
  4 * t.era +
  Math.floor(t.polity.unity / 12) -
  hardship(t) -
  Math.floor(t.eco.nature.pollution / 6) -
  (t.eco.nature.water < 30 ? 9 : 0) -
  Math.floor(density(t) / 4)

type Choice = { people: Person[]; lead: Person; score: number }
function volunteers(
  w: World,
  src: Town,
  to: Town | undefined,
  groups: Person[][],
  room: number,
  gain: number,
  settling: boolean,
) {
  const kin = to && new Set(to.people.alive.map((p) => p.id))
  const ranked: Choice[] = []
  const absent = w.progressive ? assignedResidents(w) : undefined
  for (const group of groups) {
    if (group.length > room) continue
    let count = 0,
      score = 0,
      lead: Person | undefined
    for (const p of group) {
      if (p.age < 64) continue
      if (p.id === src.polity.leader || p.order > w.tick || p.health < 40 || absent?.has(p.id)) {
        lead = undefined
        break
      }
      count++
      if (!lead || p.traits[4] > lead.traits[4]) lead = p
      score +=
        Math.floor(p.traits[4] / 4) + Math.floor(p.traits[2] / 10) + (p.age < 152 ? 9 : p.age > 216 ? -18 : 0)
      if (kin && (kin.has(p.friend) || kin.has(p.father) || kin.has(p.mother) || kin.has(p.grownChild)))
        score += 15
      if (to?.polity.council.policy === '邻里互济' && p.wealth < 4) score += 13
      if (to?.polity.council.policy === '开办公学' && p.job === '研究') score += 9
      if (to && p.job === '研究' && to.era > src.era) score += 10
      const home = w.industry?.cities[src.id],
        away = to && w.industry?.cities[to.id]
      if (p.job === '生产' || p.job === '贸易')
        score += Math.round(((away?.hiring ?? 0) - (home?.hiring ?? 0)) * (p.wealth < 20 ? 1 : 0.5))
      if (away && home) score += Math.sign(away.houses - home.houses) * 3
      if (!settling && p.hunger) score += Math.floor(p.hunger / 6)
    }
    if (!lead) continue
    score = Math.floor((score - 3 * (group.length - count)) / count) + gain
    if (score >= (settling ? 28 : 43)) ranked.push({ people: group, lead, score })
  }
  return ranked.sort((a, b) => b.score - a.score || a.lead.id - b.lead.id)
}
// Well-stocked staging camps can draw a larger group in populous cities.
// This is a recruitment target. Never split a household, create residents,
// take the food of those staying home, or relax the available seats.
export function musterTarget(t: Town, yard?: Staging) {
  if (!yard || yard.wood < 3 || yard.stone < 1 || t.food < t.pop * 2) return 8
  return Math.min(24, Math.max(8, Math.floor(t.pop / 30)))
}
function party(groups: Choice[], room: number, target: number): Choice | undefined {
  if (!groups.length) return
  const people: Person[] = []
  let adults = 0,
    women = 0,
    men = 0
  for (const g of groups) {
    if (people.length + g.people.length > room) continue
    people.push(...g.people)
    for (const p of g.people) {
      if (p.age >= 64) adults++
      if (p.age >= 64 && p.age < 152) {
        if (p.sex === '女') women++
        else men++
      }
    }
    if (adults >= target && women >= 2 && men >= 2) break
  }
  if (adults < 6 || !women || !men) return
  return { ...groups[0], people }
}

function createTown(w: World, src: Town, site: Site, skills: Trip['skills']): Town {
  const id = w.towns.length
  const t = {
    id,
    name: names[id],
    ...site,
    origin: src.id,
    founded: w.tick,
    settlers: 0,
    arrivals: 0,
    departures: 0,
    roadDeaths: 0,
    lastMove: w.tick,
    expedition: 0,
    pop: 0,
    food: 0,
    weather: '天候平稳',
    harvest: 0,
    need: 0,
    delta: 0,
    era: 0,
    machines: 0,
    drought: 0,
    blessing: 0,
  } as Town
  if (src.effort) t.effort = src.effort
  t.polity = initPolity(w, t)
  t.polity.cult = src.polity.cult
  t.eco = initEco(w, t)
  t.eco.cash = 0
  for (const k of Object.keys(t.eco.stock) as (keyof typeof t.eco.stock)[]) t.eco.stock[k] = 0
  for (const k of ['耕作', '文字']) {
    const source = skills[k]
    if (source !== undefined) {
      t.eco.tech[k] = source
      t.era = 1
    }
  }
  t.people = initPeople(w, t)
  w.towns.push(t)
  w.catalysts[id] = -1
  return t
}

function remember(p: Person, w: World, text: string) {
  p.memories.push([w.tick, text])
  if (p.memories.length > 5) p.memories.shift()
}
function ships(src: Town, n: number) {
  const hulls = Math.ceil(n / 6)
  src.eco.stock.木材 -= 4 * hulls
  src.eco.stock.纤维 -= 2 * hulls
  return hulls
}
function depart(w: World, src: Town, site: Site, chosen: Choice, building: boolean, emit: Emit) {
  const to = building ? undefined : (site as Town)
  const n = chosen.people.length
  const trip = journey(w, src, site)
  if (!trip || (trip.water && fleet(src, w.flow?.seasons) < n)) return
  const boat = w.flow?.seasons && trip.water ? packVessel(src, n) : undefined
  const boats = boat ? boat.hulls : trip.water ? ships(src, n) : 0
  const yard = building && w.macro ? w.macro.camps[src.id] : undefined
  const kit = building && w.flow?.personal
    ? { wood: Math.min(src.eco.stock.木材, 3 - (yard?.wood ?? 0)), stone: Math.min(src.eco.stock.石料, 1 - (yard?.stone ?? 0)) }
    : undefined
  if (kit) {
    src.eco.stock.木材 -= kit.wood
    src.eco.stock.石料 -= kit.stone
    if (yard) {
      kit.wood += yard.wood
      kit.stone += yard.stone
      yard.wood = yard.stone = yard.level = 0
      yard.reason = '物资已交给拓殖队'
      yard.since = w.tick
    }
  }
  const tag = building ? '开拓' : !to!.pop ? '复居' : short(src) && src.drought ? '避旱' : '移居'
  const bank = Math.floor((src.people.bank * n) / src.pop)
  const cash = Math.floor((src.eco.cash * n) / src.pop)
  const base = Math.min(Math.floor((src.food * n) / src.pop), n * 5)
  // Leave at least one ration per resident at home. The extra camp season
  // draws on actual surplus and is debited with the rest of the baggage.
  const food = base + (yard ? Math.max(0, Math.min(n, src.food - base - (src.pop - n))) : 0)
  const target = to?.name ?? `新址（${site.x}, ${site.y}）`
  const reason =
    src.name +
    '有 ' +
    src.pop +
    ' 人、粮 ' +
    src.food +
    '，密度 ' +
    density(src) +
    '%。' +
    (to?.pop
      ? `宜居评分 ${opportunity(src)} → ${opportunity(to)}，目的地施政 ${to.polity.council.policy || '未定'}。`
      : site.site +
        '可建家，肥力 ' +
        site.fertility +
        '%。' +
        (building ? '母城筹备 ' + src.expedition + ' 点。' : '')) +
    `路线 ${trip.route.length - 1} 格，成本 ${trip.cost}。` +
    (boat ? `水路 ${trip.water} 格，随队带上${manifest(boat)}，抵岸后组装。` :
      boats ? `海路 ${trip.water} 格，造船 ${boats} 艘，消耗木材 ${boats * 4}、纤维 ${boats * 2}。` : '') +
    `${chosen.lead.name} #${chosen.lead.id} 勇敢 ${chosen.lead.traits[4]}，家庭意愿 ${chosen.score} 分。` +
    `同行 ${n} 人，民生公账 ${bank} 铜币，公库 ${cash} 金币，口粮 ${food}。` +
    (kit ? `随行建材：木材 ${kit.wood}、石料 ${kit.stone}。` : '')
  const skills: Trip['skills'] = {}
  if (building)
    for (const k of ['耕作', '文字']) {
      const id = src.eco.tech[k]
      if (id !== undefined) skills[k] = id
    }
  const leaving = new Set(chosen.people)
  src.people.alive = src.people.alive.filter((p) => !leaving.has(p))
  for (const p of chosen.people) {
    p.helper = 0
    remember(p, w, '从' + src.name + '出发，前往' + target)
  }
  src.pop -= n
  src.delta -= n
  src.departures += n
  src.lastMove = w.tick
  src.people.bank -= bank
  src.eco.cash -= cash
  src.food -= food
  if (building) src.expedition = 0
  resettle(src)
  const id = emit(src, '出发', src.name + '的 ' + n + (yard ? ' 人集结，准备' : ' 人启程') + tag + target, reason, true, [
    src.polity.anchor,
    src.polity.council.anchor,
    to?.polity.council.anchor ?? -1,
    src.eco.nature.anchor,
    src.polity.crisis,
    src.polity.founder,
    w.catalysts[src.id],
    to ? w.catalysts[to.id] : -1,
    ...Object.values(skills),
    ...(yard ? [yard.last] : []),
  ])
  if (yard) mirror(w, id, '拓殖', '集结', { subject: id })
  if (w.macro?.provision && tag === '避旱') mirror(w,id,'粮情','离乡避旱',{ other: to!.id, subject: id })
  w.trips.push({
    ...(yard ? { musterThrough: w.tick + 1 } : {}),
    ...(boat ? { boat } : {}),
    ...(kit ? { kit } : {}),
    ...(w.progressive ? { notes: [{ tick: w.tick, text: (yard ? '集结 · ' : '启程 · ') + reason }] } : {}),
    id,
    from: src.id,
    to: to?.id ?? -1,
    people: chosen.people,
    cash,
    bank,
    food,
    route: trip.route,
    cursor: 0,
    mode: '扎营',
    departed: w.tick,
    ...(w.flow?.individual ? { seats: chosen.people.map((p) => p.id) } : {}),
    sea: !!boats && boat?.kind !== '木筏',
    returning: false,
    seaSteps: 0,
    tag,
    reason,
    note: yard ? '已从母城转入拓殖队，下季在营地集合整装。' : '出发准备就绪，下季开始行进。',
    lead: chosen.lead.id,
    leaderName: chosen.lead.name,
    stored: food,
    ate: 0,
    supply: 0,
    gathered: 0,
    used: 0,
    received: 0,
    short: 0,
    hunger: 0,
    blocked: false,
    losses: 0,
    anchor: id,
    lastShop: -1,
    checked: w.actions.length,
    skills,
  })
  if (w.living) baggage(w, src, fund(src, '旅团', id), bank, cash, true, '启程携款')
}
const current = (r: Trip) => r.route[r.cursor]
const end = (r: Trip) => r.route[r.route.length - 1]

export function supplyTrip(w: World, id: number): string {
  const r = w.trips.find((q) => q.id === id)
  if (!r) throw Error('当前没有这支在途队伍')
  const amount = r.people.length * 2
  r.food += amount
  r.supply += amount
  r.received += amount
  r.anchor = w.nextId // intervene records the intervention next.
  if (w.living) waystation(w, r, '补给', amount, '收到神迹援粮 ' + amount + ' 份。', r.anchor)
  r.note = '队伍 #' + id + ' 获得额外口粮 ' + amount + ' 份，可供全队 2 季。'
  if (w.progressive) {
    const notes = (r.notes ??= [{ tick: r.departed, text: r.reason }])
    notes.push({ tick: w.tick, text: r.note })
    if (notes.length > 48) notes.splice(1, 1)
  }
  return r.note
}

function arrival(w: World, r: Trip, emit: Emit) {
  const src = w.towns[r.from],
    building = r.to < 0,
    n = r.people.length
  const dst = end(r),
    width = w.map.width
  const to = building
    ? createTown(w, src, siteAt(w.map, w.towns.length, dst % width, Math.floor(dst / width)), r.skills)
    : w.towns[r.to]
  const vacant = !to.pop
  to.people.alive.push(...r.people)
  for (const p of r.people) remember(p, w, (r.returning ? '返程回到' : '抵达') + to.name)
  to.pop += n
  to.delta += n
  to.arrivals += n
  to.lastMove = w.tick
  to.people.bank += r.bank
  to.eco.cash += r.cash
  if (w.living) baggage(w, to, fund(w.towns[r.from], '旅团', r.id), r.bank, r.cash, false, '旅团交存')
  to.food += r.food
  if (r.kit) {
    addStock(w, to, '木材', r.kit.wood)
    addStock(w, to, '石料', r.kit.stone)
  }
  if (building && w.flow?.personal) to.housing = { lots: [] }
  if (to.housing) registerPlots(to)
  if (building) to.settlers = n
  if (r.tag === '避旱' && !r.returning) to.polity.refugees += n
  resettle(to)
  if (vacant) found(w, to)
  const tag = r.returning ? '返抵' : r.tag
  const why =
    `用时 ${w.tick - r.departed} 季，渡海 ${r.seaSteps} 格。` +
    (r.riverSteps ? `搭船过河 ${r.riverSteps} 格。` : '') +
    `带粮 ${r.stored}，补给 ${r.supply}，消耗 ${r.ate}，余粮 ${r.food}。` +
    `途中离世 ${r.losses} 人，抵达 ${n} 人。交存 ${r.cash} 金币和民生公账 ${r.bank} 铜币。` +
    (building && Object.keys(r.skills).length ? '传承' + Object.keys(r.skills).join('、') + '。' : '')
  const id = emit(to, building ? '拓殖' : '迁徙', src.name + '的 ' + n + ' 人' + tag + to.name, why, true, [
    r.id,
    r.anchor,
    src.polity.union,
    to.polity.anchor,
    ...Object.values(r.skills),
  ])
  if (building) to.polity.founder = to.polity.anchor = id
  if (w.macro && r.tag === '开拓') mirror(w, id, '拓殖', building ? '建村' : '返抵', { other: src.id, subject: r.id })
  if (w.macro?.provision && r.tag === '避旱') mirror(w,id,'粮情',r.returning ? '避旱返抵' : '避旱安家',{other:src.id,subject:r.id})
  if (vacant) {
    if (src !== to && src.pop) attach(w, src, to, emit)
    else {
      to.polity.nation = to.id
      to.polity.vacant = false
      to.polity.union = emit(
        to,
        building ? '建国' : '复居',
        to.name + '恢复自治',
        '原居地无人，抵达的移民自行议政。',
        true,
        [id],
      )
    }
  }
  w.moves.push({
    ...(r.notes ? { notes: [...r.notes, { tick: w.tick, text: tag + to.name + ' · ' + why }] } : {}),
    from: r.from,
    to: to.id,
    tick: w.tick,
    count: n,
    id,
    found: building,
    departed: r.departed,
    departure: r.id,
    seaSteps: r.seaSteps,
    returned: r.returning,
    ate: r.ate,
    supply: r.supply,
    route: r.route,
    lead: r.lead,
    leaderName: r.leaderName,
    reason: r.reason + ' ' + why,
    cohort: r.people.map(({ id, name, age, clan }) => ({ id, name, age: age - (w.tick - r.departed), clan })),
  })
  if (w.moves.length > 60) w.moves.shift()
}

function validSite(w: World, r: Trip) {
  const k = end(r),
    type = w.map.tiles[k]
  if (r.to >= 0) return !!movementCost(type) && (r.returning || w.towns[r.from].polity.relations[r.to] >= -50)
  if (w.towns.length >= maxTowns || (type !== 3 && type !== 4)) return false
  const x = k % w.map.width,
    y = Math.floor(k / w.map.width)
  if (w.towns.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < 19 ** 2)) return false
  const owner = territory(w)[k]
  return owner < 0 || w.towns[owner].polity.nation === w.towns[r.from].polity.nation
}

function reroute(w: World, r: Trip, target: number) {
  const src = w.towns[r.from]
  const grid = roads(w, src, r.sea, current(r), !w.flow?.seasons || !!r.boat)
  let path = trace(grid, target)
  if (!path && w.flow?.seasons && !r.boat && fleet(src, true) >= r.people.length) {
    path = trace(roads(w, src, src.era >= 1, current(r), true), target)
    if (path && path.water) {
      r.boat = packVessel(src, r.people.length)
      r.sea = r.boat.kind !== '木筏'
      r.note += ' 母城拨给' + manifest(r.boat) + '。'
    }
  } else if (!path && !w.flow?.seasons && !r.sea && fleet(src) >= r.people.length) {
    path = trace(roads(w, src, true, current(r)), target)
    if (path) {
      const n = ships(src, r.people.length)
      r.sea = true
      r.note += ' 母城派出 ' + n + ' 艘救援船，耗木材 ' + n * 4 + '、纤维 ' + n * 2 + '。'
    }
  }
  if (!path) return false
  r.route = r.route.slice(0, r.cursor).concat(path.route)
  return true
}
function turnBack(w: World, r: Trip, why: string, emit: Emit) {
  const src = w.towns[r.from]
  r.to = r.from
  r.returning = true
  if(r.musterThrough)delete r.musterThrough
  r.mode = '扎营'
  r.note += why + '队伍转向原城。'
  r.blocked = !reroute(w, r, tile(w, src))
  if (r.blocked) {
    r.route = r.route.slice(0, r.cursor + 1)
    r.note += ' 返程不通，原地等待修路或救援船。'
  }
  r.anchor = emit(src, '返程', r.leaderName + '一行决定返程', r.note, true, [
    r.id,
    r.anchor,
    w.catalysts[r.from],
  ])
  if (w.macro && r.tag === '开拓') mirror(w, r.anchor, '拓殖', '折返', { subject: r.id })
  if (w.macro?.provision && r.tag === '避旱') mirror(w,r.anchor,'粮情','避旱折返',{subject:r.id})
}

function provision(w: World, r: Trip, emit: Emit) {
  const people = r.people.length
  r.received = 0
  // A settlement can share or sell its surplus only once per visit.
  const k = current(r),
    x = k % w.map.width,
    y = Math.floor(k / w.map.width),
    type = w.map.tiles[k]
  const src = w.towns[r.from]
  const source =
    r.food < people * 2 && r.lastShop !== k
      ? w.towns.find(
          (t) =>
            t.pop &&
            t.food > t.pop &&
            Math.abs(t.x - x) + Math.abs(t.y - y) <= 12 &&
            (t.polity.nation === src.polity.nation || (t.polity.relations[src.id] >= -50 && r.cash > 0)),
        )
      : undefined
  let rest = false
  if (source) {
    const ally = source.polity.nation === src.polity.nation
    const amount = Math.min(people * 3 - r.food, source.food - source.pop, ally ? Infinity : r.cash)
    const price = ally ? 0 : amount
    source.food -= amount
    source.eco.cash += price
    r.cash -= price
    if (w.living)
      paid(w, fund(src, '旅团', r.id), fund(source, '国库'), price, '金', '旅团购粮 ' + amount + ' 份')
    r.food += amount
    r.received += amount
    r.lastShop = k
    if (w.living)
      waystation(w, r, '补给', amount, `从${source.name}获得 ${amount} 份粮，付 ${price} 金币。`, w.nextId)
    r.note += source.name + (ally ? '援粮 ' : '售粮 ') + amount + '，支付 ' + price + ' 金币。'
    emit(src, '补给', r.leaderName + '一行获得 ' + amount + ' 份口粮', r.note, false, [
      r.id,
      source.polity.union,
    ])
    rest = true
  }
  if (r.food < people) {
    // External food from the route, not drawn from a city's managed catchment.
    const rich = type === 3 || type === 4 || type === 8
    const rate =
      (rich ? 100 : type < 2 && r.sea ? 72 : type === 2 || type === 5 ? 55 : 0) * (w.tick % 4 === 3 ? 0.5 : 1)
    const planned = Math.min(people - r.food, Math.ceil((people * rate) / 100))
    const amount = w.flow && type < 2 ? withdraw(w, k, '鱼群', planned) : planned
    r.food += amount
    r.received += amount
    r.gathered += amount
    if (w.living)
      waystation(w, r, type < 2 ? '捕鱼' : '采集', amount, `就地获得 ${amount} 份粮，补入旅团口粮。`)
    if (amount) r.note += (type < 2 ? '捕鱼' : '采集') + ' ' + amount + '。'
  }
  r.supply += r.received
  r.used = Math.min(people, r.food)
  r.short = people - r.used
  r.hunger = r.short ? r.hunger + 1 : 0
  r.food -= r.used
  r.ate += r.used
  r.note += '耗粮 ' + r.used + '，缺口 ' + r.short + '，余粮 ' + r.food + '。'
  return rest
}

function survivors(w: World, r: Trip, emit: Emit) {
  const origin = w.towns[r.from]
  const keep: Person[] = []
  r.people.forEach((p, i) => {
    p.age++
    if ((i + w.tick) % r.people.length < r.short) {
      p.health -= p.hunger >= 55 ? 22 : 10
      p.hunger = Math.min(100, p.hunger + 35)
      p.fearsUntil = w.tick + 16
    } else {
      p.hunger = Math.max(0, p.hunger - 18)
      p.health = Math.min(100, p.health + 4)
    }
    if (p.age >= p.life || p.health <= 0) {
      const cause = p.health <= 0 ? '旅途缺粮' : '旅途年老'
      buryTraveler(w, origin, p, cause, r)
      r.losses++
      r.anchor = emit(
        origin,
        '路亡',
        p.name + '途中离世',
        cause + '，居民 #' + p.id + ' 计入原城故人名册，遗产按原城规则结清。',
        true,
        [r.id, r.anchor],
      )
    } else keep.push(p)
  })
  r.people = keep
  if (!keep.length) {
    origin.people.bank += r.bank
    origin.eco.cash += r.cash
    if (w.living) baggage(w, origin, fund(origin, '旅团', r.id), r.bank, r.cash, false, '旅团公款退回')
    origin.food += r.food
    if (w.macro && r.kit) {
      addStock(w, origin, '木材', r.kit.wood)
      addStock(w, origin, '石料', r.kit.stone)
    }
    const lost=emit(origin, '返程', origin.name + '收回旅团公款', '同行者全部离世，未用公款与粮食退回原城。', true, [
      r.id,
      r.anchor,
    ])
    if(w.macro && r.tag==='开拓')mirror(w,lost,'拓殖','远征中止',{subject:r.id})
    if(w.macro?.provision && r.tag==='避旱')mirror(w,lost,'粮情','避旱中止',{subject:r.id})
    return false
  }
  if (!keep.some((p) => p.id === r.lead)) {
    const next = keep.find((p) => p.age >= 64) ?? keep[0]
    r.lead = next.id
    r.leaderName = next.name
  }
  return true
}

function launch(w: World, r: Trip, emit: Emit, river = false) {
  r.anchor = emit(
    w.towns[r.from],
    river ? '渡河' : '渡海',
    r.leaderName + '一行启航',
    r.boat ? `全队 ${r.people.length} 人，${r.boat.hulls} 艘${r.boat.kind}。静水航速每季约 ${r.boat.speed} 格，备船、上下船和靠岸另计时间。` :
      '全队 ' + r.people.length + ' 人，船队每季最多行进 24 点路程，登船额外消耗 3 点，下季方可登陆。',
    true,
    [r.id, r.anchor],
  )
  if (w.flow?.seasons) {
    if (river) r.riverAnchor = r.anchor
    else r.seaAnchor = r.anchor
  }
}

function move(w: World, r: Trip, emit: Emit) {
  const tiles = w.map.tiles
  const sea = tiles[r.route[r.cursor + 1]] < 2
  r.mode = sea ? '渡海' : '陆行'
  let budget = (sea ? 24 : 16) - (r.short ? 4 : 0)
  // A party never crosses land and sea in one season. Even short passages
  // visibly end at sea before landing on the following season.
  while (r.cursor < r.route.length - 1) {
    const type = tiles[r.route[r.cursor + 1]]
    if (type < 2 !== sea) break
    const cost = routeCost(type, tiles[current(r)], r.sea)
    if (!cost || cost > budget) break
    budget -= cost
    r.cursor++
    if (sea) {
      if (!r.seaSteps) launch(w, r, emit)
      r.seaSteps++
    }
  }
}

function prepareTrip(w: World, r: Trip, emit: Emit, timed: boolean) {
  r.note = ''
  const edited = r.checked !== w.actions.length
  r.checked = w.actions.length
  const rest = provision(w, r, emit)
  if (!timed && !survivors(w, r, emit)) return false
  const away = !r.returning
  if (away && r.hunger >= 3) turnBack(w, r, '连续 3 季缺粮。', emit)
  else if (away && r.to < 0 && ![3, 4].includes(w.map.tiles[end(r)]))
    turnBack(w, r, '预定城址已不宜居。', emit)
  if (r.blocked && (edited || !(w.tick % 4))) r.blocked = !reroute(w, r, tile(w, w.towns[r.from]))
  if (
    !r.blocked &&
    r.cursor < r.route.length - 1 &&
    (!routeCost(w.map.tiles[r.route[r.cursor + 1]], w.map.tiles[current(r)], r.sea) ||
      (w.flow?.seasons && !r.boat && isWater(w.map, r.route[r.cursor + 1])))
  ) {
    if (reroute(w, r, end(r))) r.note += '原路线受阻，已重规划。'
    else if (!r.returning) turnBack(w, r, '通路被地形阻断。', emit)
    else r.blocked = true
  }
  if (r.blocked) {
    r.mode = '扎营'
    r.note += '原地等待救援，修改地形后或来春重试通路。'
  } else if (rest) r.mode = '补给'
  else if (r.cursor < r.route.length - 1) {
    if (timed && w.flow?.seasons) {
      r.leg = planTravel(w, r, r.route.length - 1,
        { pace: 16, passengers: r.people.length, hungry: !!r.short })
      const crossing = crossingAt(w, r, 2)
      r.mode = crossing ? crossing.river ? '渡河' : '渡海' : '陆行'
    } else if (timed) {
      // Cost and land/sea limits are identical to the seasonal rule.
      // Only the endpoint is planned now. Never install its cursor or
      // count its sea steps until the clock actually reaches each cell.
      const forecast = { ...r }
      move(w, forecast, () => -1)
      r.mode = forecast.mode
      r.leg = { tick: w.tick, from: r.cursor, to: forecast.cursor }
    } else move(w, r, emit)
  }
  return true
}

export function advanceParties(w: World, emit: Emit, phase: number) {
  for (const r of w.trips) {
    if (phase === 2) {
      if (w.flow?.seasons && !r.boat && (r.sea || isWater(w.map, current(r))))
        r.boat = carriedVessel(r.seats?.length ?? r.people.length)
      r.leg = { tick: w.tick, from: r.cursor, to: r.cursor }
      if (r.musterThrough === w.tick) {
        r.mode = '扎营'
        r.note = '拓殖队在城外整装。'
        provision(w, r, emit)
      } else {
        prepareTrip(w, r, emit, true)
        if (r.musterThrough && r.cursor === 0 && !r.returning && (r.leg?.to ?? 0) > 0) {
          r.anchor = record(w, emit, w.towns[r.from], '拓殖', '启程', r.leaderName + '带队离营',
            '实到 ' + r.people.length + ' 人，现有口粮 ' + r.food + ' 份。' +
            '随行木材 ' + (r.kit?.wood ?? 0) + '，石料 ' + (r.kit?.stone ?? 0) + '。',
            { subject: r.id }, [r.id, r.anchor])
          r.notes?.push({tick:w.tick,text:'启程 · '+r.people.length+' 人离营，余粮 '+r.food+'。'})
          delete r.musterThrough
        }
      }
    } else if (r.leg?.tick === w.tick) {
      const cursor = Math.floor(legCursor(r.leg, phase))
      if (r.leg.spans) {
        const crossing = crossingAt(w, r, phase)
        r.mode = crossing ? crossing.river ? '渡河' : '渡海' : '陆行'
        for (let i = r.cursor + 1; i <= cursor; i++) {
          const type = w.map.tiles[r.route[i]]
          if (type < 2) {
            if (!r.seaSteps) launch(w, r, emit)
            r.seaSteps++
          } else if (type === 8) {
            if (!r.riverSteps) launch(w, r, emit, true)
            r.riverSteps = (r.riverSteps ?? 0) + 1
          }
        }
      } else if (r.mode === '渡海' && cursor > r.cursor) {
        if (!r.seaSteps) launch(w, r, emit)
        r.seaSteps += cursor - r.cursor
      }
      r.cursor = cursor
    }
  }
}

// Called after city production, politics and local ageing so travellers
// consume and age exactly once per season, including their arrival season.
export function travel(w: World, emit: Emit) {
  if (!w.trips.length) return
  const next: Trip[] = []
  for (const r of w.trips) {
    if (w.flow?.individual) {
      // Upgrading a mid-season save may miss the planning window. Keep
      // the original tile, consume once, then start travel next season.
      if (r.leg?.tick !== w.tick) provision(w, r, emit)
      if (!survivors(w, r, emit)) continue
    } else if (!prepareTrip(w, r, emit, false)) continue
    if (w.progressive) {
      if (
        !r.returning &&
        !r.blocked &&
        r.cursor === r.route.length - 1 &&
        validSite(w, r) &&
        r.survey === undefined
      ) {
        r.survey = w.tick
        r.mode = '扎营'
        r.note += r.to < 0 ? '抵达预定城址。勘查土地，下季复核后建村。' : '抵达城外扎营，下季确认接纳后定居。'
      }
      const notes = (r.notes ??= [{ tick: r.departed, text: r.reason }])
      notes.push({
        tick: w.tick,
        text: r.mode + ' · ' + r.cursor + '/' + (r.route.length - 1) + ' 格，余粮 ' + r.food + '。' + r.note,
      })
      if (notes.length > 48) notes.splice(1, 1)
    }
    if (!r.blocked && r.cursor === r.route.length - 1 && r.survey !== w.tick) {
      if (validSite(w, r)) {
        arrival(w, r, emit)
        continue
      }
      if (!r.returning) turnBack(w, r, '目的地或国家归属发生变化，无法定居。', emit)
      else r.blocked = true
    }
    next.push(r)
  }
  w.trips = next
}

// A prospective colony draws on the mother town's own preparation. Additional
// settlements lengthen supply lines; existing offshoots compete for support.
export function expeditionGoal(w: World, t: Town) {
  const extra = w.towns.length - 4
  return 410 + extra * (112 + 17 * extra) + 250 * w.towns.filter((v) => v.origin === t.id).length
}
export function expeditionGain(t: Town) {
  if (t.pop < 20 || short(t)) return -9
  const supplies = Math.min(5, Math.floor(t.food / t.pop))
  const capital = t.eco.cash >= 100 ? 2 : t.eco.cash < 16 ? -3 : 0
  let brave = 0,
    lead = 0
  for (const p of t.people.alive) {
    if (p.age >= 64 && p.age < 160 && p.traits[4] >= 64) brave++
    if (p.id === t.polity.leader) lead = p.traits[4]
  }
  const base =
    (t.polity.council.policy === '拓建家园' ? 6 : 0) +
    Math.min(12, Math.floor(density(t) / 10)) +
    supplies +
    capital +
    t.era +
    Math.min(6, Math.floor(brave / 2)) -
    (t.drought ? 8 : 0) -
    (t.polity.unity < 45 ? 6 : 0)
  // A cautious leader diverts attention toward the home town. An enterprising
  // leader and a local supply of timber help prepare equipment and shelter.
  return Math.floor((base * (35 + lead + Math.min(50, Math.floor(t.eco.trees / 5)))) / 116)
}
export const campNames = ['选地', '立棚', '备料', '装箱', '待发'] as const
export function campWait(w: World, t: Town, yard: Staging) {
  if (!t.pop) return '城内无人'
  if (w.towns.length + w.trips.filter(r => r.to < 0).length >= maxTowns) return '当前没有新址名额'
  if (t.pop < 20) return '人口不足 20 人'
  if (short(t)) return '存粮不足一季'
  if (w.trips.some(r => r.from === t.id)) return '本城已有外出队伍'
  if (t.expedition < expeditionGoal(w, t)) return '每年春季按人口、存粮与施政筹备'
  if (t.pop < 34) return '等待人口达到 34 人'
  if (w.tick - t.founded < 48) return '建城未满 12 年'
  if (w.tick - t.lastMove < 12) return '上次迁徙未满 12 季'
  if (w.trips.length >= 8) return '等待在途空位'
  return yard.reason || '等待双年春季选址与家庭报名'
}

// The kit changes hands at the spring review. These are stored materials,
// not an estimate of future inventory. Return them through the depot on a
// full store, including the last free settlement slot being taken.
function stageCamp(w: World, t: Town, expand: boolean, emit: Emit) {
  const m = w.macro!
  const target = expeditionGoal(w, t)
  const c = (m.camps[t.id] ??= {
    wood: 0, stone: 0, level: 0, since: w.tick, prior: 0, gain: 0, target, reason: '', last: -1,
  })
  c.prior = t.expedition
  c.target = target
  c.reason = ''
  const progress = t.pop && expand
  if (progress) {
    const synergy = c.wood === 3 && c.stone && t.pop >= 34 && !short(t) ? 2 : 0
    t.expedition = Math.max(0, Math.min(target, t.expedition + expeditionGain(t) + synergy))
  }
  c.gain = t.expedition - c.prior
  const percent = progress ? t.expedition / target : 0
  const stage = percent >= 1 ? 4 : percent >= 0.7 ? 3 : percent >= 0.4 ? 2 : percent >= 0.1 ? 1 : 0
  const stock = t.eco.stock
  const wood = Math.min(3, stage), stone = stage >= 2 ? 1 : 0
  const dw = Math.min(wood - c.wood, Math.max(0, stock.木材 - 6))
  const ds = Math.min(stone - c.stone, Math.max(0, stock.石料 - 3))
  if (dw < 0) addStock(w, t, '木材', -dw)
  else stock.木材 -= dw
  if (ds < 0) addStock(w, t, '石料', -ds)
  else stock.石料 -= ds
  c.wood += dw
  c.stone += ds
  if (stage !== c.level) {
    const old = c.level
    c.since = w.tick
    c.level = stage
    const name = !stage ? '撤营' : stage < old ? '缩营' : campNames[stage]
    c.last = record(w, emit, t, '拓殖', name, t.name + '拓殖营 · ' + name,
      '筹备 ' + t.expedition + '/' + target + '，营地实存木材 ' + c.wood + '、石料 ' + c.stone +
      '。' + (stage === 4 ? '备齐后仍需找到合适新址和愿意同行的家庭。' :
        stage < old ? '多余建材已退还公仓或栈房。' : '每春从公仓余量备料。'),
      {}, [c.last, t.polity.council.anchor])
  }
}

export function migrate(w: World, emit: Emit): void {
  if (w.tick % 4 || !w.tick) return
  const villages = w.towns,
    n = villages.length
  const expand = n + w.trips.filter((r) => r.to < 0).length < maxTowns
  if (w.macro) {
    for (const t of villages) stageCamp(w, t, expand, emit)
  } else if (expand)
    for (const t of villages) {
      t.expedition = Math.max(0, Math.min(expeditionGoal(w, t), t.expedition + expeditionGain(t)))
    }
  if (w.trips.length >= 8) return
  const sources = villages.filter(
    (t) => t.pop >= 12 && w.tick - t.lastMove >= 12 && !w.trips.some((r) => r.from === t.id),
  )
  const large = sources
    .filter((t) => t.pop >= 34 && t.food >= t.pop && w.tick - t.founded >= 48)
    .sort((a, b) => density(b) - density(a) || a.id - b.id)
  // Search vacant towns first. Reuse their location, technology and old assets.
  const empty = villages.filter((t) => !t.pop && !w.trips.some((r) => r.to === t.id || r.from === t.id))
  let owners: Int16Array | undefined
  if ((expand || empty.length) && w.tick % 8 === 0) {
    const groups = new Map<Town, Person[][]>()
    const groupFor = (t: Town) => {
      if (!groups.has(t)) groups.set(t, households(t))
      return groups.get(t)!
    }
    for (const vacant of [true, false]) {
      if (vacant ? !empty.length : !expand) continue
      for (const src of large) {
        if (!vacant && src.expedition < expeditionGoal(w, src)) continue
        const yard = !vacant ? w.macro?.camps[src.id] : undefined
        if (yard) yard.reason = '本轮没有可用的新址或路线'
        const grid = roads(w, src)
        const room = Math.min(24, Math.floor(src.pop * 0.38))
        if (vacant ? !empty.some((v) => grid.dist[tile(w, v)] <= maximum) : !candidates(w, src).length)
          continue
        owners ??= territory(w)
        const seats = vacant
          ? empty.slice().sort((a, b) => grid.dist[tile(w, a)] - grid.dist[tile(w, b)])
          : [newSite(w, src, owners)]
        for (const site of seats) {
          if (!site) continue
          const k = tile(w, site),
            cost = grid.dist[k]
          if (cost > maximum || (owners[k] >= 0 && villages[owners[k]].polity.nation !== src.polity.nation))
            continue
          const gain =
            13 + Math.floor(density(src) / 8) + Math.floor((site.fertility - 95) / 2) - Math.floor(cost / 12)
          const places = grid.blue[k] ? Math.min(room, fleet(src, w.flow?.seasons)) : room
          if (yard) yard.reason = places < 6 ? '船位或名额不足' : '自愿同行的家庭尚未成队'
          const willing = volunteers(w, src, undefined, groupFor(src), places, gain, true)
          const chosen = party(willing, places, musterTarget(src, yard))
          if (!chosen) continue
          depart(w, src, site, chosen, !vacant, emit)
          return
        }
      }
    }
  }
  // Most household moves follow a seasonal shock. Stable villages periodically
  // compare housing, learning opportunities and nearby family connections.
  let best: { src: Town; to: Town; choice: Choice } | undefined
  for (const src of sources) {
    if (!(short(src) && src.drought) && w.tick % 16) continue
    const options: { to: Town; gain: number }[] = []
    for (const v of villages) {
      if (!v.pop || v === src || short(v) || !localSpace(w, v) || src.polity.relations[v.id] < -50) continue
      const delta = opportunity(v) - opportunity(src)
      if (delta < 9) continue
      const cost = roads(w, src).dist[tile(w, v)]
      const benefit = delta - Math.floor(cost / 11)
      if (cost <= maximum && benefit >= 4) options.push({ to: v, gain: benefit })
    }
    if (!options.length) continue
    const families = households(src)
    // Compare the three most promising land routes for this town. Family
    // connections and jobs can outweigh a small advantage in public amenities.
    for (const { to, gain } of options.sort((a, b) => b.gain - a.gain).slice(0, 3)) {
      const room = Math.min(
        18,
        localSpace(w, to),
        src.pop - 8,
        roads(w, src).blue[tile(w, to)] ? fleet(src, w.flow?.seasons) : 18,
      )
      const choice = volunteers(w, src, to, families, room, gain, false)[0]
      if (choice && (!best || best.choice.score < choice.score)) best = { src, to, choice }
    }
  }
  if (best) depart(w, best.src, best.to, best.choice, false, emit)
}
