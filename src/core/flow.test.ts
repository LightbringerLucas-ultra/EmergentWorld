import { expect, it } from 'vitest'
import { create, advancePhase, step, intervene, replay, type World } from './index'
import { encode, defaults } from './rules'
import { sumMoney, sumGold } from './household'
import type { LifeEvents } from './lifeEvents'

const start = () => create('AURORA-01', { ...defaults, flow: true })
function season(w: World, n: number) {
  while (w.tick < n - 1) step(w)
  advancePhase(w, 0)
}
const person = (w: World, id: number) => w.towns[0].people.alive.find((p) => p.id === id)
const wage = (l: LifeEvents) =>
  l.payments.find((p) => p.to.kind === '居民' && p.to.id === 64 && p.reason === '交付报酬')
function identical(w: World, other: World) {
  expect(encode(w)).toEqual(encode(other))
  // Check actual world values and key order, not just the short save hash.
  expect(JSON.stringify(w) === JSON.stringify(other)).toBe(true)
}

it('预测不影响余额或人口，按城分刻兑现出生与报酬', () => {
  const w = start()
  expect([w.tick, w.flow!.phase]).toEqual([0, 24])
  season(w, 4)
  const plan = structuredClone(w.flow!.plan!)
  expect(wage(plan)).toMatchObject({ at: 16, amount: 8, unit: '铜' })
  expect(plan.births.map((b) => [b.at, b.child.id])).toEqual([
    [16, 832],
    [17, 833],
    [18, 834],
    [19, 835],
  ])
  for (const phase of [0, 8, 12, 15]) {
    advancePhase(w, phase)
    expect(person(w, 64)!.wealth).toBe(15)
    expect(wage(w.life!)).toBeUndefined()
    expect(w.life!.births).toHaveLength(0)
    expect(person(w, 832)).toBeUndefined()
    expect(w.towns[0].pop).toBe(25)
    expect(w.flow!.plan).toEqual(plan)
  }
  for (const phase of [16, 17, 18, 19]) {
    advancePhase(w, phase)
    expect(wage(w.life!)).toEqual(wage(plan))
    expect(person(w, 64)!.wealth).toBe(23)
    expect(w.towns[0].pop).toBe(26)
    expect(person(w, 832)?.age).toBe(0)
    expect(w.life!.births.map((b) => b.child.id)).toEqual(
      plan.births.slice(0, phase - 15).map((b) => b.child.id),
    )
    expect(sumMoney(w)).toBe(64_000)
  }
  advancePhase(w, 24)
  expect(w.life).toEqual(plan)
  expect(w.flow!.plan).toBeUndefined()
})

it('自然离世和遗产在同一刻发生；疫病按第22刻处理', () => {
  const w = start()
  season(w, 48)
  const plan = w.flow!.plan!
  const inherited = (l: LifeEvents) => l.payments.filter((p) => p.reason === '继承' && p.from.id === 320)
  const death = plan.deaths.find((d) => d.person.id === 320)!
  expect([death.at, death.cause]).toEqual([16, '年老'])
  expect(inherited(plan)).toHaveLength(1)
  expect(inherited(plan)[0]).toMatchObject({ at: 16, amount: 31, to: { kind: '公账' } })
  advancePhase(w, 15)
  expect(person(w, 320)!.wealth).toBe(31)
  expect(inherited(w.life!)).toHaveLength(0)
  expect(w.life!.deaths).not.toContainEqual(death)
  const before = w.towns[0].people.losses
  advancePhase(w, 16)
  expect(person(w, 320)).toBeUndefined()
  expect(w.life!.deaths).toContainEqual(death)
  expect(w.towns[0].people.losses).toBe(before + 1)
  expect(inherited(w.life!)).toEqual(inherited(plan))
  advancePhase(w, 24)
  expect(w.life).toEqual(plan)
  const epidemic = start()
  intervene(epidemic, { town: 0, power: '疫病' })
  advancePhase(epidemic, 21)
  const predicted = epidemic.flow!.plan!.deaths[0]
  expect(predicted).toMatchObject({ at: 22, cause: '疫病', person: { id: 608 } })
  expect(person(epidemic, 608)).toBeDefined()
  expect(epidemic.life!.deaths).toHaveLength(0)
  advancePhase(epidemic, 22)
  expect(person(epidemic, 608)).toBeUndefined()
  expect(epidemic.towns[0].pop).toBe(24)
  expect(epidemic.life!.deaths).toEqual([predicted])
})

it('第15刻指派改写未到账的报酬，之后干预保留已发生的交易，可在各刻存档重演', () => {
  const w = start()
  season(w, 4)
  advancePhase(w, 15)
  expect(wage(w.flow!.plan!)?.amount).toBe(8)
  const before = encode(w)
  intervene(w, { town: 0, person: 64, job: '生产', power: '指派' })
  expect(w.actions.at(-1)).toMatchObject({ tick: 4, phase: 15 })
  expect(wage(w.flow!.plan!)?.amount).toBe(4)
  expect(person(w, 64)!.wealth).toBe(15)
  identical(w, replay(encode(w)))
  advancePhase(w, 16)
  expect(wage(w.life!)?.amount).toBe(4)
  expect(person(w, 64)!.wealth).toBe(19)
  intervene(w, { town: 1, power: '赐粮' })
  expect(wage(w.flow!.plan!)?.amount).toBe(4)
  identical(w, replay(encode(w)))
  const actual = w.flow!.plan!
  step(w)
  expect(w.life).toEqual(actual)
  identical(w, replay(encode(w)))
  const alternative = replay(before)
  step(alternative)
  expect(person(alternative, 64)!.wealth).toBe(23)
})

it('多季混合跳刻、逐刻和整季推进的完整世界相同，非法倒退不改状态', () => {
  const fast = start(),
    one = start(),
    groups = start()
  for (const w of [fast, one, groups]) {
    for (const power of ['争端', '断交'] as const) intervene(w, { town: 0, power, target: 2 })
    intervene(w, { town: 0, power: '造山', x: 54, y: 110 })
  }
  for (let i = 0; i < 24; i++) {
    step(fast)
    for (let k = 0; k <= 24; k++) advancePhase(one, k)
    const points = [[0, 1, 6, 12, 12, 17, 24], [3, 8, 20, 24], [8, 18, 22, 23, 24], [24]][i % 4]
    for (const phase of points) advancePhase(groups, phase)
    expect([groups.tick, groups.flow!.phase]).toEqual([i + 1, 24])
    identical(fast, one)
    identical(fast, groups)
    expect([sumGold(one), sumMoney(one)]).toEqual([960, 64_000])
  }
  advancePhase(groups, 13)
  const saved = encode(groups)
  for (const bad of [-1, 0, 12, 13.5, 25, NaN]) expect(() => advancePhase(groups, bad)).toThrow()
  expect(encode(groups)).toEqual(saved)
  identical(groups, replay(saved))
})
