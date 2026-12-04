import type { Person } from './people'
import type { Job, World } from './types'

type Place = '城镇' | '旅队' | '航班' | '已故' | '未知'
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
}>

// Detached values only. Rosters and people are mutated in place by step().
// Work phases, payments and individual footsteps are deliberately excluded.
export function watch(w: World, id: number): WatchState {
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
      }
  }
  return absent
}

export function change(a: WatchState, b: WatchState): string {
  if (a.id !== b.id || !a.alive) return ''
  if (!b.alive) return b.kind === '已故' ? '离世 · ' + b.cause : '已离开在世名册'
  const events: string[] = []
  if (!a.adult && b.adult) events.push('成年 · 年满 16 岁')
  if (a.ordered && !b.ordered) events.push(b.tick >= a.orderEnd ? '指派到期，恢复自主择业' : '指派提前结束')
  if (a.job !== b.job) {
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
