import { expect, it } from 'vitest'
import { atStep, itineraries, timing, destination, type Trip } from './travel'
import { pinAt } from './convoy'
import type { World } from '../core/types'

const trip = { id: 1, from: 0, to: -1, cursor: 0, route: [5, 6, 10] } as Trip
const w = { map: { width: 4 }, towns: [{ name: '望舒' }], trips: [trip] } as World
const [path] = itineraries(w)

it('沿途过弯不抄近路，暂停后停在实际位置', () => {
  expect(path.points).toEqual([
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 2, y: 2 },
  ])
  const clock = timing()
  const step = (cursor: number, time: number) => clock([{ ...path, trip: { ...trip, cursor } }], time)[0].step
  expect(step(0, 1)).toBe(0)
  expect(step(2, 2)).toBe(0)
  expect(atStep(path.points, step(2, 2.075)).y).toBe(1)
  expect(atStep(path.points, step(2, 2.225)).x).toBe(2)
  expect(step(2, 3)).toBe(2)
  expect(step(2, 20)).toBe(2)
  expect(step(0, 22)).toBe(0)
  expect(step(2, 0)).toBe(2) // reduced motion
  expect(clock([], 24)).toEqual([])
  expect(step(1, 30)).toBe(1)
})
it('队伍标记、锚点和未建村的旗帜都可选择', () => {
  const pin = {
    trip,
    moving: false,
    site: { x: 80, y: 60 },
    box: { x: 90, y: 110, w: 70, h: 60 },
    end: { x: 200, y: 230 },
    active: true,
  }
  for (const p of [pin.site, { x: 129, y: 125 }, { x: 204, y: 210 }]) expect(pinAt([pin], p)).toBe(pin)
  expect(pinAt([pin], { x: 129, y: 90 })).toBeUndefined()
  expect(pinAt([pin], pin.end, false)).toBeUndefined()
  expect(pinAt([pin], pin.site, false)).toBe(pin)
  expect(pinAt([{ ...pin, trip: { ...trip, to: 0 } }], pin.end)).toBeUndefined()
  expect(destination(w, trip)).toBe('新村址')
  expect(destination(w, { ...trip, to: 0, returning: true })).toBe('返回望舒')
})
