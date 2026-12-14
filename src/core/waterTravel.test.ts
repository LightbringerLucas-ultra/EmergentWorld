import { expect, it } from 'vitest'
import { advancePhase, create, intervene, replay, step, type World } from './index'
import { defaults, encode } from './rules'
import { legCursor } from './travelLeg'
import { canPack, crossingAt, isWater, onDeck, packVessel, planTravel, vesselFor, waterAt } from './waterTravel'

function start() {
  return create('AURORA-01', { ...defaults, flow: true, seasons: true })
}
function next(w: World) {
  advancePhase(w, w.flow!.phase === 24 ? 0 : w.flow!.phase + 1)
}

it('河格和远海是不同航区。无船在岸上等，筏子能渡河但不能进海，下一季接着走', () => {
  const w = start(), t = w.towns[0]
  const k = 119 * w.map.width + 130
  const route = [3, 8, 3, 1, 0, 3].map((tile, i) => { w.map.tiles[k + i] = tile; return k + i })
  expect(isWater(w.map, k)).toBe(false)
  expect(isWater(w.map, k + 1)).toBe(true)
  expect(waterAt(w.map, 130.51, 119)).toBe(true)
  expect(waterAt(w.map, 130.49, 119)).toBe(false)
  expect(waterAt(w.map, -1, 119)).toBe(false)
  const road = { route, cursor: 0 }
  const plan = { pace: 16, passengers: 6 }
  expect(planTravel(w, road, 5, plan)).toMatchObject({ to: 0, obstructed: true })
  expect(canPack(t, 6)).toBe(false)
  expect(() => packVessel(t, 6)).toThrow()
  t.eco.stock.木材 = 4
  t.eco.stock.纤维 = 2
  expect(canPack(t, 7)).toBe(false)
  const boat = packVessel(t, 6)
  expect(boat.kind).toBe('木筏')
  expect([t.eco.stock.木材, t.eco.stock.纤维]).toEqual([0, 0])
  const leg = planTravel(w, { ...road, boat }, 5, plan)
  expect(leg).toMatchObject({ to: 2, obstructed: true })
  expect(leg.spans!.map(s => s.stage)).toEqual(['备船', '登船', '离岸', '靠岸', '下船', '收船'])
  const gangway = leg.spans![1], at = (gangway.start + gangway.end) / 2
  const crossing = crossingAt(w, { ...road, boat, leg }, at)!
  expect(crossing.stage).toBe('登船')
  expect(onDeck(crossing, 0, 6)).toBe(1)
  expect(onDeck(crossing, 5, 6)).toBe(0)
  expect(legCursor(leg, at)).toBeGreaterThan(0)
  expect(legCursor(leg, at)).toBeLessThan(1)
  t.era = 1
  t.eco.stock.木材 = 4
  t.eco.stock.纤维 = 2
  const skiff = packVessel(t, 6)
  expect(skiff.kind).toBe('桨船')
  const home = planTravel(w, { route, boat: skiff, cursor: 5 }, 2, plan)
  expect(home.to).toBe(2)
  let last = 5
  for (let phase = 2; phase <= 18; phase += 0.0625) {
    const p = legCursor(home, phase)
    expect(p).toBeLessThanOrEqual(last)
    last = p
  }
  expect(last).toBe(2)
})

it('新工艺需要相应实物，耗料后船型随队固定。气温和积雪改变同一条路可行距离', () => {
  const w = start(), t = w.towns[0], s = t.eco.stock
  t.era = 3
  t.eco.tech = { 文字: 1, 冶炼: 2, 蒸汽动力: 3, 电子计算: 4 }
  Object.assign(s, { 木材: 16, 纤维: 8, 机件: 2, 煤炭: 2, 能量: 0 })
  const steam = vesselFor(t, 9)
  expect(steam.kind).toBe('蒸汽船')
  s.能量 = 4
  const boat = packVessel(t, 9)
  expect(boat.kind).toBe('电动艇')
  expect([boat.hulls, s.机件, s.能量, s.木材, s.纤维]).toEqual([2, 0, 0, 8, 4])
  t.eco.tech.机械生命 = 7
  expect(boat.kind).toBe('电动艇')
  const sail = vesselFor(t, 9)
  expect(sail.kind).toBe('帆船')
  const route = Array.from({ length: 52 }, (_, j) => 30 * w.map.width + j + 50)
  const leg = (vehicle = boat) => planTravel(w, { route, cursor: 0, boat: vehicle }, route.length - 1,
    { pace: 16, passengers: 9 })
  w.tick = 1
  for (const k of route) w.map.tiles[k] = 0
  expect(leg().to).toBeGreaterThan(leg(steam).to)
  expect(leg(steam).to).toBeGreaterThan(leg(sail).to)
  for (const k of route) w.map.tiles[k] = 3
  const summer = leg().to
  w.tick = 3
  expect(leg().to).toBeLessThan(summer)
})

it('具名使者付出材料，尚在渡过河面时保存再继续，返程同船复用，归家后才签约', () => {
  const w = start()
  step(w)
  step(w)
  const town = w.towns[0]
  const before = [town.eco.stock.木材, town.eco.stock.纤维]
  intervene(w, { town: 0, target: 2, power: '结盟' })
  const m = w.society.missions![0]
  expect(m.boat).toBeDefined()
  expect([town.eco.stock.木材, town.eco.stock.纤维]).toEqual([before[0] - 4, before[1] - 2])
  const stages = new Set<string>()
  let saved: World | undefined
  for (let i = 0; i < 900 && m.phase !== '结束'; i++) {
    next(w)
    const p = crossingAt(w, m)
    if (p) {
      stages.add(m.phase + p.stage)
      expect(isWater(w.map, m.route[Math.round(p.ship)])).toBe(true)
      if (!saved && p.stage === '登船') {
        saved = structuredClone(w)
        expect(crossingAt(saved, saved.society.missions![0])).toEqual(p)
      }
    }
    if (m.cursor !== 0) expect(w.society.allies?.length).toBe(0)
  }
  expect(m.phase).toBe('结束')
  expect(m.cursor).toBe(0)
  for (const phase of ['出访', '返程'])
    for (const event of ['备船', '登船', '离岸', '靠岸', '下船', '收船']) expect(stages.has(phase + event)).toBe(true)
  expect(saved).toBeDefined()
  const restored = replay(encode(saved!))
  expect(restored.society.missions).toEqual(saved!.society.missions)
  for (let i = 0; i < 900 && restored.society.missions![0].phase !== '结束'; i++) next(restored)
  expect(encode(restored)).toEqual(encode(w))
})
