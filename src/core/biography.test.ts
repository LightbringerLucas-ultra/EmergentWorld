import { describe, it, expect } from 'vitest'
import { create, step, intervene, replay } from './index'
import { recipe, encode } from './rules'
import { traceLife } from './biography'
import { create as oldCreate, step as oldStep } from '../v12'
import { encode as oldEncode } from '../v12/rules'
import { create as create11 } from '../frozen/v11'
import { encode as encode11 } from '../frozen/v11/rules'

describe('按原记录重演人生', () => {
  it('逐项保留同季干预，原世界和存档不变', () => {
    const w = create(),
      id = w.towns[0].people.alive[0].id
    for (const job of ['采集', '研究', '贸易', '生产', '研究', '采集'] as const)
      intervene(w, { town: 0, power: '指派', person: id, job })
    const before = encode(w)
    const result = traceLife(recipe(w), id)
    expect(result.status).toBe('在世')
    expect(result.job).toBe('采集')
    expect(result.entries.filter((e) => e.text.includes('受指派')).length).toBe(6)
    expect(encode(w)).toEqual(before)
    expect(() => traceLife(recipe(w), -1)).toThrow()
    expect(() => traceLife(recipe(w), 9999999)).toThrow()
  })
  it('家长和孩子的出生记录相互印证，死亡后不再推算年龄', () => {
    const w = create()
    let kid
    for (let i = 0; !kid && i < 100; i++) {
      step(w)
      kid = w.towns.flatMap((t) => t.people.alive).find((x) => x.mother && x.age === 0)
    }
    expect(kid).toBeDefined()
    const born = w.tick
    for (let i = 0; i < 430; i++) step(w)
    const mother = traceLife(recipe(w), kid!.mother)
    expect(mother.children).toContainEqual({ id: kid!.id, name: kid!.name })
    const bio = traceLife(recipe(w), kid!.id)
    expect(bio.entries[0]).toMatchObject({ kind: '出生', tick: born, age: 0 })
    const grave = w.towns.flatMap((t) => t.people.dead).find((k) => k.id === kid!.id)!
    expect(bio.status).toBe('已故')
    expect(bio.end).toBe(grave.tick)
    expect(bio.cause).toBe(grave.cause)
    expect(bio.age).toBe(grave.age)
    expect(bio.entries.at(-1)?.kind).toBe('离世')
  })
  it('在途、启航和抵达使用同一个居民与出发编号', () => {
    const w = create()
    while (!w.trips.some((r) => r.mode === '渡海') && w.tick < 400) step(w)
    const r = w.trips.find((r) => r.mode === '渡海')!,
      p = r.people[0]
    const sea = traceLife(recipe(w), p.id)
    expect(sea.status).toBe('在途')
    expect(sea.place).toContain('渡海')
    expect(sea.entries.some((e) => e.event === r.id)).toBe(true)
    for (let i = 0; w.trips.includes(r) && i < 40; i++) step(w)
    const landed = traceLife(recipe(w), p.id)
    const trip = w.moves.find((m) => m.departure === r.id)!
    expect(landed.place).toBe(w.towns[trip.to].name)
    expect(landed.entries.some((e) => e.event === trip.id)).toBe(true)
  })
  it('公投票与当时选票一致，旧居民名册淘汰后仍可重演', () => {
    const w = create()
    while (w.tick < 3000 && !w.polls.length) step(w)
    const poll = w.polls[0],
      v = poll.votes![0]
    const entry = traceLife(recipe(w), v.id).entries.find((e) => e.event === poll.id)!
    expect(entry.tick).toBe(poll.tick)
    expect(entry.text).toContain('评分 ' + v.score)
    expect(entry.text).toContain(v.score > 0 ? '投票赞成脱离' : '投票留国')
    const old = traceLife(recipe(w), 32)
    for (let i = 0; i < 1800; i++) step(w)
    expect(traceLife(recipe(w), 32)).toEqual(old)
  }, 18000)
  it('旧档从接续点记载，保留已故者的真实死因', () => {
    const old = oldCreate()
    for (let i = 0; i < 140; i++) oldStep(old)
    const w = replay(oldEncode(old))
    const live = traceLife(recipe(w), w.towns[0].people.alive[0].id)
    expect(live.entries[0].kind).toBe('接续')
    expect(live.start).toBe(old.tick)
    expect(live.note).toContain('旧档')
    const k = old.towns.flatMap((t) => t.people.dead)[0]
    const dead = traceLife(recipe(w), k.id)
    expect(dead.end).toBe(k.tick)
    expect(dead.cause).toBe(k.cause)
    const v11 = replay(encode11(create11()))
    expect(traceLife(recipe(v11), 32).entries[0].kind).toBe('接续')
  })
})
