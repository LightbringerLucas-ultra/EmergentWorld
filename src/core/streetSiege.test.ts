import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { advancePhase, intervene, replay } from './index'
import { encode } from './rules'
import { deployed } from './campaign'
import { localActor, streetPosition } from './streetSiege'
import { disabledSite } from './warSites'
import { cityPlan } from '../map/cityPlan'
import { citizenMotion } from '../map/citizenMotion'
import type { World } from './types'

const gate = () =>
  replay(JSON.parse(readFileSync(new URL('../../scenarios/2.10/01-青岚街口迎战.json', import.meta.url), 'utf8')))
const next = (w: World) => advancePhase(w, w.flow!.phase === 24 ? 0 : w.flow!.phase + 1)
const clock = (w: World) => (w.tick - 1) * 24 + w.flow!.phase
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

it('守军同来军在当前街区相遇，逐栋实际抵达和施力才损毁，随后抵达议事处才交接', () => {
  const w = gate(),
    c = w.society.cases.at(-1)!,
    s = c.campaign!.field!.street!,
    t = w.towns[s.town],
    city = w.industry.cities[t.id]
  const old = t.polity.nation
  const positions = new Map<number, { x: number; y: number }>()
  let damaged = 0,
    contacts = 0
  while (s.closed === undefined && clock(w) < 540) {
    const before = clock(w)
    for (const a of s.actors) positions.set(a.id, streetPosition(a, before + 0.99999))
    next(w)
    if (clock(w) === before) continue
    for (const a of s.actors) {
      const expected = positions.get(a.id)
      if (expected) expect(gap(expected, streetPosition(a, clock(w)))).toBeLessThan(0.0001)
    }
    if (s.contact?.clock === clock(w) && s.contact.defend.length) contacts++
    const hit = s.strikes.at(-1)
    if (hit && hit.clock === clock(w)) {
      damaged++
      for (const id of hit.ids) {
        const who = s.actors.find((a) => a.id === id)!
        expect(who.role).toBe('来军')
        const door = { x: ((hit.tile % 9) - 4) * 0.5, y: (Math.floor(hit.tile / 9) - 3) * 0.5 + 0.18 }
        expect(gap(streetPosition(who, clock(w)), door)).toBeLessThan(0.65)
      }
      if (hit.tile === 38) {
        expect(disabledSite(city, '仓库')).toBe(false)
        expect(t.polity.nation).toBe(old)
      }
    }
    if (!s.closed) expect(t.polity.nation).toBe(old)
  }
  expect(contacts).toBeGreaterThan(1)
  expect(s.stage).toBe('失守')
  expect(s.strikes.map((l) => l.tile)).toEqual([38, 38, 38, 42, 42, 42])
  expect(damaged).toBe(6)
  expect(c.flag).toBeGreaterThan(0)
  expect(t.polity.nation).not.toBe(old)
  expect(encode(replay(encode(w)))).toEqual(encode(w))
})

