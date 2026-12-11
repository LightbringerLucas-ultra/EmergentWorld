import { advancePhase, create } from './src/core'
import { defaults } from './src/core/rules'
import { avoidNeighbours, type Walker } from './src/map/avoidance'
import { cityPlan } from './src/map/cityPlan'
import { citizenMotion } from './src/map/citizenMotion'
import { pedestrianTraffic } from './src/map/pedestrians'
import { units } from './src/map/processData'

function percentile(x: number[], at: number) {
  const sorted = [...x].sort((a, b) => a - b)
  return Number(sorted[Math.floor((sorted.length - 1) * at)].toFixed(3))
}
function overlaps(people: Walker[], distance: number) {
  const cells = new Map<string, Walker[]>()
  let count = 0
  for (const p of people) {
    const x = Math.floor(p.x / distance),
      y = Math.floor(p.y / distance)
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++) {
        for (const other of cells.get([i, j, p.boat].join('/')) ?? []) {
          if ((other.dx || other.dy || p.dx || p.dy) && Math.hypot(p.x - other.x, p.y - other.y) < distance)
            count++
        }
      }
    const key = [x, y, p.boat].join('/')
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key)!.push(p)
  }
  return count
}
// Keep the default world, town and field crews. Sample commuting, gathering,
// return trips and crossings, using the same positions as draw, click and follow.
for (const start of [100, 10000]) {
  const w = create('AURORA-01', {
    ...defaults,
    start,
    limit: start > 1000 ? 10000 : 1000,
    flow: true,
    individual: true,
    personal: true,
  })
  advancePhase(w, 0)
  const t = w.towns[0],
    plan = cityPlan(w, t),
    traffic = pedestrianTraffic(),
    close = pedestrianTraffic()
  const remote = new Set(units(w).flatMap((u) => u.members.map((m) => m.id)))
  const people = t.people.alive.filter((p) => !remote.has(p.id))
  const diameter = Math.min(0.185, plan.d * 0.56)
  let before = 0,
    after = 0,
    reacted = 0
  const bench: number[] = [],
    cached: number[] = [],
    closeFrame: number[] = [],
    examined: number[] = []
  for (const phase of [2, 4, 6, 8, 10, 12, 14, 16]) {
    advancePhase(w, phase)
    for (const f of [0.0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875]) {
      const u = phase + f
      const focus = people[Math.min(113, people.length - 1)]
      const frame = performance.now()
      const watch = close.correct(w, t, plan, focus, u, citizenMotion(w, t, plan, focus, u), remote)
      const crop =
        start > 500
          ? close.visible(w, t, plan, remote, u, watch.x - 2, watch.y - 1.2, watch.x + 2, watch.y + 1.2)
          : people
      for (const p of crop) {
        const pose = citizenMotion(w, t, plan, p, u)
        if (Math.abs(pose.x - watch.x) <= 2 && Math.abs(pose.y - watch.y) <= 1.2)
          close.correct(w, t, plan, p, u, pose, remote)
      }
      examined.push(crop.length)
      closeFrame.push(performance.now() - frame)
      const base: Walker[] = [],
        corrected: Walker[] = []
      const b = performance.now()
      for (const p of people) {
        const a = citizenMotion(w, t, plan, p, u)
        const start = { x: a.x, y: a.y, id: p.id, dx: a.headingX ?? 0, dy: a.headingY ?? 0, boat: a.boat }
        base.push(start)
        const v = traffic.correct(w, t, plan, p, u, a, remote, true)
        corrected.push({ ...start, x: v.x, y: v.y })
        if (a.yielding) reacted++
      }
      bench.push(performance.now() - b)
      const stamp = performance.now()
      const p = people[0]
      for (let k = 0; k < 30; k++) close.correct(w, t, plan, p, u, citizenMotion(w, t, plan, p, u), remote)
      cached.push((performance.now() - stamp) / 30)
      before += overlaps(base, diameter * 0.6)
      after += overlaps(corrected, diameter * 0.6)
    }
  }
  console.log(
    JSON.stringify({
      start,
      local: people.length,
      samples: bench.length,
      nearerThanTiles: Number((diameter * 0.6).toFixed(4)),
      before,
      after,
      reacted,
      oneTownMedianMs: percentile(bench, 0.5),
      oneTownP95Ms: percentile(bench, 0.95),
      cachedFollowP95Ms: percentile(cached, 0.95),
      closeFrameP50Ms: percentile(closeFrame, 0.5),
      closeFrameP95Ms: percentile(closeFrame, 0.95),
      closeCandidatesMedian: percentile(examined, 0.5),
    }),
  )
}
const cross = avoidNeighbours(
  [
    { id: 1, x: 0, y: 0, dx: 1, dy: 0, boat: false },
    { id: 2, x: 0, y: 0, dx: -1, dy: 0, boat: false },
  ],
  1,
)
console.log(
  JSON.stringify({ headOnCrossingDistanceInDiameters: Math.hypot(cross[0] - cross[2], cross[1] - cross[3]) }),
)
