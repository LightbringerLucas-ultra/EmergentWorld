import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import * as old from '../frozen/v11'
import { encode as previous } from '../frozen/v11/rules'
import { create, step, replay, intervene } from '.'
import { encode, recipe } from './rules'
import { sumMoney, issuance } from './people'
import { assembly, choose } from './council'
import { expeditionGain } from './migration'

test('接续真实旧版 11 城存档，保留疆域与开拓史，再生成可核验的新存档', () => {
  const file = JSON.parse(readFileSync('tests/fixtures/v11.json', 'utf8'))
  const w = replay(file)
  expect(w.source).toEqual(file)
  expect(w.towns.map((v) => v.polity.nation)).toEqual(file.summary.map((s: { nation: number }) => s.nation))
  expect(sumMoney(w)).toBe(w.setup.start * issuance)
  step(w)
  expect(replay(encode(w))).toEqual(w)
  expect(() => replay({ ...file, digest: 'f00' })).toThrow()
}, 30000)

test('跨规则边界回溯，转换当季两种规则下的干预都只算一次', () => {
  const a = old.create()
  old.step(a)
  old.intervene(a, { town: 0, power: '赐粮' })
  const w = replay(previous(a))
  intervene(w, { town: 0, power: '祈雨' })
  step(w)
  expect(replay(encode(w))).toEqual(w)
  const early = replay(recipe(w), 0)
  expect(early.actions).toHaveLength(0)
  step(early)
  expect(replay(encode(early))).toEqual(early)
  expect(() => replay({ ...encode(w), actions: [] })).toThrow()
})

test('1.1 经 1.2 转换、干预、再接续 1.3，旧档三段均可回溯', async () => {
  const { replay: load12, intervene: act12, step: next12 } = await import('../v12')
  const { encode: save12 } = await import('../v12/rules')
  const a = old.create()
  old.intervene(a, { town: 1, power: '赐粮' })
  old.step(a)
  const v12 = load12(previous(a))
  act12(v12, { town: 1, power: '祈雨' })
  next12(v12)
  const v13 = replay(save12(v12))
  intervene(v13, { town: 1, power: '干旱' })
  step(v13)
  for (let tick = 0; tick <= 3; tick++) {
    const w = replay(recipe(v13), tick)
    expect(w.actions.length).toBe(Math.min(3, tick + 1))
    expect(replay(encode(w))).toEqual(w)
  }
})
test('成年居民一人一票，污染、水分和生计切实改变政策与开拓速度', () => {
  const w = create(),
    t = w.towns[0],
    c = t.polity.council
  const adults = t.people.alive.filter((p) => p.age >= 64)
  for (const r of adults) {
    r.traits = [28, 15, 16, 28, 90]
    r.wealth = 12
    r.job = '贸易'
  }
  t.food = t.pop
  const neutral = expeditionGain(t)
  assembly(w, t, () => 1)
  expect(c.tally[3]).toBe(adults.length)
  expect(expeditionGain(t)).toBeGreaterThan(neutral)
  t.eco.nature.pollution = 100
  t.eco.nature.water = 12
  w.tick += 32
  assembly(w, t, () => 2)
  expect(c.tally[0]).toBe(adults.length)
  t.eco.nature.pollution = 0
  t.eco.nature.water = 80
  for (const r of adults) {
    r.hunger = 20
    r.wealth = 0
    r.health = 25
    r.traits[3] = 75
  }
  w.tick += 32
  assembly(w, t, () => 3)
  expect(c.tally[1]).toBe(adults.length)
})

test('选票可以逆转首领候选人初排，王国不使用该程序', () => {
  const w = create(),
    t = w.towns[0],
    adults = t.people.alive.filter((p) => p.age >= 64)
  const [a, b] = adults
  for (const r of adults) {
    r.traits = [5, 5, 5, 5, 5]
    r.job = '采集'
  }
  a.traits = [92, 92, 92, 92, 92]
  t.polity.system = '学者联邦'
  expect(choose(a, b, t)).toBe(b)
  t.polity.system = '王国'
  expect(choose(a, b, t)).toBe(a)
})
