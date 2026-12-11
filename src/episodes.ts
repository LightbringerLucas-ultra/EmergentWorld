import type { World } from './core/types'
import type { LandUse } from './core/landUse'
import type { Birth, Death, Payment } from './core/lifeEvents'
import type { Earth } from './core/earth'
import { freightActs } from './map/freightActs'
import { warehouseReport } from './warehouseReport'
export const workKey = (w: World, id: string) => (w.flow ? 'task' + id : 'work' + w.tick + '-' + id)
export function due(e: Episode) {
  return e.kind === '出生' || e.kind === '离世' || e.kind === '收付' ? e.data.at : undefined
}
export function lifePosition(e: Episode, phase: number) {
  const at = due(e)
  if (at === undefined) return 1
  // The child, memorial and receipt appear at exactly the authoritative boundary.
  const mark = e.kind === '出生' ? 0.43 : e.kind === '收付' ? 0.78 : 0.32
  const lead = e.kind === '收付' ? Math.min(8, at) : at
  if (phase < at) return mark * Math.max(0, 1 - (at - phase) / lead)
  return Math.min(1, mark + 0.000001 + ((1 - mark) * (phase - at)) / Math.max(1, Math.min(4, 24 - at)))
}
export function caption(e: Episode, phase: number) {
  if ((due(e) ?? 0) > phase) {
    if (e.kind === '出生') return e.data.mother.name + ' · 待产'
    if (e.kind === '离世') return e.data.person.name + ' · 临别'
  }
  return e.title
}
export type Episode = { key: string; town: number; title: string; detail: string; participants: number[] } & (
  | { kind: '出生'; data: Birth }
  | { kind: '离世'; data: Death }
  | { kind: '收付'; data: Payment }
  | { kind: '地形'; data: Earth }
  | { kind: '作业'; data: LandUse }
)
export function cast(e: Episode): number[] {
  if (e.kind === '离世') return [e.data.person.id, ...e.data.kin.slice(0, 2).map((p) => p.id)]
  return e.participants
}
// Extra receipts belong to this exact snapshot. Do not write them into the
// world, its checksum, or a later branch.
const extra = new WeakMap<World, Payment[]>()
export function attachPayments(w: World, rows: Payment[]) {
  extra.set(w, rows)
  memo.delete(w)
}
export function missingReceipts(w: World) {
  if (extra.has(w) || !w.life) return false
  return w.life.totals.slice(0, 16).some((t) => t.payments > t.kept.reduce((a, b) => a + b, 0))
}
const forecasts = new WeakMap<object, { towns: number; rows: Episode[] }>()
const memo = new WeakMap<World, { tick: number; n: number; phase?: number; rows: Episode[] }>()
export function episodes(w: World): Episode[] {
  if (!w.living) return []
  const cached = memo.get(w)
  if (cached && cached.tick === w.tick && cached.n === w.nextId && cached.phase === w.flow?.phase)
    return cached.rows
  const rows: Episode[] = []
  const add = (e: Episode) => {
    if (w.towns[e.town]) rows.push(e)
  }
  const earth = w.earth
  if (earth && w.tick <= earth.start + earth.duration)
    add({
      kind: '地形',
      key: 'earth' + earth.id,
      title: earth.power + ' · ' + earth.x + ', ' + earth.y,
      detail: earth.step
        ? '本季改变 ' +
          earth.recent.length +
          ' 格，共 ' +
          (earth.done - earth.skipped) +
          ' 格。' +
          (earth.step < earth.duration ? '轮廓内未改变的格子将在后续季节处理。' : '改造结束。')
        : '已经圈定 ' + earth.area.length + ' 格。推进下一季，地貌将从中心向外变化。',
      town: earth.town,
      data: earth,
      participants: [],
    })
  for (const a of [...(w.landUse ?? []), ...freightActs(w)])
    add({
      kind: '作业',
      key: workKey(w, a.id),
      title: a.kind + ' · ' + a.amount + ' ' + a.unit,
      detail: warehouseReport(a)?.detail ?? a.detail,
      town: a.town,
      data: a,
      participants: a.crew?.map((m) => m.person) ?? (a.person ? [a.person] : []),
    })
  const l = w.flow?.plan ?? w.life
  const planned = l && w.flow?.plan ? forecasts.get(l) : undefined
  if (planned?.towns === w.towns.length) {
    for (const row of planned.rows) rows.push(row)
  } else if (l?.tick === w.tick) {
    const start = rows.length
    for (const d of l.births)
      add({
        kind: '出生',
        key: 'birth' + d.child.id,
        title: d.child.name + '出生',
        detail:
          d.mother.name +
          '与' +
          d.father.name +
          '的' +
          (d.child.sex === '男' ? '儿子' : '女儿') +
          ' · ' +
          d.child.name +
          ' #' +
          d.child.id,
        town: d.town,
        data: d,
        participants: [d.mother.id, d.father.id, d.child.id],
      })
    for (const d of l.deaths)
      add({
        kind: '离世',
        key: 'death' + d.person.id,
        title: d.person.name + ' · ' + d.cause,
        detail:
          d.person.name +
          ' #' +
          d.person.id +
          ' · ' +
          Math.floor(d.person.age / 4) +
          ' 岁 · ' +
          d.cause +
          '。' +
          d.kin
            .slice(0, 2)
            .map((p) => p.role + ' ' + p.name)
            .join('、'),
        town: d.town,
        data: d,
        participants: [d.person.id, ...d.kin.map((x) => x.id)],
      })
    const receipts = extra.has(w) ? l.payments.concat(extra.get(w)!) : l.payments
    receipts.forEach((d, i) => {
      if (!w.towns[d.from.town] || !w.towns[d.to.town]) return
      add({
        kind: '收付',
        key:
          (w.flow
            ? 'pay' + d.from.town + '-' + d.from.id + '-' + d.to.id + '-' + d.reason + '-'
            : i >= l.payments.length
              ? 'extra' + w.nextId + '-'
              : 'money') +
          w.tick +
          '-' +
          i,
        title: d.reason + ' · ' + d.amount + ' ' + d.unit,
        detail: d.from.name + ' → ' + d.to.name + '，实付 ' + d.amount + ' ' + d.unit + '。',
        town: d.from.town,
        data: d,
        participants: [d.from, d.to].filter((x) => x.kind === '居民').map((x) => x.id),
      })
    })
    if (w.flow?.plan) forecasts.set(l, { towns: w.towns.length, rows: rows.slice(start) })
  }
  memo.set(w, { tick: w.tick, n: w.nextId, phase: w.flow?.phase, rows })
  return rows
}
export function category(e: Episode) {
  return e.kind === '作业' ? e.data.kind : e.kind
}
