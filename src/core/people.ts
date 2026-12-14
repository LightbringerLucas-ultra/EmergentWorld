import { newborn, deceased } from './lifeEvents'
import { starvation } from './provision'
import { observeMeal } from './civic'
import type { Trip } from './migration'
import { offworld } from './orbit'
import { assignedResidents } from './assignments'
import { conclude, ongoing } from './plans'
import { vows, intention, fulfill, blankVow, type PromiseFields } from './social'
import { draw } from './random'
import { annualBudget, bequest, blankBudget, issuance, pay, transfer, upgradeAccounts } from './household'
export { sumMoney, issuance } from './household'
import { stride } from './types'
import type { Action, Emit, Job, Labor, Town, World } from './types'

export const jobs: Job[] = ['采集', '生产', '研究', '贸易', '守护']
export const temperament = ['勤劳', '创造', '好奇', '合群', '勇敢']
export const steps: Record<Job, string[]> = {
  采集: ['寻找食源', '采收食物', '送回粮仓'],
  生产: ['备料', '加工物资', '供应聚落'],
  研究: ['观察', '试验', '整理发现'],
  贸易: ['搜集行情', '联络买家', '交接货物'],
  守护: ['排查隐患', '巡守边界', '汇报情报'],
}
export const goals = ['储备口粮', '改善居所', '探索知识', '积累物资', '保卫家园']
type Species = '人类' | '森灵'
export type Kin = {
  id: number
  name: string
  age: number
  sex: '男' | '女'
  species: Species
  mother: number
  father: number
  generation: number
  clan: number
}
export type Ancestor = Kin & { tick: number; cause: string }
export type Person = Kin &
  PromiseFields & {
    job: Job
    phase: number
    traits: number[]
    life: number
    wealth: number
    claim: number
    earned: number
    spent: number
    journal: number[]
    hunger: number
    health: number
    skill: number
    order: number
    birthAfter: number
    fearsUntil: number
    focus: number
    plan: number
    helper: number
    coParent: number
    grownChild: number
    completed: number
    friend: number
    tolerance: number
    memories: [number, string][]
  }
