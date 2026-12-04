import { it, expect } from 'vitest'
import { worldClock } from './worldClock'
import { create, advancePhase } from '../core'
import { defaults } from '../core/rules'
it('暂停保留刻内位置，变速接续动作，长帧等候真实结算', () => {
  const w = create(undefined, { ...defaults, flow: true })
  advancePhase(w, 0)
  let now = 100
  const c = worldClock(() => now)
  c.sync(w)
  c.rate(1)
  now += 325
  expect(c.position(w)).toBe(0.5)
  c.rate(0)
  now += 3000
  expect(c.position(w)).toBe(0.5)
  expect(c.ready(w)).toBe(false)
  c.rate(4)
  now += 32.5
  expect(c.position(w)).toBeCloseTo(0.7)
  now += 10000
  expect(c.position(w)).toBeLessThan(1)
  expect(c.ready(w)).toBe(true)
  advancePhase(w, 1)
  c.sync(w)
  expect(c.position(w)).toBeGreaterThanOrEqual(1)
  expect(c.ready(w)).toBe(false)
  c.reset()
  c.sync(w)
  expect(c.paused()).toBe(true)
  expect(c.position(w)).toBe(1)
})
