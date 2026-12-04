import type { Person } from '../core/people'
import type { Town, World } from '../core/types'
import { stride } from '../core/types'
import type { XY } from './travel'
import { rng } from './draw'

// A courtyard address depends on lineage, not the index of the resident in
// today's census. Deaths, a larger grid or a different era cannot move it.
export function courtyards(seed: string, name: string): XY[] {
  const draw = rng(seed + name)
  const flip = draw() < 0.5 ? -1 : 1
  const angle = (draw() - 0.5) * 0.33
  const a = Math.cos(angle),
    b = Math.sin(angle)
  return [
    [1.7, -4.2],
    [-1.6, -4.23],
    [-4.45, -1.36],
    [4.42, -1.53],
    [-4.25, 2.3],
    [4.29, 1.86],
    [2.44, 3.79],
    [-1.92, 4.04],
  ].map(([x, y]) => ({ x: x * flip * a - y * b, y: y * a + x * flip * b }))
}

export function homeNumber(p: Pick<Person, 'clan'>) {
  return (Math.floor(p.clan / stride) + (p.clan % stride)) % 8
}

/** Per-person place in front of the door. The offsets form a low-discrepancy
 *  sequence with no census-dependent redistribution, even after migration. */
export function doorstep(homes: XY[], p: Pick<Person, 'clan' | 'id'>): XY {
  const base = homes[homeNumber(p)]
  const n = p.id / (stride * 8)
  return {
    x: base.x + 1.04 * (((n * 0.754877666) % 1) - 0.5),
    y: base.y + 0.355 + 0.45 * ((n * 0.569840291) % 1),
  }
}

const districts = new WeakMap<Town, { key: string; homes: XY[] }>()
export function homeAt(w: World, t: Town, p: Pick<Person, 'clan' | 'id'>) {
  const key = w.seed + t.name
  let d = districts.get(t)
  if (!d || d.key !== key) {
    d = { key, homes: courtyards(w.seed, t.name) }
    districts.set(t, d)
  }
  return doorstep(d.homes, p)
}
