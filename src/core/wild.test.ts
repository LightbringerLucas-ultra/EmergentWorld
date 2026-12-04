import { it, expect } from 'vitest'
import { wildPower, initWild, experiment, trialRegion, wild, total, fitness, resources, rezone } from './wild'
import { create, intervene, step, replay, type World } from './index'
import { encode } from './rules'
import { local } from './wild'

it('工业排污随水流传播，镇域复育会反馈到每季水分、地力收支', () => {
  const w = create(),
    t = w.towns[0]
  const target = trialRegion(w)
  t.x = (target % w.wild.cols) * 24 + 8
  t.y = Math.floor(target / w.wild.cols) * 24 + 8
  t.eco.nature.pollution = 92
  const p = local(w, t)!
  const down = w.wild.patches[p.down]
  w.tick = 4
  wild(w, () => 0)
  expect(down.pollution).toBeGreaterThan(0)
  expect(p.pollution).toBeGreaterThan(down.pollution)
  intervene(w, { town: 0, power: '复育', target })
  step(w)
  expect(t.eco.nature.flow).toMatchObject({ basinWater: 3, basinSoil: 4 })
})

function verify(w: World) {
  let net = 0
  for (const p of w.wild.patches)
    for (const m of p.moths) {
      const count = total(m.traits)
      if (m.traits.some((n) => !Number.isInteger(n) || n < 0)) throw Error('Invalid genotype count')
      if (count !== m.initial + m.born - m.died + m.in - m.out + m.split) throw Error('Local stock mismatch')
      net += m.in - m.out + m.split
    }
  expect(net).toBe(0)
}
it('无居民流域有上下游，隔离、开放与修复可重复对照，不修改世界', () => {
  const w = create()
  const j = trialRegion(w),
    snapshot = structuredClone(w.wild)
  expect(j).toBe(70)
  const [base, open, island, restored] = experiment(w, j)
  expect(w.wild).toEqual(snapshot)
  expect(open.water).toBeLessThan(base.water)
  expect(open.down!).toBeLessThan(base.down!)
  expect(restored.water).toBeGreaterThan(open.water)
  expect(restored.soil).toBeGreaterThan(open.soil)
  expect(open.flows).toBeGreaterThan(0)
  expect(island.flows).toBe(0)
  expect(island.species).toContain('旱原')
  expect(open.species).toBe('原野草蛾')
  expect(island.dry / island.n).toBeGreaterThan(open.dry / open.n)
  expect(experiment(w, j)[2]).toEqual(island)
})

it('真实世界干预、繁殖、迁移和谱系分化均可逐代核对、导出与重演', () => {
  const w = create(),
    target = trialRegion(w)
  for (const power of ['隔离', '断源'] as const) intervene(w, { town: 0, power, target })
  for (let i = 0; i < 100; i++) {
    step(w)
    verify(w)
  }
  const d = w.wild,
    p = d.patches[target],
    child = d.species.find((s) => s.region === target)!
  expect(child.parent).toBe(0)
  expect(fitness(p, child, 0)).toBeGreaterThan(fitness(p, d.species[0], 0))
  expect(w.history.some((e) => e.id === child.event && e.kind === '分化')).toBeTruthy()
  intervene(w, { town: 0, power: '连通', target })
  for (let i = 0; i < 8; i++) {
    step(w)
    verify(w)
  }
  expect(
    d.patches.some((p) => p.id !== target && p.moths.some((m) => m.species === child.id && m.in > 0)),
  ).toBeTruthy()
  expect(p.moths.some((m) => m.fit > m.fed)).toBeTruthy()
  expect(replay(encode(w)).wild).toEqual(w.wild)
})
it('批算逐季核对原野全部快照，含干预、复育塘与地形改变', () => {
  const a = create(),
    b = structuredClone(a),
    target = trialRegion(a)
  let different = false
  for (let tick = 1; tick <= 127; tick++) {
    for (const [w, reference] of [
      [a, false],
      [b, true],
    ] as const) {
      if (tick === 7 || tick === 69)
        wildPower(w, w.towns[0], { town: 0, target, power: tick === 7 ? '断源' : '复育' })
      if (tick === 71) {
        w.map.tiles[0] = 3
        rezone(w)
      }
      w.tick = tick
      wild(w, () => 0, reference)
    }
    different ||= a.wild.patches[target].at !== b.wild.patches[target].at
    const pack = (w: World) =>
      JSON.stringify({ ...w.wild, patches: w.wild.patches.map((q) => ({ ...q, ...resources(q, w.tick) })) })
    if (pack(a) !== pack(b)) throw Error('Scheduling drift at ' + tick)
  }
  expect(different).toBe(true)
  expect(a.wild.patches[target].source).toBe(1)
})
it('单格生境被海淹没时保留死亡账；干预纯海区失败', () => {
  const w = create()
  w.map.tiles[0] = 3
  w.wild = initWild(w)
  expect(w.wild.patches[0].land).toBe(1)
  w.map.tiles[0] = 0
  rezone(w)
  verify(w)
  expect(w.wild.patches[0].land).toBe(0)
  expect(() => wildPower(w, w.towns[0], { town: 0, power: '复育', target: 0 })).toThrow()
})
