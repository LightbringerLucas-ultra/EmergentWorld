import { deployed } from './campaign'
import { schoolHands } from './apprenticeship'
import type { World } from './types'

// Campaign and workshop shifts both occupy a resident for ordinary work.
export function assignedResidents(w: World, town?: number) {
  const busy = deployed(w, town)
  if (w.flow?.transitions)
    for (const t of town === undefined ? w.towns : [w.towns[town]]) {
      if(t) schoolHands(t,busy,w.tick)
      for (const l of t?.eco.lines ?? []) {
        if (l.person !== undefined) busy.add(l.person)
        if (l.shiftTick === w.tick && l.shiftPerson !== undefined) busy.add(l.shiftPerson)
      }
    }
  return busy
}