export type People = {
  alive: Person[]
  dead: Ancestor[]
  next: number
  credit: number
  births: number
  losses: number
  clans: Record<number, Clan>
  bank: number
  budget: ReturnType<typeof blankBudget>
}
type Clan = {
  founder: string
  founded: number
  total: number
  generation: number
  firstMaster: string
  record: string
  best: number
}
// A worker may observe one transition to send the changed founding-family
// records, including families of residents living in other settlements.
const observedLineages = new WeakMap<World, Set<number>>()
export function observeLineages(w: World, touched?: Set<number>) {
  if (touched) observedLineages.set(w,touched)
  else observedLineages.delete(w)
}
export function lineage(w: World, t: Town, k: Kin) {
  observedLineages.get(w)?.add(k.clan)
  return (k.clan % stride === t.id ? t : w.towns[k.clan % stride]).people.clans[k.clan]
}
const basalLife = (k: Species) => (k === '森灵' ? 300 : 260)
const names = '清知雨青舟予庭云玉星文清言禾书棠竹冬晚枝晓望沐松明彦笙泽文南亦元'
const surnames = '沈谢顾温李任林赵江贺许常陆祝姚石程苏梁秦徐方颜白莫时叶尹杨罗唐余'
const clamp = (n: number, hi = 100) => Math.min(hi, Math.max(0, n))
const adult = 64
export function remember(w: World, p: Person, text: string) {
  if (p.memories.length >= 5) p.memories.shift()
  p.memories.push([w.tick, text])
}
function create(
  w: World,
  t: Town,
  pool: People,
  age: number,
  origin: string,
  species?: Species,
  m?: Person,
  f?: Person,
) {
  const n = pool.next++
  const id = n * stride + t.id
  const line = m && f ? (draw(w, 2) ? m : f) : undefined
  const kind = species ?? line?.species ?? (draw(w, 2) ? '人类' : '森灵')
  const traits = jobs.map((_, i) =>
    m && f ? clamp((draw(w, 2) ? m : f).traits[i] + draw(w, 31) - 15, 99) : draw(w, 100),
  )
  const name =
    (line?.name[0] ?? surnames[draw(w, surnames.length)]) +
    names[draw(w, names.length)] +
    names[draw(w, names.length)]
  const bonus =
    m && f
      ? clamp(
          Math.floor((m.life - basalLife(m.species) + f.life - basalLife(f.species)) / 2) + draw(w, 67) - 33,
          99,
        )
      : draw(w, 100)
  const tolerance = m && f ? clamp((draw(w, 2) ? m : f).tolerance + draw(w, 31) - 15, 99) : draw(w, 100)
  const p: Person = {
    ...blankVow(),
    creed: line?.creed ?? -1,
    id,
    name,
    age,
    species: kind,
    sex: n % 2 ? '女' : '男',
    mother: m?.id ?? 0,
    father: f?.id ?? 0,
    generation: line ? line.generation + 1 : 1,
    clan: line?.clan ?? id,
    job: '采集',
    phase: n % 3,
    traits,
    life: basalLife(kind) + bonus,
    friend: 0,
    tolerance,
    wealth: 0,
    earned: 0,
    spent: 0,
    claim: 0,
    journal: [],
    hunger: 0,
    health: 100,
    skill: 0,
    focus: 70 + (n % 31),
    plan: 0,
    helper: 0,
    coParent: 0,
    grownChild: 0,
    completed: 0,
    order: 0,
    birthAfter: 0,
    fearsUntil: 0,
    memories: [[w.tick, origin]],
  }
  if (m && f) {
    const clan = lineage(w, t, p)
    if (w.living) newborn(w, t, p, m, f)
    clan.total++
    clan.generation = Math.max(clan.generation, p.generation)
    m.coParent = f.id
    f.coParent = m.id
    for (const parent of [m, f]) {
      const gift = Math.floor(parent.wealth / 6)
      transfer(w, t, parent, p, gift, 2, pool)
      remember(w, parent, '孩子 ' + name + ' 出生')
    }
  } else {
    const offer = draw(w, 24)
    transfer(w, t, null, p, Math.min(offer, pool.bank), origin.startsWith('迁入') ? 1 : 0, pool)
    observedLineages.get(w)?.add(id)
    pool.clans[id] = {
      founder: p.name,
      founded: w.tick,
      total: 1,
      generation: 1,
      firstMaster: '',
      record: '',
      best: 0,
    }
  }
  pool.alive.push(p)
  indexes.get(pool)?.set(id, p)
  return p
}

