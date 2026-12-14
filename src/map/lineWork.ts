import type { ProductionLine } from '../core/productionLines'

const clamp = (n: number) => Math.min(1, Math.max(0, n))

// In local drawing units the front of the field is 6.37 below the site.
// The embedded structure, tool and operator share this route and clock.
export function workFraction(l: ProductionLine, clock: number) {
  return clamp((clock - l.since) / Math.max(1, l.until - l.since))
}
export function sweepPlot(fraction: number) {
  const f = clamp((fraction - .08) / .84)
  const row = Math.min(2, Math.floor(f * 3))
  const u = f * 3 - row
  const phase = Math.min(1, u / .86)
  const y = (row + Math.max(0, (u - .86) / .14)) * 4 - 5
  const x = (row % 2 ? -1 : 1) * (-8 + 16 * phase)
  return { x, y, fraction: f }
}

export function operatorAt(l: ProductionLine, clock: number) {
  const u = workFraction(l, clock)
  if (l.stage === '加工' && l.fieldJob) {
    if (l.fieldJob === '夏灌' && l.work === 1) return { x: 11 * Math.sin(Math.PI*u), y: 6.37 - Math.sin(Math.PI*u) * 6 }
    if (l.fieldJob !== '秋收' || l.work === 0) {
      const point = sweepPlot(u)
      const weight = clamp(Math.min(u, 1-u) / .08)
      return { x: point.x * weight, y: 6.37 + (point.y - 3) * weight }
    }
  }
  if (l.fitting && ['搭建','试作','踏勘'].includes(l.stage)) {
    const sign = l.fitting.model === '铁犁' ? -1 : 1
    const reach = l.stage === '踏勘' ? u : l.stage === '试作' ? 1-u : 1
    return { x: sign * (11 + 1.3 * Math.sin(2*Math.PI*u)) * reach, y: 6.37 - 4 * reach }
  }
  if (l.stage === '搭建' && !l.built) {
    const elapsed = clamp((l.work + 1 - clamp(l.until - clock)) / l.need)
    return { x: 9 * Math.sin(2*Math.PI*elapsed), y: 6.37 }
  }
  return { x: 0, y: 6.37 }
}
