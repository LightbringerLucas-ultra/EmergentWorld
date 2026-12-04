import type { World } from '../core/types'
import { units, type Unit } from './processData'
import { pen, type C } from './draw'

// One short exchange only when the atlas observes a single new round.
// Panning, re-opening a saved field and changing movement settings cannot
// create extra attacks. Coalesced turns show their final result directly.
export function roundClock() {
  type Beat = { tick: number; round: number; at: number; phase: string }
  let last: Unit[] | undefined,
    seed = '',
    beats = new Map<number, Beat>()
  return (w: World, time: number) => {
    const snapshot = units(w)
    if (snapshot !== last) {
      const next = new Map<number, Beat>()
      for (const u of snapshot) {
        if (!u.battle?.field) continue
        const id = u.target.id,
          round = u.battle.round
        const prev = seed === w.seed ? beats.get(id) : undefined
        let at = -Infinity
        if (time && prev) {
          if (w.tick === prev.tick && round === prev.round && prev.phase === u.phase) at = prev.at
          else if (w.tick === prev.tick + 1 && prev.phase === '交锋' && round === prev.round + 1) at = time
        }
        next.set(id, { tick: w.tick, round, at, phase: u.phase })
      }
      seed = w.seed
      last = snapshot
      beats = next
    }
    if (!time) for (const b of beats.values()) b.at = -Infinity
    return (u: Unit) => {
      const beat = u.battle?.field && beats.get(u.target.id)
      if (!beat) return
      const t = time - beat.at
      if (t < 0 || t >= 1.45) return
      const ease = (x: number) => {
        const v = Math.max(0, Math.min(1, x))
        return v * v * (3 - 2 * v)
      }
      const start = u.battle!.attack ? 0 : 0.21
      const stride = ease((t - start) / (0.55 - start)) * (1 - ease((t - 0.87) / 0.58))
      return { stride, t }
    }
  }
}

export function scoreLine(u: Unit) {
  const b = u.battle
  if (!b?.field) return ''
  if (!b.round) return '列阵 · 等待首轮'
  if (u.phase === '返乡') return '停战 · 战果 ' + b.score
  return '第' + b.round + '轮' + (b.attack ? '攻' : '守') + ' · 战果 ' + b.score
}

export function sparks(c: C, t: number) {
  const f = (t - 0.47) / 0.5
  if (f < 0 || f > 1) return
  const { r, o, p } = pen(c)
  c.save()
  c.globalAlpha = 1 - Math.max(0, (f - 0.6) * 2.5)
  const z = Math.sin(Math.PI * f)
  o('#ffba5459', 0, 0, 52 * z, 47 * z)
  for (let i = 0; i < 10; i++) {
    const angle = i * 2.3999,
      d = f * (47 + i * 6)
    c.save()
    c.rotate(angle)
    r('#d66933', d - 13, -3, 17, 6)
    r(i % 2 ? '#fff8c1' : '#ffd95d', d - 9, -2, 14, 4)
    c.restore()
  }
  c.scale(z, z)
  for (let i = 0; i < 2; i++) {
    p('#ffbb3c', -36, -32, 0, -6, 39, -34, 8, 0, 32, 36, 0, 7, -34, 31, -8, 0)
    p('#fffad6', -28, -24, 0, -3, 32, -27, 4, 0, 24, 27, 0, 3, -27, 25, -4, 0)
    c.rotate(Math.PI / 4)
    c.scale(0.6, 0.6)
  }
  c.restore()
}
