import { it, expect } from 'vitest'
import { replay, intervene, step } from './index'
import { encode } from './rules'
import { offworld } from './orbit'
import samples from '../samples.json'

it('同一场饥荒的对照和两个单次赐粮分支', () => {
  const initial = replay(samples.饥荒前夕)
  for (const [town, pop] of [
    [-1, 42],
    [3, 387],
    [4, 42],
  ]) {
    const w = structuredClone(initial)
    if (town >= 0) intervene(w, { town, power: '赐粮' })
    while (w.tick < 266) step(w)
    const people =
      offworld(w) + w.trips.reduce((s, r) => s + r.people.length, 0) + w.towns.reduce((s, t) => s + t.pop, 0)
    expect(people).toBe(pop)
    expect(encode(replay(encode(w)))).toEqual(encode(w))
    if (town === -1) expect(encode(w)).toEqual(samples.饥荒谷底)
  }
}, 20000)
