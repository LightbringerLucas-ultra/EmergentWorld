import type { Person } from './people'
import type { Town, World } from './types'
import { stride } from './types'
import { homeNumber } from './housing'
import { dwelling, stoop } from './address'
export { homeNumber } from './housing'
export type XY = { x: number; y: number }
import { layoutRandom as rng } from './layoutRandom'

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

// Preserve old worlds' addresses when the player enables personal journeys.
// Only cities originally laid out for a large population have broad yards.
export function apronScale(w: World, t: Town) {
  return w.setup.personal && t.founded === 0 ? Math.max(1, Math.min(3.25, Math.sqrt(w.setup.start / 700))) : 1
}
/** Each resident gets a stable, low-discrepancy spot by the same door. */
export function doorstep(homes: XY[], p: Pick<Person, 'clan' | 'id'>, scale = 1): XY {
  const base = homes[homeNumber(p)]
  const n = p.id / (stride * 8)
  return {
    x: base.x + scale * 1.04 * (((n * 0.754877666) % 1) - 0.5),
    y: base.y + 0.355 + scale * 0.45 * ((n * 0.569840291) % 1),
  }
}

const districts = new WeakMap<Town, { key: string; homes: XY[] }>()
export function homeAt(w: World, t: Town, p: Pick<Person, 'clan' | 'id'>) {
  const u=w.industry?.cities[t.id]?.urban
  if (u) {
    const room=dwelling(u.rooms,p.id)
    return room ? stoop(room,p.id) : doorstep(u.courts,p,apronScale(w,t))
  }
  const key = w.seed + t.name
  let d = districts.get(t)
  if (!d || d.key !== key) {
    d = { key, homes: courtyards(w.seed, t.name) }
    districts.set(t, d)
  }
  return doorstep(d.homes, p, apronScale(w,t))
}
