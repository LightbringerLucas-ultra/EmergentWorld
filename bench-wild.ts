import { performance } from 'node:perf_hooks'
import { deepStrictEqual } from 'node:assert'
import { create } from './src/core/index'
import { schedule, experiment, trialRegion } from './src/core/wild'
const original = create()
console.table(experiment(original, trialRegion(original)))
const seasons = 40000
// The stopwatch covers vegetation and idle reservoirs only. Use the same
// parcel topology and four occupied town regions in both runs.
for (const q of original.wild.patches) if (q.land) q.source = 1
function run(reference: boolean) {
  const w = structuredClone(original)
  const start = performance.now()
  for (let i = 1; i <= seasons; i++) {
    w.tick = i
    schedule(w, reference)
    // One region is cleared every spring so not all stocks sit at capacity.
    if (i % 4 === 0) {
      const q = w.wild.patches[w.wild.order[(i / 4) % w.wild.order.length]]
      q.pond = q.trees = q.grass = 0
    }
  }
  return { duration: performance.now() - start, data: w.wild }
}
const ref: number[] = [],
  batch: number[] = []
for (let k = -2; k < 9; k++) {
  const a = run(k % 2 === 0),
    b = run(k % 2 !== 0)
  deepStrictEqual(a.data, b.data)
  if (k >= 0) {
    ref.push(k % 2 ? b.duration : a.duration)
    batch.push(k % 2 ? a.duration : b.duration)
  }
}
const median = (a: number[]) => +a.sort((x, y) => x - y)[4].toFixed(2)
console.log({
  seasons,
  regions: original.wild.order.length,
  ref: median(ref),
  batch: median(batch),
  unit: 'ms',
})
