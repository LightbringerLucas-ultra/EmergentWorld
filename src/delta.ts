import { stride as idStride } from './core/types'
import type { World, Town } from './core/types'
import type { Person, People } from './core/people'

// A one-season wire format. No packed arrays are stored in the world or save file.
// IDs (< 4*10^8), tick counters and bounded attributes all fit signed 32 bits.
const jobs: Person['job'][] = ['采集', '生产', '研究', '贸易', '守护']
const columns = [
  'age',
  'phase',
  'wealth',
  'claim',
  'earned',
  'spent',
  'hunger',
  'health',
  'skill',
  'order',
  'birthAfter',
  'fearsUntil',
  'focus',
  'plan',
  'helper',
  'coParent',
  'grownChild',
  'completed',
  'friend', 'creed','calling','vowed','sponsor','kept','progress','trauma','victimized',
] as const
export { columns as residentNumbers }
type Static =
  'name' | 'sex' | 'species' | 'mother' | 'father' | 'generation' | 'clan' | 'traits' | 'life' | 'tolerance'
// A new resident field must be explicitly classified here before shipping.
type Unclassified = Exclude<
  keyof Person,
  Static | (typeof columns)[number] | 'id' | 'job' | 'memories' | 'journal'
>
const stride: [Unclassified] extends [never] ? number : never = 3 + columns.length

export function seasonStart(w: World) {
  return {
    tick: w.tick,
    nextId: w.nextId,
    history: w.history.length,
    series: w.series.length,
    next: w.towns.map((t) => t.people.next),
  }
}

type TownDelta = {
  founded?: Town
  fields: Omit<Town, 'people'>
  stats: Omit<People, 'alive' | 'dead' | 'clans'>
  rows: Int32Array<ArrayBuffer>
  ledger: Int32Array<ArrayBuffer>
  newcomers: Person[]
  memories: Record<number, Person['memories']>
  deaths: People['dead']
  deadCount: number
}
export type SeasonDelta = {
  start: ReturnType<typeof seasonStart>
  fields: Omit<
    World,
    'map' | 'actions' | 'towns' | 'history' | 'series' | 'events' | 'sources' | 'polls' | 'source'
  >
  polls?: World['polls']
  history: World['history']
  series: World['series']
  events: World['events']
  eventCount: number
  sources?: World['sources']
  clans: People['clans'][]
  towns: TownDelta[]
}

// Clans change on birth, death and first mastery (always adds a dated memory).
// A clan remains in its founding town even if its members have moved away.
export function packSeason(w: World, start: SeasonDelta['start']): SeasonDelta {
  if (w.tick !== start.tick + 1) throw new Error('只能传送相邻季节的变化')
  const { map, actions, towns, history, series, events, sources, source, polls, ...fields } = w
  const clans: People['clans'][] = towns.map(() => ({}))
  const touch = (key: number) => {
    const i = key % idStride
    clans[i][key] = towns[i].people.clans[key]
  }
  // Departure can coincide with a birth or mastery. Include clans that
  // changed even though their owners aren't in a town's roster this season.
  for (const r of [...w.trips,...w.orbit.flights]) for (const p of r.people) touch(p.clan)
  const off = w.orbit.colony?.people
  if (off) {
    for (const p of off.alive) if (p.clan % idStride < towns.length && (p.age===0 || p.memories.at(-1)?.[0]===w.tick)) touch(p.clan)
    for (let i=off.dead.length-1;i>=0 && off.dead[i].tick===w.tick;i--) {
      const clan=off.dead[i].clan
      if (clan%idStride<towns.length) touch(clan)
    }
  }
  const updates = towns.map((t): TownDelta => {
    const { people, ...fields } = t
    const { alive, dead, clans: _, ...stats } = people
    // Two views of a single transferred buffer avoid cloning thousands of
    // small journal arrays on annual settlement. An unchanged book costs no
    // payload. The final column stores a one-based offset into the ledger.
    let entries = 0
    for (const p of alive) if (p.journal[p.journal.length - 4] === w.tick) entries += 1 + p.journal.length
    const data = new Int32Array(alive.length * stride + entries)
    const rows = data.subarray(0, alive.length * stride)
    const ledger = data.subarray(alive.length * stride)
    let cursor = 0
    const newcomers: Person[] = []
    const memories: TownDelta['memories'] = {}
    let offset = 0
    for (const p of alive) {
      rows[offset] = p.id
      if (Math.floor(p.id / idStride) >= start.next[p.id % idStride]) {
        newcomers.push(p)
        touch(p.clan)
      } else {
        rows[offset + 1] = jobs.indexOf(p.job)
        for (let i = 0; i < columns.length; i++) rows[offset + 2 + i] = p[columns[i]]
        if (p.journal[p.journal.length - 4] === w.tick) {
          rows[offset + stride - 1] = cursor + 1
          ledger[cursor++] = p.journal.length
          ledger.set(p.journal, cursor)
          cursor += p.journal.length
        }
        if (p.memories.at(-1)?.[0] === w.tick) {
          memories[p.id] = p.memories
          if (towns[p.clan % idStride].people.clans[p.clan].firstMaster) touch(p.clan)
        }
      }
      offset += stride
    }
    let first = dead.length
    while (first > 0 && dead[first - 1].tick === w.tick) touch(dead[--first].clan)
    return {
      founded: t.id >= start.next.length ? t : undefined,
      fields,
      stats,
      rows,
      ledger,
      newcomers,
      memories,
      deaths: dead.slice(first),
      deadCount: dead.length,
    }
  })
  const entries = history.slice(start.history)
  return {
    start,
    fields,
    towns: updates,
    clans,
    polls: polls.at(-1)?.tick === w.tick ? polls : undefined,
    history: entries,
    series: series.slice(start.series),
    events: events.filter((e) => e.id >= start.nextId),
    eventCount: events.length,
    sources: entries.length ? sources : undefined,
  }
}

