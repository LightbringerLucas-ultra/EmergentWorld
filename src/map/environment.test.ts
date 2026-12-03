import { it, expect } from 'vitest'
import { create } from '../core'
import { conditions, readout } from './environment'
import { herd } from './wildlife'
import { districts, network } from './walking'
import { homes } from './biome'
import { places } from './grounds'

it('reports the current hazard without dropping simultaneous stress readings', () => {
  const t = create().towns[0],
    n = t.eco.nature
  Object.assign(n, { water: 18, pollution: 61, soil: 54 })
  t.weather = '暴雨'
  expect(conditions(t)).toMatchObject({ label: '暴雨', dry: true, smog: true, poor: true })
  expect(readout(t)[1]).toContain('水分 18 · 地力 54 · 污染 61')
  t.weather = '天候平稳'
  expect(conditions(t).label).toBe('干旱')
  n.water = 30
  expect(conditions(t).label).toBe('污染')
  n.pollution = 59
  expect(conditions(t).label).toBe('退化')
  n.soil = 55
  expect(conditions(t).label).toBe('常态')
})
it('shows representative animals and chase only when supported by simulation', () => {
  const t = create().towns[0],
    n = t.eco.nature
  t.eco.animals = 2
  n.wolves = 1
  n.flow.predation = 0
  expect(herd(t, 8.9).length).toBeLessThanOrEqual(3)
  expect(herd(t, 8.9).some((a) => a.action === '追逐')).toBe(false)
  n.flow.predation = 1
  const before = JSON.stringify(t.eco)
  expect(herd(t, 8.9).some((a) => a.action === '追逐')).toBe(true)
  expect(places(t)[11][2]).toContain('1 只')
  expect(JSON.stringify(t.eco)).toBe(before)
  t.eco.animals = 0
  expect(herd(t, 8.9).every((a) => a.site === 11 && a.action === '巡视')).toBe(true)
  n.wolves = 0
  expect(herd(t, 8.9)).toEqual([])
})
it('connects each district across biomes and eras, increasing scenery with population', () => {
  const t = create().towns[0]
  const layouts = new Set<string>()
  for (const site of ['河谷', '海湾', '平原', '林间'])
    for (let era = 0; era < 5; era++) {
      const pts = districts('riverfront', { site, era, id: 0 })
      layouts.add(JSON.stringify(pts))
      const { pathTo, nearest, visible } = network(pts)
      const start = nearest(pts[5])
      for (const spot of pts) {
        const path = pathTo(start, spot)
        expect(path.at(-1)).toEqual(nearest(spot))
        path.forEach((q, i) => expect(visible(i ? path[i - 1] : start, q)).toBe(true))
      }
    }
  expect(layouts.size).toBeGreaterThan(10)
  expect(homes({ ...t, pop: 130 })).toBeGreaterThan(homes({ ...t, pop: 6 }))
})
