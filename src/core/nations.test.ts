import { describe, expect, it } from 'vitest'
import { create, step } from './index'
import { attach, nations, support, succession } from './nations'
import { nationInfo, unionName } from './names'
import { politics } from './polity'
import { maxTowns, type Emit, type Log } from './types'

function setup() {
  const w = create(),
    logs: Log[] = []
  const emit: Emit = (t, kind, text, cause, _long, parents = []) => {
    const id = w.nextId++
    logs.push({ id, town: t.id, kind, text, cause, tick: w.tick, parents })
    return id
  }
  const [a, b, c, d] = w.towns
  return { w, a, b, c, d, emit, logs }
}

describe('国家疆域', () => {
  it('空城、手动复居与迁徙复居均只提交一次国家变动', () => {
    const { w, a, b, emit, logs } = setup()
    attach(w, a, b, emit)
    b.pop = 0
    succession(w, emit)
    succession(w, emit)
    expect(b.polity.nation).toBe(b.id)
    b.pop = 10
    succession(w, emit)
    succession(w, emit)
    expect(logs.map((e) => e.kind)).toEqual(['建国', '废城', '复居'])
    b.pop = 0
    succession(w, emit)
    b.pop = 10
    attach(w, a, b, emit)
    succession(w, emit)
    expect(logs.map((e) => e.kind)).toEqual(['建国', '废城', '复居', '废城', '建国'])
    a.pop = 0
    succession(w, (town, kind, ...rest) => {
      expect(kind).toBe('迁都')
      expect(town.polity.nation).toBe(b.id)
      return emit(town, kind, ...rest)
    })
  })
  it('成员城可扩张疆域，春季粮援和防务支援改变实际库存和动员力', () => {
    const { w, a, b, c, d, emit, logs } = setup()
    attach(w, a, b, emit)
    attach(w, b, c, emit)
    expect(c.polity.nation).toBe(a.id)
    expect(nationInfo(w, b).members).toEqual([a, b, c])
    expect(unionName(w, c)).toBe(a.name + '联邦')
    expect(logs.map((l) => l.kind)).toEqual(['建国', '扩张'])
    a.food = 2 * a.pop + 5
    c.food = 2 * c.pop + 12
    b.food = 0
    d.food = 0
    const food = w.towns.reduce((sum, t) => sum + t.food, 0)
    nations(w, emit)
    expect(b.food).toBe(17)
    expect(d.food).toBe(0)
    expect(w.towns.reduce((sum, t) => sum + t.food, 0)).toBe(food)
    expect(w.towns.reduce((sum, t) => sum + t.polity.aid, 0)).toBe(0)
    expect(b.polity.aidTrust).toBeGreaterThan(0)
    expect(support(w, b)).toBeGreaterThan(0)
    expect(support(w, d)).toBe(0)
    // Domestic negotiations cannot become frontier conflict.
    a.polity.relations[b.id] = b.polity.relations[a.id] = -90
    w.tick = 4
    politics(w, emit)
    expect(a.polity.relations[b.id]).toBeGreaterThan(0)
    expect(b.polity.conflicts).toBe(0)
  })
  it('边境两城可以代表各自国家促成整体合并', () => {
    const { w, a, b, c, d, emit, logs } = setup()
    for (const t of w.towns) t.era = 2
    attach(w, a, b, emit)
    attach(w, c, d, emit)
    b.polity.relations[d.id] = d.polity.relations[b.id] = 100
    const nationalIds = [a.polity.union, c.polity.union]
    w.tick = 4
    nations(w, emit)
    expect(w.towns.every((t) => t.polity.nation === a.id)).toBe(true)
    expect(logs.at(-1)?.parents).toEqual(expect.arrayContaining(nationalIds))
    expect(logs.at(-1)?.kind).toBe('扩张')
  })
  it('遥远邻城组团脱离，近都城保留归属，原都消亡则迁都', () => {
    const { w, a, b, c, d, emit, logs } = setup()
    a.x = 20
    a.y = 20
    b.x = 245
    b.y = 235
    c.x = 230
    c.y = 229
    d.x = 27
    d.y = 30
    for (const town of [b, c, d]) {
      attach(w, a, town, emit)
      town.era = 2
    }
    for (let y = 1; y <= 17; y++) {
      w.tick = y * 4
      nations(w, emit)
    }
    expect(w.towns.every((t) => t.polity.nation === a.id)).toBe(true)
    w.tick += 4
    nations(w, emit)
    expect(b.polity.nation).toBe(c.polity.nation)
    expect(b.polity.nation).not.toBe(a.id)
    expect(d.polity.nation).toBe(a.id)
    expect(logs.at(-1)?.kind).toBe('分裂')
    expect(b.polity.rifts[d.id]).toBe(1)
    a.pop = 0
    w.tick += 4
    nations(w, emit)
    expect(d.polity.nation).toBe(d.id)
    expect(logs.at(-1)?.kind).toBe('迁都')
    expect(unionName(w, d)).toBe(d.name + '城邦')
    expect(nationInfo(w, a).status).toBe('已废弃')
  })
  it('无干预的千年史包含扩张和分裂，各城归属和全国公库一致', () => {
    const w = create()
    for (let i = 0; i < 4000; i++) {
      step(w)
      if (w.tick % 40) continue
      const enRoute = [...w.trips, ...w.orbit.flights].reduce(
        (sum, t) => sum + t.cash,
        w.orbit.colony?.eco.cash ?? 0,
      )
      expect(w.towns.reduce((sum, t) => sum + t.eco.cash, enRoute)).toBe(960)
      for (const t of w.towns) {
        const p = t.polity
        const seat = w.towns[p.nation]
        if (t.pop) expect(seat.pop).toBeGreaterThan(0)
        expect(seat.polity.nation).toBe(seat.id)
        expect(p.loyalty).toBeGreaterThanOrEqual(0)
        expect(p.loyalty).toBeLessThanOrEqual(100)
        expect(p.contacts.length).toBe(maxTowns)
      }
    }
    const events = w.history.map((e) => e.kind)
    expect(events).toEqual(expect.arrayContaining(['建国', '扩张', '分裂']))
    expect(w.polls.some((p) => p.yes && p.no)).toBe(true)
    for (const split of w.history.filter((e) => e.kind === '分裂')) {
      expect(w.polls.some((p) => p.passed && p.town === split.town && split.parents.includes(p.id))).toBe(
        true,
      )
    }
    expect(w.towns.length).toBeGreaterThan(4)
  }, 20000)
})
