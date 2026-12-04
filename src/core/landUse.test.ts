import { it, expect } from 'vitest'
import { create, intervene, replay, step, type World } from './index'
import { defaults, encode } from './rules'
import { sumGold, issuance, sumMoney } from './household'
import { produce } from './economy'
import { labor } from './people'
import { fieldwork } from './landUse'
const start = () => create(undefined, { ...defaults, living: true })
function walk(w: World, route: number[]) {
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1],
      b = route[i],
      n = w.map.width
    if (Math.abs((a % n) - (b % n)) + Math.abs(Math.floor(a / n) - Math.floor(b / n)) !== 1)
      throw Error('路线不连续')
  }
}
it('默认世界第一季有林业、山地矿业和捕鱼，作业量与早季真实库存吻合', () => {
  const w = start(),
    before = w.towns.map((t) => structuredClone(t))
  step(w)
  const seen = new Set<number>()
  for (const x of w.landUse!) {
    const t = w.towns[x.town],
      b = before[t.id],
      map = w.map
    expect(x.tick).toBe(1)
    expect(x.amount).toBeGreaterThan(0)
    expect(x.route[0]).toBe(t.x + t.y * map.width)
    expect(x.route.at(-1)).toBe(x.tile)
    walk(w, x.route)
    if (x.person !== undefined) {
      const p = b.people.alive.find((p) => p.id === x.person)!
      expect(p.age).toBeGreaterThanOrEqual(64)
      expect(p.job).toBe(x.kind === '采矿' ? '生产' : '采集')
      expect(seen.has(p.id)).toBe(false)
      seen.add(p.id)
    }
    if (x.kind === '采矿') {
      expect(map.tiles[x.tile]).toBe(6)
      expect(x.amount).toBe(b.eco.ore + b.eco.coal - t.eco.ore - t.eco.coal)
    }
    if (x.kind === '伐木') {
      expect(map.tiles[x.tile]).toBe(4)
      expect(x.amount).toBe(t.eco.nature.flow.wood)
    }
    if (x.kind === '捕鱼') {
      const f = t.eco.fish!
      expect(map.tiles[x.tile]).toBeLessThan(2)
      expect(map.tiles[x.dock!]).toBeGreaterThanOrEqual(2)
      expect(f.caught).toBe(x.amount)
      expect(f.stock + f.caught).toBe(f.max)
      expect(t.eco.foodNote).toContain('近海渔获 ' + x.amount)
    }
  }
  for (const [k, n] of [
    ['伐木', 4],
    ['采矿', 4],
    ['捕鱼', 2],
  ] as const)
    expect(w.landUse!.filter((x) => x.kind === k)).toHaveLength(n)
  expect(seen.size).toBe(10)
})

it('渔获随鱼群恢复、天气和劳力变化；满仓、资源枯竭不虚构作业', () => {
  const w = start(),
    t = w.towns[1]
  step(w)
  w.landUse = []
  t.eco.ore = t.eco.coal = 0
  t.eco.stock.木材 = 120
  const previous = t.eco.fish!.stock
  const before = t.food
  produce(w, t, labor(w, t), () => 0)
  expect(t.food - before).toBe(t.harvest)
  expect(t.eco.fish!.stock).toBe(previous + t.eco.fish!.grew - t.eco.fish!.caught)
  expect(w.landUse.some((x) => x.kind === '伐木' || x.kind === '采矿')).toBe(false)
  for (const [weather, available, room] of [
    ['暴雨', 3, 10],
    ['天候平稳', 0, 10],
    ['天候平稳', 3, 0],
  ] as const) {
    t.weather = weather
    w.landUse = []
    expect(fieldwork(w, t, 0, 0, available, room).food).toBe(0)
    expect(w.landUse.some((x) => x.kind === '捕鱼')).toBe(false)
  }
})

it('旅团在本季移动前的宿营地采集与补给，跨海交易必须有相连的水路和实际订单', () => {
  const w = start()
  let fish = false,
    trade = false,
    food = false
  for (let i = 0; i < 600 && !(fish && trade && food); i++) {
    const before = w.trips.map((r) => ({ id: r.id, tile: r.route[r.cursor], got: r.gathered }))
    step(w)
    for (const x of w.landUse!) {
      if (x.trip !== undefined) {
        const b = before.find((r) => r.id === x.trip)!
        expect(b.tile).toBe(x.tile)
        const r = w.trips.find((r) => r.id === x.trip)
        if (x.kind === '捕鱼') {
          fish = true
          expect(w.map.tiles[x.tile]).toBeLessThan(2)
          if (r) expect(r.gathered - b.got).toBe(x.amount)
        } else if (x.kind === '补给') {
          food = true
          expect(w.events.some((e) => e.id === x.event && e.kind === '补给')).toBe(true)
        }
      }
      if (x.kind === '海贸') {
        trade = true
        walk(w, x.route)
        const d = w.towns[x.town].eco.deals.find((d) => d.id === x.event)!
        expect(-d.quantity).toBe(x.amount)
        expect(x.unit).toContain(d.good)
        const buyer = w.towns[d.partner],
          end = x.route.at(-1)
        expect(end).toBe(buyer.x + buyer.y * w.map.width)
        expect(w.map.tiles[x.tile]).toBeLessThan(2)
        const mask = x.route.map((i) => (w.map.tiles[i] < 2 ? 'w' : 'l')).join('')
        expect(mask).toMatch(/^l+w+l+$/)
      }
    }
  }
  expect({ fish, trade, food }).toEqual({ fish: true, trade: true, food: true })
  expect(sumGold(w)).toBe(960)
  expect(sumMoney(w)).toBe(w.setup.start * issuance)
  expect(encode(replay(encode(w)))).toEqual(encode(w))
})

it('作业重新选址，启用前和启用后的存档均可重演；2.3经典与渐进模式字节兼容', () => {
  const w = start()
  step(w)
  const tile = w.landUse!.find((x) => x.kind === '伐木')!.tile
  intervene(w, { power: '开垦', town: 0, x: tile % w.map.width, y: Math.floor(tile / w.map.width) })
  for (let i = 0; i < 8; i++) step(w)
  expect(w.map.tiles[tile]).toBe(3)
  const wood = w.landUse!.find((x) => x.town === 0 && x.kind === '伐木')!
  expect(wood.tile).not.toBe(tile)
  expect(w.map.tiles[wood.tile]).toBe(4)
  expect(encode(replay(encode(w)))).toEqual(encode(w))
  // Generated by running d68c4fe (2.3) on AURORA-01, season 140.
  for (const progressive of [false, true]) {
    const old = create(undefined, { ...defaults, progressive })
    for (let i = 0; i < 140; i++) step(old)
    expect(old.landUse).toBeUndefined()
    expect(encode(old).digest).toBe(progressive ? '5e5e1f1' : '78130123')
    intervene(old, { power: '启用现场', town: 0 })
    step(old)
    expect(old.landUse).toBeDefined()
    expect(encode(replay(encode(old)))).toEqual(encode(old))
  }
})
