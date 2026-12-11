import { expect, it } from 'vitest'
import { advancePhase, create, replay } from '../core'
import { defaults, encode } from '../core/rules'
import { avoidNeighbours, doorwayWeight, type Walker } from './avoidance'
import { cityPlan } from './cityPlan'
import { citizenMotion } from './citizenMotion'
import { citizenScene } from './citizenScene'
import { pedestrianTraffic } from './pedestrians'
import { units } from './processData'
import type { C } from './draw'

const person = (id: number, x: number, dx: number, boat = false): Walker => ({ id, x, y: 0, dx, dy: 0, boat })

it('两人对向预先靠右错身，同向时跟在后面的人让路，与远方居民及船上居民互不干扰', () => {
  const before = avoidNeighbours([person(1, 0, 1), person(2, 1.7, -1)], 1)
  const cross = avoidNeighbours([person(1, 0, 1), person(2, 0, -1)], 1)
  expect(before[1]).toBeGreaterThan(0)
  expect(before[3]).toBeLessThan(0)
  expect(Math.hypot(cross[0] - cross[2], cross[1] - cross[3])).toBeGreaterThan(1)
  const following = avoidNeighbours([person(1, 0, 1), person(2, 1.1, 1)], 1)
  expect(following[0]).toBeLessThan(-0.35)
  expect(Math.abs(following[2])).toBeLessThan(0.11)
  for (const other of [person(2, 3, -1), person(2, 0, -1, true)]) {
    expect(Array.from(avoidNeighbours([person(1, 0, 1), other], 1))).toEqual([0, 0, 0, 0])
  }
})

it('拥挤路口的响应有界，换绘制顺序仍在同一位置', () => {
  const people = Array.from({ length: 400 }, (_, i) => person(i + 1, (i % 20) * 0.023, i % 2 ? -1 : 1))
  const a = avoidNeighbours(people, 0.17)
  const b = avoidNeighbours([...people].reverse(), 0.17)
  for (const i of people.keys()) {
    const j = people.length - i - 1
    expect(Math.hypot(a[2 * i], a[2 * i + 1])).toBeLessThan(0.17 * 1.551)
    expect(a[2 * i]).toBeCloseTo(b[2 * j], 6)
    expect(a[2 * i + 1]).toBeCloseTo(b[2 * j + 1], 6)
  }
  expect([0, 22, 23, 24].map(doorwayWeight)).toEqual([0, 0, 0, 0])
})

it('万人近镜的局部避让与全景吻合，并保留绕弯途经镜头的住户', () => {
  const w = create('AURORA-01', { ...defaults, start: 10000, limit: 10000, flow: true, personal: true })
  advancePhase(w, 0)
  const t = w.towns[0],
    plan = cityPlan(w, t),
    remote = new Set<number>()
  const wide = pedestrianTraffic(),
    narrow = pedestrianTraffic()
  for (const beat of [0, 3, 9, 14]) {
    advancePhase(w, beat)
    const u = beat + 0.37
    const target = citizenMotion(w, t, plan, t.people.alive[113], u)
    const candidates = narrow.visible(
      w,
      t,
      plan,
      remote,
      u,
      target.x - 0.8,
      target.y - 0.5,
      target.x + 0.8,
      target.y + 0.5,
    )
    const included = new Set(candidates.map((p) => p.id))
    expect(candidates.length).toBeLessThan(t.people.alive.length)
    let checked = 0
    for (const p of t.people.alive) {
      const pose = citizenMotion(w, t, plan, p, u)
      if (Math.abs(pose.x - target.x) > 0.8 || Math.abs(pose.y - target.y) > 0.5) continue
      expect(included.has(p.id)).toBe(true)
      const local = narrow.correct(w, t, plan, p, u, { ...pose }, remote)
      const all = wide.correct(w, t, plan, p, u, { ...pose }, remote, true)
      expect([local.x, local.y]).toEqual([all.x, all.y])
      checked++
    }
    expect(checked).toBeGreaterThan(0)
  }
}, 20000)

it('点选、绘制和跟拍使用同一避让坐标，暂停或从季中存档恢复均可重现', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, individual: true, personal: true })
  advancePhase(w, 3)
  const snapshot = encode(w)
  const clone = replay(snapshot)
  const plans = w.towns.map((t) => cityPlan(w, t))
  const scene = citizenScene((t) => plans[t.id])
  const copyPlans = clone.towns.map((t) => cityPlan(clone, t))
  const other = citizenScene((t) => copyPlans[t.id])
  const u = 3.375,
    px = 14
  const point = (x: number, y: number) => ({ x: (x + 10) * px, y: (y + 10) * px })
  const canvas = { fillRect() {} } as unknown as C
  scene.draw(canvas, w, point, px, 4000, 4000, 0, u, new Set())
  let moved = 0
  for (const t of w.towns)
    for (const p of t.people.alive) {
      const follow = scene.at(w, p.id, u)
      if (!follow) continue
      const { x, y } = point(follow.x, follow.y)
      const hit = scene.near(x, y, 128).find((m) => m.p.id === p.id)
      expect(hit?.x).toBeCloseTo(x, 7)
      expect(hit?.y).toBeCloseTo(y, 7)
      expect(other.at(clone, p.id, u)).toEqual(follow)
      expect(scene.at(w, p.id, u)).toEqual(follow)
      const desired = citizenMotion(w, t, plans[t.id], p, u)
      if (Math.hypot(follow.x - t.x - desired.x, follow.y - t.y - desired.y) > 0.015) moved++
    }
  expect(moved).toBeGreaterThan(4)
  expect(encode(w)).toEqual(snapshot)
})

it('行程收尾与下一季门前位置衔接，等待在外的成员不参与街区避让', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, individual: true, personal: true })
  advancePhase(w, 22)
  const t = w.towns[0],
    pl = cityPlan(w, t),
    traffic = pedestrianTraffic()
  const remote = new Set(units(w).flatMap((x) => x.members.map((m) => m.id)))
  const positions = new Map(
    t.people.alive.map((p) => {
      const a = traffic.correct(w, t, pl, p, 22, citizenMotion(w, t, pl, p, 22), remote)
      return [p.id, [a.x, a.y]]
    }),
  )
  advancePhase(w, 24)
  advancePhase(w, 0)
  const next = cityPlan(w, t)
  for (const p of t.people.alive) {
    const a = traffic.correct(w, t, next, p, 0, citizenMotion(w, t, next, p, 0), remote)
    if (positions.has(p.id)) expect([a.x, a.y]).toEqual(positions.get(p.id))
  }
})
