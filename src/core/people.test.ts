import { describe, it, expect } from 'vitest'
import {
  initPeople,
  live,
  labor,
  compatible,
  effort,
  choices,
  route,
  influence,
  lineage,
  resettle,
  type Person,
} from './people'
import type { World, Town, Job } from './types'

function setup(limit = 1000) {
  const w = { rng: 36, tick: 0, setup: { limit } } as World
  const t = { pop: 25, name: '试验村', id: 0, era: 0, food: 4000, eco: { stock: { 草药: 0 } } } as Town
  w.trips = []
  w.towns = [t]
  t.people = initPeople(w, t)
  return { w, t }
}
function advance(w: World, t: Town, n: number, miss = 0) {
  for (let i = 0; i < n; i++) {
    w.tick++
    live(w, t, miss, () => 0)
  }
}
describe('居民、家系与行动规划', () => {
  it('出生可溯源，五种性格逐项继承，禁止父母与子女或兄弟姐妹配对', () => {
    const { w, t } = setup()
    advance(w, t, 12)
    const child = t.people.alive.find((x) => x.mother)!
    const m = t.people.alive.find((p) => p.id === child.mother)!
    const f = t.people.alive.find((p) => p.id === child.father)!
    expect(compatible(m, f)).toBe(true)
    expect(compatible(child, m) || compatible(child, f)).toBe(false)
    expect(compatible(child, { ...child, id: 99, sex: child.sex === '女' ? '男' : '女' })).toBe(false)
    for (const [i, v] of child.traits.entries()) {
      expect(Math.min(...[m, f].map((p) => Math.abs(p.traits[i] - v)))).toBeLessThanOrEqual(15)
    }
    expect([m.clan, f.clan]).toContain(child.clan)
    const bonus = (p: Person) => p.life - (p.species === '森灵' ? 300 : 260)
    expect(Math.abs(bonus(child) - Math.floor((bonus(m) + bonus(f)) / 2))).toBeLessThanOrEqual(33)
    expect(Math.min(...[m, f].map((p) => Math.abs(p.tolerance - child.tolerance)))).toBeLessThanOrEqual(15)
    expect(child.generation).toBe(2)
    expect(effort(child)).toBe(0)
  })

  it('劳力汇总正确，未成年拒绝指派，24 季后恢复自主决策', () => {
    const { w, t } = setup()
    const p = t.people.alive[0]
    const set = (id: number, j: Job) => influence(w, t, { town: t.id, power: '指派', job: j, person: id })
    const initial = structuredClone(t)
    expect(() => set(t.people.alive.find((x) => x.age < 64)!.id, '生产')).toThrow()
    expect(t).toEqual(initial)
    set(p.id, '守护')
    advance(w, t, 23)
    expect(p.job).toBe('守护')
    expect(p.order).toBe(24)
    const guards = t.people.alive.reduce((s, p) => s + (p.job === '守护' ? effort(p) : 0), 0)
    expect(labor(w, t).守护).toBe(guards / 100)
    for (const s of choices(w, t, p)) expect(s.score).toBe(s.trait + s.species + s.skill + s.desire + s.gap)
    advance(w, t, 1)
    expect(p.order).toBe(0)
  })

  it('使用实际家系与资源寻找最省力的计划，执行后改变产出、家产和技能', () => {
    const { w, t } = setup()
    const [p, kin] = t.people.alive
    const assign = () => influence(w, t, { town: t.id, power: '指派', job: '研究', person: p.id })
    p.focus = 0
    p.wealth = 0
    assign()
    const base = effort(p)
    expect(route(p).path.map((x) => x.name)).toEqual(['休整', '观察', '试验', '整理发现'])
    p.wealth = 4
    assign()
    expect(route(p).path[0].name).toBe('有偿休整')
    expect(effort(p)).toBeGreaterThan(base)
    advance(w, t, 1)
    expect(p.wealth).toBe(0)
    kin.skill = 16
    kin.order = 40
    kin.job = '研究'
    p.coParent = kin.id
    p.focus = 0
    p.health = 64
    assign()
    expect(route(p)).toMatchObject({
      cost: 7,
      path: [{ name: '亲属照料' }, { name: '向亲属学艺' }, { name: '试验' }, { name: '整理发现' }],
    })
    advance(w, t, 2)
    expect(p.skill).toBe(3)
    expect(p.health).toBe(84)
    p.skill = 24
    assign()
    expect(route(p).path.map((x) => x.name)).toEqual(['熟练试验', '整理发现'])
    advance(w, t, 2)
    expect(p.completed).toBe(1)
  })

  it('疫病、缺粮和迁入改变在世名册，挨饿的记忆持续影响评分', () => {
    const { w, t } = setup()
    influence(w, t, { town: t.id, power: '疫病' })
    expect(t.pop).toBe(18)
    expect(t.people.dead.length).toBe(7)
    const p = t.people.alive[0]
    advance(w, t, 1, 18)
    advance(w, t, 3)
    expect(p.hunger).toBe(0)
    expect(choices(w, t, p)[0].desire).toBe(9)
    advance(w, t, 14, 250)
    expect(t.pop).toBe(0)
    influence(w, t, { town: t.id, power: '迁入', species: '森灵' })
    expect(t.pop).toBe(10)
    expect(t.people.alive.every((p) => p.species === '森灵')).toBe(true)
  })

  it('序列化后逐季恢复，亲属索引不影响随机序列或人物状态', () => {
    const a = setup()
    advance(a.w, a.t, 335)
    const restored = JSON.parse(JSON.stringify(a.w)) as World
    const b = { w: restored, t: restored.towns[0] }
    advance(a.w, a.t, 42)
    advance(b.w, b.t, 42)
    expect(b).toEqual(a)
  })

  it('好友互助在同村有效，移居保留家系，去世纪录传回原村', () => {
    const { w, t } = setup()
    const dest = { ...t, id: 1 }
    dest.people = initPeople(w, dest)
    w.towns = [t, dest]
    advance(w, t, 16)
    const p = t.people.alive.find((x) => x.friend)!
    const peer = t.people.alive.find((x) => x.id === p.friend)!
    expect(peer.friend).toBe(p.id)
    p.focus = 0
    p.coParent = 0
    influence(w, t, { town: t.id, power: '指派', person: p.id, job: p.job })
    expect(route(p).path[0].name).toBe('好友照料')
    t.people.alive.splice(t.people.alive.indexOf(p), 1)
    dest.people.alive.push(p)
    t.pop--
    dest.pop++
    resettle(t)
    resettle(dest)
    expect(p.helper).toBe(0)
    expect(lineage(w, dest, p)).toBe(t.people.clans[p.clan])
    p.age = p.life - 1
    advance(w, dest, 1)
    expect(t.people.clans[p.clan].record).toContain(p.name)
  })

  it.each([1000, 10000])(
    '上限 %i 人时充足供粮能延续千年，名册与记忆有界',
    (limit) => {
      const { w, t } = setup(limit)
      advance(w, t, 4000)
      const { dead, alive, births, losses } = t.people
      expect(t.pop).toBe(25 + births - losses)
      expect(t.pop).toBeGreaterThan(limit * 0.22)
      expect(t.pop).toBeLessThanOrEqual(limit / 4)
      expect(dead.length).toBeLessThanOrEqual(limit / 2)
      const clans = Object.values(t.people.clans)
      expect(clans.reduce((sum, c) => sum + c.total, 0)).toBe(25 + births)
      expect(clans.some((c) => c.generation >= 20 && !!c.firstMaster && !!c.record)).toBe(true)
      expect(new Set(alive.map((p) => p.species)).size).toBe(2)
      expect(new Set([...alive, ...dead].map((p) => p.id)).size).toBe(dead.length + alive.length)
      expect(
        alive.every((p) => p.memories.length <= 5 && p.age < p.life && p.health > 0 && p.wealth >= 0),
      ).toBe(true)
    },
    15000,
  )
})