type Staffing = { count: number[]; target: number[]; scale: number; city: number }
function staffing(t: Town, pool: People): Staffing {
  const count = [0, 0, 0, 0, 0]
  let total = 0
  for (const p of pool.alive) {
    if (p.age < adult) continue
    count[jobs.indexOf(p.job)]++
    total++
  }
  const weights =
    t.food < pool.alive.length ? [63, 16, 9, 6, 6] : t.era === 0 ? [53, 19, 12, 9, 7] : [46, 21, 14, 10, 9]
  return {
    city: t.id,
    count,
    target: weights.map((x) => (x * total) / 100),
    scale: 600 / Math.max(total, 12),
  }
}
function need(w: World, p: Person, j: number) {
  if (j === 0) return Math.floor(p.hunger / 4) + (w.tick < p.fearsUntil ? 9 : 0)
  if (j === 3 && p.wealth < 18) return 8
  return 0
}
function affinity(p: Person, j: number) {
  return (p.species === '森灵' ? j === 0 || j === 2 : j === 1 || j === 3) ? 5 : 0
}
function utility(w: World, p: Person, j: number, s: Staffing) {
  const same = p.job === jobs[j]
  const gap = s.target[j] - s.count[j] + (same ? 1 : 0)
  return (
    Math.round(gap * s.scale) +
    Math.floor(p.traits[j] / 3) +
    affinity(p, j) +
    need(w, p, j) +
    intention(w, p, j, s.city) +
    (same ? Math.floor(p.skill / 4) : 0)
  )
}
export function choices(w: World, t: Town, p: Person) {
  return rates(w, p, staffing(t, t.people))
}
function rates(w: World, p: Person, s: Staffing) {
  return jobs.map((job, j) => {
    const score = utility(w, p, j, s)
    const trait = Math.floor(p.traits[j] / 3),
      species = affinity(p, j)
    const desire = need(w, p, j) + intention(w, p, j, s.city),
      skill = p.job === job ? Math.floor(p.skill / 4) : 0
    return { job, score, trait, species, desire, skill, gap: score - trait - species - desire - skill }
  })
}
export type CareerChoice = ReturnType<typeof rates>[number] & {
  target: number
  others: number
  need: number
  calling: number
  rite: number
  trauma: number
  hiring: number
}
export type CareerChange = {
  tick: number
  town: number
  age: number
  from: Job
  to: Job
  runner: Job
  rows: CareerChoice[]
}
export type Career = { person: number; since: number; inherited: boolean; last: CareerChange | null }
let watching: Career | undefined
// Synchronous and scoped to a disposable replay worker. Only actual job
// changes by the selected person allocate an explanation. No world writes.
export function captureCareer(person: number, run: (c: Career) => void): Career {
  const c: Career = { person, since: 0, inherited: false, last: null }
  const previous = watching
  watching = c
  try {
    run(c)
    return c
  } finally {
    watching = previous
  }
}
function explain(w: World, p: Person, s: Staffing, best: number): CareerChange {
  // Use the evolving count in the real loop, including prior choices in this
  // same season, before the resident's skill and previous job are reset.
  const rows = rates(w, p, s).map((r, j) => {
    const row = {
      ...r,
      need: need(w, p, j),
      calling: 0,
      rite: 0,
      trauma: 0,
      hiring: 0,
      target: s.target[j],
      others: s.count[j] - Number(p.job === r.job),
    }
    intention(w, p, j, s.city, row)
    return row
  })
  // choose() starts with the current job, then visits jobs in list order,
  // replacing the current best only for a strictly higher score.
  rows.sort((a, b) => b.score - a.score || Number(p.job === b.job) - Number(p.job === a.job))
  return { tick: w.tick, town: s.city, age: p.age, from: p.job, to: jobs[best], runner: rows[1].job, rows }
}
function choose(w: World, p: Person, s: Staffing) {
  const old = jobs.indexOf(p.job)
  let best = old,
    score = utility(w, p, old, s)
  for (let j = 0; j < 5; j++) {
    if (j === old) continue
    const u = utility(w, p, j, s)
    if (u > score) {
      score = u
      best = j
    }
  }
  if (best === old) return
  if (watching && watching.person === p.id) watching.last = explain(w, p, s, best)
  s.count[old]--
  s.count[best]++
  p.job = jobs[best]
  p.skill = 0
  remember(w, p, '选择' + p.job + '，当时评分 ' + score)
}

export function initPeople(w: World, t: Town): People {
  const pool: People = {
    alive: [],
    dead: [],
    next: 1,
    credit: 0,
    births: 0,
    losses: 0,
    clans: {},
    bank: w.tick === 0 && t.id < 4 ? t.pop * issuance : 0,
    budget: blankBudget(),
  }
  for (let i = 0; i < t.pop; i++) {
    // Initial pairs span several age bands. Parentage before settlement is unknown.
    const band = [20, 29, 10, 41, 52][Math.floor(i / 2) % 5]
    const initial = w.setup.species
    const species =
      initial === '分居' ? (t.id % 2 ? '森灵' : '人类') : initial === '混居' ? undefined : initial
    create(w, t, pool, 4 * band + draw(w, 20), '在' + t.name + '定居', species)
  }
  const s = staffing(t, pool)
  for (const p of pool.alive) if (p.age >= adult) choose(w, p, s)
  refresh(pool)
  return pool
}

