import { stride } from './types'
import { describe, it, expect, vi } from 'vitest'
import { create, intervene, replay, step, type World, type Action } from './index'
import { defaults, encode, maxTick } from './rules'
import { checkEco } from './economy'
import type { Command, Reply, Request } from '../protocol'

const go = (w: World, n: number) => {
  for (let i = 0; i < n; i++) step(w)
}
const save = (w: World) => JSON.parse(JSON.stringify(encode(w)))
function invariant(w: World) {
  const ids = new Set<number>()
  let cash = 0
  for (const t of w.towns) {
    checkEco(w, t)
    expect(t.pop).toBe(t.people.alive.length)
    expect(t.pop).toBeLessThanOrEqual(w.setup.limit / 4)
    cash += t.eco.cash
    const local = new Set(t.people.alive.map((p) => p.id))
    for (const p of t.people.alive) {
      if (ids.has(p.id) || p.health <= 0 || p.age >= p.life || (p.helper && !local.has(p.helper)))
        throw Error('名册矛盾 #' + p.id)
      if (!w.towns[p.clan % stride].people.clans[p.clan]) throw Error('无法追溯家系 #' + p.clan)
      ids.add(p.id)
    }
  }
  for (const r of w.trips) {
    cash += r.cash
    for (const p of r.people) {
      if (ids.has(p.id)) throw Error('重复的旅人')
      ids.add(p.id)
    }
  }
  expect(ids.size).toBeLessThanOrEqual(w.setup.limit)
  expect(cash).toBe(960)
  const archive = [...w.history, ...Object.values(w.sources)]
  const links = new Set(archive.map((e) => e.id))
  expect(archive.find((e) => e.parents.some((p) => p >= e.id || !links.has(p)))).toBeUndefined()
}

describe('跨聚落、边界输入和线程回放', () => {
  it('迫使居民避旱跨村，同季按新村指派；档案与分支保留真实编号', () => {
    const w = create('孤舟0')
    intervene(w, { town: 1, power: '赐粮' })
    intervene(w, { town: 0, power: '干旱' })
    const residents = new Set(w.towns[0].people.alive.map((p) => p.id))
    go(w, 4)
    while (!w.moves.length && w.tick < 50) step(w)
    const dest = w.towns.slice(1).find((v) => v.people.alive.some((p) => residents.has(p.id)))!
    const migrant = dest.people.alive.find((p) => residents.has(p.id))!
    const order: Action = { town: dest.id, power: '指派', person: migrant.id, job: '研究' }
    const prior = encode(w)
    expect(() => intervene(w, { ...order, town: 0 })).toThrow()
    expect(encode(w)).toEqual(prior)
    intervene(w, order)
    invariant(w)
    const atArrival = encode(w)
    go(w, 40)
    const f = save(w)
    expect(encode(replay(f, atArrival.tick))).toEqual(atArrival)
    expect(replay(f)).toEqual(w)
    f.actions.at(-1).town = 0
    expect(() => replay(f)).toThrow()
  })

  it.each(['界'.repeat(64), '🌾'.repeat(32), '\u0000冻原\ud800'])(
    '严酷气候、最小人口和特殊种子可无损回放 %j',
    (seed) => {
      const w = create(seed, { ...defaults, climate: '严酷', start: 40, magic: false })
      intervene(w, { town: 1, power: '造山', x: 0, y: 0 })
      intervene(w, { town: 1, power: '水域', x: 0, y: 0 })
      for (let i = 0; i < 3; i++) intervene(w, { town: 3, power: '疫病' })
      intervene(w, { town: 3, power: '迁入', species: '人类' })
      go(w, 100)
      const cloned = structuredClone(w)
      for (const world of [w, cloned]) {
        intervene(world, { town: 0, power: '干旱' })
        go(world, 128)
      }
      invariant(w)
      expect(encode(cloned)).toEqual(encode(w))
      expect(replay(save(cloned))).toEqual(w)
    },
  )

  it('拒绝超长种子、缺字段、乱序和看似可行的损坏参数', () => {
    expect(() => create('🌾'.repeat(33))).toThrow()
    expect(() => create(' \t')).toThrow()
    const w = create('完整性')
    intervene(w, { town: 1, power: '赐粮' })
    step(w)
    intervene(w, { town: 2, power: '迁入', species: '森灵' })
    const f = encode(w)
    for (const bad of [
      { ...f, check: undefined },
      { ...f, summary: undefined },
      { ...f, digest: undefined },
      { ...f, actions: [...f.actions].reverse() },
      { ...f, actions: [f.actions[0], { ...f.actions[1], species: '人类' }] },
      { ...f, check: [w.rng, w.nextId - 1] },
      { ...f, summary: f.summary.slice(1) },
      { ...f, actions: f.actions.slice(1) },
      { ...f, actions: [null] },
      { ...f, tick: maxTick + 1 },
      { ...f, tick: 1.5 },
      { ...f, setup: { ...w.setup, faith: true } },
    ])
      expect(() => replay(bad)).toThrow()
  })

  // Real worker handler, isolated host. Clone both directions like postMessage.
  it('线程消息按结构化克隆传输，地形和状态合并无损；错误读档保留原世界', async () => {
    const replies: Reply[] = []
    let failNextUpdate = false
    const host = {
      onmessage: (_event: { data: Request }) => {},
      postMessage: (m: Reply) => {
        if (failNextUpdate && m.type === 'update') {
          failNextUpdate = false
          throw Error('测试批量推进失败后的回滚')
        }
        replies.push(structuredClone(m))
      },
    }
    let latest: World | undefined
    let id = 0
    function run(command: Command) {
      replies.length = 0
      host.onmessage({ data: structuredClone({ command, id: ++id }) })
      expect(replies.every((m) => m.id === id)).toBe(true)
      const done = replies.filter((m) => m.type !== 'progress')
      expect(done.length).toBe(1)
      const msg = done[0]
      if (msg.type === 'world') latest = msg.world
      if (msg.type === 'update') latest = { ...latest!, ...msg.state }
      return msg.type
    }
    vi.stubGlobal('self', host)
    try {
      await import('../simulation.worker')
      expect(run({ type: 'create', seed: '冻土' })).toBe('world')
      const original = latest!.map
      expect(run({ type: 'act', action: { town: 0, power: '造山' } })).toBe('world')
      const modified = latest!.map
      expect(modified).not.toEqual(original)
      expect(run({ type: 'act', action: { town: 1, power: '迁入' } })).toBe('update')
      expect(run({ type: 'advance', count: 96 })).toBe('update')
      expect(replies.some((m) => m.type === 'progress')).toBe(true)
      expect(latest!.map).toBe(modified)
      const intact = save(latest!)
      expect(run({ type: 'restore', data: intact })).toBe('world')
      expect(encode(latest!)).toEqual(intact)
      expect(run({ type: 'restore', data: { ...intact, digest: 'bad!' } })).toBe('error')
      expect(run({ type: 'advance', count: 0 })).toBe('error')
      expect(run({ type: 'act', action: { town: 2, power: '造山', x: -1, y: 1 } })).toBe('error')
      failNextUpdate = true
      expect(run({ type: 'advance', count: 90 })).toBe('error')
      expect(run({ type: 'advance', count: 1 })).toBe('update')
      const expected = replay(intact)
      step(expected)
      expect(latest).toEqual(expected)
      expect(run({ type: 'rewind', tick: 0 })).toBe('world')
      expect(latest!.actions.length).toBe(2)
      invariant(latest!)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
