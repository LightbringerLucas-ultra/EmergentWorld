import { expect, it } from 'vitest'
import { advancePhase, create, replay, step } from './index'
import { housingBeat, planHousing, registerPlots } from './housing'
import { encode, defaults } from './rules'
import { cityPlan } from '../map/cityPlan'
import { citizenMotion } from '../map/citizenMotion'

const start = () => create('AURORA-01', { ...defaults, flow: true, personal: true })

it('真实拓殖先住营帐，各自运料到院、逐工成屋，可在路上重建存档', () => {
  const w = start()
  while (w.towns.length === 4 && w.tick < 180) step(w)
  const t = w.towns[4]
  expect([w.tick, t.name]).toEqual([112, '栖霞'])
  const h = t.housing!
  expect(h.lots.length).toBe(5)
  expect(h.lots.every((p) => !p.wood && !p.stone && !p.work && p.finished === undefined)).toBe(true)
  expect(t.eco.stock).toMatchObject({ 木材: 3, 石料: 1 })
  advancePhase(w, 0)
  const s = h.shift!, lot = h.lots.find((l) => l.plot === s.plot)!
  const pl = cityPlan(w, t)
  const staff = s.workers.map((a) => t.people.alive.find((p) => p.id === a.person)!)
  expect(staff).toHaveLength(2)
  expect(s.workers.every((a) => !w.landUse?.some((e) => e.crew?.some((m) => m.person === a.person)))).toBe(true)
  expect(s.workers.every((a) => !w.industry.cities[t.id]?.shift?.people.includes(a.person))).toBe(true)
  const routes = (u: number) => staff.map((p) => citizenMotion(w, t, pl, p, u))
  const stock = [t.eco.stock.木材, t.eco.stock.石料]
  advancePhase(w, 6)
  expect(s.workers.map((a) => a.arrive)).toEqual([10, 9])
  expect([t.eco.stock.木材, t.eco.stock.石料]).toEqual([stock[0] - 3, stock[1] - 1])
  expect([lot.wood, lot.stone, lot.work]).toEqual([0, 0, 0])
  expect(routes(7).map((x) => [x.moving, !!x.material])).toEqual([[true, true], [true, true]])
  const restored = replay(encode(w))
  expect(JSON.stringify(restored) === JSON.stringify(w)).toBe(true)
  const works: number[] = []
  for (let p = 7; p <= 24; p++) {
    const prev = routes(p - 0.00001)
    advancePhase(w, p)
    advancePhase(restored, p)
    expect(JSON.stringify(restored.towns[4].housing)).toBe(JSON.stringify(h))
    const next = routes(p)
    expect(Math.max(...prev.map((a, i) => Math.hypot(a.x - next[i].x, a.y - next[i].y)))).toBeLessThan(0.001)
    if (p === 9) expect([lot.wood, lot.stone, lot.work]).toEqual([1, 1, 0])
    if (p === 10) expect([lot.wood, lot.stone]).toEqual([3, 1])
    if (p === 12) expect(next.some((a) => a.hammer)).toBe(true)
    if (p < 14) expect(lot.finished).toBeUndefined()
    if (p === 14) expect(h.lots.filter((l) => l.finished !== undefined)).toEqual([lot])
    if (p >= 10 && p <= 14) works.push(lot.work)
  }
  expect(works).toEqual([1, 2, 3, 4, 5])
  expect(JSON.stringify(restored) === JSON.stringify(w)).toBe(true)
  expect(w.history.some((e) => e.kind === '建屋')).toBe(true)
  step(w)
  expect(h.lots.filter((l) => l.finished !== undefined)).toHaveLength(1)
  expect(h.lots[1]).toMatchObject({ wood: 2, stone: 1, work: 0 })
  step(w)
  expect(h.lots.filter((l) => l.finished !== undefined)).toHaveLength(2)
}, 30000)

it('缺料在仓库等候，来料才领，领料人中途离开时只归回其尚未交付的负载', () => {
  const w = start(), t = w.towns[0]
  t.housing = { lots: [] }
  registerPlots(t)
  t.eco.stock.石料 = t.eco.stock.木材 = 0
  planHousing(w)
  const h = t.housing, s = h.shift!, lot = h.lots.find((l) => s.plot === l.plot)!
  for (let p = 4; p <= 9; p++) housingBeat(w, p, () => -1)
  expect(s.workers.every((a) => a.depart === undefined)).toBe(true)
  expect([lot.wood, lot.stone, lot.work]).toEqual([0, 0, 0])
  t.eco.stock.木材 = 2
  housingBeat(w, 10, () => -1)
  const carrying = s.workers.find((a) => a.wood === 2)!
  expect([carrying.depart, t.eco.stock.木材]).toEqual([10, 0])
  t.people.alive = t.people.alive.filter((p) => p.id !== carrying.person)
  for (let p = 11; p <= 19; p++) housingBeat(w, p, () => -1)
  expect(carrying.stopped).toBe(true)
  expect(t.eco.stock.木材 + lot.wood).toBe(2)
  expect(lot.work).toBe(0)
  expect(lot.finished).toBeUndefined()
})
