import { describe, it, expect } from 'vitest'
import { create, intervene, step, replay, type World } from './index'
import { encode, recipe } from './rules'
import { embargo, fulfill, intention, social } from './social'
import { traceLife } from './biography'
import { sumMoney, issuance } from './household'
import { countVotes } from './referendum'
import { localSpace } from './people'
function until(w: World, n: number) {
  while (w.tick < n) step(w)
}
describe('社团与外交', () => {
  it('资源争夺世界可自主爆发跨季战事、易帜、分会和重建', () => {
    const start = create()
    const w = create(start.seed, { ...start.setup, rivalry: true })
    until(w, 1200)
    expect(w.actions).toEqual([])
    expect(w.history.some((e) => e.kind === '外交' && e.cause.includes('资源争夺'))).toBe(true)
    for (const kind of ['战事', '停战', '易帜', '重建'])
      expect(w.history.some((e) => e.kind === kind)).toBe(true)
    expect(w.society.guilds.some((g) => g.root >= 0)).toBe(true)
    expect(w.society.cases.length).toBeLessThanOrEqual(24)
    expect(sumMoney(w)).toBe(issuance * w.setup.start)
  })
  it('同一场边境争端分支可和解，也可持续战事、易帜并重建，全程资金守恒', () => {
    const w = create()
    for (let i = 0; i < 2; i++) intervene(w, { town: 0, power: '迁入' })
    intervene(w, { town: 0, power: '争端', target: 1 })
    const branch = replay(encode(w)),
      [a, b] = w.towns,
      c = w.society.cases[0]
    const food = a.food + b.food
    intervene(branch, { town: 0, power: '接济', target: 1 })
    expect(branch.towns[0].food + branch.towns[1].food).toBe(food)
    step(branch)
    expect(branch.society.cases[0]).toMatchObject({ stage: '结束', gift: 7, transfer: 0 })
    expect(branch.towns[0].polity.nation).not.toBe(branch.towns[1].polity.nation)
    intervene(w, { town: 0, power: '断交', target: 1 })
    expect(embargo(w, a, b)).toBe(true)
    until(w, 4)
    expect(c.stage).toBe('战事')
    until(w, 11)
    expect(c.stage).toBe('战事')
    until(w, 12)
    expect(c.stage).toBe('重建')
    expect(c.flag).toBeGreaterThan(c.id)
    expect(w.history.find((e) => e.id === c.flag)?.borders).toBeTruthy()
    expect(c.transfer).toBeGreaterThan(0)
    expect(a.polity.nation).toBe(b.polity.nation)
    expect(embargo(w, a, b)).toBe(false)
    until(w, 20)
    expect(c.stage).toBe('结束')
    expect(c.sides[0].wood + c.sides[1].wood).toBeGreaterThan(0)
    expect(w.towns.reduce((s, t) => s + t.eco.cash, 0)).toBe(960)
    expect(sumMoney(w)).toBe(issuance * w.setup.start)
    const casualty = c.sides.flatMap((s) => s.lost)[0]
    const bio = traceLife(recipe(w), casualty)
    expect(bio.cause).toContain('战事')
    expect(bio.entries.some((e) => e.kind === '战事' && e.event === c.id)).toBe(true)
    expect(encode(replay(encode(w)))).toEqual(encode(w))
  })
  it('停止正在进行的战事不再累加损失，失败的干预不改状态', () => {
    const w = create()
    const before = encode(w)
    expect(() => intervene(w, { power: '争端', town: 0, target: 0 })).toThrow()
    expect(encode(w)).toEqual(before)
    for (const power of ['争端', '断交'] as const) intervene(w, { town: 1, power, target: 0 })
    until(w, 6)
    const c = w.society.cases[0]
    intervene(w, { town: 0, power: '和谈', target: 1 })
    const food = c.sides[0].food
    step(w)
    expect(c.stage).toBe('重建')
    until(w, 16)
    expect(c.sides[0].food).toBe(food)
    expect(c.transfer).toBe(0)
    expect(() => intervene(w, { power: '争端', town: 1, target: 2 })).toThrow()
  })
  it('义仓从公仓转入并在缺粮春季返还，志向改变动机并与亲友分享践约收益', () => {
    const w = create(),
      t = w.towns[0],
      g = w.society.guilds[0]
    t.food = t.pop * 3
    social(w, () => 0)
    expect(g.given).toBeGreaterThan(0)
    expect(t.food + g.stores[0]).toBe(t.pop * 3)
    t.food = 0
    const reserve = g.stores[0]
    social(w, () => 0)
    expect(t.food).toBe(reserve)
    expect(g.stores[0]).toBe(0)
    const [p, f] = t.people.alive
    p.creed = -1
    p.calling = 4
    p.sponsor = f.id
    p.progress = 5
    p.focus = f.focus = 30
    expect(intention(w, p, 4, t.id)).toBe(7)
    fulfill(w, p, new Map([[f.id, f]]))
    expect([p.focus, f.focus, p.kept, p.progress]).toEqual([42, 38, 1, 6])
    expect(intention(w, p, 4, t.id)).toBe(0)
  })
  it('逐户公投保留当时的信仰和受灾倾向，后来的转社不会重写旧票', () => {
    const w = create(),
      [t, b] = w.towns
    t.polity.nation = b.id
    t.polity.cult = w.society.guilds[0].cult
    b.polity.cult = '别社'
    const p = t.people.alive.find((x) => x.age >= 64)!
    p.creed = 0
    p.trauma = 64
    p.victimized = b.id
    const ballot = () => countVotes(w, t, t, b).votes!.find((v) => v.id === p.id)!
    const v = ballot()
    p.creed = -1
    w.tick = 64
    expect(v.factors[5]).toBe(9)
    expect(v.community).toContain(w.society.guilds[0].name)
    expect(ballot().factors[5]).toBe(0)
  })
  it('可从迁居家庭的公投票据追溯其职业、志向、社团和旅程', () => {
    const w = create()
    for (let i = 0; i < 4000; i++) {
      step(w)
      const q = w.polls.at(-1)
      if (q?.tick !== w.tick) continue
      const v = q.votes?.find(
        (v) =>
          v.community &&
          !v.community.startsWith('未') &&
          w.moves.some((m) => m.to === q.town && m.cohort?.some((r) => r.id === v.id)),
      )
      if (!v) continue
      const b = traceLife(recipe(w), v.id)
      expect(b.job).toBe(v.job)
      expect(
        b.entries.some((e) => e.kind === '公投' && e.event === q.id && e.text.includes(v.community!)),
      ).toBe(true)
      expect(b.entries.some((e) => e.kind === '立愿')).toBe(true)
      expect(b.entries.some((e) => e.kind === '迁徙')).toBe(true)
      for (const g of w.society.guilds) expect(g.stores.reduce((n, q) => n + q, 0)).toBe(g.given - g.relief)
      return
    }
    throw Error('样本世界未出现迁居并参与表决的居民')
  })
  it('可追踪首批星际移民，以及在殖民地出生的下一代', () => {
    const w = create()
    while (w.tick < 2000 && !w.orbit.flights.some((x) => x.people.length)) step(w)
    const p = w.orbit.flights[0].people[0]
    expect(traceLife(recipe(w), p.id).status).toBe('在途')
    while (w.tick < 2400 && !w.orbit.colony?.people.births) step(w)
    const base = w.orbit.colony!,
      baby = base.people.alive.find((x) => x.id % 32 === 16)!
    const traveler = traceLife(recipe(w), p.id)
    expect(traveler.entries.filter((x) => x.kind === '星际')).toHaveLength(2)
    const child = traceLife(recipe(w), baby.id)
    expect(child.entries[0]).toMatchObject({ kind: '出生' })
    expect(child.place).toBe(base.name)
    base.capacity = base.pop
    expect(localSpace(w, base)).toBe(0)
  })
})
