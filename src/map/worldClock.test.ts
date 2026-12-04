import { it, expect } from 'vitest'
import { campStage } from './cityArt'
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

it('逐人播放只推进已经显示的刻内动作，后台长帧和换季都不追跳', () => {
  const w = create(undefined, { ...defaults, flow: true, individual: true })
  advancePhase(w, 23)
  let now = 0
  const c = worldClock(() => now)
  c.sync(w)
  c.rate(16)
  now = 10000
  expect(c.ready(w)).toBe(false)
  c.frame(w, (a, b) => Math.min(b, a + 0.1))
  expect(c.position(w)).toBeCloseTo(23.1)
  c.rate(0)
  now += 500
  c.frame(w)
  expect(c.position(w)).toBeCloseTo(23.1)
  c.rate(16)
  now += 100
  c.frame(w)
  expect(c.ready(w)).toBe(false)
  now += 100
  c.frame(w)
  expect(c.ready(w)).toBe(true)
  advancePhase(w, 24)
  advancePhase(w, 0)
  c.sync(w)
  expect(c.position(w)).toBe(0)
  now += 100000
  c.frame(w)
  expect(c.position(w)).toBeLessThanOrEqual(0.5)
})

it('新村落户后营地从立桩到搭起，跨季不重新开始', () => {
  expect(campStage(0, 1, 0)).toBe(1)
  expect(campStage(112, 112, 22)).toBe(0)
  expect(campStage(112, 112, 23)).toBe(0.25)
  expect(campStage(112, 112, 24)).toBe(campStage(112, 113, 0))
  expect(campStage(112, 113, 1)).toBe(0.75)
  expect(campStage(112, 113, 2)).toBe(1)
})
