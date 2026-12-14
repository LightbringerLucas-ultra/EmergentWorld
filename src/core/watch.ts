import type { Ancestor, Person } from './people'
import { crossingAt } from './waterTravel'
import { aspirations } from './social'
import type { Job, World } from './types'

type Place = '城镇' | '旅队' | '航班' | '已故' | '未知'
type Kin = Readonly<{ id: number; name: string; born: number; death: number; cause: string; other: number }>
type Family = Readonly<{
  vowed: number
  calling: number
  sponsor: number
  coParent: number
  mother: number
  father: number
  children: Kin[]
  partners: Kin[]
  ties: Kin[]
}>
export type WatchState = Readonly<{
  id: number
  tick: number
  name: string
  age: number
  alive: boolean
  adult: boolean
  ordered: boolean
  job: Job | null
  kind: Place
  place: string
  cause: string
  orderEnd: number
  family?: Family
}>

// Find children by both recorded parent IDs, regardless of where the
// child now lives. Never infer kinship from a clan, surname, or co-residence.
function household(w: World, p: Person | Ancestor): Family {
  const living = 'coParent' in p ? p : undefined
  const coParent = living?.coParent ?? 0,
    sponsor = living?.sponsor ?? 0
  const parents = new Set(coParent ? [coParent] : [])
  const linked = [p.mother, p.father, sponsor, living?.friend ?? 0]
  const homes = w.orbit.colony ? [...w.towns, w.orbit.colony] : w.towns
  const lists = [
    ...homes.map((t) => t.people.alive),
    ...w.trips.map((r) => r.people),
    ...w.orbit.flights.map((f) => f.people),
    ...homes.map((t) => t.people.dead),
  ]
  const children: Kin[] = [],
    partners: Kin[] = [],
    ties: Kin[] = []
  function ref(q: Person | Ancestor, other = 0): Kin {
    const dead = 'cause' in q
    return {
      id: q.id,
      name: q.name,
      born: (dead ? q.tick : w.tick) - q.age,
      death: dead ? q.tick : -1,
      cause: dead ? q.cause : '',
      other,
    }
  }
  for (const list of lists)
    for (const q of list) {
      if (p.id !== q.father && p.id !== q.mother) continue
      const other = q.father === p.id ? q.mother : q.father
      children.push(ref(q, other))
      if (other) parents.add(other)
    }
  for (const list of lists)
    for (const q of list) {
      if (parents.has(q.id)) partners.push(ref(q))
      if (linked.includes(q.id)) ties.push(ref(q))
    }
  return {
    vowed: living?.vowed ?? -1,
    calling: living?.calling ?? -1,
    sponsor,
    coParent,
    mother: p.mother,
    father: p.father,
    children,
    partners,
    ties,
  }
}

// Detached values only. Rosters and people are mutated in place by step().
// Work phases, payments and individual footsteps are deliberately excluded.
export function watch(w: World, id: number, family = false): WatchState {
  const matches = (p: { id: number }) => p.id === id
  const state = (p: Person, kind: Place, place: string): WatchState => ({
    id,
    tick: w.tick,
    name: p.name,
    age: p.age,
    alive: true,
    adult: p.age >= 64,
    ordered: p.order > w.tick,
    job: p.job,
    kind,
    place,
    cause: '',
    orderEnd: p.order,
    family: family ? household(w, p) : undefined,
  })
  const homes = w.orbit.colony ? [...w.towns, w.orbit.colony] : w.towns
  for (const t of homes) {
    const p = t.people.alive.find(matches)
    if (p) return state(p, '城镇', t === w.orbit.colony ? '晨星' + t.name : t.name)
  }
  for (const r of w.trips) {
    const p = r.people.find(matches)
    if (!p) continue
    const where = r.returning ? '返程' : r.to < 0 ? '开拓' : w.towns[r.to].name
    const sea = w.map.tiles[r.route[r.cursor]] < 2
    if (w.flow?.seasons) {
      const crossing = crossingAt(w, r)
      const mode = crossing ? crossing.kind + ' · ' + crossing.stage : r.mode
      return state(p, '旅队', '旅队 #' + r.id + '（' + where + '，' + mode + '）')
    }
    return state(p, '旅队', '旅队 #' + r.id + '（' + where + '，' + (sea ? '渡海' : '陆行') + '）')
  }
  for (const f of w.orbit.flights) {
    const p = f.people.find(matches)
    if (p) return state(p, '航班', '星际航班 #' + f.id)
  }
  const absent: WatchState = {
    id,
    tick: w.tick,
    name: '',
    age: 0,
    alive: false,
    adult: false,
    ordered: false,
    job: null,
    kind: '未知',
    place: '未在名册中',
    cause: '',
    orderEnd: 0,
  }
  for (const t of homes) {
    const d = t.people.dead.find(matches)
    if (d)
      return {
        ...absent,
        name: d.name,
        age: d.age,
        adult: d.age >= 64,
        kind: '已故',
        place: '已故',
        cause: d.cause,
        family: family ? household(w, d) : undefined,
      }
  }
  return absent
}

