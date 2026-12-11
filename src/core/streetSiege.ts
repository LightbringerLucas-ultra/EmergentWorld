import { assignedResidents } from './assignments'
import type { Campaign } from './campaign'
import { homeAt, type XY } from './homeGeometry'

import type { Dispute } from './social'
import { busyCarriers } from './traffic'
import { crossingTime, exitTurns } from './streetExits'
import type { Town, World } from './types'
import { strikeSite, type WarSite } from './warSites'

type Role = '来军' | '守军' | '后备' | '避难'
export type StreetActor = {
  id: number
  role: Role
  home: XY
  path: XY[]
  start: number
  end: number
  resting?: boolean
}
export type StreetSiege = {
  town: number
  actors: StreetActor[]
  blocks: WarSite[]
  index: number
  stage: '街口迎战' | '街区争夺' | '议事处交接' | '守住' | '失守' | '停战'
  held: number
  spent: number
  endurance: number
  reserve: number
  meals: number
  civilianAlarm?: number
  reserveAlarm?: number
  closed?: number
  strikes: { clock: number; tile: number; ids: number[] }[]
  contact?: { clock: number; attack: number[]; defend: number[] }
}
// Save coordinates and leg times on a millionth-of-a-tile/beat grid. Fractional
// camera samples never enter the recipe; a mid-leg change of destination does.
const fixed = (n: number) => Math.round(n * 1_000_000) / 1_000_000 || 0
const recorded = (p: XY) => ({ x: fixed(p.x), y: fixed(p.y) })
function distance(a: XY, b: XY) {
  const dx = a.x - b.x, dy = a.y - b.y
  return Math.sqrt(dx * dx + dy * dy)
}
const parcel = (tile: number) => ({ x: ((tile % 9) - 4) * 0.5, y: (Math.floor(tile / 9) - 3) * 0.5 + 0.18 })
const council = { x: -0.29, y: 1.97 }
const townOf = (w: World, c: Dispute) => w.towns[c.sides[1 - c.campaign!.field!.lead].town]

export function streetPosition(a: StreetActor, clock: number): XY {
  if (clock <= a.start) return a.path[0]
  if (clock >= a.end) return a.path[a.path.length - 1]
  let length = 0
  for (let i = 1; i < a.path.length; i++) length += distance(a.path[i - 1], a.path[i])
  let left = (length * (clock - a.start)) / (a.end - a.start)
  for (let i = 1; i < a.path.length; i++) {
    const from = a.path[i - 1],
      to = a.path[i],
      d = distance(from, to)
    if (d > 0 && left <= d)
      return { x: from.x + ((to.x - from.x) * left) / d, y: from.y + ((to.y - from.y) * left) / d }
    left -= d
  }
  return a.path[a.path.length - 1]
}

// Consecutive corners on the built high street are shared by drawing and contact checks.
function send(w: World, s: StreetSiege, a: StreetActor, to: XY, clock: number, delay = 0) {
  const from = recorded(streetPosition(a, clock))
  to = recorded(to)
  const streets = w.industry.cities[s.town]?.road ?? []
  const path = [from]
  if (streets.length && distance(from, to) > 0.6) {
    const road = streets.map(tile => recorded(parcel(tile)))
    const nearest = (q: XY) =>
      road.reduce((best, p, i) => (distance(q, p) < distance(q, road[best]) ? i : best), 0)
    const begin = nearest(from),
      end = nearest(to),
      dir = Math.sign(end - begin) || 1
    for (let i = begin; i !== end + dir; i += dir) path.push(road[i])
  }
  path.push(to)
  const length = path.slice(1).reduce((sum, p, i) => sum + distance(path[i], p), 0)
  a.path = path
  a.start = fixed(clock + delay)
  a.end = fixed(a.start + Math.max(1, length / (0.38 + (a.id % 7) * 0.021)))
}