// Acyclic finite GOAP search. Each action adds a fact; delivery is terminal.
// F, S, H, M, A describe available resources. P and W record work in progress.
const F = 1,
  S = 2,
  H = 4,
  M = 8,
  A = 16,
  P = 32,
  W = 64,
  D = 128
const moves = [
  // [requires, forbids, adds, effort cost, base labour in hundredths]
  [0, W, F, 4, 38], // rest
  [A, W, F, 3, 61], // spend savings to take a shorter break
  [H, W, F, 2, 72], // receive care at home
  [F, W, P, 3, 81], // prepare equipment
  [F | M, W, P, 1, 94], // receive instruction
  [P | F, 0, W, 3, 106], // work
  [S | F, P, W, 4, 120], // skip preparation when experienced
  [W, 0, D, 1, 110], // deliver
]
type Route = { cost: number; path: number[] }
const routes: Route[] = []
function search(state: number): Route {
  if (routes[state]) return routes[state]
  if (state & D) return (routes[state] = { cost: 0, path: [] })
  let best: Route = { cost: Infinity, path: [] }
  for (let op = 0; op < moves.length; op++) {
    const [requires, forbids, adds, cost] = moves[op]
    if ((state & requires) !== requires || state & (forbids | adds)) continue
    const tail = search(state | adds)
    if (cost + tail.cost < best.cost) best = { cost: cost + tail.cost, path: [op, ...tail.path] }
  }
  return (routes[state] = best)
}
// This lookup table has no independent simulation state. Rebuilt after cloning.
const indexes = new WeakMap<People, Map<number, Person>>()
function census(pool: People) {
  let map = indexes.get(pool)
  if (!map) {
    map = new Map<number, Person>()
    for (const p of pool.alive) map.set(p.id, p)
    indexes.set(pool, map)
  }
  return map
}
export function resettle(t: Town) {
  indexes.delete(t.people)
  refresh(t.people)
}
export function upgradePeople(w: World, t: Town) {
  upgradeAccounts(w, t)
  resettle(t)
}
function befriend(w: World, pool: People) {
  const waiting: Partial<Record<Job, Person>> = {}
  const kin = census(pool)
  for (const p of pool.alive) {
    if (p.age < adult || p.traits[3] < 30) continue
    if (p.friend && kin.get(p.friend)?.friend === p.id) continue
    p.friend = 0
    const peer = waiting[p.job]
    if (!peer) {
      waiting[p.job] = p
      continue
    }
    if (p.clan === peer.clan && p.coParent === peer.id) continue
    p.friend = peer.id
    peer.friend = p.id
    remember(w, p, '在' + p.job + '时结识好友 ' + peer.name)
    remember(w, peer, '在' + p.job + '时结识好友 ' + p.name)
    waiting[p.job] = undefined
  }
}
function refresh(pool: People) {
  const kin = census(pool)
  for (const p of pool.alive) {
    if (p.age < adult) continue
    p.helper = 0
    let flags =
      (p.phase === 1 ? P : p.phase === 2 ? W : 0) |
      (p.skill >= 24 ? S : 0) |
      (p.focus >= 30 ? F : 0) |
      (p.wealth >= 4 ? A : 0)
    if (p.phase !== 2 && (p.focus < 30 || (!p.phase && p.skill < 24))) {
      for (let k = 0; k < 5; k++) {
        const id =
          k === 0 ? p.mother : k === 1 ? p.father : k === 2 ? p.coParent : k === 3 ? p.grownChild : p.friend
        if (!id) continue
        const rel = kin.get(id)
        if (!rel || rel.health < 60 || (k === 4 && rel.friend !== p.id)) continue
        flags |= H
        p.helper = id
        if (rel.job === p.job && rel.skill >= 12 && p.skill < 24) {
          flags |= M
          break
        }
      }
    }
    p.plan = flags
  }
}
export function route(p: Person) {
  const r = search(p.plan)
  const [prep, work, delivery] = steps[p.job]
  const who = p.friend && p.helper === p.friend ? '好友' : '亲属'
  const labels = ['休整', '有偿休整', who + '照料', prep, '向' + who + '学艺', work, '熟练' + work, delivery]
  return { cost: r.cost, path: r.path.map((op) => ({ name: labels[op], cost: moves[op][3] })) }
}
function work(w: World, t: Town, p: Person) {
  const op = search(p.plan).path[0]
  const priorSkill = p.skill
  if (op <= 2) {
    if (op === 1) transfer(w, t, p, null, 4, 4)
    if (op === 2) p.health = clamp(p.health + 8)
    p.focus = clamp(p.focus + 68)
  } else if (op <= 4) {
    p.phase = 1
    if (op === 4) {
      if (p.skill === 0) remember(w, p, '向 #' + p.helper + ' 学习' + p.job)
      p.skill = clamp(p.skill + 3, 48)
    }
  } else if (op <= 6) {
    p.focus = clamp(p.focus - (op === 6 ? 26 : 21) - Math.floor(p.hunger / 10))
    p.phase = 2
  } else {
    p.phase = 0
    p.completed++
    if (p.calling >= 0 && p.job === jobs[p.calling]) fulfill(w, p, census(t.people))
    p.skill = clamp(p.skill + 2, 48)
    p.claim += pay[p.job] + (p.skill >= 24 ? 1 : 0)
  }
  if (priorSkill < 24 && p.skill >= 24) {
    remember(w, p, '熟练掌握' + p.job)
    const clan = lineage(w, t, p)
    if (!clan.firstMaster)
      clan.firstMaster =
        '第 ' +
        (1 + Math.floor(w.tick / 4)) +
        ' 年，' +
        p.name +
        ' #' +
        p.id +
        ' 在' +
        t.name +
        '率先熟练掌握' +
        p.job +
        '。'
  }
}

