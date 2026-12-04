import type { Person } from './people'
import type { Town, World } from './types'
import type { Trip } from './migration'

export type Figure = Pick<Person, 'id' | 'name' | 'age' | 'sex' | 'species' | 'clan' | 'job'>
export type Birth = { at?: number; town: number; child: Figure; mother: Figure; father: Figure }
export type Death = {
  at?: number
  town: number
  person: Figure
  cause: string
  kin: (Figure & { role: string })[]
  trip?: number
  tile?: number
}
export type Account = {
  town: number
  id: number
  name: string
  kind: '居民' | '公账' | '国库' | '银行' | '企业' | '托管' | '旅团' | '飞船'
}
export type Payment = {
  at?: number
  from: Account
  to: Account
  unit: '铜' | '金'
  amount: number
  reason: string
}
export type Summary = {
  births: number
  deaths: number
  payments: number
  copper: number
  gold: number
  kept: number[]
}
export type LifeEvents = {
  tick: number
  births: Birth[]
  deaths: Death[]
  payments: Payment[]
  totals: Summary[]
}
export const lifeLimit = 10_000
// Each town has its own quotas. Collect exact totals before selecting any
// detail. Reserve space for wages even on a spring with thousands of levies.
export const paymentLimits = [48, 48, 96] as const
export function beginLife(w: World) {
  if (!w.living) return
  if (w.life?.tick !== w.tick)
    w.life = {
      tick: w.tick,
      births: [],
      deaths: [],
      payments: [],
      totals: Array.from({ length: 17 }, () => ({
        births: 0,
        deaths: 0,
        payments: 0,
        copper: 0,
        gold: 0,
        kept: [0, 0, 0],
      })),
    }
  return w.life
}
function figure(p: Person): Figure {
  const { id, name, age, sex, species, clan, job } = p
  return { id, name, age, sex, species, clan, job }
}
export function newborn(w: World, t: Town, p: Person, m: Person, f: Person) {
  const life = beginLife(w)
  if (!life) return
  life.totals[t.id].births++
  if (life.births.length < lifeLimit)
    life.births.push({
      ...(w.flow ? { at: w.flow.phase } : {}),
      town: t.id,
      child: figure(p),
      mother: figure(m),
      father: figure(f),
    })
}
export function deceased(
  w: World,
  t: Town,
  p: Person,
  cause: string,
  locals: Map<number, Person>,
  trip?: Trip,
) {
  const life = beginLife(w)
  if (!life) return
  life.totals[t.id].deaths++
  if (life.deaths.length >= lifeLimit) return
  const d: Death = { ...(w.flow ? { at: w.flow.phase } : {}), town: t.id, person: figure(p), cause, kin: [] }
  let field: Map<number, number> | undefined
  if (trip) {
    d.trip = trip.id
    d.tile = trip.route[trip.cursor]
    // While survivors() walks its list, some earlier passengers may have died.
    locals = new Map(
      trip.people.filter((v) => v.id !== p.id && v.health > 0 && v.age < v.life).map((v) => [v.id, v]),
    )
  } else {
    // Deployed residents and envoys keep local household registration.
    // Use their actual route position and include only kin at that site.
    for (const q of w.society.cases) {
      if (q.stage === '结束' || !q.campaign) continue
      const side = q.sides.findIndex((s) => s.town === t.id)
      if (side < 0) continue
      const team = q.campaign.sides[side]
      for (const id of team.ids) (field ??= new Map()).set(id, q.campaign.route[team.cursor])
    }
    for (const q of w.society.missions ?? [])
      if (q.from === t.id && q.phase !== '结束') (field ??= new Map()).set(q.envoy, q.route[q.cursor])
    if (field?.has(p.id)) d.tile = field.get(p.id)
  }
  function add(id: number, role: string) {
    if (!id || id === p.id) return
    if (field && field.get(id) !== d.tile) return
    const r = locals.get(id)
    if (r && !d.kin.some((x) => x.id === id)) d.kin.push({ ...figure(r), role })
  }
  add(p.mother, '母亲')
  add(p.father, '父亲')
  add(p.coParent, '共同育儿者')
  add(p.grownChild, '子女')
  add(p.friend, '好友')
  // Scan the stable roster, not Map insertion order. Reconstruction and
  // structured cloning may rebuild the census index in another order.
  if (p.coParent || p.grownChild)
    for (const r of trip?.people ?? t.people.alive) {
      if (r.father === p.id || r.mother === p.id) add(r.id, '子女')
      if (d.kin.length >= 6) break
    }
  life.deaths.push(d)
}
export function fund(t: Town, kind: Exclude<Account['kind'], '居民'>, id = t.id): Account {
  return {
    town: t.id,
    id,
    kind,
    name:
      t.name +
      {
        公账: '民生公账',
        国库: '公库',
        银行: '街区银行',
        企业: '工坊 #' + id,
        托管: '订单 #' + id + ' 托管',
        旅团: '旅团 #' + id,
        飞船: '航班 #' + id,
      }[kind],
  }
}
const wallet = (t: Town, p: Person): Account => ({ town: t.id, id: p.id, name: p.name, kind: '居民' })
// Scoped to one synchronous simulation in the disposable preview Worker.
// This is never attached to World or used by encode / season deltas.
let overflow: { tick: number; payments: Payment[] } | undefined
export function capturePayments(tick: number, run: () => World): Payment[] {
  const previous = overflow
  const payments: Payment[] = []
  overflow = { tick, payments }
  try {
    const w = run()
    const log = w.life
    if (!w.living || w.tick !== tick || log?.tick !== tick) throw Error('这季没有现场收付记录')
    // Check full gross totals for each mainland payer before excluding
    // cross-planet transfers from the map. Retained rows are not returned.
    const due = log.totals.slice(0, 16).map(({ payments, copper, gold }) => ({ payments, copper, gold }))
    for (const rows of [log.payments, payments]) {
      for (const q of rows) {
        const left = due[q.from.town]
        if (!left) continue
        left.payments--
        if (q.unit === '铜') left.copper -= q.amount
        else left.gold -= q.amount
      }
    }
    if (due.some((x) => x.payments || x.copper || x.gold)) throw Error('重演凭据与当季收付总账不符')
    return payments.filter((q) => q.to.town < 16)
  } finally {
    overflow = previous
  }
}
function capture(w: World, town: number, amount: number, unit: Payment['unit'], group: number) {
  if (!w.living || !amount) return
  const life = beginLife(w)!,
    total = life.totals[town]
  total.payments++
  if (unit === '铜') total.copper += amount
  else total.gold += amount
  if (!w.flow && total.kept[group] >= paymentLimits[group])
    return overflow && w.tick === overflow.tick && town < 16 ? overflow : undefined
  total.kept[group]++
  return life
}
export function paid(
  w: World,
  from: Account,
  to: Account,
  amount: number,
  unit: Payment['unit'],
  reason: string,
) {
  capture(w, from.town, amount, unit, 2)?.payments.push({
    ...(w.flow ? { at: w.flow.phase } : {}),
    from,
    to,
    unit,
    amount,
    reason,
  })
}
// Called directly by the transaction, never by diffing two snapshots.
// Personal dividend and wage payouts routed via the town's public account
// identify the actual firm as payer; the intermediary is not counted twice.
export function personal(
  w: World,
  t: Town,
  src: Person | null,
  dst: Person | null,
  amount: number,
  code: number,
  reason: string,
  firmId?: number,
) {
  const group = code === 5 ? 0 : code === 0 || code === 4 || code === 6 || code === 8 || code === 9 ? 1 : 2
  const life = capture(w, t.id, amount, '铜', group)
  if (!life) return
  const from = src ? wallet(t, src) : firmId === undefined ? fund(t, '公账') : fund(t, '企业', firmId)
  const to = dst ? wallet(t, dst) : firmId === undefined ? fund(t, '公账') : fund(t, '企业', firmId)
  life.payments.push({ ...(w.flow ? { at: w.flow.phase } : {}), from, to, amount, unit: '铜', reason })
}
export function baggage(
  w: World,
  t: Town,
  r: Account,
  bank: number,
  cash: number,
  embark: boolean,
  why: string,
) {
  if (!w.living) return
  const copper = fund(t, '公账'),
    gold = fund(t, '国库')
  paid(w, embark ? copper : r, embark ? r : copper, bank, '铜', why)
  paid(w, embark ? gold : r, embark ? r : gold, cash, '金', why)
}
