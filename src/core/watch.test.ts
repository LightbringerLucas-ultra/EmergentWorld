import { describe, it, expect, vi } from 'vitest'
import { change, watch } from './watch'
import { create, step, replay, intervene } from './index'
import { recipe } from './rules'
import type { Request, Reply } from '../protocol'

describe('等此人变化', () => {
  it('普通交付和收入不会打断等待，第五季真实转职时停止', async () => {
    const w = create(),
      before = watch(w, 32)
    const host = {
      onmessage: (_e: { data: Request }) => {},
      postMessage: (value: Reply) => {
        reply = structuredClone(value)
      },
    }
    let reply: Reply
    function send(command: Request['command']) {
      host.onmessage({ data: { command, id: 1, seasonDelta: true } })
      return reply
    }
    vi.stubGlobal('self', host)
    try {
      await import('../simulation.worker')
      send({ type: 'create', seed: w.seed })
      const order = { type: 'advance', until: 'person', count: 8 } as const
      expect(send(order).type).toBe('error')
      expect(send({ ...order, person: -6 }).type).toBe('error')
      const result = send({ ...order, person: 32 })
      if (result.type !== 'update') throw Error('未收到世界状态')
      for (let i = 0; i < 4; i++) {
        step(w)
        expect(change(before, watch(w, 32))).toBe('')
      }
      step(w)
      expect(result.state.tick).toBe(5)
      expect({ ...result.state, map: w.map }).toEqual(w)
      expect(change(before, watch(w, 32))).toBe('自主转职 生产 → 守护')
      expect(before.age).toBe(91)
      expect(send({ ...order, person: 32 })).toMatchObject({ type: 'update', state: { tick: 6 } })
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('指派到期单独触发，若同季改行两者并列', () => {
    const w = create()
    intervene(w, { power: '指派', town: 0, person: 32, job: '贸易' })
    const before = watch(w, 32)
    for (let i = 0; i < 23; i++) {
      step(w)
      expect(change(before, watch(w, 32))).toBe('')
    }
    step(w)
    const after = watch(w, 32)
    expect(change(before, after)).toContain('指派到期')
    expect(change(before, { ...after, tick: 3 })).toContain('指派提前结束')
    expect(change(before, { ...after, job: '生产' })).toBe('指派到期，恢复自主择业 · 自主转职 贸易 → 生产')
  })
  it('成年和死亡只按在世名册与真实死因判定', () => {
    const w = create(),
      p = w.towns[0].people.alive.find((p) => p.age < 64)!
    const before = watch(w, p.id)
    for (let i = before.age; i < 64; i++) step(w)
    const adult = watch(w, p.id)
    expect(change(before, adult)).toContain('成年')
    expect(change({ ...before, job: '研究' }, { ...adult, job: '贸易' })).toContain('首次择业 贸易')
    p.life = p.age + 1
    step(w)
    const dead = watch(w, p.id)
    expect(dead.alive).toBe(false)
    expect(change(adult, dead)).toBe('离世 · 年老')
    expect(watch(w, -1).alive).toBe(false)
  })
  it('能追踪出发与到达，包括登上飞船和抵达殖民地', () => {
    const w = create()
    while (!w.trips.length && w.tick < 300) step(w)
    const r = w.trips[0],
      id = r.people[0].id
    const home = watch(replay(recipe(w), w.tick - 1), id),
      trip = watch(w, id)
    expect(change(home, trip)).toContain('出发')
    expect(trip.place).toContain('旅队 #' + r.id)
    while (w.trips.includes(r) && w.tick < 400) step(w)
    expect(change(trip, watch(w, id))).toContain('抵达')
    while (!w.orbit.flights.length && w.tick < 700) step(w)
    const flight = w.orbit.flights[0],
      passenger = flight.people[0].id
    const ground = watch(replay(recipe(w), w.tick - 1), passenger),
      aboard = watch(w, passenger)
    expect(change(ground, aboard)).toContain('登船')
    while (w.tick < flight.due) step(w)
    const colony = watch(w, passenger)
    expect(change(aboard, colony)).toContain('抵达')
    expect(colony.place).toBe('晨星曙港')
  })
})