/** Hundredths of an effective worker for the current stage. */
export function effort(p: Person): number {
  if (p.age < adult) return 0
  const j = jobs.indexOf(p.job)
  const op = search(p.plan).path[0]
  const base = moves[op][4] + Math.floor(p.traits[j] / 10) + affinity(p, j) + Math.floor(p.skill / 5)
  return Math.floor((base * (100 + p.health) * (p.age + 48 >= p.life ? 75 : 100)) / 20000)
}
export function labor(w: World, t: Town): Labor {
  const result: Labor = { 采集: 0, 生产: 0, 研究: 0, 贸易: 0, 守护: 0 }
  const absent = w.progressive ? assignedResidents(w, t.id) : undefined
  for (const p of t.people.alive) if (!absent?.has(p.id)) result[p.job] += effort(p)
  for (const j of jobs) result[j] /= 100
  return result
}

function bury(w: World, t: Town, p: Person, cause: string, trip?: Trip) {
  const { id, name, age, sex, species, mother, father, generation, clan } = p
  const pool = t.people
  const local = census(pool)
  local.delete(id)
  if (w.living) deceased(w, t, p, cause, local, trip)
  bequest(w, t, p, local)
  const family = lineage(w, t, p)
  if (p.completed > family.best) {
    family.best = p.completed
    family.record =
      '第 ' +
      generation +
      ' 代 ' +
      p.name +
      ' #' +
      id +
      ' 生前交付 ' +
      p.completed +
      ' 次，居家族故人之首。第 ' +
      (1 + Math.floor(w.tick / 4)) +
      ' 年因' +
      cause +
      '离世，享年 ' +
      Math.floor(age / 4) +
      ' 岁。'
  }
  pool.dead.push({ id, name, age, sex, species, mother, father, generation, clan, tick: w.tick, cause })
  pool.losses++
  // Amortized removal. IDs and clan numbers survive even after old names expire.
  if (pool.dead.length > w.setup.limit / 2) pool.dead.splice(0, w.setup.limit / 8)
}
export function civilLoss(w: World, t: Town, p: Person, cause: string) {
  bury(w, t, p, cause)
  t.people.alive.splice(t.people.alive.indexOf(p), 1)
  t.pop--
  t.delta--
  resettle(t)
}
export function buryTraveler(w: World, t: Town, p: Person, cause: string, trip?: Trip) {
  bury(w, t, p, cause, trip)
  t.roadDeaths++
}
export function compatible(a: Person, b: Person) {
  return (
    a.sex !== b.sex &&
    a.id !== b.mother &&
    a.id !== b.father &&
    b.id !== a.mother &&
    b.id !== a.father &&
    (!a.mother || a.mother !== b.mother) &&
    (!a.father || a.father !== b.father)
  )
}
function eligible(w: World, p: Person) {
  return (
    p.age >= 72 &&
    p.age < (p.species === '森灵' ? 208 : 172) &&
    p.health >= 60 &&
    p.hunger < 50 &&
    p.birthAfter <= w.tick
  )
}
// The current village may have lost residents this season before its pop is
// refreshed. Use the living roster here, and the committed counts elsewhere.
export function localSpace(w: World, t: Town) {
  const reserved = w.trips.reduce((n, r) => n + (r.to === t.id || r.from === t.id ? r.people.length : 0), 0)
  const room =
    t.id === 16
      ? Math.min(
          w.setup.limit / 4,
          t.capacity - (w.orbit?.flights.reduce((n, r) => n + r.people.length, 0) ?? 0),
        )
      : w.setup.limit / 4
  return Math.max(0, room - t.people.alive.length - reserved)
}
export function space(w: World, t: Town) {
  let available = w.setup.limit - offworld(w, t) - w.trips.reduce((n, r) => n + r.people.length, 0)
  for (const v of w.towns) if (v.id !== t.id) available -= v.pop
  return Math.max(0, Math.min(localSpace(w, t), available - t.people.alive.length))
}
function breed(w: World, t: Town, shortage: number, humans: number, absent?: Set<number>) {
  const a = t.people.alive,
    pool = t.people,
    n = a.length,
    cap = w.setup.limit / 4
  if (!n || n >= cap || shortage > 0) return
  // Fractional seasonal growth budget in thousandths. Population near capacity
  // keeps replacing losses without suddenly creating a whole new cohort.
  // With colonies, older towns could otherwise replace every loss locally
  // and monopolise the world's remaining places. At 96% of the world limit
  // slow birth accumulation in towns above 1.4 times an equal living share.
  let occupied = n + offworld(w, t) + w.trips.reduce((s, r) => s + r.people.length, 0),
    towns = 1
  for (const v of w.towns)
    if (v.id !== t.id && v.pop) {
      towns++
      occupied += v.pop
    }
  const crowded = towns > 4 && occupied >= w.setup.limit * 0.96 && n * towns > w.setup.limit * 1.4
  pool.credit += crowded ? n * 2 : n * (n < cap * 0.9 ? 8 : 5) + 100
  let slots = Math.min(localSpace(w, t), w.setup.limit - occupied, Math.floor(pool.credit / 1000))
  pool.credit %= 1000
  if (slots <= 0) return
  const women: Person[] = [],
    men: Person[] = []
  for (const p of a) if (eligible(w, p) && !absent?.has(p.id)) (p.sex === '女' ? women : men).push(p)
  while (slots && women.length && men.length) {
    const i = draw(w, women.length)
    const m = women[i]
    women[i] = women[women.length - 1]
    women.pop()
    const offset = draw(w, men.length)
    for (let j = 0; j < Math.min(16, men.length); j++) {
      const k = (offset + j) % men.length
      const f = men[k]
      if (!compatible(m, f)) continue
      men[k] = men[men.length - 1]
      men.pop()
      const kind = m.species === f.species ? m.species : draw(w, n) < humans ? '森灵' : '人类'
      create(w, t, pool, 0, '出生于' + t.name, kind, m, f)
      pool.births++
      m.birthAfter = f.birthAfter = w.tick + 8
      slots--
      break
    }
  }
}

