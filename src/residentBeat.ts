import { stride, type World, type Town } from './core/types'
import type { Person } from './core/people'
import { residentNumbers } from './delta'

type Roster = Town['people']
type WireTown = Omit<Town, 'people'> & {
  people: (Omit<Roster, 'alive'> & { alive: Roster['alive'] | null }) | null
}
export type ResidentBeat = Omit<World, 'map' | 'towns'> & { towns: WireTown[] }

// Cargo doesn't change households. During staggered settlement, only the
// town settling now changes its living roster. Lineage records may live in
// another town, so every town still sends its non-roster household records.
export function packResidentBeat(w: World, settles?: (t: Town) => boolean, touched?: Set<number>): ResidentBeat {
  const { map, towns, ...state } = w
  const changes: Roster['clans'][] | undefined = touched && towns.map(() => ({}))
  if (changes && touched) for (const id of touched) {
    const i = id % stride
    changes[i][id] = towns[i].people.clans[id]
  }
  return {
    ...state,
    towns: towns.map((t) => ({
      ...t,
      people: !settles ? null : { ...t.people, alive: settles(t) ? t.people.alive : null, clans: changes?.[t.id] ?? t.people.clans },
    })),
  }
}
export type RosterEdit = [index: number, person: Person]
type RosterBefore = ReturnType<typeof beforeRosterBeat>
const attributes = ['id','name','sex','species','mother','father','generation','clan','job','life','tolerance',...residentNumbers] as const

// Institutions may move or alter any resident. Capture the data, then compare
// actual changes. A clean roster at a season boundary costs no IPC or UI clone.
export function beforeRosterBeat(w: World) {
  return w.towns.map(t => t.people.alive.map(p => ({
    ...p,
    journal: p.journal.slice(),
    traits: p.traits.slice(),
    memories: p.memories.slice(), // memory tuples are immutable log entries
  })))
}
function sameList<T>(a: T[], b: T[]) {
  return a.length === b.length && a.every((value, i) => value === b[i])
}
function unchanged(a: Person, b: Person) {
  for (const key of attributes) if (a[key] !== b[key]) return false
  return sameList(a.traits, b.traits) && sameList(a.journal, b.journal) && sameList(a.memories, b.memories)
}
export function comparedRosterBeat(w: World, before: RosterBefore, touched?: Set<number>) {
  const state = packResidentBeat(w, () => false,touched)
  const edits: RosterEdit[][] = []
  for (const t of w.towns) {
    const old = before[t.id], alive = t.people.alive
    if (!old || old.length !== alive.length || alive.some((p, i) => p.id !== old[i].id)) {
      state.towns[t.id].people!.alive = alive
      continue
    }
    for (let i = 0; i < alive.length; i++)
      if (!unchanged(old[i], alive[i])) (edits[t.id] ??= []).push([i, alive[i]])
  }
  return { state, edits }
}
export function unpackResidentBeat(w: World, state: ResidentBeat, edits?: RosterEdit[][], incrementalClans = false): World {
  return {
    ...w,
    ...state,
    towns: state.towns.map((t) => {
      const prior = w.towns[t.id]?.people
      if (!t.people) return { ...t, people: prior }
      let alive = t.people.alive ?? prior.alive
      if (edits?.[t.id]?.length) {
        alive = alive.slice()
        for (const [i,p] of edits[t.id]) alive[i] = p
      }
      const incoming = t.people.clans
      const clans = incrementalClans && prior
        ? Object.keys(incoming).length ? { ...prior.clans, ...incoming } : prior.clans
        : incoming
      return { ...t, people: { ...t.people, alive, clans } }
    }),
  }
}
