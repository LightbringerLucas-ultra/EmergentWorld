import { siteAt } from './continent'
import { initEco } from './economy'
import { attach } from './nations'
import { initPeople, resettle, type Person } from './people'
import { found, initPolity } from './polity'
import { brushes, names } from './rules'
import { movementCost, territory } from './territory'
import { maxTowns, type Emit, type Town, type World } from './types'

type Site = ReturnType<typeof siteAt>
const tile = (w: World, t: Pick<Site, 'x' | 'y'>) => t.x + w.map.width * t.y
const maximum = 300
type Roads = {
  dist: Uint16Array
  prior: Int32Array
  sites?: { site: Site; value: number }[]
  settled?: number
}
// Derived only from terrain and source coordinates. Restoring/cloning a world
// or editing its geography cannot reuse stale shortest paths.
const caches = new WeakMap<World['map'], { actions: number; roads: Map<number, Roads> }>()
function roads(w: World, t: Town): Roads {
  const map = w.map,
    src = tile(w, t)
  let memo = caches.get(map)
  if (!memo) {
    memo = { actions: 0, roads: new Map() }
    caches.set(map, memo)
  }
  for (; memo.actions < w.actions.length; memo.actions++) {
    if (brushes.includes(w.actions[memo.actions].power)) memo.roads.clear()
  }
  const cached = memo.roads.get(src)
  if (cached) return cached
  const n = map.tiles.length,
    width = map.width
  const dist = new Uint16Array(n).fill(65535),
    prior = new Int32Array(n).fill(-1)
  const levels: number[][] = Array.from({ length: maximum + 1 }, () => [])
  if (movementCost(map.tiles[src])) {
    levels[0].push(src)
    dist[src] = 0
  }
  for (let value = 0; value <= maximum; value++)
    for (const k of levels[value]) {
      if (dist[k] !== value) continue
      for (let direction = 0; direction < 4; direction++) {
        if ((direction === 0 && !(k % width)) || (direction === 1 && k % width === width - 1)) continue
        const j = k + (direction === 0 ? -1 : direction === 1 ? 1 : direction === 2 ? -width : width)
        const cost = movementCost(map.tiles[j])
        if (!cost || value + cost > maximum || dist[j] <= value + cost) continue
        dist[j] = value + cost
        prior[j] = k
        levels[value + cost].push(j)
      }
    }
  const grid = { dist, prior }
  memo.roads.set(src, grid)
  return grid
}
export function journey(w: World, t: Town, to: Pick<Site, 'x' | 'y'>) {
  const grid = roads(w, t)
  const dst = tile(w, to),
    cost = grid.dist[dst]
  if (!(cost <= maximum)) return
  const route: number[] = []
  for (let i = dst; i >= 0; i = grid.prior[i]) route.push(i)
  return { cost, route: route.reverse() }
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
      if ((terrain !== 3 && terrain !== 4) || grid.dist[i] > 115) continue
      if (w.towns.some((v) => (v.x - x) ** 2 + (v.y - y) ** 2 < 19 ** 2)) continue
      const candidate = siteAt(w.map, w.towns.length, x, y)
      const score =
        (candidate.fertility - 90) * 3 +
        Math.floor(candidate.capacity / 8) +
        (candidate.site === '河谷' ? 14 : 0) -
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
  for (const group of groups) {
    if (group.length > room) continue
    let count = 0,
      score = 0,
      lead: Person | undefined
    for (const p of group) {
      if (p.age < 64) continue
      if (p.id === src.polity.leader || p.order > w.tick || p.health < 40) {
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
      if (!settling && p.hunger) score += Math.floor(p.hunger / 6)
    }
    if (!lead) continue
    score = Math.floor((score - 3 * (group.length - count)) / count) + gain
    if (score >= (settling ? 28 : 43)) ranked.push({ people: group, lead, score })
  }
  return ranked.sort((a, b) => b.score - a.score || a.lead.id - b.lead.id)
}
function party(groups: Choice[], room: number): Choice | undefined {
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
    if (adults >= 8 && women >= 2 && men >= 2) break
  }
  if (adults < 6 || !women || !men) return
  return { ...groups[0], people }
}

