import type { World, Town, Emit, Action } from './types'
import { hash } from './random'

export const size = 24
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(n)))
export const ideals = [10, 30, 50, 70, 90]
export const total = (a: number[]) => a.reduce((sum, v) => sum + v, 0)

function parcel(id: number) {
  return {
    id,
    land: 0,
    woods: 0,
    rivers: 0,
    coast: false,
    links: [] as number[],
    down: -1,
    up: [] as number[],
    base: 50,
    grassMax: 0,
    forestMax: 0,
  }
}
function population(species: number, n = 0) {
  const k = Math.floor(n / 10)
  return {
    species,
    traits: [k, 2 * k, n - 6 * k, 2 * k, k],
    initial: n,
    born: 0,
    died: 0,
    in: 0,
    out: 0,
    split: 0,
    eggs: 0,
    fit: 0,
    fed: 0,
  }
}
export type Pop = ReturnType<typeof population>
function patch(id: number) {
  return {
    ...parcel(id),
    water: 0,
    soil: 70,
    pollution: 0,
    human: 0,
    grass: 0,
    trees: 0,
    // Raw forest/grass and pond stocks are valid at the recorded season only.
    at: 0,
    grassRate: 0,
    treeRate: 0,
    pond: 0,
    isolated: false,
    still: 0,
    source: 0,
    moths: [] as Pop[],
    flow: 0,
    splitAt: -1,
    last: -1,
  }
}
export type Patch = ReturnType<typeof patch>
export type Species = {
  id: number
  name: string
  parent: number
  region: number
  tick: number
  traits: number[]
  dry: boolean
  water: number
  alone: number
  event: number
}
export type Wild = {
  cols: number
  patches: Patch[]
  order: number[]
  species: Species[]
  generation: number
  start: number
  seed: number
  moves: { from: number; to: number; species: number; n: number }[]
}

export function regionOf(w: World, x: number, y: number) {
  return Math.floor(y / size) * Math.ceil(w.map.width / size) + Math.floor(x / size)
}
export const local = (w: World, t: Town) => w.wild?.patches[regionOf(w, t.x, t.y)]
function geometry(w: World, data: Wild) {
  const { width, height, tiles } = w.map
  const ps = data.patches
  for (const p of ps) Object.assign(p, parcel(p.id))
  for (let i = 0; i < tiles.length; i++) {
    const a = tiles[i],
      x = i % width,
      y = Math.floor(i / width)
    if (a < 2 || a === 7) continue
    const p = ps[regionOf(w, x, y)]
    p.land++
    if (a === 8) p.rivers++
    if (a === 4) p.woods++
    if (
      x === 0 ||
      x === width - 1 ||
      y === 0 ||
      y === height - 1 ||
      tiles[i - 1] < 2 ||
      tiles[i + 1] < 2 ||
      tiles[i - width] < 2 ||
      tiles[i + width] < 2
    )
      p.coast = true
    function connect(j: number, n: number) {
      if (tiles[j] < 2 || tiles[j] === 7 || p.links.includes(n)) return
      p.links.push(n)
      ps[n].links.push(p.id)
    }
    if (x % size === size - 1 && x + 1 < width) connect(i + 1, p.id + 1)
    if (y % size === size - 1 && y + 1 < height) connect(i + width, p.id + data.cols)
  }
  // Breadth first from coastal outlets; tie break in favor of streams.
  const order = ps
    .filter((p) => p.coast)
    .sort((a, b) => b.rivers - a.rivers || a.id - b.id)
    .map((p) => p.id)
  const seen = new Set(order)
  for (let i = 0; ; i++) {
    if (i === order.length) {
      const closed = ps.find((p) => p.land && !seen.has(p.id))
      if (!closed) break
      order.push(closed.id)
      seen.add(closed.id)
    }
    const p = ps[order[i]]
    p.base = clamp(
      41 +
        (p.coast ? 3 : 0) +
        Math.min(18, p.rivers) +
        (20 * p.woods) / p.land -
        (w.setup.climate === '严酷' ? 12 : 0),
    )
    p.grassMax = Math.ceil(p.land * 0.68)
    p.forestMax = p.woods * 2 + Math.ceil(p.land * 0.15)
    p.links.sort((a, b) => ps[b].rivers - ps[a].rivers || a - b)
    for (const j of p.links)
      if (!seen.has(j)) {
        ps[j].down = p.id
        p.up.push(j)
        seen.add(j)
        order.push(j)
      }
  }
  data.order = order.reverse()
}

