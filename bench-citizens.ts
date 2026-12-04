// Headless positional continuity checks. Excludes people in remote units,
// terrain overrides, the camera and frame scheduling.
import assert from 'node:assert/strict'
import { create, advancePhase as step } from './src/core'
import { defaults } from './src/core/rules'
import { cityPlan, squared } from './src/map/cityPlan'
import { citizenMotion } from './src/map/citizenMotion'
import { units } from './src/map/processData'
import type { XY } from './src/map/travel'

const world = (start: number) =>
  create('AURORA-01', {
    ...defaults,
    start,
    limit: start > 1000 ? 10000 : 1000,
    flow: true,
    individual: true,
  })
const w = world(100)
function measure(phase: number) {
  const remote = new Set(units(w).flatMap((u) => u.members.map((m) => m.id)))
  const positions = new Map<number, XY & { town: number }>()
  for (const t of w.towns) {
    const plan = cityPlan(w, t)
    for (const p of t.people.alive) {
      if (remote.has(p.id)) continue
      const { x, y } = citizenMotion(w, t, plan, p, phase)
      positions.set(p.id, { town: t.id, x, y })
    }
  }
  return positions
}
let count = 0,
  peak = 0,
  changes = 0
for (let tick = 1; tick <= 45; tick++) {
  for (let phase = 0; phase <= 24; phase++) {
    const before = measure(phase === 0 ? 24 : phase - 1e-5)
    step(w, phase)
    const after = measure(phase)
    for (const [id, a] of after) {
      const b = before.get(id)
      if (!b || a.town !== b.town) continue
      const distance = Math.sqrt(squared(a, b))
      if (phase === 0) {
        changes++
        assert.equal(distance, 0)
      }
      peak = Math.max(peak, distance)
      assert(distance < 0.001, JSON.stringify({ id, tick, phase, a, b }))
      count++
    }
  }
}
console.log(JSON.stringify({ seasons: 45, count, changes, peak }))

// Real clock intervals are represented by 5 evenly spaced samples per beat.
// Timing excludes authoritative updates, drawing and verification.
for (const start of [100, 10000]) {
  const w = world(start)
  step(w, 0)
  const b = performance.now(),
    plans = w.towns.map((t) => cityPlan(w, t))
  const geometryMs = performance.now() - b
  const frames: number[] = []
  for (let i = 0; i < 120; i++) {
    if (i % 5 === 0 && i > 0) step(w, i / 5)
    const b = performance.now()
    for (const t of w.towns) for (const p of t.people.alive) citizenMotion(w, t, plans[t.id], p, i / 5)
    frames.push(performance.now() - b)
    if (i === 35) {
      const xy = new Set()
      for (const t of w.towns)
        for (const p of t.people.alive) {
          const { x, y } = citizenMotion(w, t, plans[t.id], p, 7)
          xy.add(t.x + x + '/' + (t.y + y))
        }
      assert.equal(xy.size, start)
    }
  }
  const first = frames[0]
  frames.sort((a, b) => a - b)
  console.log(
    JSON.stringify({ start, geometryMs, first, median: frames[60], p95: frames[113], max: frames[119] }),
  )
}