function familyDiff(a: WatchState, b: WatchState, events: string[], links: number[]) {
  const x = a.family,
    y = b.family
  if (!x || !y || b.tick < a.tick) return
  const label = (k: Kin) => k.name + ' #' + k.id
  if (b.alive && x.vowed < 0 && y.vowed >= 0 && y.vowed > a.tick && y.calling >= 0) {
    const sponsor = y.ties.find((p) => p.id === y.sponsor)
    events.push(
      '首次立愿 · ' +
        aspirations[y.calling] +
        (y.sponsor ? '，向' + (sponsor ? label(sponsor) : '#' + y.sponsor) + '承诺' : ''),
    )
    if (y.sponsor) links.push(y.sponsor)
  }
  // A child may have moved to another town or planet; reappearance
  // alone is not evidence of birth. Require an age inside this interval.
  const births = y.children.filter(
    (k) => k.born > a.tick && k.born <= b.tick && !x.children.some((v) => v.id === k.id),
  )
  const caregivers = new Set(births.map((k) => k.other).filter(Boolean))
  if (b.alive && y.coParent && y.coParent !== x.coParent) caregivers.add(y.coParent)
  for (const id of caregivers) {
    const k = y.partners.find((q) => q.id === id)
    events.push('与' + (k ? label(k) : '#' + id) + '共同育儿')
  }
  for (const k of births) events.push('子女出生 · ' + label(k))
  links.unshift(...births.map((k) => k.id), ...caregivers)
  for (const parent of ['mother', 'father'] as const) {
    const id = x[parent]
    if (!id || !x.ties.some((k) => k.id === id && k.death < 0)) continue
    const k = y.ties.find((q) => q.id === id)
    if (!k || k.death < a.tick || k.death > b.tick) continue
    events.push((parent === 'mother' ? '母亲 ' : '父亲 ') + label(k) + ' 离世 · ' + k.cause)
    const other = parent === 'mother' ? y.father : y.mother
    if (other) links.push(other)
  }
  for (const [name, list, earlier] of [
    ['子女', y.children, x.children],
    ['共同育儿者', y.partners, x.partners],
  ] as const)
    for (const k of list) {
      if (k.death < 0 || k.death < a.tick || k.death > b.tick) continue
      const prev = earlier.find((q) => q.id === k.id)
      if (prev ? prev.death >= 0 : !(k.death > a.tick && (caregivers.has(k.id) || births.includes(k))))
        continue
      events.push(name + ' ' + label(k) + ' 离世 · ' + k.cause)
      if (name === '子女' && k.other) links.push(k.other)
      if (name === '共同育儿者')
        links.push(...y.children.filter((v) => v.other === k.id && v.death < 0).map((v) => v.id))
    }
}

// Event participants first. After the watched resident dies, offer
// surviving children before other known relatives for continued tracking.
export function related(a: WatchState, b: WatchState): number[] {
  if (a.id !== b.id || !a.alive || !b.family) return []
  const ids: number[] = []
  familyDiff(a, b, [], ids)
  const kin = [...b.family.children, ...b.family.partners, ...b.family.ties]
  if (b.kind === '已故') ids.unshift(...kin.filter((q) => q.death < 0).map((q) => q.id))
  return [...new Set(ids)].filter(
    (id) => id !== a.id && id > 0 && !kin.some((q) => q.id === id && q.death >= 0),
  )
}

export function change(a: WatchState, b: WatchState): string {
  if (a.id !== b.id || !a.alive) return ''
  const events: string[] = []
  if (!b.alive) {
    if (a.family) familyDiff(a, b, events, [])
    events.push(b.kind === '已故' ? '离世 · ' + b.cause : '已离开在世名册')
    return events.join(' · ')
  }
  if (!a.adult && b.adult) events.push('成年 · 年满 16 岁')
  if (a.family) familyDiff(a, b, events, [])
  if (!a.family && a.ordered && !b.ordered)
    events.push(b.tick >= a.orderEnd ? '指派到期，恢复自主择业' : '指派提前结束')
  if (!a.family && a.job !== b.job) {
    if (!a.adult && b.adult) events.push('首次择业 ' + b.job)
    else events.push((b.ordered ? '受指派 ' : '自主转职 ') + a.job + ' → ' + b.job)
  }
  if (a.place !== b.place) {
    const label =
      b.kind === '航班'
        ? '登船'
        : b.kind === '旅队'
          ? a.kind === '旅队'
            ? '途中'
            : '出发'
          : a.kind === '航班' || a.kind === '旅队'
            ? '抵达'
            : '迁居'
    events.push(label + ' ' + a.place + ' → ' + b.place)
  }
  return events.join(' · ')
}
