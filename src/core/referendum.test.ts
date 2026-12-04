import { describe, it, expect, vi } from 'vitest'
import { create, step, type Town, type Emit } from './index'
import { recipe, encode } from './rules'
import type { Reply, Request } from '../protocol'
import { attach, nations } from './nations'
import { captureBallots, countVotes, keepPoll, maxBallots, maxDetailedPolls } from './referendum'
import type { Person } from './people'

function stand(p: Person, support: boolean) {
  p.job = '生产'
  p.traits[4] = support ? 99 : 0
  p.traits[3] = support ? 0 : 99
  p.wealth = 10
}
function scene() {
  const w = create(),
    [seat, t, near] = w.towns
  const emit: Emit = () => w.nextId++
  for (const v of [t, near]) attach(w, seat, v, emit)
  seat.x = 10
  seat.y = 50
  t.x = 80
  t.y = 50
  near.x = 90
  near.y = 50
  w.tick = 72
  t.polity.loyalty = 27
  near.polity.loyalty = 43
  return { w, seat, t, near, emit }
}
const adults = (t: Town) => t.people.alive.filter((p) => p.age >= 64)
describe('独立公投', () => {
  it('一人一票，家庭分歧与当时姓名、性格不受后续变化影响，平票留国', () => {
    const { w, seat, t, emit } = scene()
    const [a, b] = adults(t),
      child = t.people.alive.find((p) => p.age < 64)!
    t.people.alive = [a, b, child]
    t.pop = 3
    child.mother = a.id
    child.father = b.id
    stand(a, true)
    stand(b, false)
    nations(w, emit)
    const before = structuredClone(w.polls[0])
    expect(before).toMatchObject({ families: 1, yes: 1, no: 1, passed: false, next: 136 })
    expect(before.votes!.map((x) => x.household)).toEqual([a.id, a.id])
    a.name = '变更'
    stand(b, true)
    expect(w.polls[0]).toEqual(before)
    expect(t.polity.nation).toBe(seat.id)
    t.polity.loyalty = 20
    w.tick += 4
    nations(w, emit)
    expect(w.polls).toHaveLength(1)
    w.tick = t.polity.pollAfter
    t.polity.loyalty = 25
    nations(w, emit)
    expect(w.polls[1].passed).toBe(true)
    expect(t.polity.nation).toBe(t.id)
  })
  it('邻城可独立否决随迁议案，发起城仍独立', () => {
    const { w, t, near, seat, emit } = scene()
    for (const p of adults(t)) stand(p, true)
    for (const p of adults(near)) stand(p, false)
    nations(w, emit)
    expect(w.polls.map((p) => p.passed)).toEqual([true, false])
    expect(near.polity.nation).toBe(seat.id)
    expect(t.polity.nation).toBe(t.id)
    expect(w.polls[1].head).toBe(t.id)
  })
  it('真实援助和首都亲友改变同一选民的选择；票数与明细逐项一致', () => {
    const { w, t, seat } = scene()
    const a = adults(t)[0]
    a.traits[3] = a.traits[4] = 50
    a.wealth = 10
    a.job = '生产'
    const before = countVotes(w, t, t, seat)
    expect(before.votes!.find((v) => v.id === a.id)!.score).toBeGreaterThan(0)
    t.polity.aidTrust = 36
    t.people.budget.grant = t.pop * 3
    a.friend = seat.people.alive[0].id
    const after = countVotes(w, t, t, seat)
    expect(after.votes!.find((v) => v.id === a.id)!.score).toBeLessThan(0)
    for (const v of after.votes!)
      expect(v.score).toBe([...after.common, ...v.factors].reduce((x, y) => x + y, 0))
    expect(after.yes + after.no).toBe(adults(t).length)
    expect(after.yes).toBe(after.votes!.filter((v) => v.score > 0).length)
  })
  it('无成人不发起投票或分裂，连续否决延长冷却', () => {
    const { w, t, seat, emit } = scene()
    for (const p of adults(t)) stand(p, false)
    for (const delay of [64, 128, 256, 512, 512]) {
      t.polity.loyalty = 30
      nations(w, emit)
      expect(t.polity.pollAfter - w.tick).toBe(delay)
      w.tick = t.polity.pollAfter
    }
    for (const p of adults(t)) p.age = 12
    t.polity.loyalty = 0
    nations(w, emit)
    expect(t.polity.nation).toBe(seat.id)
    expect(w.polls).toHaveLength(5)
  })
  it('超出场数或人数上限只移除最早的整场明细，汇总永久保留', () => {
    const { w, t, seat } = scene()
    const base = countVotes(w, t, t, seat)
    for (let i = 0; i < maxDetailedPolls + 1; i++) keepPoll(w, { ...base, id: i })
    expect(w.polls.length).toBe(maxDetailedPolls + 1)
    expect(w.polls[0].votes).toBeUndefined()
    expect(w.polls[0].yes).toBe(base.yes)
    for (let i = 30; i < 33; i++)
      keepPoll(w, { ...base, id: i, votes: Array(maxBallots / 2).fill(base.votes![0]) })
    expect(w.polls.filter((p) => p.votes).map((p) => p.id)).toEqual([31, 32])
    expect(w.polls.at(-3)?.individual).toEqual(base.individual)
  })
  it('同季数场公投也可在票据清理前捕获整场记录，比对不符不展示', () => {
    const { w, t, seat } = scene()
    const original = countVotes(w, t, t, seat)
    original.id = 0
    const saved = captureBallots(original, () => {
      for (let i = 0; i <= maxDetailedPolls; i++) keepPoll(w, { ...original, id: i })
    })
    expect(w.polls[0].votes).toBeUndefined()
    expect(saved).toEqual(original)
    expect(() => captureBallots({ ...original, yes: 999 }, () => keepPoll(w, original))).toThrow()
  })
  it('票据重演线程只回复该场明细，回复之后仍保持原世界进度', async () => {
    const w = create()
    while (!w.polls.length && w.tick < 4000) step(w)
    const original = structuredClone(w.polls[0])
    while (w.polls[0].votes && w.tick < 8000) step(w)
    expect(w.polls[0].votes).toBeUndefined()
    const unchanged = encode(w)
    const out: Reply[] = []
    const host = {
      onmessage: (_e: { data: Request }) => {},
      postMessage: (reply: Reply) => out.push(structuredClone(reply)),
    }
    const run = (command: Request['command']) => {
      out.length = 0
      host.onmessage({ data: structuredClone({ id: 1, command }) })
      return out.at(-1)!
    }
    vi.stubGlobal('self', host)
    try {
      await import('../simulation.worker')
      run({ type: 'create', seed: '手头另一个世界' })
      const read = run({ type: 'ballots', data: recipe(w), poll: w.polls[0] })
      expect(read.type === 'ballots' && read.poll).toEqual(original)
      const next = run({ type: 'advance', count: 1 })
      expect(next.type === 'update' && next.state.seed).toBe('手头另一个世界')
      expect(next.type === 'update' && next.state.tick).toBe(1)
      expect(encode(w)).toEqual(unchanged)
    } finally {
      vi.unstubAllGlobals()
    }
  }, 22000)
})
