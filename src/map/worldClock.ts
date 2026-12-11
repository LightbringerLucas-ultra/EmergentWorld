import type { World } from '../core'

// Interpolate only the current, acknowledged interval. Even at high speed
// never render across an unapplied pickup, birth, or transfer.
export function worldClock(now = () => performance.now()) {
  let fraction = 0,
    last = now(),
    speed = 0,
    beat = -1,
    individual = false,
    carry = 0
  const elapsed = () => (individual ? fraction : Math.min(1.18, fraction + ((now() - last) * speed) / 650))
  function rate(n: number) {
    if (individual && n === speed) return
    fraction = elapsed()
    last = now()
    speed = n
    carry = 0
  }
  function sync(w: World) {
    const b = w.flow ? (w.tick - 1) * 24 + w.flow.phase : -1
    individual = !!w.flow?.individual
    if (b !== beat) {
      fraction = beat >= 0 && b === beat + 1 ? Math.max(0, elapsed() - 1) : 0
      const adjacent = b === beat + 1 && beat >= 0
      beat = b
      if (!individual || !adjacent) {
        last = now()
        carry = 0
      }
    }
  }
  return {
    // In resident mode only displayed frames may consume the current beat.
    // A long frame cannot advance the worker ahead of a resident in view.
    frame(w: World, bound?: (start: number, end: number) => number) {
      if (!individual || !w.flow || speed === 0 || fraction >= 1) return
      const timestamp = now(),
        start = w.flow.phase + fraction
      const wanted = Math.max(0, carry + ((timestamp - last) * speed) / 650)
      const span = Math.min(1 - fraction, w.flow.personal ? 1 : 0.5, wanted)
      last = timestamp
      const end = bound ? bound(start, start + span) : start + span
      fraction = Math.min(1, fraction + Math.max(0, end - start))
      if (fraction > 1 - 1e-7) fraction = 1
      carry = fraction === 1 ? Math.min(w.flow.personal ? 0.75 : 0.4, Math.max(0, wanted - span)) : 0
    },
    rate,
    paused: () => speed === 0,
    sync,
    reset() {
      speed = fraction = carry = 0
      beat = -1
      last = now()
    },
    ready(w: World) {
      return speed > 0 && !!w.flow && (w.flow.phase === 24 || elapsed() >= 1)
    },
    position(w: World) {
      return Math.min(24, (w.flow?.phase ?? 0) + Math.max(0, Math.min(0.99999, elapsed())))
    },
  }
}