function rates(p: Patch) {
  p.grassRate = Math.ceil((p.grassMax * (35 + p.water + p.soil - p.pollution)) / 1850)
  p.treeRate = Math.ceil((p.forestMax * (p.water - 24 - p.pollution / 2)) / 2500)
  if (p.water < 18) p.treeRate = -Math.max(1, Math.abs(p.treeRate))
}
const seasons = [2, 3, 2, 1]
function potential(tick: number) {
  return Math.floor(tick / 4) * 8 + [0, 3, 5, 6][tick % 4]
}
export function resources(p: Patch, tick: number) {
  const d = potential(tick) - potential(p.at)
  return {
    at: tick,
    trees: clamp(p.trees + d * p.treeRate, 0, p.forestMax),
    grass: clamp(p.grass + d * p.grassRate, 0, p.grassMax),
    pond: p.source === 1 ? Math.min(12, p.pond + d) : 0,
  }
}
function flush(p: Patch, tick: number) {
  if (p.at === tick) return
  const d = potential(tick) - potential(p.at)
  p.trees = clamp(p.trees + d * p.treeRate, 0, p.forestMax)
  p.grass = clamp(p.grass + d * p.grassRate, 0, p.grassMax)
  if (p.source === 1) p.pond = Math.min(12, p.pond + d)
  p.at = tick
}
// Deliberately simple reference path: materialize each individual season.
function eachSeason(p: Patch, tick: number) {
  while (p.at < tick) {
    const growth = seasons[++p.at % 4]
    p.grass = clamp(p.grass + p.grassRate * growth, 0, p.grassMax)
    p.trees = clamp(p.trees + p.treeRate * growth, 0, p.forestMax)
    p.pond = p.source === 1 ? Math.min(12, p.pond + growth) : 0
  }
}
export function schedule(w: World, reference = false) {
  const { patches, order } = w.wild
  if (reference) {
    for (const j of order) eachSeason(patches[j], w.tick)
  } else if (w.tick % 4 === 0) {
    for (const j of order) flush(patches[j], w.tick)
  } else {
    for (const t of w.towns) if (t.pop) flush(local(w, t)!, w.tick)
  }
}

export function initWild(w: World): Wild {
  const cols = Math.ceil(w.map.width / size)
  const d: Wild = {
    cols,
    generation: 0,
    start: w.tick,
    seed: hash(w.seed),
    moves: [],
    order: [],
    patches: Array.from({ length: cols * Math.ceil(w.map.height / size) }, (_, i) => patch(i)),
    species: [
      {
        id: 0,
        name: '原野草蛾',
        parent: -1,
        region: -1,
        tick: w.tick,
        traits: [],
        dry: false,
        water: 50,
        alone: 0,
        event: -1,
      },
    ],
  }
  geometry(w, d)
  for (const p of d.patches) {
    p.at = w.tick
    if (!p.land) continue
    p.water = p.base
    p.grass = p.grassMax
    p.trees = Math.ceil(p.forestMax * 0.75)
    p.moths.push(population(0, Math.ceil(p.grass * 0.52)))
    rates(p)
  }
  return d
}
export function rezone(w: World) {
  const d = w.wild
  if (!d) return
  for (const p of d.patches) flush(p, w.tick)
  geometry(w, d)
  for (const p of d.patches) {
    p.grass = Math.min(p.grass, p.grassMax)
    p.trees = Math.min(p.trees, p.forestMax)
    if (!p.land) {
      for (const m of p.moths) {
        m.died += total(m.traits)
        m.traits.fill(0)
      }
      p.water = p.pollution = p.source = p.still = p.pond = p.grassRate = p.treeRate = 0
      p.isolated = false
    } else {
      if (!p.water) p.water = p.base
      rates(p)
    }
  }
}

