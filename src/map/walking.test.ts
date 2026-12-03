import { it, expect } from 'vitest'
import { hubs, nearest, pathTo, visible, walkable, walk } from './walking'
import { intention } from './activity'
import { create } from '../core'

it('connects all workplaces and avoids the campfire', () => {
  const points = hubs.map((a) => nearest({ x: a.x, y: a.y + 11 }))
  for (const a of points)
    for (const b of points) {
      const path = pathTo(a, b)
      expect(path.at(-1)).toEqual(b)
      const person = { ...a }
      while (path.length) {
        walk(person, path, 1.25)
        if (!walkable(person)) throw new Error('walked into an obstacle')
      }
      expect(person).toEqual(b)
    }
  const a = { x: -43, y: 10 },
    b = { x: 41, y: 10 }
  expect(visible(a, b)).toBe(false)
  expect(pathTo(a, b).length).toBeGreaterThan(1)
})
it('projects unreachable click targets to walkable points', () => {
  const start = { x: 19, y: 10 }
  for (const pt of [...hubs, { x: 700, y: -600 }]) {
    const path = pathTo(start, pt)
    expect(walkable(path.at(-1)!)).toBe(true)
    path.forEach((q, i) => expect(visible(i ? path[i - 1] : start, q)).toBe(true))
  }
})
it('uses the first planned action, including rest, before phase-based work', () => {
  const p = create().towns[0].people.alive[0]
  p.age = 67
  p.plan = 0
  p.job = '研究'
  expect(intention(p)).toEqual({ label: '休整', site: 6, work: false })
  p.plan = 33
  expect(intention(p)).toEqual({ label: '试验', site: 2, work: true })
  p.plan = 64
  p.job = '采集'
  expect(intention(p)).toEqual({ label: '送回粮仓', site: 10, work: false })
  p.age = 60
  expect(intention(p).work).toBe(false)
})