it('从同一个城门档拨出现粮，后备逐人到达后才能参战；守住后不赔款或易帜，撤离者及后备步行回家', () => {
  const w = gate(),
    c = w.society.cases.at(-1)!,
    s = c.campaign!.field!.street!,
    t = w.towns[s.town]
  const before = t.food,
    old = t.polity.nation,
    pl = cityPlan(w, t)
  intervene(w, { town: t.id, power: '召集城防' })
  const reserve = s.actors.filter((a) => a.role === '后备')
  expect(reserve.length).toBeGreaterThan(0)
  expect(t.food).toBe(before - 2 * reserve.length)
  expect(() => intervene(w, { town: t.id, power: '召集城防' })).toThrow()
  let shifted = false
  while (s.closed === undefined && clock(w) < 540) {
    next(w)
    for (const a of reserve)
      if (s.closed === undefined && s.contact?.clock === clock(w) && s.contact.defend.includes(a.id))
        expect(clock(w)).toBeGreaterThanOrEqual(a.end)
    for (const a of s.actors.filter((v) => v.role === '避难')) {
      const p = t.people.alive.find((p) => p.id === a.id)!
      if (!p) continue
      expect(localActor(w, t.id, p.id)?.a.id).toBe(a.id)
      expect(deployed(w, t.id).has(p.id)).toBe(true)
      const pose = citizenMotion(w, t, pl, p, w.flow!.phase)
      expect(gap(pose, streetPosition(a, clock(w)))).toBeLessThan(0.0001)
      if (pose.moving && s.closed === undefined) shifted = true
    }
  }
  expect(shifted).toBe(true)
  expect(s.stage).toBe('守住')
  expect(c.flag).toBe(-1)
  expect(t.polity.nation).toBe(old)
  expect(c.transfer).toBe(0)
  expect(w.industry.cities[t.id].warSites?.some((r) => r.tile === 42)).toBe(false)
  expect(s.strikes.filter((a) => a.tile === 38).length).toBeLessThan(3)
  const local = s.actors.filter((a) => a.role === '后备' || a.role === '避难')
  while (clock(w) < Math.max(...local.map((a) => a.end)) + 25) next(w)
  for (const a of local) {
    expect(gap(streetPosition(a, clock(w)), a.home)).toBe(0)
    expect(localActor(w, t.id, a.id)).toBeUndefined()
  }
  expect(encode(replay(encode(w)))).toEqual(encode(w))
})

it('空闲街坊从当刻可观察的院门出发，普通归途、在途货物和工艺工作者保留自己的位置', () => {
  const w = gate(),
    live = gate(),
    c = live.society.cases.at(-1)!,
    s = c.campaign!.field!.street!,
    t = w.towns[s.town]
  const pl = cityPlan(w, t)
  intervene(live, { town: t.id, power: '召集城防' })
  for (const a of s.actors.filter((a) => a.role === '后备')) {
    const member = t.people.alive.find((p) => p.id === a.id)!
    expect(gap(citizenMotion(w, t, pl, member, w.flow!.phase), a.home)).toBeLessThan(0.00001)
  }
  const previous = new Map(t.people.alive.map((p) => [p.id, citizenMotion(w, t, pl, p, w.flow!.phase + 0.99999)]))
  next(live)
  for (const a of s.actors.filter((a) => a.role === '避难'))
    expect(gap(previous.get(a.id)!, a.home)).toBeLessThan(0.00001)
})
it('值守者全部负伤后不再贡献守力，来军全员失能也会当场退却', () => {
  for (const side of ['守军', '来军'] as const) {
    const w = gate(),
      c = w.society.cases.at(-1)!,
      s = c.campaign!.field!.street!
    for (const a of s.actors.filter((a) => a.role === side)) {
      const p = c.sides.flatMap((v) => w.towns[v.town].people.alive).find((p) => p.id === a.id)!
      p.health = 1
    }
    for (let n = 0; n < 180 && s.closed === undefined; n++) next(w)
    expect(s.stage).toBe(side === '守军' ? '失守' : '守住')
    if (side === '来军') expect(s.strikes).toHaveLength(0)
  }
})

it('中途停战使来不及抵达的仓库保持完整，已受损的工坊保留实损', () => {
  const w = gate(),
    c = w.society.cases.at(-1)!,
    s = c.campaign!.field!.street!
  while (!s.strikes.length && clock(w) < 540) next(w)
  intervene(w, { power: '和谈', town: c.sides[0].town, target: c.sides[1].town })
  next(w)
  expect(s.stage).toBe('停战')
  expect(s.strikes).toHaveLength(1)
  expect(c.flag).toBe(-1)
  expect(w.industry.cities[s.town].warSites?.map((r) => r.tile)).toEqual([38])
  expect(encode(replay(encode(w)))).toEqual(encode(w))
})
