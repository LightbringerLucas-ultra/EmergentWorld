import { it, expect } from 'vitest'
import { create, intervene, step, replay } from './index'
import { encode, defaults } from './rules'
import { issuance, sumMoney, processBatches } from './people'
import { ongoing } from './plans'
import { politics } from './polity'

it('两种干预均可跨季查看实际人数，中途重演和结案记录一致', () => {
  const w = create(undefined, { ...defaults, progressive: true }),
    [a, b] = w.towns
  intervene(w, { town: a.id, power: '迁入', species: '森灵' })
  intervene(w, { town: b.id, power: '疫病' })
  const move = ongoing(w, 0, '迁入')!,
    loss = ongoing(w, 1, '疫病')!
  const money = issuance * w.setup.start
  const initial = new Set(a.people.alive.map((p) => p.id))
  expect(a.pop + b.pop).toBe(50)
  const before = encode(w)
  expect(() => intervene(w, { town: 1, power: '疫病' })).toThrow()
  expect(encode(w)).toEqual(before)
  for (let k = 1; k <= 4; k++) {
    step(w)
    expect(move.batch!.done).toBe(Math.floor((10 * k) / 4))
    expect(loss.batch!.done).toBe(Math.floor((7 * k) / 4))
    expect(loss.notes!.at(-1)!.tick).toBe(k)
    expect(sumMoney(w)).toBe(money)
    if (k === 2 || k === 4) expect(encode(replay(encode(w)))).toEqual(encode(w))
  }
  expect(
    a.people.alive.filter((p) => !initial.has(p.id) && p.age >= 64 && p.species === '森灵'),
  ).toHaveLength(10)
  expect(b.people.dead.filter((p) => p.cause === '疫病')).toHaveLength(7)
  expect(move.end).toBe(4)
  expect(loss.end).toBe(4)
})
it('满员时不再落户；空城可逐季复居', () => {
  const w = create(undefined, { ...defaults, progressive: true }),
    t = w.towns[0]
  intervene(w, { town: 0, power: '迁入' })
  const p = ongoing(w, 0, '迁入')!
  w.towns[1].pop = w.setup.limit
  for (let i = 0; i < 4; i++) {
    w.tick++
    processBatches(w, () => 0)
  }
  expect(p.result).toContain('未落户 10 人')
  const old = create(),
    city = old.towns[0]
  while (city.pop) intervene(old, { town: 0, power: '疫病' })
  intervene(old, { town: 0, power: '启用进程' })
  intervene(old, { town: 0, power: '迁入' })
  expect(city.pop).toBe(0)
  step(old)
  expect(city.pop).toBe(2)
  expect(t.pop).toBe(25)
})
it('自然疫病登记灾害事件，启动时不立即移除居民', () => {
  const w = create(undefined, { ...defaults, progressive: true })
  const t = w.towns[0]
  for (let i = 1; i < 250 && !ongoing(w, 0, '疫病'); i++) {
    t.polity.risk = 100
    w.tick = i * 4
    politics(w, () => w.nextId++)
  }
  const p = ongoing(w, 0, '疫病')!
  expect(p.id).toBe(t.polity.crisis)
  expect(t.people.losses).toBe(0)
  w.tick++
  processBatches(w, () => w.nextId++)
  expect(t.people.losses).toBe(1)
})
