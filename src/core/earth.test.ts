import { expect, it, vi } from 'vitest'
import { create, intervene, replay, step, type World } from './index'
import { defaults, encode, maxTick } from './rules'
import { shifting } from './earth'
import { siteAt } from './continent'
import { atlasAt } from './atlas'
import type { Command, Reply, Request } from '../protocol'
import { unpackSeason } from '../delta'
const setup = { ...defaults, living: true }
const start = () => create('AURORA-01', setup)

it.each(['造陆', '造山', '水域', '植林', '开垦'] as const)(
  '%s 由内到外逐季转化，维持地貌、肥力、版图和存档一致',
  (power) => {
    const w = start(),
      t = w.towns[0],
      prior = w.map
    const founded = w.history.find((e) => e.borders)!
    intervene(w, { town: 0, power })
    const p = w.earth!,
      { width } = prior
    const range = (k: number) => ((k % width) - t.x) ** 2 + (Math.floor(k / width) - t.y) ** 2
    const edits = p.area
    expect(edits.length).toBeGreaterThan(0)
    expect(edits.length).toBeLessThanOrEqual(49)
    expect(w.history.at(-1)?.id).toBe(p.id)
    expect(w.history.at(-1)?.altered).toBeUndefined()
    expect(p.step).toBe(0)
    expect(w.map).toBe(prior)
    expect(shifting(w)).toBe(true)
    const target = { 造陆: 3, 造山: 6, 水域: 1, 植林: 4, 开垦: 3 }[power]
    for (let i = 0; i < edits.length; i++) {
      const [k, was] = edits[i]
      expect(prior.tiles[k]).toBe(was)
      expect(range(k)).toBeLessThanOrEqual(16)
      if (i) expect(range(k)).toBeGreaterThanOrEqual(range(edits[i - 1][0]))
      if (power === '植林' || power === '开垦') expect([3, 4, 5]).toContain(was)
      else expect(range(k)).toBeGreaterThan(0)
    }
    const expected = prior.tiles.slice()
    for (let season = 1; season <= p.duration; season++) {
      step(w)
      expect(p.step).toBe(season)
      expect(p.done).toBe(Math.ceil((edits.length * season) / p.duration))
      expect(p.recent.length).toBeGreaterThan(0)
      for (const [k, old] of p.recent) {
        expect(expected[k]).toBe(old)
        expected[k] = target
      }
      expect(JSON.stringify(w.map.tiles)).toBe(JSON.stringify(expected))
      expect(t).toMatchObject(siteAt(w.map, t.id, t.x, t.y))
      const log = w.history.filter((e) => e.kind === '地形').at(-1)!
      expect(log.parents).toContain(p.id)
      expect(log.altered).toEqual(p.recent)
      if (season === 1) expect(encode(replay(encode(w)))).toEqual(encode(w))
    }
    expect(p.skipped).toBe(0)
    expect(shifting(w)).toBe(false)
    expect(w.map).not.toBe(prior)
    expect(JSON.stringify(atlasAt(w, founded).map.tiles)).toBe(JSON.stringify(prior.tiles))
    const rewind = replay(encode(w), 0)
    expect(shifting(rewind)).toBe(true)
    for (let i = 0; i < p.duration; i++) step(rewind)
    expect(encode(rewind)).toEqual(encode(w))
  },
)

it('非法位置、重复改造、余季不足没有副作用；角落不越界', () => {
  const w = start()
  function rejected(x: number, y: number) {
    const before = encode(w)
    expect(() => intervene(w, { power: '造山', town: 0, x, y })).toThrow()
    expect(encode(w)).toEqual(before)
  }
  rejected(-1, 0)
  rejected(0, w.map.height)
  intervene(w, { power: '造山', town: 0, x: 0, y: 0 })
  rejected(1, 1)
  for (const [k] of w.earth!.area)
    expect((k % w.map.width) ** 2 + Math.floor(k / w.map.width) ** 2).toBeLessThanOrEqual(16)
  while (shifting(w)) step(w)
  rejected(0, 0)
  w.tick = maxTick - 1
  rejected(12, 12)
})

it('圈定后出现新城址或旧地貌已变化时跳过并记账', () => {
  const w = start()
  intervene(w, { town: 0, power: '水域' })
  step(w)
  const p = w.earth!
  // Occupy an outer-ring tile after planning, and change a second tile.
  const [k, was] = p.area.at(-1)!,
    j = p.area.at(-2)![0]
  w.towns[1].x = k % w.map.width
  w.towns[1].y = Math.floor(k / w.map.width)
  w.map.tiles[j] = 7
  while (shifting(w)) step(w)
  expect(p.skipped).toBe(2)
  expect(w.map.tiles[k]).toBe(was)
  expect(w.map.tiles[j]).toBe(7)
  expect(w.history.filter((e) => e.kind === '地形').flatMap((e) => e.altered!)).toHaveLength(p.done - 2)
})

it('单季和批量推进都传回已改变的地图，完成后恢复差量传输', async () => {
  const replies: Reply[] = []
  const host = {
    onmessage: (_e: { data: Request }) => {},
    postMessage: (r: Reply) => {
      if (r.type !== 'progress') replies.push(structuredClone(r))
    },
  }
  let world: World | undefined
  function run(command: Command) {
    host.onmessage({ data: { id: replies.length + 1, command, seasonDelta: true } })
    const r = replies.at(-1)!
    if (r.type === 'world') world = r.world
    if (r.type === 'season') world = unpackSeason(world!, r.delta)
    return r.type
  }
  vi.stubGlobal('self', host)
  try {
    await import('../simulation.worker')
    run({ type: 'create', seed: 'AURORA-01', setup })
    run({ type: 'act', action: { town: 0, power: '造山' } })
    const first = world!.map
    expect(run({ type: 'advance', count: 1 })).toBe('world')
    expect(world!.earth!.step).toBe(1)
    expect(run({ type: 'advance', count: 4 })).toBe('world')
    expect(shifting(world!)).toBe(false)
    expect(JSON.stringify(world!.map)).not.toBe(JSON.stringify(first))
    expect(run({ type: 'advance', count: 1 })).toBe('season')
    expect(encode(replay(encode(world!)))).toEqual(encode(world!))
  } finally {
    vi.unstubAllGlobals()
  }
})
