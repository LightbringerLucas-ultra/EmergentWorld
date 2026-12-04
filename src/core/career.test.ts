import { describe, expect, it } from 'vitest'
import { create, step, intervene, replay } from './index'
import { recipe, encode } from './rules'
import { captureCareer, type CareerChange } from './people'
import { traceCareer } from './career'
import { create as oldCreate, step as oldStep } from '../v13'
import { encode as oldEncode } from '../v13/rules'

function audit(c: CareerChange) {
  expect(c.rows).toHaveLength(5)
  expect(c.to).toBe(c.rows[0].job)
  expect(c.runner).toBe(c.rows[1].job)
  expect(c.rows[0].score).toBeGreaterThan(c.rows.find((v) => v.job === c.from)!.score)
  const adults = 1 + c.rows.reduce((count, r) => count + r.others, 0)
  for (const r of c.rows) {
    expect(r.desire).toBe(r.need + r.calling + r.rite + r.trauma + r.hiring)
    expect(r.gap || 0).toBe(Math.round((r.target - r.others) * (600 / Math.max(12, adults))) || 0)
    expect(r.score).toBe(r.trait + r.species + r.desire + r.skill + r.gap)
  }
}
describe('自主转职查询', () => {
  it('取开局第一次转职的真实评分，不将指派和儿童初始职业当作转职', () => {
    const w = create(),
      p = w.towns[0].people.alive[0]
    const result = traceCareer(recipe(w), p.id)
    const change = result.last!
    audit(change)
    expect(change).toMatchObject({ tick: 0, age: p.age, town: 0, from: '采集', to: '生产', runner: '贸易' })
    expect(p.memories).toContainEqual([0, '选择生产，当时评分 ' + change.rows[0].score])
    expect(result.inherited).toBe(false)
    const child = w.towns[0].people.alive.find((x) => x.age < 64)!
    expect(traceCareer(recipe(w), child.id).last).toBeNull()
    intervene(w, { town: 0, power: '指派', person: p.id, job: '守护' })
    step(w)
    expect(traceCareer(recipe(w), p.id)).toEqual(result)
    expect(() => traceCareer(recipe(w), 999999)).toThrow()
  })
  it('多次转职保留最后一次，监听和回放不改变世界或操作档', () => {
    const reference = create()
    for (let i = 0; i < 80; i++) step(reference)
    const w = create()
    const result = captureCareer(32, () => {
      for (let i = 0; i < 80; i++) step(w)
    })
    expect(w).toEqual(reference)
    expect(encode(w)).toEqual(encode(reference))
    const progress: number[] = []
    const fromReplay = traceCareer(recipe(w), 32, (n) => progress.push(n))
    expect(progress.at(-1)).toBe(100)
    expect(fromReplay).toEqual(result)
    audit(result.last!)
    expect(result.last!.tick).toBe(9)
    expect(result.last!.from).toBe('贸易')
    expect(result.last!.to).toBe('守护')
  })
  it('旧档接续者不补写职业史，接续后同季迁入的新居民可查', () => {
    const old = oldCreate()
    oldStep(old)
    const w = replay(oldEncode(old))
    expect(traceCareer(recipe(w), 32)).toMatchObject({ last: null, inherited: true, since: 1 })
    const people = w.towns[0].people
    const initial = people.alive.length
    intervene(w, { town: 0, power: '迁入' })
    const q = people.alive.slice(initial).find((p) => p.memories.some((m) => m[1].startsWith('选择')))!
    const c = traceCareer(recipe(w), q.id)
    expect(c.inherited).toBe(false)
    expect(c.last).toMatchObject({ tick: 1, to: q.job })
    audit(c.last!)
  })
})
