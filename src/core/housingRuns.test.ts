import { expect, it } from 'vitest'
import { advancePhase, create, intervene, replay, step } from './index'
import { defaults, encode } from './rules'
import { housingBeat, housingDue, planHousing, registerPlots } from './housing'
import { siteTime } from './housingRuns'
import { cityPlan } from '../map/cityPlan'
import { citizenMotion } from '../map/citizenMotion'

it('栖霞公仓新到的木材触发同班第二趟，返仓与搬运中的居民能连续跟踪并读档', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, personal: true })
  while (w.tick < 112) step(w)
  advancePhase(w, 20)
  intervene(w, { town: 0, power: '启用排队与补运' })
  advancePhase(w, 24)
  advancePhase(w, 0)
  const t = w.towns[4],
    h = t.housing!,
    shift = h.shift!,
    lot = h.lots.find((l) => l.plot === shift.plot)!
  expect([w.tick, t.name, lot.plot]).toEqual([114, '栖霞', 5])
  const plan = cityPlan(w, t)
  const people = shift.workers.map((a) => t.people.alive.find((p) => p.id === a.person)!)
  const poses = (u: number) => people.map((p) => citizenMotion(w, t, plan, p, u))
  let request = -1,
    pickup = -1,
    unload = -1,
    workerId = -1
  for (let p = 1; p <= 24; p++) {
    const before = poses(p - 0.00001)
    const stock = t.eco.stock.木材
    advancePhase(w, p)
    const after = poses(p)
    for (let n = 0; n < people.length; n++) {
      expect(Math.hypot(before[n].x - after[n].x, before[n].y - after[n].y)).toBeLessThan(0.001)
    }
    const fetching = shift.workers.find((a) => a.runs?.at(-1)?.request)
    if (fetching && request < 0) {
      workerId = fetching.person
      request = p
      expect(stock).toBe(0)
      expect(t.eco.stock.木材).toBeGreaterThan(0)
      expect(lot.wood).toBe(2)
      const pose = after[people.findIndex((person) => person.id === workerId)]
      expect(pose.label).toBe('返回公仓补领建材')
      expect(pose.material).toBeUndefined()
    }
    const a = shift.workers.find((a) => a.person === workerId)
    const move = a?.runs?.at(-1)
    if (request >= 0 && move?.wood === 1 && !move.received && pickup < 0) {
      pickup = p
      expect(t.eco.stock.木材).toBe(stock - 1)
      expect(lot.wood).toBe(2)
      expect(after[people.findIndex((person) => person.id === workerId)].material).toBe('木材 ×1')
      expect(a!.runs!.filter((r) => r.to === '工地' && r.wood + r.stone)).toHaveLength(2)
      const data = encode(w)
      expect(encode(replay(data))).toEqual(data)
    }
    if (pickup >= 0 && unload < 0 && lot.wood === 3) unload = p
  }
  expect([request, pickup, unload].every((v) => v > 0)).toBe(true)
  expect(request).toBeLessThan(pickup)
  expect(pickup).toBeLessThan(unload)
  expect(lot.finished).toBeGreaterThanOrEqual(siteTime(w.tick, unload))
  expect(lot.finished).toBeLessThanOrEqual(siteTime(w.tick, 24))
  expect(lot.work).toBe(5)
}, 30000)

it('季末来料可当刻从工地出发，跨季接续同一趟且多人只领一次', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, traffic: true })
  advancePhase(w, 0)
  const t = w.towns[0]
  t.housing = { lots: [] }
  registerPlots(t)
  t.eco.stock.木材 = 2
  t.eco.stock.石料 = 1
  planHousing(w)
  const shift = t.housing.shift!,
    lot = t.housing.lots.find((l) => l.plot === shift.plot)!
  for (let p = 1; p < 23; p++) housingBeat(w, p, () => -1)
  expect([lot.wood, lot.stone, lot.work]).toEqual([2, 1, 0])
  t.eco.stock.木材 = 1
  expect(housingDue(w, 23)).toBe(true)
  housingBeat(w, 23, () => -1)
  const movers = shift.workers.filter((a) => a.runs!.at(-1)?.request)
  expect(movers).toHaveLength(1)
  const a = movers[0],
    person = t.people.alive.find((p) => p.id === a.person)!,
    layout = cityPlan(w, t)
  housingBeat(w, 24, () => -1)
  const before = citizenMotion(w, t, layout, person, 24)
  expect(before.moving).toBe(true)
  w.tick++
  planHousing(w)
  const after = citizenMotion(w, t, layout, person, 0)
  expect([after.x, after.y, after.label]).toEqual([before.x, before.y, before.label])
  for (let phase = 1; phase <= 12; phase++) {
    housingBeat(w, phase, () => -1)
    expect(
      lot.wood +
        t.eco.stock.木材 +
        shift.workers.reduce((n, b) => {
          const m = b.runs!.at(-1)!
          return n + (m.to === '工地' && !m.received ? m.wood : 0)
        }, 0),
    ).toBe(3)
  }
  expect(lot.work).toBe(5)
  expect(lot.finished).toBeDefined()
})

it('原班组缺席时只召真正空闲的在家成年人，候补从本人院门出发且材料不被提前扣走', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, traffic: true })
  advancePhase(w, 0)
  const t = w.towns[0],
    city = w.industry.cities[t.id]
  const person = t.people.alive.find((p) => p.age >= 64)!
  w.landUse = []
  delete t.streetExits
  t.housing = { lots: [] }
  registerPlots(t)
  const lot = t.housing.lots[0]
  const shift: NonNullable<NonNullable<typeof t.housing>['shift']> = {
    tick: w.tick,
    plot: lot.plot,
    workers: [],
  }
  t.housing.shift = shift
  lot.wood = 2
  lot.stone = 1
  t.eco.stock.木材 = 1
  // All adults are already on the street crew. Once this person's shift
  // ends, their ordinary location is the family courtyard at beat 20.
  city.shift = { tick: w.tick, project: 0, people: t.people.alive.map((p) => p.id), jobs: [] }
  housingBeat(w, 19, () => -1)
  expect(shift.workers).toHaveLength(0)
  city.shift.people = city.shift.people.filter((id) => id !== person.id)
  const layout = cityPlan(w, t)
  const before = citizenMotion(w, t, layout, person, 19.99999)
  housingBeat(w, 20, () => -1)
  const after = citizenMotion(w, t, layout, person, 20)
  expect(shift.workers.map((a) => a.person)).toEqual([person.id])
  expect(after.label).toBe('从家去公仓补领建材')
  expect(Math.hypot(before.x - after.x, before.y - after.y)).toBeLessThan(0.001)
  expect(t.eco.stock.木材).toBe(1)
  for (let p = 21; p <= 23; p++) housingBeat(w, p, () => -1)
  expect(shift.workers).toHaveLength(1)
  expect(t.eco.stock.木材).toBe(0)
  expect(lot.wood).toBe(2)
  expect(shift.workers[0].runs!.at(-1)).toMatchObject({ from: '公仓', to: '工地', wood: 1 })
})
