import { it, expect } from 'vitest'
import { create } from '../core'
import { territory, reach } from '../core/territory'
import { boundaries } from './borders'
import { layout, markerAt } from './markers'
import { traces, traceAt } from './migration'
import { links } from './diplomacy'
import { colors } from '../palette'

it('claims connected ground, respects barriers, population reach and stable ties', () => {
  const w = create()
  w.map = { width: 80, height: 5, tiles: Array(400).fill(3) }
  for (let i = 0; i < 5; i++) w.map.tiles[4 + i * 80] = [0, 1, 7, 0, 1][i]
  w.towns = w.towns.slice(0, 2)
  const [a, b] = w.towns
  Object.assign(a, { x: 8, y: 2, pop: 4, era: 0 })
  Object.assign(b, { x: 22, y: 2, pop: 4, era: 0 })
  const before = w.rng,
    m = territory(w)
  expect(m[160 + 15]).toBe(0)
  expect(m[160 + 16]).toBe(1)
  expect(m[160 + 4]).toBe(-1)
  expect(m[160 + 3]).toBe(-1)
  expect(m[160 + 22 + reach(b) + 1]).toBe(-1)
  b.pop = 200
  expect(territory(w)[160 + 42]).toBe(1)
  b.pop = 0
  expect(territory(w).includes(1)).toBe(false)
  expect(w.rng).toBe(before)
})
it('keeps a lake hole and dissolves internal national borders', () => {
  const b = boundaries(Int16Array.from([3, 3, 3, 3, -1, 3, 3, 3, 3]), 3)
  expect(b.size).toBe(1)
  expect(
    b
      .get(3)!
      .map((v) => v.length)
      .sort((a, b) => a - b),
  ).toEqual([4, 12])
  const joined = boundaries(Int16Array.from([0, 0]), 2)
  expect(joined.get(0)![0].length).toBe(6)
})
it('draws recent migration from its real path and picks its segments', () => {
  const w = create()
  Object.assign(w.towns[0], { x: 4, y: 1 })
  Object.assign(w.towns[1], { x: 5, y: 2 })
  const a = { id: 43, tick: 12, count: 8, found: true, from: 0, to: 1, route: [260, 261, 517] }
  w.moves = [a, { ...a, id: 57, tick: 22, found: false }]
  const p = traces(w, null)
  expect(p).toHaveLength(1)
  expect(p[0].points).toEqual([
    { x: 4, y: 1 },
    { x: 5, y: 1 },
    { x: 5, y: 2 },
  ])
  expect(traceAt(p, 5, 1.5, 0.1)?.move.id).toBe(57)
  expect(traceAt(p, 4.5, 1.5, 0.1)).toBeUndefined()
  expect(traces(w, 3)).toEqual([])
  expect(traces(w, 1, 43)[0].move.id).toBe(43)
})
it('keeps 16 clustered cities clickable and handles the sixteenth capital', () => {
  const w = create()
  w.towns = Array.from({ length: 16 }, (_, i) => {
    const t = structuredClone(w.towns[i % 4])
    Object.assign(t, { id: i, x: 90 + (i % 4) * 28, y: 80 + Math.floor(i / 4) * 28 })
    t.polity.nation = 15
    return t
  })
  const marks = layout(w, (x, y) => ({ x, y }), 0.35, 300, 300, 'territory', 15)
  expect(marks).toHaveLength(16)
  expect(marks[0].capital).toBe(true)
  expect(marks[0].label).toBeDefined()
  for (const m of marks) {
    expect(markerAt(marks, m.x, m.y)?.t.id).toBe(m.t.id)
    expect(m.hue).toBe(colors[15])
    if (m.label) {
      const { x, y, w, h } = m.label
      for (const k of marks) {
        if (k === m || !k.label) continue
        const a = k.label
        expect(x >= a.x + a.w || x + w <= a.x || y >= a.y + a.h || y + h <= a.y).toBe(true)
      }
    }
  }
  expect(links(w, null)).toHaveLength(15)
  expect(links(w, 7).every((l) => l.a.id === 7 || l.b.id === 7)).toBe(true)
})
