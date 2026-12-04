import { describe, expect, it } from 'vitest'
import { create, step } from './index'
import { defaults } from './rules'
import type { Emit, Labor } from './types'
import { checkEco, develop, discoveries, gift, goods, initEco, produce, requirements, trade } from './economy'
import { initPolity } from './polity'
import { sumGold } from './household'

const idle: Labor = { 采集: 0, 生产: 0, 贸易: 0, 研究: 0, 守护: 0 }
const silent: Emit = () => 0

describe('regional economy', () => {
  it('满仓田地兼作纤维，保留当季需求与冬储', () => {
    const w = create(),
      t = w.towns[0]
    t.food = Math.max(t.capacity, t.pop) * 4
    const start = t.food
    t.eco.tech.耕作 = 0
    t.eco.stock.纤维 = 0
    produce(w, t, { ...idle, 采集: 100 }, silent)
    expect(t.eco.foodNote).toContain('按仓容减种')
    expect(t.eco.stock.纤维).toBeGreaterThan(Math.ceil(100 / 6))
    expect(t.food - t.need).toBe(start)
  })
  it('违约后无收入不能靠等待恢复信用，有偿出口才能恢复', () => {
    const w = create(),
      [a, b] = w.towns
    a.eco.credit = 35
    for (const t of w.towns) t.food = t.need = t.pop
    w.tick = 160
    trade(w, silent)
    expect(a.eco.credit).toBe(35)
    a.food = 2 * a.pop + 10
    a.eco.shipping = 10
    b.food = 0
    trade(w, silent)
    expect(a.eco.credit).toBeGreaterThan(35)
  })
  it('does not mint founders’ money and scales creditor eligibility as new cities join', () => {
    const w = create()
    for (let i = 4; i < 8; i++) {
      const t = { ...w.towns[0], id: i }
      t.eco = initEco(w, t)
      t.polity = initPolity(w, t)
      expect(t.eco.cash).toBe(0)
      w.towns.push(t)
    }
    for (const t of w.towns) {
      t.eco.cash = t.id < 2 ? 0 : 160
      t.food = t.need = t.pop
    }
    const buyer = w.towns[0],
      seller = w.towns[7]
    buyer.food = 0
    seller.food = 2 * seller.pop + 10
    seller.eco.shipping = 10
    buyer.polity.relations[7] = seller.polity.relations[0] = 35
    buyer.polity.contacts[7] = seller.polity.contacts[0] = 3
    trade(w, silent)
    expect(buyer.eco.loan?.bank).toBe(7)
    expect(buyer.food).toBe(10)
    expect(
      w.towns.reduce(
        (n, t) => n + t.eco.cash,
        w.trips.reduce((s, r) => s + r.cash, 0),
      ),
    ).toBe(960)
  })
  it.each([true, false])('progresses without interventions, magic=%s', (magic) => {
    const w = create('AURORA-01', { ...defaults, magic })
    const phases = new Set([0])
    for (let i = 0; i < 600; i++) {
      step(w)
      for (const t of w.towns) {
        checkEco(w, t)
        phases.add(t.era)
      }
    }
    expect(phases).toEqual(new Set([0, 1, 2, 3, 4]))
    expect(w.towns.some((t) => t.machines > 1)).toBe(true)
    expect(w.towns.some((t) => t.eco.tech['灵能机'] !== undefined)).toBe(magic)
    expect(sumGold(w)).toBe(960)
    const tech = w.history.filter((e) => e.kind === '科技')
    for (const t of w.towns.filter((t) => t.era === 4)) {
      const milestone = tech.find((e) => e.id === t.eco.tech['机械生命'])!
      expect(milestone.parents).toContain(t.eco.tech['电子计算'])
    }
  })

  it('requires all materials and spends them only on success', () => {
    const w = create(),
      t = w.towns[0],
      e = t.eco
    e.knowledge = 900
    e.stock.木材 = 8
    e.stock.纤维 = 3
    expect(requirements(t, discoveries[0])).toEqual(['石料 5'])
    for (let i = 0; i < 100; i++) develop(w, t, silent)
    expect(t.era).toBe(0)
    expect(e.knowledge).toBe(900)
    expect(e.stock.木材).toBe(8)
    e.stock.石料 = 5
    develop(w, t, silent)
    expect(t.era).toBe(1)
    expect(e.tech.耕作).toBe(0)
    expect(e.knowledge).toBe(882)
    expect(e.stock.木材).toBe(0)
  })

  it('honors embargo, transport limits and treasury and goods conservation', () => {
    const w = create(),
      [a, b] = w.towns
    for (const t of w.towns) t.need = t.food = t.pop
    a.food = 0
    b.food = 2 * b.need + 5
    b.eco.shipping = 3
    a.polity.relations[b.id] = -51
    const totals = () => [
      w.towns.reduce((sum, t) => sum + t.food, 0),
      ...goods.map((k) => w.towns.reduce((sum, t) => sum + t.eco.stock[k], 0)),
      w.towns.reduce((sum, t) => sum + t.eco.cash, 0),
    ]
    const before = totals()
    trade(w, silent)
    expect(a.food).toBe(0)
    a.polity.relations[b.id] = -50
    trade(w, silent)
    expect(a.food).toBe(3)
    expect(a.eco.deals[0].price).toBe(2)
    expect(b.eco.deals[0].quantity).toBe(-3)
    expect(b.polity.contacts[0]).toEqual(a.polity.contacts[1])
    expect(totals()).toEqual(before)
  })

  it('restores wildlife but never replenishes exhausted geology without a gift', () => {
    const w = create(),
      t = w.towns[0],
      e = t.eco
    e.ore = 0
    e.trees = 0
    e.animals = 2
    // A single breeding pair needs several well-fed seasons to have a fawn.
    for (let i = 0; i < 8; i++) {
      w.tick++
      produce(w, t, { ...idle, 生产: 8 }, silent)
    }
    expect(e.trees).toBeGreaterThan(0)
    expect(e.animals).toBeGreaterThan(2)
    expect(e.stock.矿石).toBe(0)
    gift(w, t, '矿脉')
    produce(w, t, { ...idle, 生产: 8 }, silent)
    expect(e.ore + e.stock.矿石).toBe(360)
    expect(e.stock.矿石).toBe(4)
  })

  it('switches tasks and sleeps when energy runs out', () => {
    const w = create(),
      t = w.towns[0],
      e = t.eco
    e.units.push({ born: 0, task: '休眠', wear: 0, id: 1 })
    t.machines = 1
    t.food = 0
    e.stock.能量 = 1
    produce(w, t, idle, silent)
    expect(e.units[0].task).toBe('农务')
    expect(t.harvest).toBe(5)
    expect(e.stock.能量).toBe(0)
    produce(w, t, idle, silent)
    expect(e.units[0].task).toBe('休眠')
    expect(t.harvest).toBe(0)
    t.food = t.pop
    e.tech.蒸汽动力 = 0
    e.stock.煤炭 = 2
    produce(w, t, idle, silent)
    expect(e.units[0].task).toBe('制造')
    expect(e.generated).toBe(16)
    expect(e.stock.能量).toBe(15)
  })

  it('trades and recycles in the tenth century without creating money', () => {
    const w = create()
    const total = () => w.towns.reduce((n, t) => n + t.polity.contacts.reduce((a, b) => a + b, 0), 0)
    for (let i = 0; i < 3600; i++) step(w)
    const count = total()
    const assembled = w.towns.reduce((n, t) => n + t.eco.assembled, 0)
    for (let i = 0; i < 400; i++) step(w)
    expect(total()).toBeGreaterThan(count)
    expect(w.towns.reduce((n, t) => n + t.eco.assembled, 0)).toBeGreaterThan(assembled)
    expect(sumGold(w)).toBe(960)
    for (const t of w.towns) checkEco(w, t)
    const designs = w.history.filter((x) => x.kind === '发明')
    expect(designs.length).toBeGreaterThan(0)
    for (const event of designs) expect(event.parents.every((id) => id < event.id)).toBe(true)
  }, 20000)

  it('selects component recipes by local stocks and applies their yield bonus', () => {
    const w = create(),
      t = w.towns[0],
      e = t.eco
    e.knowledge = 64
    e.tech = { 耕作: 0, 文字: 0 }
    e.stock.木材 = 18
    e.stock.纤维 = 8
    e.stock.石料 = 6
    develop(w, t, silent)
    expect(e.inventions.水车?.name).toBe('石制水车')
    expect(e.stock.石料).toBe(0)
    expect(e.knowledge).toBe(0)
    const control = structuredClone(t)
    control.eco.inventions = {}
    const workers = { ...idle, 采集: 30 }
    produce({ ...w }, control, workers, silent)
    produce(w, t, workers, silent)
    expect(t.harvest).toBeGreaterThan(control.harvest)
  })

  it('reclaims all six metal inputs using a recycling furnace', () => {
    const w = create(),
      t = w.towns[0],
      e = t.eco
    t.machines = e.assembled = 1
    e.units = [{ id: 1, wear: 320, task: '演算', born: 0 }]
    e.inventions.回收炉 = { material: '石料', name: '石制回收炉', id: 0 }
    e.stock.金属 = 119
    const ore = e.ore
    produce(w, t, idle, silent)
    expect(e.stock.金属).toBe(120)
    expect(e.ore - ore).toBe(5)
    expect(t.machines).toBe(0)
    expect(e.retired).toBe(1)
  })

  it.each([true, false])('settles a four-year trade loan, solvent=%s', (solvent) => {
    const w = create(),
      [a, b] = w.towns
    const emit: Emit = () => w.nextId++
    for (const t of w.towns) t.need = t.food = t.pop
    a.food = a.eco.cash = 0
    b.food = 2 * b.pop + 10
    b.eco.shipping = 10
    b.eco.cash = 480
    a.polity.relations[1] = b.polity.relations[0] = 30
    a.polity.contacts[1] = b.polity.contacts[0] = 2
    trade(w, emit)
    expect(a.eco.loan).toMatchObject({ principal: 20, due: 16, rate: 11, total: 23 })
    if (solvent) {
      a.eco.cash += 23
      b.eco.cash -= 23
    }
    w.tick = 16
    trade(w, emit)
    expect(a.eco.loan).toBeNull()
    expect(a.eco.defaults).toBe(solvent ? 0 : 1)
    expect(a.eco.credit).toBe(solvent ? 78 : 35)
    if (!solvent) {
      expect(a.eco.freeze).toBe(112)
      expect(a.polity.relations[1]).toBe(5)
      expect(a.polity.unity).toBeLessThan(28)
      expect(a.eco.crisisId).toBeGreaterThan(0)
    }
    expect(
      w.towns.reduce(
        (n, t) => n + t.eco.cash,
        w.trips.reduce((s, r) => s + r.cash, 0),
      ),
    ).toBe(960)
  })
})
