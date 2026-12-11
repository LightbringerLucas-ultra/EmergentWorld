import { it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { create, advancePhase, replay, step } from '../core'
import { episodes } from '../episodes'
import { defaults } from '../core/rules'
import { withdraw, stockAt } from '../core/resources'
import { natureScene } from './natureScene'
import { freightActs } from './freightActs'
import { active, motion } from './natureTrace'
import { level } from './resourceArt'
import { resourceScene, plots } from './resourceScene'
import { location } from './travel'
import { nextCursor } from '../core/freightProgress'
import type { C } from './draw'

const world = () => create('AURORA-01', { ...defaults, flow: true })
vi.mock('./resident', () => ({ personSprite: () => {} }))
const c = new Proxy({} as C, { get: () => () => {} })

it('云汀采矿现场分列运回、到门和卸毕，仓门等候者不计入已卸人数', () => {
  const fixture = new URL('../../scenarios/2.8/01-云汀窄路让行与仓门排队-736.json', import.meta.url)
  const w = replay(JSON.parse(readFileSync(fixture, 'utf8')))
  const scene = natureScene()
  const order = w.landUse!.find(a => a.town === 0 && a.kind === '采矿')!
  const report = () => episodes(w).find(e => e.kind === '作业' && e.data.id === order.id)!.detail
  advancePhase(w, 12)
  expect(scene.phase(w, order.id, 12)).toBe('已卸 0/4 人')
  expect(report()).toBe('运回途中 3 人，卸货中 1 人。')
  advancePhase(w, 13)
  expect(scene.phase(w, order.id, 13)).toBe('已卸 1/4 人')
  expect(report()).toBe('运回途中 1 人，仓门等候 2 人，已卸 1 人。')
  advancePhase(w, 14)
  expect(report()).toBe('运回途中 1 人，仓门等候 1 人，卸货中 1 人，已卸 1 人。')
})

it('第0刻起代表离城。第8刻才有货。第12刻交付且重新显示城内居民', () => {
  const w = world(),
    scene = natureScene()
  advancePhase(w, 0)
  const log = w.landUse!.find((r) => r.kind === '伐木')!
  const site = location(log.tile, w.map.width)
  const pose = (p: number) =>
    motion(
      active(w).find((v) => v.log.id === log.id)!,
      p,
    )
  expect(scene.away(w, 0).has(log.person!)).toBe(true)
  advancePhase(w, 6)
  expect(pose(6.5)).toMatchObject({ q: site, harvesting: true, loaded: false })
  expect(pose(12).loaded).toBe(false) // a requested future frame cannot post a debit
  advancePhase(w, 8)
  expect(pose(8)).toMatchObject({ q: site, loaded: true })
  advancePhase(w, 10)
  const frozen = JSON.stringify(w)
  const car = scene.center(w, log.id, 10.11)!
  scene.draw(
    c,
    w,
    (x, y) => ({ x: 200 + (x - car.x) * 100, y: 200 + (y - car.y) * 100 }),
    100,
    400,
    400,
    10.11,
    log.id,
  )
  expect(scene.hit(200, 200)?.target).toBe(log.id)
  expect(JSON.stringify(w)).toBe(frozen)
  advancePhase(w, 12)
  expect(scene.away(w, 12).has(log.person!)).toBe(false)
  expect(scene.phase(w, log.id, 12)).toBe('入库')
  expect(scene.center(w, log.id, 12)).toMatchObject(location(log.route[0], w.map.width))
})

it('耗尽的格子不再画现货，即使工人离开仍保留树桩与鱼群恢复记录；矿藏不会自行再生', () => {
  const w = world()
  advancePhase(w, 0)
  const rows = w.landUse!
  const wood = rows.find((r) => r.kind === '伐木')!.tile
  const fish = rows.find((r) => r.kind === '捕鱼')!.tile
  const stone = rows.find((r) => r.kind === '采矿')!.tile
  for (const [tile, kind] of [
    [wood, '林木'],
    [fish, '鱼群'],
    [stone, '矿石'],
  ] as const) {
    withdraw(w, tile, kind, 999)
    expect(level(stockAt(w, tile, kind)!, 16)).toBe(0)
  }
  advancePhase(w, 8)
  expect(
    motion(
      active(w).find((a) => a.log.tile === wood)!,
      8,
    ),
  ).toMatchObject({
    loaded: false,
    phase: '空返',
  })
  const scene = resourceScene()
  const pos = location(wood, w.map.width)
  scene.draw(c, w, (x, y) => ({ x: 100 + 5 * (x - pos.x), y: 100 + 5 * (y - pos.y) }), 5, 200, 200)
  expect(scene.hit(100, 100)?.title).toContain('耗尽')
  w.tick += 5
  w.landUse = []
  expect(plots(w).find((s) => s.tile === fish)?.stock[0].after).toBeGreaterThan(0)
  expect(level(stockAt(w, wood, '林木')!, 16)).toBeGreaterThan(0)
  expect(level(stockAt(w, stone, '矿石')!, 16)).toBe(0)
  scene.clear()
  expect(scene.hit(100, 100)).toBeUndefined()
})

it('跨季商船在途保持同一编号，第24刻与下季0刻位置相同，重新选中不重置航程', () => {
  const w = world(),
    scene = natureScene()
  for (let j = 0; j < 20 && !w.flow!.shipments.some((s) => s.sea); j++) step(w)
  const ocean = w.flow!.shipments.find((s) => s.sea)!
  const id = 'freight' + ocean.id
  const prev = scene.center(w, id, 24)
  expect(prev).toBeDefined()
  advancePhase(w, 0)
  const activity = active(w).find((v) => v.log.id === id)!
  expect(scene.center(w, id, 0)).toEqual(prev)
  expect(natureScene().center(w, id, 0)).toEqual(prev)
  expect(motion(activity, 0.5).step).toBe((ocean.cursor + nextCursor(ocean)) / 2)
  expect(freightActs(w).find((v) => v.id === id)?.person).toBeUndefined()
  for (let j = 0; j < 24 && w.flow!.shipments.includes(ocean); j++) step(w)
  expect(scene.phase(w, id, 24)).toBe('交货')
  expect(scene.center(w, id, 24)).toEqual(location(ocean.route.at(-1)!, w.map.width))
  advancePhase(w, 0)
  // A late delivery remains visible for five beats, even across rollover.
  expect(scene.center(w, id, 0)).toEqual(location(ocean.route.at(-1)!, w.map.width))
  advancePhase(w, 5)
  expect(scene.center(w, id, 5)).toBeUndefined()
})
