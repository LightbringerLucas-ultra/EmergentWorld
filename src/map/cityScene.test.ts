import { it, expect, vi } from 'vitest'
import type { C } from './draw'
import { cityScene, cityRadius } from './cityScene'
import { crowd } from './cityPeople'
import { detailStrength } from './cityCostume'
import { cityPlan, parcelPos, water } from './cityPlan'
import { intention } from './activity'
import * as stop from './nextStop'
import { create, step } from '../core'
import { defaults, encode } from '../core/rules'

// Keep all layout, projection, occupancy and hit-testing paths intact.
vi.mock('./cityArt', () => ({
  townArt: () => ({}),
  animateTown: () => {},
  actor: () => {},
  dots: vi.fn(() => ({})),
}))
import { dots } from './cityArt'

it('近身衣饰只在角色高度超过48个逻辑像素时逐渐出现', () => {
  expect([12, 48, 57, 66, 180].map(detailStrength)).toEqual([0, 0, 0.5, 1, 1])
})
const c = new Proxy({} as C, { get: () => () => {} })

it('下一站在屏内保持终点，超出边缘时压短示意线并保留朝向', () => {
  const bearing = (x: number, y: number) => stop.bearing({ x: 200, y: 150 }, { x, y }, 18, 400, 300)
  expect(bearing(300, 150)).toMatchObject({ a: { x: 220, y: 150 }, span: 80, offscreen: false })
  expect(bearing(-500, 150)).toMatchObject({
    a: { x: 180, y: 150 },
    span: 164,
    ux: -1,
    uy: 0,
    offscreen: true,
  })
  expect(bearing(200, 900)).toMatchObject({ span: 114, ux: 0, uy: 1, offscreen: true })
  expect(bearing(200, 150)).toBeUndefined()
})

it('成年居民下一站随季和镜头刷新，离开选人、儿童与附身不画指引', () => {
  const w = create(),
    t = w.towns[0],
    scene = cityScene()
  const adult = t.people.alive.find((p) => p.age >= 80 && p.age < 160)!
  const child = t.people.alive.find((p) => p.age < 60)!
  const draw = (px: number, person?: number, driver?: number) => {
    const project = (x: number, y: number) => ({ x: 1000 + (x - t.x) * px, y: 900 + (y - t.y) * px })
    scene.draw(c, w, project, px, 2000, 1800, 0, t.id, person === undefined ? null : { person }, driver)
    return project
  }
  const guide = vi.spyOn(stop, 'nextStop')
  try {
    for (const px of [60, 120]) {
      const project = draw(px, adult.id)
      const dest = scene.position(t, { site: intention(adult, t).site })!
      const target = project(dest.x, dest.y)
      expect(guide.mock.lastCall![2].x).toBeCloseTo(target.x)
      expect(guide.mock.lastCall![2].y).toBeCloseTo(target.y)
      step(w)
    }
    draw(100)
    draw(100, -1)
    draw(100, child.id)
    draw(100, adult.id, adult.id)
    expect(guide).toHaveBeenCalledTimes(2)
  } finally {
    guide.mockRestore()
  }
})

it('万人由远及近全部有坐标，在最高缩放可按本人中心逐一选中', () => {
  const w = create('AURORA-01', { ...defaults, start: 10000, limit: 10000 })
  const snap = encode(w),
    scene = cityScene()
  scene.sync(w)
  const drawn: number[] = []
  vi.mocked(dots).mockImplementation((size, rad, bodies) => {
    drawn.push(...bodies.keys())
    return {} as HTMLCanvasElement
  })
  scene.draw(c, w, (x, y) => ({ x: x * 3, y: y * 3 }), 3, 900, 900, 0, null, null, undefined)
  expect(new Set(drawn).size).toBe(10000)
  for (const t of w.towns) {
    const project = (x: number, y: number) => ({ x: 6750 + (x - t.x) * 700, y: 6750 + (y - t.y) * 700 })
    scene.draw(c, w, project, 700, 13500, 13500, 0, t.id, null, undefined)
    for (const p of t.people.alive) {
      const world = scene.position(t, { person: p.id })!
      if (!world || Math.hypot(t.x - world.x, t.y - world.y) > cityRadius(t)) throw Error('Invalid placement')
      const a = project(world.x, world.y)
      const result = scene.hit(Math.round(a.x), Math.round(a.y))
      if (result?.town !== t.id || !('person' in result.focus) || result.focus.person !== p.id)
        throw Error('Missed ' + p.id)
    }
  }
  expect(encode(w)).toEqual(snap)
})
it('新建工坊、住宅和仓库对应账本编号，移出后不可选取', () => {
  const w = create(),
    t = w.towns[0],
    scene = cityScene()
  scene.sync(w)
  expect(scene.position(t, { person: t.people.alive[0].id })).toBeTruthy()
  for (let n = 0; n < 36; n++) step(w)
  const proj = (x: number, y: number) => ({ x: 550 + (x - t.x) * 90, y: 350 + (y - t.y) * 90 })
  scene.draw(c, w, proj, 90, 1100, 700, 0, null, null, undefined)
  const places = w.industry.cities[0].sites.filter((s) => s.type !== '道路')
  expect(places.length).toBeGreaterThanOrEqual(2)
  for (const building of places) {
    const offset = parcelPos(building.tile)
    const a = proj(offset.x + t.x, offset.y + t.y)
    expect(scene.hit(a.x, a.y)?.parcel).toBe(building.tile)
  }
  const r = t.people.alive.pop()!
  w.tick++
  scene.sync(w)
  expect(scene.position(t, { person: r.id })).toBeUndefined()
  scene.clear()
  expect(scene.hit(550, 350)).toBeUndefined()
})

it('附身步行绕开障碍，水上只走栈道，居民让行且所有占位一致', () => {
  const w = create('AURORA-01', { ...defaults, start: 1000 }),
    t = w.towns[0]
  for (let i = -7; i < 8; i++) w.map.tiles[t.x + 1 + (t.y + i) * w.map.width] = 8
  const g = cityPlan(w, t),
    people = crowd(g)
  people.refresh(t)
  const driver = t.people.alive[0].id
  people.update(1, driver, true, true)
  const body = people.members.get(driver)!
  const dist = g.field(body.cell)
  const goal = g.open.reduce((a, b) => (dist[a] > dist[b] ? a : b))
  expect(dist[goal]).toBeGreaterThan(10)
  people.target(g.pts[goal])
  for (let j = 1; j <= dist[goal] + 5; j++) {
    people.update(1 + j * 0.25, driver, false, true)
    for (const r of people.members.values()) {
      if (people.occupied[r.cell] !== r.person.id || people.occupied[r.old] !== r.person.id)
        throw Error('Shared reservation')
      const p = g.pts[r.cell]
      if (!g.allowed[r.cell] || (water(g.terrain(p.x, p.y)) && !g.paved(p.x, p.y)))
        throw Error('Blocked destination')
    }
  }
  expect(body.cell).toBe(goal)
})