// Events and deceased records are append-only queues with oldest-first eviction.
function append<T>(old: T[], added: T[], size = old.length + added.length): T[] {
  if (!added.length && old.length === size) return old
  const trim = old.length + added.length - size
  return (trim ? old.slice(trim) : old).concat(added)
}

export function unpackSeason(prev: World, delta: SeasonDelta): World {
  if (
    !prev ||
    delta.start.tick !== prev.tick ||
    delta.start.nextId !== prev.nextId ||
    delta.fields.seed !== prev.seed
  )
    throw new Error('季节数据与当前世界不一致，请重新载入存档')
  // Fast path for unchanged array positions. Build a cross-town index lazily
  // when deaths or migration have changed the order.
  let index: Map<number, Person> | undefined
  function find(id: number) {
    if (!index) {
      index = new Map()
      for (const trip of prev.trips) for (const p of trip.people) index.set(p.id, p)
      for (const t of prev.towns) for (const p of t.people.alive) index.set(p.id, p)
    }
    return index.get(id)
  }
  const towns = delta.towns.map(
    ({ founded, fields, stats, rows, ledger, newcomers, memories, deaths, deadCount }, i) => {
      if (founded) return founded
      const old = prev.towns[i]
      const pool = old.people
      const alive: Person[] = []
      let newIndex = 0
      for (let offset = 0; offset < rows.length; offset += stride) {
        const id = rows[offset]
        const born = newcomers[newIndex]
        if (born?.id === id) {
          alive.push(born)
          newIndex++
          continue
        }
        let prior = pool.alive[alive.length]
        if (prior?.id !== id) {
          const moved = find(id)
          if (!moved) throw new Error('季节数据缺少居民记录')
          prior = moved
        }
        // Copy in original insertion order, then overwrite existing keys.
        // JSON.stringify order is part of the replay digest.
        const p = { ...prior }
        p.job = jobs[rows[offset + 1]]
        for (let j = 0; j < columns.length; j++) p[columns[j]] = rows[offset + 2 + j]
        p.memories = memories[id] ?? prior.memories
        const cursor = rows[offset + stride - 1]
        if (cursor) p.journal = Array.from(ledger.subarray(cursor, cursor + ledger[cursor - 1]))
        alive.push(p)
      }
      const changes = delta.clans[i]
      const clans = Object.keys(changes).length ? { ...pool.clans, ...changes } : pool.clans
      const people = { ...pool, ...stats, alive, dead: append(pool.dead, deaths, deadCount), clans }
      return { ...old, ...fields, people }
    },
  )
  return {
    ...prev,
    ...delta.fields,
    towns,
    polls: delta.polls ?? prev.polls,
    history: append(prev.history, delta.history),
    series: append(prev.series, delta.series),
    events: append(prev.events, delta.events, delta.eventCount),
    sources: delta.sources ?? prev.sources,
  }
}
