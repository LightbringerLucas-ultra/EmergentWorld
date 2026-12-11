import type { Town, World } from '../core/types'
import type { Person } from '../core/people'
import { citizenMotion } from './citizenMotion'
import type { Plan } from './cityPlan'

export const districtSide = 2
const cell = (x: number) => Math.floor(x / districtSide)
const key = (x: number, y: number) => x * 65536 + y

// Build once per whole beat. Each itinerary is present in every district
// its feet (or a neighbouring walker) can possibly enter during that beat.
export function footpathIndex(w: World, t: Town, plan: Plan, people: Person[], beat: number, reach: number) {
  const bins = new Map<number, number[]>()
  for (let i = 0; i < people.length; i++) {
    const a = citizenMotion(w, t, plan, people[i], beat, beat + 1)
    // Includes width of both neighbouring spatial bins, the rounded corners
    // of a street and the small sway on a resident's doorstep.
    const extent = (a.travelRadius ?? 0) + 2 * reach + 0.3
    const minX = cell(a.x - extent),
      maxX = cell(a.x + extent),
      minY = cell(a.y - extent),
      maxY = cell(a.y + extent)
    for (let x = minX; x <= maxX; x++)
      for (let y = minY; y <= maxY; y++) {
        const k = key(x, y),
          bin = bins.get(k)
        if (bin) bin.push(i)
        else bins.set(k, [i])
      }
  }
  function residents(left: number, top: number, right: number, bottom: number) {
    const visible = new Set<number>()
    for (let x = cell(left); x <= cell(right); x++)
      for (let y = cell(top); y <= cell(bottom); y++) {
        for (const i of bins.get(key(x, y)) ?? []) visible.add(i)
      }
    return [...visible].map((i) => people[i])
  }
  return { bin: (x: number, y: number) => key(cell(x), cell(y)), bins, residents }
}