function createTown(w: World, src: Town, site: Site): Town {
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
    const source = src.eco.tech[k]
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

function relocate(w: World, src: Town, to: Town, chosen: Choice, building: boolean, emit: Emit) {
  const vacant = to.pop === 0,
    n = chosen.people.length
  const { route, cost } = journey(w, src, to)!
  const tag = building ? '开拓' : vacant ? '复居' : short(src) && src.drought ? '避旱' : '移居'
  const coins = Math.floor((src.people.bank * n) / src.pop)
  src.people.bank -= coins
  to.people.bank += coins
  const cash = Math.floor((src.eco.cash * n) / src.pop)
  const food = Math.min(Math.floor((src.food * n) / src.pop), n * 3)
  const skills = building ? Object.keys(to.eco.tech) : []
  const reason =
    src.name +
    '有 ' +
    src.pop +
    ' 人、粮 ' +
    src.food +
    '，密度 ' +
    density(src) +
    '%。' +
    (vacant
      ? to.site + '可供建家，肥力 ' + to.fertility + '%。'
      : to.name + '有 ' + to.pop + ' 人、粮 ' + to.food + '，密度 ' + density(to) + '%。') +
    (vacant
      ? ''
      : '宜居评分 ' +
        opportunity(src) +
        ' → ' +
        opportunity(to) +
        '，污染 ' +
        src.eco.nature.pollution +
        ' → ' +
        to.eco.nature.pollution +
        '，目的地施政 ' +
        (to.polity.council.policy || '未定') +
        '。') +
    '走 ' +
    (route.length - 1) +
    ' 格，路程成本 ' +
    cost +
    '。' +
    chosen.lead.name +
    ' #' +
    chosen.lead.id +
    ' 勇敢 ' +
    chosen.lead.traits[4] +
    '，其家庭意愿 ' +
    chosen.score +
    ' 分。同行 ' +
    n +
    ' 人，民生公账随迁 ' +
    coins +
    ' 铜币，携粮 ' +
    food +
    '、钱 ' +
    cash +
    '。' +
    (building ? '母城拓殖筹备 ' + src.expedition + ' 点。' : '') +
    (skills.length ? '传承' + skills.join('、') + '。' : '')
  const leaving = new Set(chosen.people)
  src.people.alive = src.people.alive.filter((p) => !leaving.has(p))
  to.people.alive.push(...chosen.people)
  for (const p of chosen.people) {
    p.memories.push([w.tick, '从' + src.name + '出发，' + tag + to.name])
    if (p.memories.length > 5) p.memories.shift()
  }
  src.pop -= n
  src.delta -= n
  src.departures += n
  src.lastMove = w.tick
  to.pop += n
  to.delta += n
  to.arrivals += n
  to.lastMove = w.tick
  if (building) {
    to.settlers = n
    src.expedition = 0
  }
  if (tag === '避旱') to.polity.refugees += n
  src.food -= food
  to.food += food
  src.eco.cash -= cash
  to.eco.cash += cash
  resettle(src)
  resettle(to)
  if (vacant) found(w, to)
  const important = vacant || w.moves.length === 0 || w.tick % 80 === 0
  const id = emit(
    to,
    building ? '拓殖' : '迁徙',
    src.name + '的 ' + n + ' 人' + tag + to.name,
    reason,
    important,
    [
      src.polity.anchor,
      src.polity.council.anchor,
      to.polity.council.anchor,
      src.eco.nature.anchor,
      src.polity.crisis,
      src.polity.founder,
      w.catalysts[src.id],
      w.catalysts[to.id],
      ...skills.map((k) => to.eco.tech[k]!),
    ],
  )
  if (building) to.polity.founder = to.polity.anchor = id
  if (vacant) attach(w, src, to, emit)
  w.moves.push({
    from: src.id,
    to: to.id,
    tick: w.tick,
    count: n,
    id,
    found: building,
    route,
    lead: chosen.lead.id,
    leaderName: chosen.lead.name,
    cohort: chosen.people.map(({ id, name, age, clan }) => ({ id, name, age, clan })),
    reason,
  })
  if (w.moves.length > 60) w.moves.shift()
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
export function migrate(w: World, emit: Emit): void {
  if (w.tick % 4 || !w.tick) return
  const villages = w.towns,
    n = villages.length
  const expand = n < maxTowns
  if (expand)
    for (const t of villages) {
      t.expedition = Math.max(0, Math.min(expeditionGoal(w, t), t.expedition + expeditionGain(t)))
    }
  const sources = villages.filter((t) => t.pop >= 12 && w.tick - t.lastMove >= 12)
  const large = sources
    .filter((t) => t.pop >= 34 && t.food >= t.pop && w.tick - t.founded >= 48)
    .sort((a, b) => density(b) - density(a) || a.id - b.id)
  // Search vacant towns first. Reuse their location, technology and old assets.
  const empty = villages.filter((t) => !t.pop)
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
          const willing = volunteers(w, src, undefined, groupFor(src), room, gain, true)
          const chosen = party(willing, room)
          if (!chosen) continue
          const to = vacant ? (site as Town) : createTown(w, src, site)
          relocate(w, src, to, chosen, !vacant, emit)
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
      if (!v.pop || v === src || short(v) || v.pop >= w.setup.limit / 4 || src.polity.relations[v.id] < -50)
        continue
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
      const room = Math.min(18, w.setup.limit / 4 - to.pop, src.pop - 8)
      const choice = volunteers(w, src, to, families, room, gain, false)[0]
      if (choice && (!best || best.choice.score < choice.score)) best = { src, to, choice }
    }
  }
  if (best) relocate(w, best.src, best.to, best.choice, false, emit)
}
