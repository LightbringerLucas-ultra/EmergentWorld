import { describe, it, expect } from 'vitest'
import { atlasAt } from './atlas'
import { create, intervene, step } from './index'
import { encode } from './rules'
import { territory } from './territory'
describe('国家沿革', () => {
  it('旧国界停留在事件时刻，不受后来改地形、人口和归属的影响', () => {
    const w = create(),
      e = w.history.at(-1)!
    const borders = territory(w),
      before = w.map.tiles.slice()
    intervene(w, { town: 0, power: '水域' })
    intervene(w, { town: 0, power: '造陆' })
    for (let i = 0; i < 500; i++) step(w)
    expect(w.towns.length).toBeGreaterThan(4)
    const saved = encode(w)
    const frame = atlasAt(w, e)
    expect(frame.towns).toHaveLength(4)
    expect(frame.map.tiles).toEqual(before)
    expect(frame.claims).toEqual(borders)
    expect(encode(w)).toEqual(saved)
  })
  it('分裂的版图中首都自洽，成员城正确改属', () => {
    const w = create()
    while (!w.events.some((e) => e.kind === '分裂') && w.tick < 4000) step(w)
    const frames = w.history.filter((e) => e.borders)
    const index = frames.findIndex((e) => e.kind === '分裂')
    expect(index).toBeGreaterThan(0)
    for (const e of frames)
      for (const [seat, pop] of e.borders!) if (pop) expect(e.borders![seat][0]).toBe(seat)
    const head = frames[index].town
    expect(frames[index - 1].borders![head][0]).not.toBe(head)
    expect(frames[index].borders![head][0]).toBe(head)
  })
})
