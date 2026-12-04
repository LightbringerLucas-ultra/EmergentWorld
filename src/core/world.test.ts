import { expect, it, describe } from 'vitest'
import { create, step, subscribe, intervene, replay, type World } from './index'
import { defaults, encode, parseOrder } from './rules'
import { politics } from './polity'
import { checkEco } from './economy'
const go = (w: World, n: number) => {
  for (let i = 0; i < n; i++) step(w)
}
describe('文明世界与历史回放', () => {
  it('同一规则与输入逐字段复现，在回溯点另起分支', () => {
    const w = create('检验')
    intervene(w, parseOrder('给云汀送粮'))
    go(w, 30)
    intervene(w, { town: 1, power: '植林' })
    const before = structuredClone(w)
    go(w, 20)
    intervene(w, { town: 2, power: '迁入', species: '森灵' })
    go(w, 30)
    const record = JSON.parse(JSON.stringify(encode(w)))
    expect(replay(record)).toEqual(w)
    const branch = replay(record, 30)
    expect(branch).toEqual(before)
    intervene(branch, { town: 2, power: '疫病' })
    go(branch, 50)
    expect(branch.actions).not.toEqual(w.actions)
    expect(branch.towns[2].people).not.toEqual(w.towns[2].people)
  })
  it('史诗世界设置影响初始物种和研发速度且可复现', () => {
    const w = create('AURORA-01', { ...defaults, species: '分居', pace: 80 })
    expect(w.towns[0].people.alive.every((p) => p.species === '人类')).toBe(true)
    expect(w.towns[1].people.alive.every((p) => p.species === '森灵')).toBe(true)
    go(w, 100)
    expect(w.towns.every((t) => t.era === 0)).toBe(true)
    expect(replay(encode(w))).toEqual(w)
  })
  it('拒绝损坏的回放、旧版本、无效设置和自由文本', () => {
    const f = encode(create())
    for (const bad of [
      null,
      {},
      { ...f, digest: 'wrong' },
      { ...f, version: 1 },
      { ...f, tick: 40001 },
      { ...f, actions: [{ tick: 1 }] },
      { ...f, setup: { ...defaults, start: 41 } },
    ])
      expect(() => replay(bad)).toThrow()
    expect(() => parseOrder('云汀随便创造一种新科技')).toThrow()
    expect(() => parseOrder('云汀constructor')).toThrow()
  })
  it('信仰费用、资源干预、地形保护与提交订阅', () => {
    const w = create('信仰', { ...defaults, faith: true, magic: false }),
      t = w.towns[0],
      seen: number[] = []
    const off = subscribe(w, (e) => seen.push(e.id))
    for (const power of ['造山', '水域', '造陆', '赐粮'] as const) intervene(w, { power, town: 0 })
    expect(w.devotion).toBe(5)
    expect(seen).toHaveLength(4)
    off()
    const old = encode(w)
    expect(() => intervene(w, { power: '疫病', town: 0 })).toThrow()
    expect(encode(w)).toEqual(old)
    expect([3, 4]).toContain(w.map.tiles[t.y * 256 + t.x])
    go(w, 4)
    expect(w.devotion).toBeGreaterThan(5)
    expect(seen).toHaveLength(4)
  })
  it('千年世界的个体、货币、因果链、固定容量与长期制度', () => {
    const w = create()
    go(w, 4000)
    const ids = w.towns.flatMap((t) => t.people.alive.map((p) => p.id))
    for (const p of w.orbit.colony?.people.alive ?? []) ids.push(p.id)
    for (const t of [...w.trips, ...w.orbit.flights]) for (const p of t.people) ids.push(p.id)
    expect(ids.length).toBeLessThanOrEqual(1000)
    expect(new Set(ids).size).toBe(ids.length)
    expect(
      w.towns.reduce(
        (s, t) => s + t.eco.cash,
        [...w.trips, ...w.orbit.flights].reduce((s, r) => s + r.cash, w.orbit.colony?.eco.cash ?? 0),
      ),
    ).toBe(960)
    for (const t of w.towns) {
      expect(t.pop).toBe(t.people.alive.length)
      checkEco(w, t)
    }
    const permanent = [...w.history, ...Object.values(w.sources)]
    const saved = new Set(permanent.map((e) => e.id))
    const broken = permanent.filter((e) => e.parents.some((id) => !saved.has(id) || e.id <= id))
    expect(broken.slice(0, 3)).toEqual([])
    for (const kind of ['建村', '科技', '政体', '外交', '发明', '灾害', '建国', '制度'])
      expect(
        w.history.some((e) => e.kind === kind),
        kind,
      ).toBe(true)
    expect(w.series).toHaveLength(201)
    expect(w.events).toHaveLength(160)
    expect(replay(encode(w))).toEqual(w)
  }, 30000)
  it('附身的互动能修改技能、家产和伙伴，随指令回放', () => {
    const w = create(),
      t = w.towns[0]
    const adults = t.people.alive
      .filter((p) => p.age >= 64 && p.wealth > 0)
      .sort((a, b) => b.traits[3] - a.traits[3])
    const p = adults[0],
      q = adults.find((r) => r.id !== p.id && r.id !== p.friend)!
    const a = { person: p.id, target: q.id, town: 0 }
    for (const r of [p, q]) intervene(w, { person: r.id, town: 0, power: '指派', job: '研究' })
    intervene(w, { ...a, power: '结友' })
    expect(q.friend).toBe(p.id)
    expect(() => intervene(w, { ...a, power: '切磋' })).toThrow()
    step(w)
    const sum = p.wealth + q.wealth
    intervene(w, { ...a, power: '相助' })
    expect(p.wealth + q.wealth).toBe(sum)
    step(w)
    const skill = p.skill + q.skill
    intervene(w, { ...a, power: '切磋' })
    expect(p.skill + q.skill).toBeGreaterThan(skill)
    expect(replay(encode(w))).toEqual(w)
  })
  it('封锁、冲突与停战取决于关系和动员力', () => {
    const w = create(),
      [a, b] = w.towns
    a.polity.relations[1] = b.polity.relations[0] = -99
    w.tick = 4
    politics(w, () => 0)
    expect(a.polity.conflicts).toBe(1)
    expect(w.society.cases[0].stage).toBe('交涉')
    expect(a.polity.relations[1]).toBe(-78)
    expect(a.eco.cash + b.eco.cash).toBe(480)
  })
  it('无居民和物资的聚落不会按年份升级，可以移民恢复', () => {
    const w = create(),
      t = w.towns[0]
    for (const v of w.towns) while (v.pop) intervene(w, { town: v.id, power: '疫病' })
    go(w, 160)
    expect([t.pop, t.era, t.machines]).toEqual([0, 0, 0])
    intervene(w, { town: 0, power: '迁入' })
    expect(t.pop).toBe(10)
  })
})
