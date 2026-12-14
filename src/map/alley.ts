import type { Town } from '../core/types'
import type { Plan } from './cityPlan'

// These stone sills mark the same entrances used by the daily walking paths.
export function alleyMouth(plan: Plan, lane: number, count: number) {
  const index=Math.floor(lane/count)
  const room=plan.district?.rooms[index-8]
  if(room) return room.gate
  const home = plan.homes[index]
  const offset = ((lane % count + 0.5) / count - 0.5) * 1.04 * (plan.apronScale ?? 1)
  return { x: home.x + offset, y: home.y + 0.68 }
}
export function drawAlleys(c: CanvasRenderingContext2D, plan: Plan, t: Town) {
  const exits = t.streetExits
  if (!exits) return
  const count = exits.length / (8+(plan.district?.rooms.length??0))
  for (let lane = 0; lane < count*8; lane++) {
    if (exits[lane].length < 2) continue
    const { x, y } = alleyMouth(plan, lane, count)
    c.fillStyle = '#9c9271'
    c.fillRect(x - 0.095, y - 0.03, 0.19, 0.04)
    c.fillStyle = '#5c624b'
    c.fillRect(x - 0.12, y - 0.075, 0.04, 0.09)
    c.fillRect(x + 0.08, y - 0.075, 0.04, 0.09)
  }
}

