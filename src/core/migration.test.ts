import { describe, it, expect } from 'vitest'
import { create, step, intervene, replay, type Town, type World } from './index'
import { stride } from './types'
import { defaults, encode } from './rules'
import { expeditionGain, expeditionGoal, households, journey, migrate } from './migration'
import { space } from './people'
import { territory, movementCost } from './territory'

function totals(w: World) {
  const count = (key: 'arrivals' | 'departures') => w.towns.reduce((a, t) => a + t[key], 0)
  return {
    people: w.towns
      .flatMap((t) => t.people.alive.map((p) => [p.id, p.wealth, p.clan, p.age, p.skill]))
      .sort((a, b) => a[0] - b[0]),
    bank: w.towns.reduce((s, t) => s + t.people.bank, 0),
    cash: w.towns.reduce((s, t) => s + t.eco.cash, 0),
    food: w.towns.reduce((s, t) => s + t.food, 0),
    net: count('arrivals') - count('departures'),
  }
}
function plain() {
  const w = create('平原', { ...defaults, start: 240 })
  w.map.tiles.fill(3)
  w.towns.forEach((t, i) => {
    t.x = 40 + i * 35
    t.y = 100
    t.food = 3 * t.pop
  })
  w.tick = 80
  return w
}
const coord = (w: World, t: Town) => t.y * w.map.width + t.x