export function live(w: World, t: Town, shortage: number, emit: Emit): void {
  const absent = w.progressive ? assignedResidents(w, t.id) : undefined
  const pool = t.people,
    a = pool.alive,
    n = a.length
  const kin = census(pool)
  const missed = Math.min(n, Math.ceil(shortage))
  if (w.tick % 4 === 1) for (const p of a) p.earned = p.spent = 0
  const offset = missed ? draw(w, Math.max(1, n)) : 0
  if (n) observeMeal(w,t,missed,offset)
  let keep = 0,
    starved = 0,
    humans = 0
  for (let i = 0; i < n; i++) {
    const p = a[i]
    if (p.age >= adult && !absent?.has(p.id)) work(w, t, p)
    if (missed && (i - offset + n) % n < missed) {
      if (p.fearsUntil <= w.tick) remember(w, p, '本季没领到口粮')
      p.fearsUntil = w.tick + 16
      p.hunger = clamp(p.hunger + 42)
      p.health -= (p.hunger >= 80 ? 27 : 9) - Math.floor(p.tolerance / 20)
    } else {
      p.hunger = clamp(p.hunger - 26)
      p.health = clamp(p.health + 6)
    }
    if (p.health > 0 && p.health <= 55 && t.eco.stock.草药 >= 1) {
      t.eco.stock.草药--
      p.health += 12
    }
    p.age++
    if (p.age >= p.life || p.health <= 0) {
      const hungry = p.health <= 0
      if (hungry) starved++
      bury(w, t, p, hungry ? '饥饿' : '年老')
      continue
    }
    if (p.age === adult) {
      p.phase = 0
      remember(w, p, '成年，开始工作')
      for (const id of [p.mother, p.father]) {
        const par = kin.get(id)
        if (par) par.grownChild = p.id
      }
    }
    if (p.species === '人类') humans++
    a[keep++] = p
  }
  a.length = keep
  if (w.tick % 4 === 0) {
    annualBudget(w, t, kin, emit)
    vows(w, t, kin)
  }
  const s = staffing(t, pool)
  const firstShifts = new Set<number>()
  if (w.flow?.community)
    for (const line of t.eco.lines ?? []) {
      const school = line.school
      if (school?.graduate !== undefined && school.qualified !== undefined && !school.firstReceipt &&
          (w.tick-1)*24 - school.qualified < 96) firstShifts.add(school.graduate)
    }
  for (const p of a) {
    if (p.age < adult || p.order > w.tick) continue
    if (p.order) {
      p.order = 0
      remember(w, p, '指派结束，恢复自主选择')
    }
    if (p.phase || absent?.has(p.id) || firstShifts.has(p.id)) continue
    choose(w, p, s)
  }
  breed(w, t, shortage, humans, absent)
  if (w.tick % 16 === 0) befriend(w, pool)
  refresh(pool)
  t.pop = a.length
  if (starved) {
    const id = emit(t, 'loss', starved + '人死于饥饿', '本季短缺 ' + shortage + ' 份口粮，连续或反复挨饿使健康降至零。')
    if (w.macro?.provision) starvation(w,t,id,starved)
  }
}

