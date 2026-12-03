import { describe, expect, it } from 'vitest'
import { create, step, subscribe, validate, type World } from './legacy'
import { hash } from './random'

function run(w: World, n: number) {
  for (let i = 0; i < n; i++) step(w)
  return w
}

describe('version 1', () => {
  it('matches the reference map and population after 100 seasons', () => {
    const w = run(create(), 100)
    expect(hash(JSON.stringify(w.map.tiles))).toBe(1525958075)
    expect(w.rng).toBe(3879008585)
    expect(w.towns.map((t) => [t.pop, t.food])).toEqual([
      [199, 23],
      [209, 130],
      [177, 0],
      [159, 87],
    ])
    expect(w).toEqual(run(create(), 100))
    expect(w.map).not.toEqual(create('海岛').map)
  })

  it('places towns on habitable land and connects each river to the sea', () => {
    for (const seed of ['AURORA-01', '海岛', '0', 'delta', '🌏']) {
      const { map, towns } = create(seed)
      const { width, height, tiles } = map
      expect(tiles.length).toBe(width * height)
      expect(new Set(tiles)).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]))
      for (const t of towns) expect([3, 4]).toContain(tiles[t.y * width + t.x])
      const seen = new Set<number>()
      for (let i = 0; i < tiles.length; i++) {
        if (tiles[i] !== 8 || seen.has(i)) continue
        let reachedSea = false
        const stack = [i]
        while (stack.length) {
          const at = stack.pop()!
          if (seen.has(at)) continue
          seen.add(at)
          for (const j of [at - 1, at + 1, at - width, at + width]) {
            if (tiles[j] <= 1) reachedSea = true
            if (tiles[j] === 8 && !seen.has(j)) stack.push(j)
          }
        }
        expect(reachedSea).toBe(true)
      }
    }
  })

  it('resumes from JSON without changing subsequent seasons', () => {
    for (const tick of [0, 9, 155]) {
      const w = run(create('冬至'), tick)
      const saved = validate(JSON.parse(JSON.stringify(w)))
      expect(JSON.stringify(run(saved, 50))).toEqual(JSON.stringify(run(w, 50)))
    }
  })

  it('rejects corrupt metadata, tiles, residents and timeline', () => {
    const w = run(create(), 1)
    for (const value of [
      null,
      {},
      { ...w, version: 2 },
      { ...w, rng: NaN },
      { ...w, tick: 0.5 },
      { ...w, events: w.events.slice(1) },
    ])
      expect(() => validate(value)).toThrow()
    w.map.tiles[0] = 3
    expect(() => validate(w)).toThrow()
    w.map.tiles[0] = 0
    w.towns[0].pop++
    expect(() => validate(w)).toThrow()
    w.towns[0].pop--
    w.events[0].town++
    expect(() => validate(w)).toThrow()
  })

  it('accounts for food consumption and population growth or decline', () => {
    const w = create()
    const signs = new Set<number>()
    for (let i = 0; i < 300; i++) {
      const previous = w.towns.map((t) => ({ ...t }))
      step(w)
      for (const t of w.towns) {
        const prev = previous[t.id]
        const balance = prev.food + t.harvest - prev.pop
        expect(t.food).toEqual(Math.max(0, Math.min(3 * t.capacity, balance)))
        expect(t.pop).toEqual(prev.pop + t.delta)
        expect(t.pop).toBeGreaterThan(0)
        if (balance < 0) expect(t.delta).toEqual(Math.max(1 - prev.pop, -Math.ceil(-balance / 5)))
        if (t.delta > 0) expect(t.food).toBeGreaterThanOrEqual(prev.pop)
        signs.add(Math.sign(t.delta))
      }
    }
    expect(signs.size).toBe(3)
    expect(w.events.length).toBe(160)
    expect(validate(w)).toEqual(w)
  })

  it('delivers committed events in order until unsubscribed', () => {
    const w = create()
    const received: number[] = []
    const stop = subscribe(w, (e) => {
      expect(w.events.at(-1)?.town).toBe(3)
      expect(e.cause).toContain('需粮')
      received.push(e.id)
    })
    step(w)
    stop()
    step(w)
    expect(received).toEqual([4, 5, 6, 7])
  })
})
