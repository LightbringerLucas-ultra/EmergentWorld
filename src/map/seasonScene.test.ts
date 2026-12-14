import { expect, it } from 'vitest'
import { localSeason, phenology, seasonTime, weatherFront } from '../core/phenology'
import { continent } from '../core/continent'
import { currents, seasonalScene } from './seasonScene'
import { seasonFrame } from './seasonArt'
import { create } from '../core'
import { defaults } from '../core/rules'

it('freezes at the saved phase and joins the last to first beat of every season, even when the weather flips', () => {
  const w = create('霜芽', { ...defaults, flow: true, community: true })
  expect(seasonFrame(w, 12)).toBeUndefined()
  w.flow!.seasons = true
  for (let tick = 0; tick < 8; tick++) {
    w.tick = tick
    w.flow!.phase = 24
    const edge = seasonFrame(w, 24)!
    const snapshot = structuredClone(w)
    const t = w.towns[0]
    const p = edge.at(t.x, t.y, { ...t, weather: '暴雨' })
    const restored = seasonFrame(snapshot, 24)!
    expect(restored.at(t.x, t.y, { ...t, weather: '暴雨' })).toEqual(p)
    expect(w).toEqual(snapshot)
    expect(seasonTime(tick, 24)).toBe(seasonTime(tick + 1, 0))
    expect(weatherFront(edge.season)).toBe(0)
    w.tick++
    const next = seasonFrame(w, 0)!
    expect(next.at(t.x, t.y, { ...t, weather: '严寒' })).toEqual(p)
    const before = seasonFrame({ ...w, tick }, 23.999)!
    for (const [field, value] of Object.entries(before.at(t.x, t.y, { ...t, weather: '暴雨' })))
      expect(value).toBeCloseTo(p[field as keyof typeof p], 2)
  }
})

it('ripens and sheds leaves gradually, accumulates snow at altitude and thaws uphill', () => {
  const yearly = Array.from({length: 385}, (_, k) => localSeason(256, 127, 3, k / 96, '温和'))
  expect(yearly[0]).toEqual(yearly.at(-1))
  expect(yearly[60].bloom).toBeGreaterThan(0.5)
  expect(yearly[139].growth).toBeGreaterThan(yearly[350].growth)
  expect(yearly[260].amber).toBeGreaterThan(0.9)
  expect(yearly[358].snow).toBeGreaterThan(0.6)
  expect(yearly[358].bloom).toBe(0)
  expect(Math.max(...yearly.map(v => v.melt))).toBeGreaterThan(0.25)
  for (let n = 1; n < yearly.length; n++) for (const key of ['bloom', 'amber', 'snow', 'melt', 'growth'] as const)
    expect(Math.abs(yearly[n][key] - yearly[n-1][key])).toBeLessThan(0.075)
  const map = { width: 4, height: 1, tiles: [3, 7, 1, 8] }
  const at = (x: number, s: number) => phenology(map, x, 0, s, '温和')
  expect(at(1, 1).snow).toBeGreaterThan(at(0, 1).snow)
  expect(at(2, 3.5).snow).toBe(0)
  expect(at(3, 3.5).snow).toBe(0)
  expect(localSeason(256, 43, 4, 3.48, '温和').snow).toBeGreaterThan(localSeason(256, 220, 4, 3.48, '温和').snow)
  expect(localSeason(256, 50, 4, 1.5, '温和', '干旱').growth).toBeLessThan(localSeason(256, 50, 4, 1.5, '温和').growth)
  expect(localSeason(256, 50, 4, 1.5, '温和', '暴雨').rain).toBe(1)
})

it('routes water over connected channel segments to a real coast, never wrapping the map or escaping a sealed basin', () => {
  const map = continent('AURORA-01')
  const { next, queue } = currents(map)
  expect(queue.length).toBeGreaterThan(100)
  const drained = new Set<number>()
  for (const i of queue) {
    const j = next[i]
    expect(map.tiles[i]).toBe(8)
    expect(Math.abs(i % map.width - j % map.width) + Math.abs(Math.floor(i / map.width) - Math.floor(j / map.width))).toBe(1)
    expect(map.tiles[j] < 2 || drained.has(j)).toBe(true)
    drained.add(i)
  }
  const canal = { width: 4, height: 2, tiles: [8, 8, 8, 8, 0, 4, 4, 3] }
  expect([...currents(canal).next].slice(0,4)).toEqual([4, 0, 1, 2])
  canal.tiles[1] = 4
  expect([...currents(canal).next].slice(0,4)).toEqual([4, -1, -1, -1])
})

it('keeps the same river foam, falling petals and weather positions through a tick handoff', () => {
  const w = create('海风', { ...defaults, flow: true, community: true })
  w.flow!.seasons = true
  const scene = seasonalScene()
  const mouth = currents(w.map).queue[0]
  const point = (x: number, y: number) => ({
    x: 420 + (x - mouth % w.map.width) * 105,
    y: 310 + (y - Math.floor(mouth / w.map.width)) * 105,
  })
  function paint(tick: number, phase: number) {
    w.tick = tick
    const frame = seasonFrame(w, phase)!
    const marks: unknown[] = []
    const c = {
      globalAlpha: 1, fillStyle: '',
      save() {}, restore() { c.globalAlpha = 1 },
      fillRect(...rect: number[]) { marks.push([c.globalAlpha, c.fillStyle, ...rect]) },
    } as CanvasRenderingContext2D
    scene.surface(c, w, point, 105, 840, 620, frame)
    scene.sky(c, w, point, 105, 840, 620, frame, false)
    return marks
  }
  for (const tick of [1, 2, 3, 4]) {
    const a = paint(tick, 24)
    expect(a.length).toBeGreaterThan(0)
    expect(paint(tick + 1, 0)).toEqual(a)
    expect(paint(tick + 1, 0.6)).not.toEqual(a)
    scene.clear()
    expect(paint(tick, 24)).toEqual(a)
  }
})