// The following intervention or disaster log owns the ID. The starting
// population sets the ceiling; residents are selected at each season's end.
function beginBatch(w: World, t: Town, kind: '迁入' | '疫病', species: Action['species']) {
  if (ongoing(w, t.id, kind)) throw Error('本城的' + kind + '进程尚未结束')
  const count = kind === '迁入' ? Math.min(10, space(w, t)) : Math.ceil(t.pop / 4)
  if (!count) throw Error(kind === '迁入' ? '聚落或世界人口已达上限' : '此地没有居民')
  const reason =
    kind === '迁入'
      ? '登记 ' + count + ' 名' + (species ?? '居民') + '，从下季起分四季落户，每季复核空位。'
      : '疫病初发，从下季起分四季结算，预计最多 ' + count + ' 人离世。'
  ;(w.plans ??= []).push({
    id: w.nextId,
    kind,
    town: t.id,
    subject: kind === '迁入' ? '分批落户' : '疫病流行',
    reason,
    start: w.tick,
    due: w.tick + 4,
    batch: { count, done: 0, ...(species ? { species } : {}) },
    notes: [{ tick: w.tick, text: reason }],
  })
  return reason
}

export function processBatches(w: World, emit: Emit) {
  let changed = false
  for (const p of w.plans ?? []) {
    const b = p.batch
    if (!b || p.end !== undefined || w.tick <= p.start || (p.kind !== '疫病' && p.kind !== '迁入')) continue
    const t = w.towns[p.town],
      enter = p.kind === '迁入',
      before = t.pop
    const requested = Math.floor((b.count * (w.tick - p.start)) / 4) - b.done
    const n = Math.min(requested, enter ? space(w, t) : before, b.count - b.done)
    if (n > 0) {
      influence(w, t, { town: t.id, power: p.kind, species: b.species }, n)
      t.delta += t.pop - before
      b.done += Math.abs(t.pop - before)
      changed = true
    }
    const result = '累计' + (enter ? '落户' : '离世') + ' ' + b.done + ' 人'
    const text =
      '本季' +
      (enter ? '落户' : '离世') +
      ' ' +
      n +
      ' 人，' +
      result +
      '。' +
      (enter && n < requested ? '落户空位不足。' : '')
    p.notes!.push({ tick: w.tick, text })
    const finished = w.tick >= p.due || (!enter && !t.pop)
    if (finished)
      conclude(
        w,
        p,
        (enter ? '落户' : '疫病') +
          '结束，' +
          result +
          (enter && b.done < b.count ? '，未落户 ' + (b.count - b.done) + ' 人' : ''),
      )
    emit(t, p.kind, t.name + ' · ' + (p.result ?? result), text, finished, [p.id])
  }
  return changed
}