function waterYear(w: World) {
  const { order, patches } = w.wild
  for (const j of order) patches[j].human = 0
  for (const town of w.towns) {
    const p = local(w, town)!
    p.human = Math.max(p.human, town.eco.nature.pollution)
  }
  for (const j of order) {
    const p = patches[j]
    let water = 0,
      dirt = 0
    for (const k of p.up) {
      water += patches[k].water - 48
      dirt += patches[k].pollution
    }
    const count = Math.max(1, p.up.length)
    p.flow = Math.round((0.57 * water) / count)
    const rainfall = (((w.tick / 4) * 7 + j) % 11) - 5
    const base = p.source === -1 ? 11 : p.base + p.pond
    const target = base + rainfall + p.flow
    p.water = clamp((p.water + target * 2) / 3, 5, 98)
    p.pond = 0
    p.pollution = clamp(0.4 * p.pollution + 0.45 * p.human + (0.3 * dirt) / count - (p.source === 1 ? 12 : 2))
    p.soil = clamp(
      p.soil * 0.7 +
        0.3 * (40 + p.water / 2 + (15 * p.trees) / p.forestMax - p.pollution / 2 + (p.source === 1 ? 10 : 0)),
    )
    rates(p)
  }
}

// Survival at a fixed genotype can differ after divergence.
export function fitness(p: Patch, s: Species, g: number) {
  const affinity = s.id === 0 ? 0 : (s.dry ? 48 - p.water : p.water - 52) * 0.34
  return clamp(83 - Math.abs(p.water - ideals[g]) * 0.88 + affinity - p.pollution * 0.45, 8, 96)
}
function cohort(p: Patch, species: number) {
  let m = p.moths.find((m) => m.species === species)
  if (!m) {
    m = population(species)
    p.moths.push(m)
  }
  return m
}
function breed(d: Wild, p: Patch, random: () => number) {
  let viable = 0
  for (const m of p.moths) {
    m.eggs = m.fit = m.fed = 0
    const adults = total(m.traits)
    if (!adults) continue
    m.died += adults
    const children = [0, 0, 0, 0, 0]
    for (let i = 0; i < 5; i++) {
      const babies = m.traits[i] * 3
      const left = i > 0 ? Math.floor(babies * 0.03 + random()) : 0
      const right = i < 4 ? Math.floor(babies * 0.03 + random()) : 0
      children[i] += babies - left - right
      if (left) children[i - 1] += left
      if (right) children[i + 1] += right
      m.eggs += babies
    }
    m.born += m.eggs
    for (let i = 0; i < 5; i++) {
      const n = Math.floor((children[i] * fitness(p, d.species[m.species], i)) / 100 + random())
      m.traits[i] = n
      m.fit += n
    }
    viable += m.fit
  }
  // Systematic sampling allocates an integer food budget proportionally, without
  // granting the entire first species priority over later arrivals.
  if (!viable) {
    for (const m of p.moths) m.died += m.eggs
    return
  }
  const fed = Math.min(p.grass, viable)
  let offset = Math.floor(random() * viable)
  p.grass -= fed
  for (const m of p.moths) {
    if (!m.eggs) continue
    for (let i = 0; i < 5; i++) {
      offset += fed * m.traits[i]
      m.traits[i] = Math.floor(offset / viable)
      m.fed += m.traits[i]
      offset %= viable
    }
    m.died += m.eggs - m.fed
  }
}
function disperse(d: Wild, random: () => number) {
  const { patches: ps, order } = d
  const shipments: { to: Patch; species: number; traits: number[] }[] = []
  d.moves = []
  for (const id of order) {
    const p = ps[id]
    p.still++
    if (p.isolated || !p.links.length) continue
    const available = p.links.filter((i) => !ps[i].isolated)
    if (!available.length) continue
    const to = ps[available[(d.generation + id) % available.length]]
    for (const m of p.moths) {
      const traits = m.traits.map((a) => Math.floor(a / 8 + random()))
      const n = total(traits)
      if (!n) continue
      m.out += n
      for (let i = 0; i < 5; i++) m.traits[i] -= traits[i]
      shipments.push({ to, species: m.species, traits })
      d.moves.push({ from: id, to: to.id, species: m.species, n })
      p.still = 0
    }
  }
  for (const { to, species, traits } of shipments) {
    const m = cohort(to, species)
    for (let i = 0; i < 5; i++) m.traits[i] += traits[i]
    m.in += total(traits)
    to.still = 0
  }
}

