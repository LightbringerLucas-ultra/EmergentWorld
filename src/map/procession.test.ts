import { beforeEach, expect, it, vi } from 'vitest'
import { create, step, type World } from '../core'
import { offworld } from '../core/orbit'
import { procession } from './procession'
import { personSprite } from './resident'
import type { Trip } from './travel'
import type { C } from './draw'
vi.mock('./resident', () => ({ personSprite: vi.fn(), pigment: { 采集: '#75a856' } }))
const none = () => {}
const canvas = new Proxy({} as C, { get: () => none })
beforeEach(() => vi.mocked(personSprite).mockClear())
function fixture(n = 24) {
  const w = create()
  for (const [index, t] of w.towns.slice(0, 2).entries()) {
    const people = t.people.alive.splice(0, n)
    t.pop = t.people.alive.length
    people[0].age = 2
    w.trips.push({
      id: index + 1,
      route: [0, 1, 1 + w.map.width],
      cursor: 0,
      mode: '渡海',
      people,
      lead: people.at(-1)!.id,
      food: 4 * n,
      sea: true,
    } as Trip)
  }
  return w
}
it('同格两船，48名成人和儿童均有独立可追踪坐标、绘制与命中', () => {
  const w = fixture(),
    groups = procession()
  const point = (x: number, y: number) => ({ x: 500 + 700 * x, y: 500 + 700 * y })
  groups.draw(canvas, w, point, 700, 1000, 1000, 0, 1)
  expect(personSprite).toHaveBeenCalledTimes(48)
  const nodes = new Set<string>()
  for (const t of w.trips)
    for (const p of t.people) {
      const seat = groups.position(w, p.id)!
      expect(Math.max(Math.abs(seat.x), Math.abs(seat.y))).toBeLessThan(0.5)
      const { x, y } = point(seat.x, seat.y)
      nodes.add([x, y].join('/'))
      expect(groups.hit(x, y)).toEqual({ trip: t.id, person: p.id })
    }
  expect(nodes.size).toBe(48)
  groups.clear()
  expect(groups.hit(500, 500)).toBeUndefined()
})
it('单季动画沿格转弯，减弱动画和快进直接定位新点，补给和扎营仍可逐人选择', () => {
  const w = fixture(1)
  w.trips.pop()
  const g = procession(),
    t = w.trips[0],
    p = t.people[0]
  const point = (x: number, y: number) => ({ x: 300 + 200 * x, y: 300 + 200 * y })
  const draw = (time: number) => g.draw(canvas, w, point, 200, 900, 900, time, null)
  draw(1)
  w.tick++
  t.cursor = 2
  expect(g.position(w, p.id)).toEqual({ x: 1, y: 1.05 })
  draw(2)
  draw(2.15)
  expect(g.hit(500, 310)?.person).toBe(p.id)
  expect(g.hit(400, 410)).toBeUndefined()
  draw(0)
  expect(g.hit(500, 510)?.person).toBe(p.id)
  for (const mode of ['补给', '扎营', '陆行'] as const) {
    t.sea = false
    t.mode = mode
    draw(0)
    expect(g.hit(500, 510)?.person).toBe(p.id)
  }
  w.tick += 12
  t.cursor = 0
  draw(5)
  expect(g.hit(500, 510)).toBeUndefined()
  expect(g.hit(300, 310)?.person).toBe(p.id)
  w.trips = []
  draw(6)
  expect(g.hit(300, 310)).toBeUndefined()
  expect(g.position(w, p.id)).toBeUndefined()
})
it('飞船与晨星居民计入总人口，但在大陆既不重复绘制也不定位', () => {
  const w = create(),
    g = procession()
  function verify(w: World) {
    const absent = [...(w.orbit.colony?.people.alive ?? []), ...w.orbit.flights.flatMap((f) => f.people)]
    const here = [...w.towns.flatMap((t) => t.people.alive), ...w.trips.flatMap((t) => t.people)]
    expect(absent.length).toBeGreaterThan(0)
    expect(new Set(here.concat(absent).map((p) => p.id)).size).toBe(here.length + offworld(w))
    for (const p of absent) expect(g.position(w, p.id)).toBeUndefined()
    vi.mocked(personSprite).mockClear()
    g.draw(canvas, w, (x, y) => ({ x: (x + 1) * 700, y: (y + 1) * 700 }), 700, 200000, 200000, 0, null)
    expect(vi.mocked(personSprite).mock.calls.map((args) => args[1].id)).toEqual(
      w.trips.flatMap((t) => t.people.map((p) => p.id)),
    )
  }
  while (w.tick < 1500 && !w.orbit.flights.some((f) => f.people.length)) step(w)
  verify(w)
  while (w.tick < 2000 && !w.orbit.colony?.pop) step(w)
  verify(w)
})
