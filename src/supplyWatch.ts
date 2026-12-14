import { advancePhase, type World } from './core'
import { nextMacro, type MacroWatch } from './macroView'

// Stop at the first matching beat, even when relief and the next shipment
// would both occur later in this season. A partial season retains its plan.
export function stepSupply(w:World,watch:MacroWatch) {
  const start = w.tick, from = w.flow!.phase
  for (let p = from === 24 ? 0 : from+1; p <= 24; p++) {
    const before = w.nextId
    advancePhase(w,p)
    if (before === w.nextId) continue
    const hit = nextMacro(w,watch,start,from)
    if (hit) return hit
  }
}