export function gatePosition(w: World, cm: Campaign, side: 0 | 1, id: number): XY {
  const f = cm.field!,
    first = cm.route[Math.max(0, f.battle - 1)],
    last = cm.route[Math.min(cm.route.length - 1, f.battle + 1)],
    width = w.map.width
  const dx = (last % width) - (first % width),
    dy = Math.floor(last / width) - Math.floor(first / width)
  const len = Math.hypot(dx, dy) || 1,
    sign = side ? -1 : 1,
    x = (sign * dx) / len,
    y = (sign * dy) / len
  const ids = cm.sides[side].enlisted ?? cm.sides[side].ids
  const i = Math.max(0, ids.indexOf(id)),
    columns = Math.min(6, Math.ceil(Math.sqrt(ids.length * 1.5)))
  const lateral = ((i % columns) - (columns - 1) / 2) * 0.24,
    depth = 0.2 + Math.floor(i / columns) * 0.19
  return { x: -x * depth - y * lateral, y: -y * depth + x * lateral }
}
function actor(id: number, role: Role, home: XY, now: number): StreetActor {
  const origin = recorded(home)
  return { id, role, home: origin, path: [origin], start: now, end: now }
}
function point(s: StreetSiege, a: StreetActor) {
  const loc = s.index < 0 ? { x: 0, y: 0.22 } : s.blocks[s.index] ? parcel(s.blocks[s.index].tile) : council
  const group = s.actors.filter((m) => m.role === a.role),
    i = group.indexOf(a)
  const col = i % 5
  return {
    x: loc.x + (a.role === '来军' ? -1 : 1) * (0.12 + Math.floor(i / 5) * 0.085),
    y: loc.y + (col - (Math.min(5, group.length) - 1) / 2) * 0.09,
  }
}
function goToBlock(w: World, s: StreetSiege, now: number) {
  for (const a of s.actors)
    if (a.role !== '避难' && !a.resting)
      send(w, s, a, point(s, a), now, Math.max(0, (a.role === '后备' ? (s.reserveAlarm ?? now) : now) - now))
}
export function beginStreet(w: World, c: Dispute, now: number): StreetSiege {
  const cm = c.campaign!,
    f = cm.field!,
    t = townOf(w, c),
    city = w.industry.cities[t.id]
  const blocks = (city?.sites ?? [])
    .filter(
      (b) =>
        ['工坊', '仓库', '住宅'].includes(b.type) && !city.warSites?.some((r) => r.tile === b.tile && r.ruined),
    )
    .map((b) => ({
      ...city.warSites?.find((r) => r.tile === b.tile),
      town: t.id,
      tile: b.tile,
      kind: b.type as WarSite['kind'],
      damage: city.warSites?.find((r) => r.tile === b.tile)?.damage ?? 0,
      max: 3,
    }))
    .sort(
      (a, b) =>
        distance(parcel(a.tile), { x: 0, y: 0 }) - distance(parcel(b.tile), { x: 0, y: 0 }) || a.tile - b.tile,
    )
  const s: StreetSiege = {
    town: t.id,
    actors: [],
    blocks,
    index: -1,
    stage: '街口迎战',
    held: 0,
    spent: 0,
    endurance: 0,
    reserve: 0,
    meals: 0,
    strikes: [],
  }
  for (const i of [0, 1] as const)
    for (const id of cm.sides[i].ids) {
      const v = actor(id, i === f.lead ? '来军' : '守军', gatePosition(w, cm, i, id), now)
      v.resting = c.sides[i].hurt.includes(id)
      s.actors.push(v)
    }
  s.endurance = Math.max(3, s.actors.filter((p) => p.role === '来军' && !p.resting).length + 2)
  goToBlock(w, s, now)
  return s
}
function free(w: World, t: Town) {
  const taken = assignedResidents(w, t.id)
  for (const id of busyCarriers(w, t.id, w.flow!.phase)) taken.add(id)
  const city = w.industry.cities[t.id]
  for (const id of city?.shift?.people ?? []) taken.add(id)
  for (const h of t.housing?.shift?.workers ?? []) if (!h.stopped) taken.add(h.person)
  for (const o of city?.orders ?? []) if (o.status === '在途' || o.status === '滞留') taken.add(o.worker.id)
  const turns = exitTurns(t, w.tick)
  const bell = w.flow!.phase === 0 ? 0 : Math.max(22, w.flow!.phase)
  return t.people.alive.filter((p) => {
    const inbound = turns.get(p.id)?.inbound
    return !taken.has(p.id) && (!bell || !inbound || inbound.enter + crossingTime + 0.55 <= bell)
  })
}
export function callWatch(w: World, t: Town) {
  const s = w.society.cases
    .map((c) => c.campaign?.field?.street)
    .find((v) => v?.town === t.id && v.closed === undefined)
  if (!s || !w.flow?.community) throw Error('本城当前没有城内战事')
  if (s.reserveAlarm !== undefined) throw Error('城内已经发出召集')
  const adults = free(w, t).filter((p) => p.age >= 64 && p.health > 30)
  const n = Math.min(8, Math.ceil(t.pop / 6), adults.length, Math.floor(t.food / 2))
  if (!n) throw Error('需空闲成年人及每人 2 份守备口粮')
  const now = (w.tick - 1) * 24 + w.flow.phase
  // Mobilize when the family is home, so the call never teleports a resident away from work.
  const alarm = now + (w.flow.phase >= 22 || w.flow.phase === 0 ? 0 : 22 - w.flow.phase)
  s.reserveAlarm = alarm
  adults.sort((a, b) => Number(b.job === '守护') - Number(a.job === '守护') || b.health - a.health || a.id - b.id)
  for (const p of adults.slice(0, n)) {
    const m = actor(p.id, '后备', homeAt(w, t, p), alarm)
    s.actors.push(m)
    send(w, s, m, point(s, m), alarm, (p.id % 5) * 0.22)
  }
  s.reserve = n
  s.meals += 2 * n
  t.food -= 2 * n
  return t.name + '发出城防召集，公仓拨出 ' + 2 * n + ' 份口粮；' + n + ' 名居民需从院门走到交战街区。'
}
function evacuate(w: World, s: StreetSiege, now: number) {
  if (s.civilianAlarm !== undefined || !(w.flow!.phase >= 22 || w.flow!.phase === 0)) return
  const t = w.towns[s.town]
  const available = free(w, t).sort((a, b) => Number(b.age < 64) - Number(a.age < 64) || a.id - b.id)
  if (!available.length) return
  const house = available.reduce((best, p) =>
    distance(recorded(homeAt(w, t, p)), council) > distance(recorded(homeAt(w, t, best)), council) ? p : best,
  )
  const safe = recorded(homeAt(w, t, house))
  s.civilianAlarm = now
  for (const p of available
    .filter((p) => distance(recorded(homeAt(w, t, p)), safe) > 1)
    .slice(0, Math.min(18, Math.ceil(t.pop / 5)))) {
    const m = actor(p.id, '避难', homeAt(w, t, p), now)
    s.actors.push(m)
    send(
      w,
      s,
      m,
      { x: safe.x + ((p.id % 11) - 5) * 0.07, y: safe.y + ((p.id % 7) - 3) * 0.06 },
      now,
      (p.id % 7) * 0.22,
    )
  }
}
export function closeStreet(w: World, s: StreetSiege, now: number, stage: StreetSiege['stage']) {
  if (s.closed !== undefined) return
  s.closed = now
  s.stage = stage
  for (const a of s.actors) if (a.role === '避难' || a.role === '后备') send(w, s, a, a.home, now)
}
const locals = new WeakMap<
  World,
  { key: number; actions: number; people: Map<number, { s: StreetSiege; a: StreetActor }> }
