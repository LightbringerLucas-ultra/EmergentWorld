import { stride as idStride } from './core/types'
import { describe, expect, it, vi } from 'vitest'
import { create, intervene, step, type World } from './core'
import { defaults, encode } from './core/rules'
import { packSeason, seasonStart, unpackSeason } from './delta'
import type { Command, Reply, Request } from './protocol'

function season(w: World, prior: World) {
  const start = seasonStart(w)
  step(w)
  const delta = packSeason(w, start)
  const message = structuredClone(delta, { transfer: delta.towns.map((t) => t.rows.buffer) })
  expect(delta.towns[0].rows.byteLength).toBe(0)
  return unpackSeason(prior, message)
}
function identical(a: World, b: World) {
  // Compare bytes, not just members: the on-disk digest depends on key order.
  if (JSON.stringify(a) !== JSON.stringify(b)) throw Error('第 ' + b.tick + ' 季状态或顺序不同')
}

describe('单季消息', () => {
  it('完整还原出生、年老离世、史册、行动规划和祖先名册淘汰，旧快照不变', () => {
    const w = create()
    let view = structuredClone(w)
    const first = view,
      saved = encode(first)
    let evicted = false
    for (let i = 0; i < 1200 || (!evicted && i < 3200); i++) {
      const previous = view
      view = season(w, view)
      for (const t of view.towns)
        if (!previous.towns[t.id]) identical(view, w)
        else if (t.people.dead.length < previous.towns[t.id].people.dead.length) {
          identical(view, w)
          evicted = true
        }
      if (i < 32 || i % 80 === 0) identical(view, w)
    }
    expect(evicted).toBe(true)
    expect(encode(first)).toEqual(saved)
    expect(view.map).toBe(first.map)
    expect(view.towns[0].people.births).toBeGreaterThan(0)
    expect(view.towns[0].people.losses).toBeGreaterThan(0)
    expect(view.history.length).toBeGreaterThan(first.history.length)
    identical(view, w)
  }, 30000)

  it('跨村避旱、指派到期和家系变化保持同步', () => {
    const w = create('孤舟0')
    intervene(w, { town: 1, power: '赐粮' })
    intervene(w, { town: 0, power: '干旱' })
    let view = structuredClone(w)
    for (let i = 0; i < 50 && !w.moves.length; i++) {
      view = season(w, view)
      identical(view, w)
    }
    const t = w.towns.slice(1).find((t) => t.people.alive.some((p) => p.id % idStride === 0))!
    const migrant = t.people.alive.find((p) => p.id % idStride === 0)!
    intervene(w, { town: t.id, power: '指派', person: migrant.id, job: '研究' })
    view = structuredClone(w)
    for (let i = 0; i < 36; i++) {
      view = season(w, view)
      identical(view, w)
    }
    expect(migrant.order).toBe(0)
    expect(view.towns[0].people.clans[migrant.clan]).toBeDefined()
  })

  it('万人规模可转移缓冲区，保留旧居民静态字段引用与摘要', () => {
    const w = create('万人', { ...defaults, start: 10000, limit: 10000 })
    let view = structuredClone(w)
    const first = view.towns[0].people.alive[0]
    for (let i = 0; i < 16; i++) view = season(w, view)
    const current = view.towns[0].people.alive.find((p) => p.id === first.id)!
    expect(current).not.toBe(first)
    expect(current.traits).toBe(first.traits)
    expect(encode(view)).toEqual(encode(w))
    identical(view, w)
  }, 15000)

  it('真实线程处理器支持增量协商、本地快照回退与发送失败后恢复', async () => {
    let reply: Reply | undefined,
      fail = false
    const host = {
      onmessage: (_event: { data: Request }) => {},
      postMessage: (m: Reply, options: StructuredSerializeOptions) => {
        if (fail && m.type !== 'progress') {
          fail = false
          throw Error('模拟传送失败')
        }
        reply = structuredClone(m, options)
      },
    }
    vi.stubGlobal('self', host)
    try {
      await import('./simulation.worker')
      let view!: World
      let id = 0
      function run(command: Command) {
        host.onmessage({ data: structuredClone({ command, id: ++id, seasonDelta: true }) })
        const result = reply!
        expect(result.id).toBe(id)
        if (result.type === 'world') view = result.world
        if (result.type === 'update') view = { ...view, ...result.state }
        if (result.type === 'season') view = unpackSeason(view, result.delta)
        return result.type
      }
      const w = create()
      run({ type: 'create', seed: w.seed })
      expect(run({ type: 'advance', count: 1 })).toBe('season')
      step(w)
      identical(view, w)
      const snapshot = structuredClone(w)
      snapshot.rng ^= 1234
      expect(run({ type: 'restore', data: encode(w), snapshot })).toBe('world')
      identical(view, w)
      expect(run({ type: 'restore', data: encode(w), snapshot: w })).toBe('world')
      for (const command of [
        { type: 'act', action: { town: 1, power: '迁入' } },
        { type: 'create', seed: '其他世界' },
        { type: 'advance', count: 1 },
      ] as const) {
        fail = true
        expect(run(command)).toBe('error')
        expect(run({ type: 'advance', count: 1 })).toBe('season')
        step(w)
        identical(view, w)
      }
      expect(run({ type: 'advance', count: 4 })).toBe('update')
      for (let i = 0; i < 4; i++) step(w)
      identical(view, w)
      for (const until of ['era', 'milestone'] as const) {
        const eras = w.towns.map((t) => t.era),
          count = w.history.length
        expect(run({ type: 'advance', count: 80, until })).toBe('update')
        const begin = w.tick
        do {
          step(w)
          if (until === 'era' ? w.towns.some((t, i) => t.era > eras[i]) : w.history.length > count) break
        } while (w.tick < begin + 80)
        expect(w.tick).toBeLessThan(begin + 80)
        identical(view, w)
      }
      expect(run({ type: 'advance', count: 1 })).toBe('season')
      step(w)
      identical(view, w)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