function divergence(w: World, p: Patch, emit: Emit) {
  if (p.still < 12 || p.splitAt >= 0) return
  const m = p.moths.find((m) => m.species === 0)
  if (!m) return
  const traits = m.traits,
    n = total(traits),
    dry = p.water <= 28
  if (n < 20 || (!dry && p.water < 72)) return
  if ((dry ? traits[0] + traits[1] : traits[3] + traits[4]) < n * 0.75) return
  const id = w.wild.species.length
  const name = (dry ? '旱原' : '泽地') + '草蛾 ' + id
  const distance = (t: Town) =>
    Math.abs(t.x - size * ((p.id % w.wild.cols) + 0.5)) +
    Math.abs(t.y - size * (Math.floor(p.id / w.wild.cols) + 0.5))
  const near = w.towns.reduce((a, b) => (distance(a) <= distance(b) ? a : b))
  const event = emit(
    near,
    '分化',
    '生境 ' + p.id + ' 出现' + name,
    '原野草蛾连续 ' +
      p.still +
      ' 代无迁入迁出，水分 ' +
      p.water +
      '，按偏好从旱到湿分别为 ' +
      traits.join('、') +
      ' 只。',
    true,
    [p.last],
  )
  w.wild.species.push({
    id,
    name,
    parent: 0,
    region: p.id,
    tick: w.tick,
    traits: traits.slice(),
    dry,
    water: p.water,
    alone: p.still,
    event,
  })
  p.splitAt = w.tick
  const child = cohort(p, id)
  child.split = n
  child.traits = traits
  m.traits = [0, 0, 0, 0, 0]
  m.split -= n
}

export function wild(w: World, emit: Emit, reference = false) {
  if (!w.wild) w.wild = initWild(w)
  const d = w.wild
  schedule(w, reference)
  if (w.tick % 4 !== 0 || w.tick === d.start) return
  d.generation++
  waterYear(w)
  const random = () => {
    d.seed = (Math.imul(1664525, d.seed) + 1013904223) >>> 0
    return d.seed / 4294967296
  }
  for (const i of d.order) breed(d, d.patches[i], random)
  disperse(d, random)
  for (const i of d.order) divergence(w, d.patches[i], emit)
}

export function trialRegion(w: World) {
  const d = w.wild
  const score = (j: number) => {
    const p = d.patches[j]
    const alone = w.towns.some((t) => t.pop && regionOf(w, t.x, t.y) === j)
    return p.land + (p.down >= 0 ? 1000 : 0) + (!p.up.length ? 800 : 0) + (alone ? 0 : 300)
  }
  return d.order.reduce((a, b) => (score(a) >= score(b) ? a : b), d.order[0] ?? 0)
}
export function wildPower(w: World, _t: Town, a: Action) {
  const p = w.wild.patches[a.target ?? -1]
  if (!p?.land) throw Error('请选择有陆地的生境')
  flush(p, w.tick)
  p.last = w.nextId
  switch (a.power) {
    case '断源':
      p.source = -1
      p.pond = 0
      break
    case '复育':
      p.source = 1
      break
    case '隔离':
      p.isolated = true
      break
    case '连通':
      p.isolated = false
      break
    default:
      throw Error('未知原野干预')
  }
  return (
    '生境 #' +
    p.id +
    ' · ' +
    {
      断源: '本地基础水分降至 11。春季更新上下游。',
      复育: '恢复本地水源，建蓄水池，逐季蓄水，春季净化土壤并补水。',
      隔离: '封闭草蛾迁移通道，河水仍可通过。',
      连通: '解除本区封闭。相邻区也开放时草蛾可迁移。',
    }[a.power]
  )
}

export function experiment(w: World, j: number) {
  return ['维持现状', '断源 + 开放', '断源 + 隔离', '先断源再复育'].map((name, k) => {
    const fork = { ...w, wild: structuredClone(w.wild) }
    const p = fork.wild.patches[j]
    const act = (power: Action['power']) => wildPower(fork, w.towns[0], { power, target: j, town: 0 })
    if (k) {
      act('断源')
      act(k === 2 ? '隔离' : '连通')
    }
    const baseline = p.moths.reduce((n, m) => n + m.in + m.out, 0)
    for (let i = 0; i < 96; i++) {
      if (k === 3 && i === 48) act('复育')
      fork.tick++
      wild(fork, () => fork.nextId++)
    }
    const members = p.moths.filter((m) => total(m.traits))
    return {
      name,
      water: p.water,
      down: fork.wild.patches[p.down]?.water ?? null,
      soil: p.soil,
      flows: p.moths.reduce((n, m) => n + m.in + m.out, 0) - baseline,
      dry: members.reduce((n, m) => n + m.traits[0] + m.traits[1], 0),
      n: members.reduce((n, m) => n + total(m.traits), 0),
      species: members.map((m) => fork.wild.species[m.species].name).join('、') || '无',
    }
  })
}