>()
export function localActor(w: World, town: number, id: number) {
  if (!w.flow?.community) return
  const key = (w.tick - 1) * 24 + w.flow.phase
  let view = locals.get(w)
  if (!view || view.key !== key || view.actions !== w.actions.length) {
    view = { key, actions: w.actions.length, people: new Map() }
    for (const c of w.society.cases) {
      const s = c.campaign?.field?.street
      if (!s || c.stage === '结束') continue
      for (const a of s.actors) {
        if (a.role !== '避难' && a.role !== '后备') continue
        if (s.closed !== undefined && key >= Math.ceil((a.end + 2) / 24) * 24 - 2) continue
        view.people.set(a.id, { s, a })
      }
    }
    locals.set(w, view)
  }
  const job = view.people.get(id)
  if (job?.s.town === town) return job
}
export function streetTurn(
  w: World,
  c: Dispute,
  now: number,
  log: (kind: string, title: string, cause: string) => void,
): '守住' | '失守' | undefined {
  const cm = c.campaign!,
    f = cm.field!,
    s = f.street!,
    t = w.towns[s.town]
  evacuate(w, s, now)
  const alive = new Map(c.sides.flatMap((side) => w.towns[side.town].people.alive.map((p) => [p.id, p] as const)))
  const hurt = new Set(c.sides.flatMap((side) => side.hurt))
  const able = (a: StreetActor) => !a.resting && !hurt.has(a.id) && (alive.get(a.id)?.health ?? 0) > 15
  if (!s.actors.some((a) => a.role === '来军' && able(a))) return '守住'
  const here = s.actors.filter((a) => a.role !== '避难' && able(a) && now >= a.end)
  const attack = here.filter((a) => a.role === '来军'),
    guards = here.filter((a) => a.role !== '来军')
  if (!attack.length) return
  // Count only residents actually at the current front. A delayed reinforcement stays out of the tally.
  const localGuards = guards.filter((a) =>
    attack.some((b) => distance(streetPosition(a, now), streetPosition(b, now)) < 0.85),
  )
  const defenders = localGuards.length
  s.contact = { clock: now, attack: attack.map((a) => a.id), defend: localGuards.map((a) => a.id) }
  if (defenders >= attack.length) {
    s.held = 0
    s.spent += 1 + Number(defenders > attack.length + 1)
    if (s.spent >= s.endurance) return '守住'
    return
  }
  s.held += Math.min(3, attack.length - defenders)
  const block = s.blocks[s.index]
  if (s.index < 0) {
    if (s.held < 8) return
  } else if (block) {
    if (s.held < 4) return
    const door = parcel(block.tile)
    const present = attack.filter((a) => distance(streetPosition(a, now), door) < 0.65)
    if (!present.length) return
    strikeSite(w, block)
    s.strikes.push({ clock: now, tile: block.tile, ids: present.map((a) => a.id) })
    log(
      '建筑受损',
      t.name + block.kind + (block.ruined ? '停用' : '受损'),
      '#' +
        present.map((a) => a.id).join('、#') +
        ' 抵达 #' +
        block.tile +
        ' 号' +
        block.kind +
        '；当地守方 ' +
        defenders +
        ' 人，损伤 ' +
        block.damage +
        '/' +
        block.max +
        '。',
    )
    s.held = 0
    if (!block.ruined) return
  } else {
    if (s.held >= 8 && !s.actors.some((a) => a.role === '避难' && alive.has(a.id) && now < a.end)) return '失守'
    return
  }
  s.index++
  s.stage = s.index < s.blocks.length ? '街区争夺' : '议事处交接'
  const next = s.blocks[s.index]
  if (next) f.site = next
  else delete f.site
  s.held = 0
  goToBlock(w, s, now)
  log(
    '街区',
    t.name + (next ? '的街头交锋推进到' + next.kind : '的议事处受到围困'),
    next
      ? '守军迎向 #' + next.tile + '，该处仅在对方实际抵达后可能受损。'
      : '居民正在避难，来军须亲自到达议事处才能交接。',
  )
}
