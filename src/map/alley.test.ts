import { expect, it } from 'vitest'
import { create, advancePhase, replay } from '../core'
import { defaults, encode } from '../core/rules'
import { crossingTime, exitTurns, lastDeparture } from '../core/streetExits'
import { cityPlan } from './cityPlan'
import { citizenMotion } from './citizenMotion'

it('同一院落出口按实际到巷口的先后放行，出勤者在队位停脚再出发', () => {
  const w = create('AURORA-01', { ...defaults, start: 400, flow: true, traffic: true })
  advancePhase(w, 1)
  const town = w.towns[0], plan = cityPlan(w, town), turns = exitTurns(town, w.tick)
  for (const line of town.streetExits!) {
    let previous = -1
    for (const id of line) {
      const turn = turns.get(id)!
      expect(turn.enter).toBeGreaterThanOrEqual(turn.arrival)
      expect(turn.enter).toBeGreaterThanOrEqual(previous + crossingTime - 1e-9)
      previous = turn.enter
    }
  }
  const restored = replay(encode(w))
  const copy = restored.towns[0], restoredPlan = cityPlan(restored, copy)
  let stopped = false
  for (const [id, turn] of turns) {
    if (turn.enter - turn.arrival < 0.16 || turn.enter > lastDeparture) continue
    const p = town.people.alive.find(p => p.id === id)!
    const again = copy.people.alive.find(p => p.id === id)!
    for (let clock = turn.arrival + 0.01; clock < turn.enter - 0.08; clock += 0.04) {
      const a = citizenMotion(w, town, plan, p, clock)
      const b = citizenMotion(w, town, plan, p, clock + 0.08)
      if (!a.label.includes('排队') || a.label !== b.label || a.x !== b.x || a.y !== b.y) continue
      expect(a.moving || b.moving).toBe(false)
      expect(a.clearance).toBe(0)
      const fromSave = citizenMotion(restored, copy, restoredPlan, again, clock)
      expect([fromSave.x, fromSave.y, fromSave.label]).toEqual([a.x, a.y, a.label])
      expect(citizenMotion(w,town,plan,p,turn.enter+0.04).label).toBe('穿过窄巷')
      stopped = true
      break
    }
    if (stopped) break
  }
  expect(stopped).toBe(true)
})

