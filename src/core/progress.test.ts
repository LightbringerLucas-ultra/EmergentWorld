import { describe, it, expect } from 'vitest'
import { create, step, intervene, replay, type World, type Emit } from './index'
import { defaults, encode } from './rules'
import { ongoing, settlePlans } from './plans'
import { develop, produce } from './economy'
import { attach, nations } from './nations'
import { sumMoney, sumGold } from './household'

const start = (seed = 'AURORA-01') => create(seed, { ...defaults, progressive: true })
function until(w: World, predicate: () => boolean, max: number) {
  while (!predicate() && w.tick < max) step(w)
  expect(predicate(), w.seed + ' 第 ' + w.tick + ' 季仍未达到目标').toBe(true)
}
const to = (w: World, tick: number) => until(w, () => w.tick === tick, tick)
const record =
  (w: World): Emit =>
  (t, kind, text, cause, _, parents = []) => {
    const id = w.nextId++
    w.history.push({ town: t.id, kind, text, cause, parents, id, tick: w.tick })
    return id
  }

describe('逐季筹备与复核', () => {
  it('开拓者勘址时仍在途，下一季复核后带原队员及旅记定居，毁坏城址则撤回', () => {
    const w = start()
    until(w, () => w.trips.some((r) => r.to < 0 && r.survey === w.tick), 900)
    const r = w.trips.find((r) => r.to < 0 && r.survey === w.tick)!
    const k = r.route.at(-1)!,
      x = k % w.map.width,
      y = Math.floor(k / w.map.width)
    const names = r.people.map((p) => p.id)
    expect(r.cursor).toBe(r.route.length - 1)
    expect(r.mode).toBe('扎营')
    expect(w.towns.some((t) => t.x === x && t.y === y)).toBe(false)
    expect(r.notes![0].tick).toBe(r.departed)
    expect(r.notes!.at(-1)!.text).toContain('勘查')
    expect(r.notes!.at(-1)!.text).toContain('余粮 ' + r.food)
    const alternate = replay(encode(w))
    intervene(alternate, { town: r.from, power: '水域', x, y })
    step(alternate)
    expect(alternate.towns.some((t) => t.x === x && t.y === y)).toBe(false)
    expect(alternate.trips.find((q) => q.id === r.id)?.returning).toBe(true)
    step(w)
    const move = w.moves.find((m) => m.departure === r.id)!
    expect(move).toMatchObject({ found: true, tick: r.survey! + 1 })
    expect(move.notes).toEqual(expect.arrayContaining(r.notes!))
    expect(move.notes!.at(-1)!.tick).toBe(w.tick)
    expect(w.towns[move.to]).toMatchObject({ x, y, founded: w.tick })
    expect(w.towns[move.to].people.alive.map((p) => p.id)).toEqual(names)
    expect(w.trips.some((q) => q.id === r.id)).toBe(false)
    for (const v of [w, alternate]) {
      expect(sumMoney(v)).toBe(640 * v.setup.start)
      expect(sumGold(v)).toBe(960)
    }
  })
  it('耕作一次性预付知识与材料，试验两季后仍无余粮则推迟推广', () => {
    const w = start(),
      t = w.towns[0],
      emit = record(w),
      e = t.eco
    t.food = 10
    function sampleHarvest() {
      const clone = structuredClone(w),
        v = clone.towns[0]
      clone.tick = 3
      v.food = 1
      produce(clone, v, { 采集: 12, 生产: 0, 研究: 0, 守护: 0, 贸易: 0 }, record(clone))
      return v.harvest
    }
    e.knowledge = 18
    Object.assign(e.stock, { 木材: 8, 石料: 5, 纤维: 3 })
    develop(w, t, emit)
    const p = ongoing(w, t.id, '研究')!
    expect(p).toMatchObject({ subject: '耕作', start: 0, due: 2 })
    expect([e.knowledge, e.stock.木材, e.stock.石料, e.stock.纤维]).toEqual([0, 0, 0, 0])
    w.tick++
    develop(w, t, emit)
    expect(e.tech.耕作).toBeUndefined()
    expect(t.era).toBe(0)
    const trialYield = sampleHarvest()
    w.tick++
    t.food = 0
    develop(w, t, emit)
    expect(e.tech.耕作).toBeUndefined()
    expect(p.end).toBeUndefined()
    w.tick++
    t.food = 1
    develop(w, t, emit)
    expect(p.end).toBe(3)
    expect(t.era).toBe(1)
    expect(sampleHarvest()).toBeGreaterThan(trialYield)
    expect(w.history.find((h) => h.id === e.tech.耕作)?.parents).toContain(p.id)
    expect([e.knowledge, e.stock.木材, e.stock.石料, e.stock.纤维]).toEqual([0, 0, 0, 0])
  })
  it.each([true, false])('合并公示满四季才复核盟约，保留盟约 %s', (keep) => {
    const w = start(),
      [a, b] = w.towns,
      emit = record(w)
    a.era = 3
    b.era = 2
    a.polity.relations[b.id] = b.polity.relations[a.id] = 100
    w.society.allies = [{ nations: [a.id, b.id], since: 0, id: 0 }]
    w.tick = 4
    nations(w, emit)
    const p = ongoing(w, a.id, '合并')!
    expect(p).toMatchObject({ due: 8, subject: b.name })
    expect(b.polity.nation).toBe(b.id)
    w.tick = 7
    settlePlans(w, emit)
    expect(p.end).toBeUndefined()
    if (!keep) w.society.allies = []
    w.tick = 8
    nations(w, emit)
    settlePlans(w, emit)
    expect(p.end).toBe(w.tick)
    expect(p.result).toContain(keep ? '通过' : '撤回')
    expect(b.polity.nation).toBe(keep ? a.id : b.id)
    expect(w.history.at(-1)?.parents).toContain(p.id)
  })
  it.each([true, false])('独立提案公示期间不先计票，低效忠是否持续 %s', (qualifies) => {
    const w = start(),
      [a, b] = w.towns,
      emit = record(w)
    attach(w, a, b, emit)
    b.polity.loyalty = 4
    w.tick = 80
    nations(w, emit)
    const p = ongoing(w, b.id, '公投')!
    expect(p).toMatchObject({ due: 84, subject: a.name })
    expect(w.polls).toHaveLength(0)
    expect(b.polity.nation).toBe(a.id)
    if (!qualifies) b.polity.loyalty = 85
    w.tick = 84
    nations(w, emit)
    settlePlans(w, emit)
    expect(p.end).toBe(w.tick)
    if (qualifies) {
      const q = w.polls[0]
      expect(q.yes + q.no).toBe(b.people.alive.filter((v) => v.age >= 64).length)
      expect(w.history.find((h) => h.id === q.id)?.parents).toContain(p.id)
      expect(b.polity.nation).toBe(q.passed ? b.id : a.id)
    } else {
      expect(w.polls).toHaveLength(0)
      expect(b.polity.nation).toBe(a.id)
      expect(p.result).toContain('撤回')
      expect(w.history.at(-1)?.parents).toContain(p.id)
    }
  })
  it('星港建设至少四季，断电延期，复电验收。晨星扩建按期新增设施', () => {
    const w = start()
    const pending = () => w.plans?.find((p) => p.kind === '星港' && p.end === undefined)
    until(w, () => !!pending(), 1200)
    const p = pending()!
    expect(p.due - p.start).toBe(4)
    to(w, p.due - 1)
    expect(w.orbit.port).toBe(-1)
    expect(w.orbit.flights).toHaveLength(0)
    intervene(w, { town: p.town, power: '磁暴' })
    step(w)
    expect(w.orbit.port).toBe(-1)
    expect(p.end).toBeUndefined()
    intervene(w, { town: p.town, power: '复电' })
    step(w)
    expect(w.orbit.port).toBe(p.town)
    expect(w.history.find((e) => e.id === w.orbit.milestone)?.parents).toContain(p.id)
    expect(p.end).toBe(p.due + 1)
    const dawn = () => ongoing(w, p.town, '晨星')
    until(w, () => !!dawn(), 1600)
    const d = dawn()!,
      before = w.orbit.blocks.length
    to(w, d.due - 1)
    expect(w.orbit.blocks.length).toBe(before)
    step(w)
    expect(d.end).toBe(d.due)
    expect(w.orbit.blocks.length).toBe(before + 1)
    expect(w.orbit.blocks.at(-1)?.type).toBe(d.subject)
  })
  it('在旧世界中途启用后可重演，回溯至启用季或前一季均保留当时的规则', () => {
    const w = create()
    to(w, 19)
    const earlier = encode(w)
    step(w)
    intervene(w, { town: 0, power: '启用进程' })
    const atSwitch = encode(w)
    expect(w.progressive).toBe(true)
    expect(w.setup.progressive).toBeUndefined()
    to(w, 190)
    const file = encode(w)
    expect(encode(replay(file))).toEqual(file)
    expect(encode(replay(file, 20))).toEqual(atSwitch)
    const old = replay(file, 19)
    expect(old.progressive).toBeUndefined()
    expect(old.plans).toBeUndefined()
    expect(encode(old)).toEqual(earlier)
  })
  it.each(['AURORA-01', 'RIVER-01', 'NORTH-7', 'LUCAS'])('%s 无干预可走到新城、公投和晨星', (seed) => {
    const w = start(seed)
    until(w, () => !!(w.towns.length > 4 && w.polls.length && w.orbit.colony?.pop), 2000)
    expect(w.actions).toHaveLength(0)
    expect(w.history.some((h) => h.kind === '筹备' && h.text.includes('公投'))).toBe(true)
    expect(w.history.some((h) => h.kind === '筹备' && h.text.includes('星港'))).toBe(true)
    expect(sumGold(w)).toBe(960)
    expect(sumMoney(w)).toBe(w.setup.start * 640)
  })
})