describe('开拓与迁徙', () => {
  it('绕开山脉，选最低成本路线；隔海不可达，造陆后缓存失效', () => {
    const w = plain(),
      [s, t] = w.towns
    for (let y = 0; y < w.map.height; y++) w.map.tiles[y * w.map.width + 50] = 1
    for (let x = 55; x < 70; x++) w.map.tiles[100 * w.map.width + x] = 6
    expect(journey(w, s, t)).toBeUndefined()
    intervene(w, { power: '造陆', town: 0, x: 50, y: 100 })
    const trip = journey(w, s, t)!
    expect(trip.route[0]).toBe(coord(w, s))
    expect(trip.route.at(-1)).toBe(coord(w, t))
    expect(trip.cost).toBe(37)
    expect(trip.route.slice(1).reduce((a, i) => a + movementCost(w.map.tiles[i]), 0)).toBe(trip.cost)
    intervene(w, { power: '水域', town: 0, x: 50, y: 100 })
    expect(journey(w, s, t)).toBeUndefined()
  })

  it('相似条件下亲友关系会逆转远近选择，同行者和公账守恒', () => {
    const w = plain()
    const [s] = w.towns
    for (const t of w.towns) {
      t.capacity = 100
      t.fertility = 100
      t.eco.nature.water = 80
      t.eco.nature.pollution = 0
    }
    s.food = 1
    s.drought = 6
    const ref = structuredClone(w)
    migrate(ref, () => ref.nextId++)
    expect(ref.moves.at(-1)!.to).toBe(1)
    for (const p of s.people.alive) p.friend = w.towns[2].people.alive[0].id
    const before = totals(w)
    migrate(w, () => w.nextId++)
    expect(w.moves.at(-1)!.to).toBe(2)
    expect(totals(w)).toEqual(before)
  })

  it('缺粮旱村可整户移居，同村两个监护人与孩子保持在一起', () => {
    const w = plain(),
      [s] = w.towns
    s.drought = 6
    s.food = 3
    const a = s.people.alive
    const parents = a.filter((p) => p.age >= 64 && p.id !== s.polity.leader).slice(0, 2)
    const child = a.find((p) => p.age < 64)!
    child.mother = parents[0].id
    child.father = parents[1].id
    for (const p of a) if (!parents.includes(p) && p.age >= 64) p.order = w.tick + 10
    for (const p of parents) p.traits[4] = 99
    const group = households(s).find((g) => g.includes(child))!
    expect(group).toHaveLength(3)
    const before = totals(w)
    migrate(w, () => w.nextId++)
    const move = w.moves.at(-1)!
    expect(move.from).toBe(0)
    expect(move.count).toBe(3)
    for (const p of group) expect(w.towns[move.to].people.alive.includes(p)).toBe(true)
    expect(totals(w)).toEqual(before)
  })

  it('建城受筹备、家庭、地形和领土约束，库存与国库不会凭空增加', () => {
    const w = plain(),
      [src] = w.towns
    const owners = territory(w)
    const gain = expeditionGain(src)
    const before = totals(w)
    expect(gain).toBeGreaterThan(0)
    expect(expeditionGain({ ...src, food: 0 })).toBeLessThan(0)
    const isolated = structuredClone(w)
    isolated.map.tiles.fill(0)
    isolated.map.tiles[coord(w, src)] = 3
    isolated.towns[0].expedition = expeditionGoal(w, src)
    migrate(isolated, () => 0)
    expect(isolated.towns).toHaveLength(4)
    src.expedition = expeditionGoal(w, src)
    migrate(w, () => w.nextId++)
    const colony = w.towns[4]
    expect(colony.origin).toBe(src.id)
    expect(src.expedition).toBe(0)
    expect([src.id, -1]).toContain(owners[coord(w, colony)])
    for (const v of w.towns.slice(0, 4))
      expect(Math.hypot(v.x - colony.x, v.y - colony.y)).toBeGreaterThanOrEqual(19)
    expect(colony.polity.nation).toBe(src.polity.nation)
    expect(colony.settlers).toBe(colony.arrivals)
    expect(colony.people.alive.every((r) => r.id % stride === src.id)).toBe(true)
    expect(Object.values(colony.eco.stock).every((x) => x === 0)).toBe(true)
    expect(totals(w)).toEqual(before)
  })

  it('优先复居旧城，保留原财政、库存、故人、地址和开创日期', () => {
    const w = plain(),
      [src, to] = w.towns
    while (to.pop) intervene(w, { power: '疫病', town: to.id })
    const old = structuredClone(to),
      before = totals(w)
    src.expedition = expeditionGoal(w, src)
    migrate(w, () => w.nextId++)
    expect(w.towns.length).toBe(4)
    expect(to.pop).toBeGreaterThanOrEqual(6)
    expect(to.eco.cash).toBeGreaterThanOrEqual(old.eco.cash)
    expect(to.eco.stock).toEqual(old.eco.stock)
    expect(to.people.dead).toEqual(old.people.dead)
    expect([to.x, to.y, to.founded]).toEqual([old.x, old.y, old.founded])
    expect(totals(w)).toEqual(before)
  })

  it('跨越拓殖季节的可迁移回放和分支一致；世界名额严守上限', () => {
    const w = create()
    while (w.towns.length < 5 && w.tick < 400) step(w)
    expect(w.towns.length).toBe(5)
    const first = w.tick,
      firstDigest = encode(w).digest
    const to = w.towns[4]
    intervene(w, { power: '迁入', town: 4, species: '人类' })
    expect(to.people.alive.some((p) => p.id % stride === 4)).toBe(true)
    const f = encode(w)
    // Rewind to the previous season and advance without that season's command.
    const branch = replay(f, first - 1)
    expect(branch.towns.length).toBe(4)
    step(branch)
    expect(encode(branch).digest).toBe(firstDigest)
    const copy = replay(JSON.parse(JSON.stringify(f)))
    for (let i = 0; i < 165; i++) {
      step(w)
      step(copy)
    }
    expect(encode(copy)).toEqual(encode(w))
    for (const t of w.towns) while (space(w, t)) intervene(w, { town: t.id, power: '迁入' })
    expect(w.towns.reduce((n, t) => n + t.pop, 0)).toBe(1000)
    expect(() => intervene(w, { town: to.id, power: '迁入' })).toThrow()
    for (let i = 0; i < 80; i++) {
      step(w)
      const ids = w.towns.flatMap((t) => t.people.alive.map((p) => p.id))
      expect(ids.length).toBeLessThanOrEqual(w.setup.limit)
      expect(new Set(ids).size).toBe(ids.length)
    }
    expect(w.moves.length).toBeLessThanOrEqual(60)
  }, 15000)
})