export function influence(w: World, t: Town, action: Action, batch?: number): string {
  if (t.id !== action.town) throw Error('聚落不匹配')
  if (w.progressive && batch === undefined && (action.power === '迁入' || action.power === '疫病'))
    return beginBatch(w, t, action.power, action.species)
  const pool = t.people,
    a = pool.alive
  if (action.power === '指派') {
    const p = a.find((x) => x.id === action.person),
      job = action.job
    if (!p || p.age < adult || !job || !jobs.includes(job)) throw Error('请选择在世的成年居民和有效职业')
    if (p.job !== job) p.skill = 0
    p.job = job
    p.phase = 0
    p.order = w.tick + 24
    remember(w, p, '受指派从事' + job + '六年')
    refresh(pool)
    return p.name + '（#' + p.id + '）将从事' + job + ' 24 季'
  }
  if (action.power === '迁入') {
    const k = Math.min(batch ?? 10, space(w, t))
    const kind = action.species
    if (kind !== undefined && kind !== '人类' && kind !== '森灵') throw Error('未知物种')
    if (k <= 0) throw Error('聚落或世界人口已达上限')
    const first = a.length
    for (let i = 0; i < k; i++) create(w, t, pool, 72 + draw(w, 64), '迁入' + t.name, kind)
    const s = staffing(t, pool)
    for (let i = first; i < a.length; i++) choose(w, a[i], s)
    refresh(pool)
    t.pop = a.length
    return k + '名' + (kind ?? '居民') + '迁入' + t.name
  }
  if (action.power === '疫病') {
    const n = a.length,
      k = batch ?? Math.ceil(n / 4)
    if (!n) throw Error('此地没有居民')
    let remain = k,
      keep = 0
    // Stable-order sample without replacement.
    for (let i = 0; i < n; i++) {
      const p = a[i]
      if (remain && draw(w, n - i) < remain) {
        bury(w, t, p, '疫病')
        remain--
      } else {
        remember(w, p, '经历疫病')
        a[keep++] = p
      }
    }
    a.length = keep
    t.pop = keep
    refresh(pool)
    return '疫病使' + t.name + '失去 ' + k + ' 名居民'
  }
  throw Error('未知人口干预')
}
