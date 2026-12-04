import { describe, it, expect } from 'vitest'
import { create, intervene, replay, step } from './index'
import { annualBudget, transfer, issuance, sumMoney } from './household'
import { upgradePeople } from './people'
import { encode } from './rules'

function scene() {
  const w = create('铜币'),
    t = w.towns[0],
    a = t.people.alive
  w.tick = 4
  const kin = new Map(a.map((p) => [p.id, p]))
  for (const p of a) {
    transfer(w, t, p, null, p.wealth, 6)
    p.earned = p.spent = 0
    p.journal = []
  }
  return { w, t, a, kin }
}
describe('城内铜币与家庭预算', () => {
  it('公账不足按比例发放，缺口不会变成新钱或重复给付', () => {
    const { w, t, a, kin } = scene()
    w.towns[1].people.bank += t.people.bank - 3
    t.people.bank = 3
    a[0].claim = 4
    a[1].claim = 8
    annualBudget(w, t, kin)
    expect([a[0].wealth, a[1].wealth, t.people.bank]).toEqual([1, 2, 0])
    expect([a[0].claim, a[1].claim]).toEqual([0, 0])
    expect(t.people.budget).toMatchObject({ due: 12, paid: 3 })
    expect(a[0].journal).toEqual([4, 1, -1, 5])
    expect(sumMoney(w)).toBe(issuance * w.setup.start)
  })
  it('支援用于购药，药与钱实际转移，学费增加导师收入，不扣口粮', () => {
    const { w, t, a, kin } = scene()
    const [mentor, student] = a
    const child = a.find((p) => p.age < 64)!
    transfer(w, t, null, mentor, 18, 5)
    transfer(w, t, null, student, 10, 5)
    child.mother = mentor.id
    child.health = 72
    student.job = mentor.job
    student.traits[2] = 99
    mentor.skill = 24
    t.eco.stock.草药 = 1
    const food = t.food
    annualBudget(w, t, kin)
    expect(t.people.budget).toMatchObject({ supported: 4, tuition: 3, bought: 3 })
    expect([mentor.wealth, student.wealth, child.wealth]).toEqual([17, 7, 1])
    expect([student.skill, child.health, t.eco.stock.草药, t.food]).toEqual([2, 84, 0, food])
    expect(sumMoney(w)).toBe(issuance * w.setup.start)
  })
  it('富裕盟城按实际缺口拨款，不足时仍留足本城每人20枚的储备', () => {
    const { w, t, a, kin } = scene(),
      donor = w.towns[1]
    donor.polity.nation = t.polity.nation
    w.towns[2].people.bank += t.people.bank + donor.people.bank - 20 * donor.pop - 6
    donor.people.bank = 20 * donor.pop + 6
    t.people.bank = 0
    a[0].claim = 10
    annualBudget(w, t, kin)
    expect(t.people.budget).toMatchObject({ grant: 6, paid: 6, donor: 1 })
    expect(donor.people.bank).toBe(20 * donor.pop)
    expect(sumMoney(w)).toBe(issuance * w.setup.start)
  })
  it('有亲人时继承，无在世继承人归公，疫病清村和外来安置守恒', () => {
    const { w, t, a } = scene(),
      p = a[0],
      q = a[1]
    transfer(w, t, null, p, 1000, 5)
    p.grownChild = q.id
    p.age = p.life - 1
    step(w)
    // Inheritance is settled before the street may hire or enrol the heir.
    expect(q.journal.slice(0, 4)).toEqual([5, 1000, p.id, 3])
    const other = q.journal.slice(4)
    for (let i = 3; i < other.length; i += 4) expect([13, 14, 15, 16]).toContain(other[i])
    expect(q.wealth).toBe(1000 + other.filter((_, i) => i % 4 === 1).reduce((n, v) => n + v, 0))
    while (t.pop) intervene(w, { power: '疫病', town: t.id })
    const bank = t.people.bank
    intervene(w, { power: '迁入', town: t.id })
    expect(t.people.bank + t.people.alive.reduce((s, r) => s + r.wealth, 0)).toBe(bank)
    expect(sumMoney(w)).toBe(issuance * w.setup.start)
  })
  it('旧档折算按现有人口分配，极少人口和全空世界仍无余数丢失', () => {
    for (const n of [0, 1, 7, 100]) {
      const w = create('折算')
      for (const t of w.towns) {
        t.people.alive = t.people.alive.slice(0, Math.max(0, n - 25 * t.id))
        t.pop = t.people.alive.length
        for (const p of t.people.alive) p.wealth = 100
      }
      for (const t of w.towns) upgradePeople(w, t)
      expect(sumMoney(w)).toBe(issuance * w.setup.start)
      expect(w.towns.every((t) => t.people.bank >= 0)).toBe(true)
    }
  })
  it('拓殖、迁徙、继承和年度议政后总量及春季对账一致，可完整回放', () => {
    const w = create()
    for (let i = 0; i < 480; i++) {
      step(w)
      expect(sumMoney(w)).toBe(issuance * w.setup.start)
      for (const t of w.towns) {
        const b = t.people.budget
        if (t.people.bank < 0 || b.before + b.dues + b.bought + b.grant - b.paid - b.relief !== b.after)
          throw Error('公账未平')
        for (const p of t.people.alive)
          if (p.wealth < 0 || p.journal.length > 20 || p.journal.length % 4 !== 0) throw Error('个人账异常')
      }
    }
    expect(w.towns.length).toBeGreaterThan(4)
    expect(encode(replay(encode(w)))).toEqual(encode(w))
  }, 15000)
})
