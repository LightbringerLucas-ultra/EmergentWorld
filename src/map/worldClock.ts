import type { World } from '../core'

// Interpolate only the current, acknowledged interval. Even at high speed
// never render across an unapplied pickup, birth, or transfer.
export function worldClock(now = () => performance.now()) {
  let fraction = 0,
    last = now(),
    speed = 0,
    beat = -1
  const elapsed = () => Math.min(1.18, fraction + ((now() - last) * speed) / 650)
  function rate(n: number) {
    fraction = elapsed()
    last = now()
    speed = n
  }
  function sync(w: World) {
    const b = w.flow ? (w.tick - 1) * 24 + w.flow.phase : -1
    if (b !== beat) {
      fraction = beat >= 0 && b === beat + 1 ? Math.max(0, elapsed() - 1) : 0
      beat = b
      last = now()
    }
  }
  return {
    rate,
    paused: () => speed === 0,
    sync,
    reset() {
      speed = fraction = 0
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
