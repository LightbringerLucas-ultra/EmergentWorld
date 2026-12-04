import { it, expect } from 'vitest'
import { create, step, intervene, replay } from './index'
import { defaults, encode } from './rules'
import { sumMoney, sumGold } from './household'
import { offworld, orbitalPeople } from './orbit'

it.each(['光帆', '灵航'] as const)(
  '双星 %s：停电、自治、发射、定居、贸易与独立守恒',
  (drive) => {
    const w = create('AURORA-01', { ...defaults, drive })
    const copper = sumMoney(w),
      gold = sumGold(w),
      o = w.orbit
    for (let i = 0; i < 400 && !o.flights.length; i++) step(w)
    expect(o.mode).toBe(drive)
    const f = o.flights[0],
      p = w.towns[o.port],
      ids = f.people.map((r) => r.id)
    expect(ids.length).toBeGreaterThanOrEqual(6)
    expect(p.people.alive.some((r) => ids.includes(r.id))).toBe(false)
    const c = o.seat[p.id]
    expect(c.votes.length).toBe(c.seats.reduce((a, b) => a + b))
    expect(c.policy).not.toBe('')
    const alt = replay(JSON.parse(JSON.stringify(encode(w))))
    expect(alt.orbit).toEqual(o)
    intervene(alt, { town: p.id, power: '磁暴' })
    step(alt)
    expect(alt.towns[p.id].eco.active).toBe(0)
    expect(alt.orbit.charge).toBe(0)
    intervene(alt, { town: p.id, power: '复电' })
    step(alt)
    expect(alt.towns[p.id].eco.active).toBeGreaterThan(0)
    expect(alt.orbit.charge).toBeGreaterThan(0)
    intervene(alt, { town: p.id, power: '封航' })
    while (alt.tick < f.due + 32) step(alt)
    expect(alt.orbit.colony).toBeTruthy()
    expect(alt.orbit.voyages).toBe(1)
    intervene(alt, { town: p.id, power: '通航' })
    for (let j = 0; j < 80; j++) step(alt)
    expect(alt.orbit.trade).toBeGreaterThan(0)
    while (w.tick < f.due) {
      expect(f.food).toBe(ids.length * (2 + f.due - w.tick))
      step(w)
    }
    expect(o.colony!.people.alive.map((r) => r.id).sort()).toEqual(ids.sort())
    expect(o.colony!.food).toBe(ids.length * 2)
    for (; w.tick < 550; step(w)) {
      const all = [
        ...w.towns.flatMap((t) => t.people.alive),
        ...w.trips.flatMap((r) => r.people),
        ...orbitalPeople(w),
      ]
      expect(new Set(all.map((p) => p.id)).size).toBe(all.length)
      expect(orbitalPeople(w).length).toBe(offworld(w))
      expect(sumMoney(w)).toBe(copper)
      expect(sumGold(w)).toBe(gold)
    }
    expect(new Set(o.blocks.map((b) => b.type)).size).toBe(5)
    expect(o.colony!.people.births).toBeGreaterThan(0)
    expect(o.imports * o.sold).toBeGreaterThan(0)
    expect(o.independent).toBe(true)
    expect(o.poll!.votes.filter((v) => v.yes)).toHaveLength(o.poll!.yes)
    expect(replay(encode(w)).orbit).toEqual(o)
  },
  30000,
)

it('禁魔与灵航限制冲突，拒绝误导性开局', () => {
  expect(() => create('S', { ...defaults, magic: false, drive: '灵航' })).toThrow()
})
