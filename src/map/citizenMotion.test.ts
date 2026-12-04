import { expect, it } from 'vitest'
import { create, advancePhase, replay, type World } from '../core'
import { defaults, encode } from '../core/rules'
import { cityPlan, squared } from './cityPlan'
import { citizenMotion, citizenHome, homeAt } from './citizenMotion'

const start = (individual = true) => create('AURORA-01', { ...defaults, flow: true, individual })
function carrierLedger(w: World) {
  const ids = new Set<number>()
  for (const x of w.landUse!) {
    if (!x.crew) continue
    for (const m of x.crew) {
      expect(ids.has(m.person)).toBe(false)
      expect(w.industry.cities[x.town].shift?.people.includes(m.person)).toBeFalsy()
      ids.add(m.person)
    }
    for (const { good, amount } of x.cargo!) {
      const total = x.crew.reduce((n, m) => n + (m.cargo.find((c) => c.good === good)?.amount ?? 0), 0)
      expect(total).toBe(amount)
    }
  }
  return ids
}

it('不同居民有独立作业点、货物份额和入库位置，木材只交付一次', () => {
  const w = start()
  advancePhase(w, 0)
  const x = w.landUse!.find((x) => x.town === 0 && x.kind === '伐木')!
  const t = w.towns[0],
    plan = cityPlan(w, t)
  expect(carrierLedger(w).size).toBe(38)
  expect(x.crew!.map((m) => m.person)).toEqual([768, 736, 704, 672])
  const workers = x.crew!.map((m) => t.people.alive.find((p) => p.id === m.person)!)
  const frames = (k: number) => workers.map((p) => citizenMotion(w, t, plan, p, k))
  for (const k of [0, 2, 7, 8, 9, 12, 14, 22]) {
    advancePhase(w, k)
    const a = frames(k)
    expect(new Set(a.map((pt) => [pt.x, pt.y].join(','))).size).toBe(4)
    if (k === 0 || k === 22) for (const b of a) expect(squared(b, b.home)).toBe(0)
    if (k === 7)
      for (const b of a) {
        expect(b.work).toBe(true)
        expect(Math.round(b.x) + t.x + (Math.round(b.y) + t.y) * w.map.width).toBe(x.tile)
      }
    if (k === 8 || k === 9) {
      expect(t.eco.stock.木材).toBe(0)
      expect(a.every((f) => f.cargo?.[0].amount === 1)).toBe(true)
    } else expect(a.every((f) => !f.cargo)).toBe(true)
    if (k === 12) expect(t.eco.stock.木材 + (w.industry.cities[0].shift?.supply?.wood ?? 0)).toBe(4)
    if (k === 14) expect(a.every((f) => f.label === '回家')).toBe(true)
  }
})

it('开城后普通居民也从院落走到工作地。暂停查询和季中重建不会改变路线', () => {
  const w = start()
  advancePhase(w, 7)
  const ids = carrierLedger(w)
  const copy = replay(encode(w))
  let normal = 0,
    boats = 0
  for (const t of w.towns) {
    const plan = cityPlan(w, t),
      other = cityPlan(copy, copy.towns[t.id])
    for (const p of t.people.alive) {
      const pose = citizenMotion(w, t, plan, p, 7.2)
      expect(pose).toEqual(citizenMotion(copy, copy.towns[t.id], other, p, 7.2))
      expect(pose.home).toEqual(homeAt(w, t, p))
      if (!ids.has(p.id) && !pose.building && squared(pose, pose.home) > 0.01) normal++
      if (pose.task?.kind === '捕鱼' && pose.boat) boats++
      for (const k of [1, 4, 7, 8, 10, 11, 12, 12.35, 14, 15, 16, 20.5, 22]) {
        expect(
          squared(citizenMotion(w, t, plan, p, k - 0.00001), citizenMotion(w, t, plan, p, k)),
        ).toBeLessThan(1e-7)
      }
    }
  }
  expect(normal).toBeGreaterThan(15)
  expect(boats).toBe(8)
  expect(JSON.stringify(w)).toEqual(JSON.stringify(copy))
})

it('跨季同一院落坐标连续，扩城也不搬家；旧规则没有新字段', () => {
  const w = start()
  advancePhase(w, 24)
  const t = w.towns[0],
    prior = cityPlan(w, t)
  const previous = t.people.alive.map((p) => citizenMotion(w, t, prior, p, 24))
  advancePhase(w, 0)
  const plan = cityPlan(w, t),
    expanded = cityPlan(w, { ...t, pop: 350 })
  for (const [i, p] of t.people.alive.entries()) {
    expect(squared(previous[i], citizenMotion(w, t, plan, p, 0))).toBe(0)
    expect(citizenHome(expanded, p)).toEqual(previous[i].home)
  }
  const old = start(false)
  advancePhase(old, 8)
  expect(old.landUse!.every((x) => x.crew === undefined)).toBe(true)
  expect(cityPlan(old, old.towns[0]).homes).toEqual([])
})

it('一人缺席时剩余到场者分摊，地块与仓库不凭空增加货物', () => {
  const w = start()
  advancePhase(w, 7)
  const x = w.landUse!.find((x) => x.town === 0 && x.kind === '伐木')!
  const t = w.towns[0]
  t.people.alive = t.people.alive.filter((p) => p.id !== x.person)
  advancePhase(w, 8)
  expect(x.crew!.length).toBe(3)
  expect(x.crew!.map((m) => m.cargo[0].amount)).toEqual([2, 1, 1])
  expect(carrierLedger(w).size).toBe(37)
})
