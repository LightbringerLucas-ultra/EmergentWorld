import { describe, it, expect, vi } from 'vitest'
import { change, watch, related } from './watch'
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
      send({ type: 'create', seed: w.seed })
      const family = { ...order, person: 32, family: true }
      expect(send(family)).toMatchObject({ type: 'update', state: { tick: 4 } })
      expect(send(family)).toMatchObject({ type: 'update', state: { tick: 12 } })
      expect(send(family)).toMatchObject({ type: 'update', state: { tick: 16 } })
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('首次立愿、共同育儿与子女出生可接力，改行、续愿与换愿不会打断', () => {
    const w = create()
    const until = (tick: number) => {
      while (w.tick < tick) step(w)
      return watch(w, 32, true)
    }
    const origin = until(0),
      vow = until(4)
    expect(change(origin, vow)).toBe('首次立愿 · 守护家人')
    expect(change(vow, until(5))).toBe('')
    const family = until(16)
    expect(change(vow, family)).toContain('江青望 #64共同育儿')
    expect(change(vow, family)).toContain('子女出生 · 江予玉 #960')
    expect(related(vow, family)).toEqual([960, 64])
    expect(vow.family!.children).toHaveLength(0)
    const renew = until(28)
    expect(change(family, renew)).toBe('')
    expect(change(family, { ...renew, family: { ...renew.family!, calling: 2 } })).toBe('')
    const next = until(43)
    expect(related(renew, next)).toEqual([1280, 448])
    expect(change(renew, next)).not.toContain('江予玉')
    const living = until(225),
      deceased = until(226)
    expect(change(living, deceased)).toBe('离世 · 年老')
    const relay = related(living, deceased)
    expect(relay.slice(0, 5).sort((a, b) => a - b)).toEqual([960, 1280, 1856, 2144, 2304])
    expect(relay.every((id) => watch(w, id).alive)).toBe(true)
  })
  it.each(['旅队', '航班'])('在%s中能得知留在家乡的父亲离世', (kind) => {
    const w = create()
    const travelers = () => (kind === '旅队' ? w.trips : w.orbit.flights)
    while (!travelers().length && w.tick < 300) step(w)
    const child = travelers()[0].people.find((p) => p.father && watch(w, p.father).kind === '城镇')!
    const before = watch(w, child.id, true)
    expect(before.kind).toBe(kind)
    const father = w.towns.flatMap((t) => t.people.alive).find((p) => p.id === child.father)!
    father.life = father.age + 1
    step(w)
    expect(change(before, watch(w, child.id, true))).toContain(
      '父亲 ' + father.name + ' #' + father.id + ' 离世',
    )
  })
  it('有受诺人时列明姓名编号', () => {
    const w = create(),
      p = w.towns[0].people.alive[0],
      before = watch(w, p.id, true)
    p.friend = 64
    for (let i = 0; i < 4; i++) step(w)
    const now = watch(w, p.id, true)
    expect(change(before, now)).toContain('向江青望 #64承诺')
    expect(related(before, now)).toEqual([64])
  })
  it('子女和以往共同育儿者同时去世并列，下一季不重复回报', () => {
    const w = create()
    for (let n = 0; n < 43; n++) step(w)
    const before = watch(w, 32, true)
    const child = watch(w, 960, true)
    for (const id of [64, 1280]) {
      const p = w.towns[0].people.alive.find((r) => r.id === id)!
      p.life = p.age + 1
    }
    step(w)
    const current = watch(w, 32, true)
    expect(change(child, watch(w, 960, true))).toMatch(/(父亲|母亲) 江青望 #64 离世 · 年老/)
    expect(related(child, watch(w, 960, true))).toEqual([32])
    const notice = change(before, current)
    expect(notice).toContain('子女 方晚文 #1280 离世 · 年老')
    expect(notice).toContain('共同育儿者 江青望 #64 离世 · 年老')
    expect(related(before, current).sort((a, b) => a - b)).toEqual([448, 960])
    step(w)
    expect(change(current, watch(w, 32, true))).toBe('')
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
