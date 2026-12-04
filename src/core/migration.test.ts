import { describe, it, expect } from 'vitest'
import { create, step, intervene, replay, type Town, type World } from './index'
import { stride } from './types'
import { defaults, encode } from './rules'
import { expeditionGain, expeditionGoal, households, journey, migrate, travel } from './migration'
import { space } from './people'
import { territory, movementCost } from './territory'

function totals(w: World) {
  const places = w.orbit.colony ? [...w.towns, w.orbit.colony] : w.towns
  const moving = [...w.trips, ...w.orbit.flights]
  const count = (key: 'arrivals' | 'departures') => places.reduce((a, t) => a + t[key], 0)
  const people = places.flatMap((t) => t.people.alive).concat(moving.flatMap((r) => r.people))
  const transit = (key: 'food' | 'cash' | 'bank') => moving.reduce((n, t) => n + t[key], 0)
  return {
    people: people.map((p) => [p.id, p.wealth, p.clan, p.skill]).sort((a, b) => a[0] - b[0]),
    bank: places.reduce((s, t) => s + t.people.bank, transit('bank')),
    cash: places.reduce((s, t) => s + t.eco.cash, transit('cash')),
    food: places.reduce((s, t) => s + t.food, transit('food')),
    net:
      count('arrivals') -
      count('departures') +
      moving.reduce((n, r) => n + r.people.length, 0) +
      w.towns.reduce((s, t) => s + t.roadDeaths, 0),
  }
}
function finish(w: World) {
  for (let i = 0; w.trips.length && i < 40; i++) {
    w.tick++
    travel(w, () => w.nextId++)
  }
  expect(w.trips.length).toBe(0)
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
  it('默认世界早期可见渡海，援粮后可回放出发与抵达', () => {
    const w = create()
    while (!w.trips.some((r) => r.mode === '渡海') && w.tick < 400) step(w)
    const trip = w.trips.find((r) => r.mode === '渡海')!
    expect(trip.seaSteps).toBeGreaterThan(0)
    expect(w.map.tiles[trip.route[trip.cursor]]).toBeLessThan(2)
    const start = trip.food
    intervene(w, { town: trip.from, power: '援粮', target: trip.id })
    expect(trip.food - start).toBe(2 * trip.people.length)
    const branch = replay(encode(w))
    for (let i = 0; w.trips.includes(trip) && i < 50; i++) {
      step(w)
      step(branch)
      expect(trip.stored + trip.supply - trip.ate).toBe(trip.food)
      expect(totals(w).cash).toBe(960)
    }
    expect(w.moves.some((m) => m.departure === trip.id && m.seaSteps! > 0)).toBe(true)
    expect(encode(w)).toEqual(encode(branch))
    expect(() => intervene(w, { town: trip.from, power: '援粮', target: trip.id })).toThrow()
  })

  it('新址被淹后折返，在途者与钱财全部回归原城', () => {
    const w = plain(),
      src = w.towns[0]
    src.expedition = expeditionGoal(w, src)
    const before = totals(w)
    migrate(w, () => w.nextId++)
    const r = w.trips[0]
    w.tick++
    travel(w, () => w.nextId++)
    expect(r.cursor).toBeGreaterThan(0)
    const target = r.route.at(-1)!
    intervene(w, {
      town: src.id,
      power: '水域',
      x: target % w.map.width,
      y: Math.floor(target / w.map.width),
    })
    finish(w)
    expect(w.towns.length).toBe(4)
    expect(w.moves.at(-1)).toMatchObject({ to: src.id, returned: true, departure: r.id })
    expect(totals(w)).toEqual({ ...before, food: before.food - r.ate + r.gathered })
    expect(r.route[0]).toBe(r.route.at(-1))
  })

  it('新水域包围时先扎营，母城具备材料后可派船救援', () => {
    const w = plain(),
      a = w.towns[0]
    a.expedition = expeditionGoal(w, a)
    migrate(w, () => w.nextId++)
    const r = w.trips[0]
    w.tick++
    travel(w, () => w.nextId++)
    const here = r.route[r.cursor]
    for (const offset of [-1, 1, -w.map.width, w.map.width]) w.map.tiles[here + offset] = 1
    w.tick++
    travel(w, () => w.nextId++)
    expect(r.blocked).toBe(true)
    expect(r.mode).toBe('扎营')
    a.era = 1
    a.eco.stock.木材 = 36
    a.eco.stock.纤维 = 18
    finish(w)
    expect(r.seaSteps).toBeGreaterThan(0)
    expect(r.returning).toBe(true)
    expect(a.eco.stock.木材).toBeLessThan(36)
  })

  it('城际购粮以真实公款支付，途中离世入故人册，个人遗产守恒', () => {
    const w = plain(),
      [a, b] = w.towns
    a.expedition = expeditionGoal(w, a)
    migrate(w, () => w.nextId++)
    const r = w.trips[0]
    a.food = 0
    b.x = a.x + 4
    r.food = r.stored = 0
    const before = totals(w)
    const coins = () => totals(w).bank + totals(w).people.reduce((n, p) => n + p[1], 0)
    const amount = coins()
    const elderly = r.people[0]
    elderly.age = elderly.life - 1
    const cash = b.eco.cash
    w.tick++
    travel(w, () => w.nextId++)
    expect(r.mode).toBe('补给')
    expect(b.eco.cash - cash).toEqual(r.received - r.gathered)
    expect(r.losses).toBe(1)
    expect(a.roadDeaths).toBe(1)
    expect(a.people.dead.at(-1)?.id).toBe(elderly.id)
    expect(coins()).toBe(amount)
    expect(totals(w).cash).toBe(before.cash)
    expect(totals(w).net).toBe(0)
  })
  it('绕开山脉，造陆与造船会改变隔海可达性', () => {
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
    s.era = 1
    s.eco.stock.木材 = 8
    s.eco.stock.纤维 = 4
    expect(journey(w, s, t)!.water).toBeGreaterThan(0)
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
    expect(ref.trips.at(-1)!.to).toBe(1)
    for (const p of s.people.alive) p.friend = w.towns[2].people.alive[0].id
    const before = totals(w)
    migrate(w, () => w.nextId++)
    expect(w.trips.at(-1)!.to).toBe(2)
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
    const trip = w.trips[0]
    const age = child.age
    expect(totals(w)).toEqual(before)
    for (const p of group) {
      expect(s.people.alive.includes(p)).toBe(false)
      expect(trip.people.includes(p)).toBe(true)
    }
    finish(w)
    const move = w.moves.at(-1)!
    expect(move.from).toBe(0)
    expect(move.count).toBe(3)
    for (const p of group) expect(w.towns[move.to].people.alive.includes(p)).toBe(true)
    expect(child.age).toBe(age + w.tick - trip.departed)
    expect(trip.stored + trip.supply - trip.ate).toBe(trip.food)
    expect(totals(w)).toEqual({ ...before, food: before.food + trip.gathered - trip.ate })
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
    expect(w.towns.length).toBe(4)
    expect(totals(w)).toEqual(before)
    const trip = w.trips[0]
    expect(trip.to).toBe(-1)
    finish(w)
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
    expect(totals(w)).toEqual({ ...before, food: before.food - trip.ate })
  })

  it('优先复居旧城，保留原财政、库存、故人、地址和开创日期', () => {
    const w = plain(),
      [src, to] = w.towns
    while (to.pop) intervene(w, { power: '疫病', town: to.id })
    const old = structuredClone(to),
      before = totals(w)
    src.expedition = expeditionGoal(w, src)
    migrate(w, () => w.nextId++)
    expect(totals(w)).toEqual(before)
    expect(to.pop).toBe(0)
    const trip = w.trips[0]
    finish(w)
    expect(w.towns.length).toBe(4)
    expect(to.pop).toBeGreaterThanOrEqual(6)
    expect(to.eco.cash).toBeGreaterThanOrEqual(old.eco.cash)
    expect(to.eco.stock).toEqual(old.eco.stock)
    expect(to.people.dead).toEqual(old.people.dead)
    expect([to.x, to.y, to.founded]).toEqual([old.x, old.y, old.founded])
    expect(totals(w)).toEqual({ ...before, food: before.food + trip.gathered - trip.ate })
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
    expect(totals(w).people.length).toBe(1000)
    expect(() => intervene(w, { town: to.id, power: '迁入' })).toThrow()
    for (let i = 0; i < 80; i++) {
      step(w)
      const ids = totals(w).people.map((p) => p[0])
      expect(ids.length).toBeLessThanOrEqual(w.setup.limit)
      expect(new Set(ids).size).toBe(ids.length)
    }
    expect(w.moves.length).toBeLessThanOrEqual(60)
  }, 15000)
})
