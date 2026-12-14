import { intention } from '../core/intention'
import { tradeWindow } from '../core/macro'
import { steps } from '../core/people'
import { walkRhythm, type ExitTurn } from '../core/streetExits'
import type { Town, World } from '../core/types'
import type { Plan } from './cityPlan'

type Post = { site: 3 | 8; station: number }

// Pick a work location for an existing shift. Use the previous 32 completed
// seasons so a delivery after departure never reroutes a walker mid-street.
export function districtPosts(w: World, t: Town, plan: Plan, turns: Map<number, ExitTurn>) {
  const posts = new Map<number, Post>(),
    m = w.macro
  if (!m) return posts
  let orders = 0
  for (const r of m.receipts)
    if (r.tick < w.tick && r.tick >= w.tick - tradeWindow && (r.from === t.id || r.to === t.id)) orders++
  const q = m.grids[t.id]
  const machines = q?.active ? t.eco.units.filter((x) => x.task === '制造').length : 0
  if (!orders && !machines) return posts
  const merchants: number[] = [],
    workers: number[] = []
  for (const p of t.people.alive) {
    if (p.age < 64 || !turns.get(p.id)?.inbound) continue
    if (orders && p.job === '贸易') {
      const { label, work } = intention(p, t)
      if (work || label === steps.贸易[0] || label === steps.贸易[2]) merchants.push(p.id)
    } else if (machines && p.job === '生产' && intention(p, t).work) workers.push(p.id)
  }

  // The shopfront is sometimes on a quay or next to a building. Use
  // connected pedestrian lanes. A crowded site may have fewer places.
  function seat(site: 3 | 8, ids: number[], count: number) {
    if (!ids.length || !count) return
    const h = plan.hubs[site],
      spots: number[] = []
    const choices = plan.open.filter((i) => {
      const a = plan.pts[i]
      return a.y >= h.y + 0.25 && a.y < h.y + 0.85 && Math.abs(a.x - h.x) < 0.79
    })
    ids.sort((a, b) => walkRhythm(a, w.tick) - walkRhythm(b, w.tick) || a - b)
    for (const dx of [-0.24, 0.24, 0, 0.51, -0.51]) {
      if (spots.length >= Math.min(ids.length, count)) break
      let station = -1,
        score = Infinity
      for (const i of choices) {
        const a = plan.pts[i]
        const d = (a.x - h.x - dx) ** 2 + (a.y - h.y - (dx === 0 ? 0.62 : 0.46)) ** 2
        if (
          d >= score ||
          spots.some((j) => (a.x - plan.pts[j].x) ** 2 + (a.y - plan.pts[j].y) ** 2 < 0.21 ** 2)
        )
          continue
        score = d
        station = i
      }
      if (station < 0) break
      posts.set(ids[spots.length], { site, station })
      spots.push(station)
    }
  }
  seat(3, merchants, Math.ceil(orders / 3))
  seat(8, workers, Math.ceil((5 * machines) / Math.max(1, Math.ceil((q?.demand ?? 0) / 2))))
  return posts
}
