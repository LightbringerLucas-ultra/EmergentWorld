import { expect, it, vi } from 'vitest'
import { advancePhase, create, intervene, replay, step, type World } from '../core'
import { allied } from '../core/campaign'
import { defaults, encode } from '../core/rules'
import { sumGold, sumMoney } from '../core/household'
import { homeAt } from './homes'
import { tripOffset, walkingCursor } from './travelMotion'
import { procession } from './procession'
import { processScene } from './processScene'
import { units } from './processData'
import type { XY } from './travel'
import type { C } from './draw'

vi.mock('./resident', () => ({ personSprite: () => {} }))
const start = () => create('AURORA-01', { ...defaults, flow: true, individual: true })
const time = (w: World, fraction = 0) => 1 + ((w.tick - 1) * 24 + w.flow!.phase + fraction) * 0.65
const same = (a: XY, b: XY) => {
  expect(a.x).toBeCloseTo(b.x, 6)
  expect(a.y).toBeCloseTo(b.y, 6)
}
const door = (w: World, town: number, id: number) => {
  const t = w.towns[town],
    p = t.people.alive.find((v) => v.id === id)!
  const h = homeAt(w, t, p)
  return { x: t.x + h.x, y: t.y + h.y }
}

it('季中出访令等到家门出发，逐刻行走、跨季连续，回到家才兑现盟约', () => {
  const w = start(),
    scene = processScene()
  advancePhase(w, 11)
  intervene(w, { town: 0, target: 2, power: '结盟' })
  const m = w.society.missions![0]
  const q = (fraction = 0) => scene.personAt(w, m.envoy, time(w, fraction))!
  const home = door(w, 0, m.envoy)
  expect(q()).toBeUndefined()
  advancePhase(w, 22)
  same(q(), home)
  advancePhase(w, 24)
  const border = q()
  advancePhase(w, 0)
  same(q(), border)
  advancePhase(w, 2)
  expect(m.cursor).toBe(0)
  advancePhase(w, 9)
  expect(m.cursor).toBeGreaterThan(0)
  expect(m.cursor).toBeLessThan(m.leg!.to)
  const mid = q(0.5)
  expect(q()).not.toEqual(mid)
  expect(q(0.5)).toEqual(mid)
  const canvas = new Proxy({} as C, { get: () => () => {} })
  scene.draw(
    canvas,
    w,
    (x, y) => ({ x: 400 + (x - mid.x) * 300, y: 300 + (y - mid.y) * 300 }),
    300,
    800,
    600,
    time(w, 0.5),
    null,
    [],
    false,
  )
  expect(scene.personHit(400, 300)).toBe(m.envoy)
  const loaded = replay(encode(w))
  expect(scene.personAt(loaded, m.envoy, time(loaded, 0.5))).toEqual(mid)
  for (let i = 0; i < 30 && m.phase !== '结束'; i++) {
    advancePhase(w, 21)
    expect(allied(w, w.towns[0], w.towns[2])).toBe(false)
    const end = q(1)
    advancePhase(w, 22)
    if (!q()) {
      same(end, home)
      break
    }
    same(q(), end)
    advancePhase(w, 24)
    const at = q()
    advancePhase(w, 0)
    same(q(), at)
  }
  expect(m.phase).toBe('结束')
  expect(allied(w, w.towns[0], w.towns[2])).toBe(true)
})

