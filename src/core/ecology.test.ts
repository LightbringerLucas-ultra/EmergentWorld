import { describe, it, expect } from 'vitest'
import { create, step, intervene, replay } from './index'
import { encode } from './rules'
import { disperse, ecoPower, grow, settleNature } from './ecology'
import { produce } from './economy'
import type { Emit, Labor, Town } from './types'

const idle: Labor = { 采集: 0, 生产: 0, 研究: 0, 贸易: 0, 守护: 0 }
const silent: Emit = () => 0

function balances(t: Town) {
  const { nature: n, animals, trees } = t.eco
  const { flow: f, open: o } = n
  expect(n.water).toBe(o.water + f.rain + f.spring - f.drain - f.runoff)
  expect(n.soil).toBe(o.soil + f.soilGain - f.erosion)
  expect(n.pollution).toBe(o.pollution + f.smog - f.spill - f.dispersed - f.protected - f.filtered)
  expect(trees).toBe(o.trees + f.treeGrowth - f.browsed - f.wood - f.lostTrees)
  expect(n.grass).toBe(o.grass + f.grassGrowth - f.grazed - f.lostGrass)
  expect(animals).toBe(
    o.deer + f.deerBorn - f.deerDied - f.deerStarved - f.predation - f.hunt - f.lostDeer + f.deerMoves,
  )
  expect(n.wolves).toBe(o.wolves + f.wolfBorn - f.wolfDied - f.wolfStarved - f.lostWolves + f.wolfMoves)
  expect(n.trend.at(-1)).toMatchObject({ trees, deer: animals, wolves: n.wolves })
}

describe('城郊生态', () => {
  it('开垦、干预、气候、捕猎和回放均可逐季对账', () => {
    const w = create(),
      t = w.towns[0]
    intervene(w, { town: 0, power: '干旱' })
    for (let i = 0; i < 100; i++) {
      if (i === 5) intervene(w, { town: 0, power: '祈雨' })
      if (i === 7) intervene(w, { town: 0, power: '植林' })
      if (i === 10) intervene(w, { town: 0, power: '开垦' })
      step(w)
      for (const v of w.towns) if (v.eco.nature.flow.tick >= 0) balances(v)
    }
    expect(t.eco.nature.trend.length).toBe(16)
    expect(encode(replay(encode(w)))).toEqual(encode(w))
  })
  it('干旱时草木不足使鹿饿死，狼捕食与居民猎取分账，对农田减产', () => {
    const w = create(),
      t = w.towns[0],
      n = t.eco.nature
    t.food = 0
    t.drought = 8
    t.eco.trees = 0
    n.grass = 0
    n.water = 0
    w.tick = 3
    produce(w, t, { ...idle, 采集: 30 }, silent)
    expect(n.flow.deerStarved).toBeGreaterThan(0)
    expect(n.flow.predation).toBeGreaterThan(0)
    expect(n.flow.hunt).toBeGreaterThan(0)
    expect(n.multiplier).toBeLessThan(85)
    balances(t)
  })
  it('种群消失不凭空繁殖，放归后可恢复，并永久关联起因和神迹', () => {
    const w = create(),
      t = w.towns[0]
    t.eco.animals = t.eco.nature.wolves = 0
    step(w)
    const onset = t.eco.nature.alerts['鹿群消失']!.onset
    expect(t.eco.animals).toBe(0)
    intervene(w, { town: 0, power: '引狼' })
    intervene(w, { town: 0, power: '放鹿' })
    step(w)
    const event = w.history.find((e) => e.id === t.eco.nature.alerts['鹿群消失']!.recovery)
    expect(event?.parents).toContain(onset)
    expect(event?.parents).toContain(w.catalysts[0])
    balances(t)
  })
  it('狼在有陆地通路的邻城之间迁移，海水阻断迁入', () => {
    const w = create(),
      [a, b] = w.towns
    b.x = a.x + 12
    b.y = a.y
    const start = a.y * w.map.width + a.x
    w.map.tiles.fill(3, start, start + 13)
    w.map.tiles[start + 5] = 1
    w.tick = 4
    a.eco.nature.wolves = 0
    b.eco.nature.wolves = 8
    for (const t of [a, b]) produce(w, t, idle, silent)
    disperse(w, silent)
    expect(a.eco.nature.wolves).toBe(0)
    const before = b.eco.nature.wolves
    w.map.tiles[start + 5] = 3
    disperse(w, silent)
    expect(a.eco.nature.wolves).toBe(2)
    expect(b.eco.nature.wolves).toBe(before - 2)
    balances(a)
    balances(b)
  })
  it('烧煤按实际耗量排放，设施与休养政策均减少污染', () => {
    const w = create(),
      t = w.towns[0],
      e = t.eco,
      n = e.nature
    t.era = 3
    e.tech['蒸汽动力'] = 0
    e.stock.煤炭 = 4
    e.knowledge = 16
    n.pollution = 27
    t.polity.council.policy = '休养山林'
    t.food = 0
    e.animals = 5
    e.trees = 10
    w.tick = 1
    produce(w, t, { ...idle, 采集: 20 }, silent)
    expect(n.flow).toMatchObject({ coal: 4, smog: 12, protected: 3, filtered: 7, wood: 0, hunt: 0 })
    expect(n.treatment).toBe(0)
    expect(e.knowledge).toBe(0)
    expect(e.stock.能量).toBe(31)
    balances(t)
    ecoPower(w, t, '净化')
    expect(n.pollution).toBe(0)
  })
  it('祈雨不消耗随机数，水土恢复后可从食物链获得知识', () => {
    const w = create(),
      t = w.towns[0],
      n = t.eco.nature
    t.drought = 5
    n.water = 12
    const rng = w.rng
    ecoPower(w, t, '祈雨')
    expect(t.drought).toBe(0)
    expect(n.wet).toBe(4)
    for (let i = 1; i <= 4; i++) {
      w.tick = i
      grow(w, t, idle)
      settleNature(w, t, { ...idle, 研究: 1 }, silent, 0)
    }
    expect(w.rng).toBe(rng)
    expect(n.water).toBeGreaterThan(65)
    expect(n.wet).toBe(0)
    expect(n.flow.study).toBe(1)
  })
})