it('同一迁团从各户出发、逐刻走过海陆，全员连续进新居，无重复计龄或付款', () => {
  const w = start(),
    scene = procession()
  const money = sumMoney(w),
    gold = sumGold(w)
  while (!w.trips.length && w.tick < 300) step(w)
  const t = w.trips[0],
    ids = t.people.map((p) => p.id)
  expect(ids.length).toBeGreaterThan(1)
  const before = replay(encode(w), w.tick - 1)
  advancePhase(before, 21)
  const homes = ids.map((id) => door(before, t.from, id))
  advancePhase(before, 22)
  ids.forEach((id, i) => same(scene.follow(before, id, time(before))!, homes[i]))
  const positions = (fraction = 0) => ids.map((id) => scene.follow(w, id, time(w, fraction))!)
  const ages = t.people.map((p) => p.age)
  let halfway = false
  for (let i = 0; i < 50 && w.trips.includes(t); i++) {
    const end = positions()
    advancePhase(w, 0)
    positions().forEach((p, j) => same(p, end[j]))
    advancePhase(w, 2)
    const start = t.cursor
    const sea = t.seaSteps
    advancePhase(w, 10)
    const { from, to } = t.leg!
    expect(t.cursor).toBe(Math.floor((from + to) / 2))
    expect(walkingCursor(w, t, 10)).toBe((from + to) / 2)
    if (t.mode === '渡海') expect(t.seaSteps).toBe(sea + t.cursor - start)
    if (t.cursor > from && t.cursor < to && !halfway) {
      halfway = true
      const loaded = replay(encode(w))
      expect(loaded.trips).toEqual(w.trips)
      ids.forEach((id) =>
        same(scene.follow(loaded, id, time(loaded, 0.25))!, scene.follow(w, id, time(w, 0.25))!),
      )
    }
    advancePhase(w, 21)
    const final = positions(1)
    advancePhase(w, 22)
    expect(sumGold(w)).toBe(gold)
    expect(sumMoney(w)).toBe(money)
    expect(t.people.map((p) => p.age)).toEqual(ages.map((n) => n + w.tick - t.departed))
    if (!w.trips.includes(t)) {
      const arrived = w.moves.find((v) => v.departure === t.id)!
      ids.forEach((id, j) => same(door(w, arrived.to, id), final[j]))
      break
    }
    advancePhase(w, 24)
  }
  expect(halfway).toBe(true)
  expect(t.seaSteps).toBeGreaterThan(0)
  expect(w.trips.includes(t)).toBe(false)
  expect(JSON.stringify(replay(encode(w))) === JSON.stringify(w)).toBe(true)
}, 30000)

it('大人口院落布局下，新村落脚前后的每位迁民都在同一院门', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, personal: true })
  while (w.tick < 111) step(w)
  advancePhase(w, 21)
  const trip = w.trips.find((r) => r.to < 0 && r.survey !== undefined && r.survey < w.tick)!
  expect(trip.cursor).toBe(trip.route.length - 1)
  // Keep the actual arriving party and vary only the large-world yard layout.
  const layout = { ...w, setup: { ...w.setup, start: 10000 } }
  const doors = trip.people.map((p) => tripOffset(layout, trip, p, { x: 0, y: 0, size: 1 }, 22))
  advancePhase(w, 22)
  const village = w.towns.find((t) => t.founded === w.tick)!
  for (const [i, p] of trip.people.entries()) same(doors[i], homeAt(layout, village, p))
}, 30000)

it('从屏幕人物而非使团或军团标签选中具体居民', () => {
  const w = start(),
    scene = processScene()
  intervene(w, { town: 0, target: 2, power: '争端' })
  intervene(w, { town: 0, target: 2, power: '断交' })
  for (let i = 0; i < 12 && !units(w).some((u) => u.target.kind === 'army'); i++) step(w)
  const soldiers = units(w).find((u) => u.target.kind === 'army')!.members
  expect(soldiers.length).toBeGreaterThan(1)
  const canvas = new Proxy({} as C, { get: () => () => {} })
  for (const person of soldiers) {
    const at = scene.personAt(w, person.id, time(w))!
    scene.draw(
      canvas,
      w,
      (x, y) => ({ x: 400 + (x - at.x) * 300, y: 300 + (y - at.y) * 300 }),
      300,
      800,
      600,
      time(w),
      null,
      [],
      false,
    )
    expect(scene.personHit(400, 300)).toBe(person.id)
  }
})
