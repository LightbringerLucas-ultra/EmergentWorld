import { expect, it } from 'vitest'
import { advancePhase, create, step, replay, intervene } from './index'
import { defaults, encode } from './rules'
import { sumGold } from './household'
import { freightLane } from './freightRoute'
import { duration, nextCursor } from './freightProgress'
import { dispatch, advanceCargo } from './freight'
import type { World } from './types'

const start = (seed = 'AURORA-01') => create(seed, { ...defaults, flow: true })
function firstSale() {
  const w = start()
  for (let i = 0; i < 4; i++) step(w)
  advancePhase(w, 11)
  const f = w.flow!
  expect(f.shipments).toHaveLength(0)
  const cash = w.towns.map((t) => t.eco.cash)
  advancePhase(w, 12)
  const sale = f.shipments[0]
  expect(sale).toMatchObject({
    from: 0,
    to: 1,
    n: 6,
    woven: true,
    sea: true,
    good: '纤维',
    cursor: 0,
    status: '在途',
    start: 108,
  })
  expect(w.towns[0].eco.cash).toBe(cash[0])
  expect(w.towns[1].eco.cash).toBe(cash[1] - sale.escrow)
  expect(w.towns[1].eco.sails).toBe(0)
  return { w, sale }
}
function adjacent(w: World, route: number[]) {
  const width = w.map.width
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1],
      b = route[i]
    if (Math.abs((a % width) - (b % width)) + Math.abs(Math.floor(a / width) - Math.floor(b / width)) !== 1)
      throw Error('路线不相邻')
  }
}
it('默认世界第5季第12刻实际装船，跨季沿岸进退，抵达才启帆、交割、记贸易', () => {
  const { w, sale } = firstSale()
  const cost = sale.escrow,
    b = w.towns[sale.to]
  expect(w.life!.payments.find((p) => p.reason === '货运托管 #' + sale.id)).toMatchObject({
    from: { town: 1, kind: '国库' },
    to: { kind: '托管' },
    amount: cost,
  })
  adjacent(w, sale.route)
  sale.route.forEach((k, i) => expect(w.map.tiles[k] < 2).toBe(i >= sale.boarding && i < sale.landing))
  const total = duration(sale)
  for (let i = 0; i < total; i++) {
    if (w.flow!.phase === 24) {
      const last = sale.cursor
      advancePhase(w, 0)
      expect(sale.cursor).toBe(last)
    }
    const next = nextCursor(sale)
    expect(b.eco.sails).toBe(0)
    expect(sale.status).toBe('在途')
    advancePhase(w, w.flow!.phase + 1)
    expect(sumGold(w)).toBe(960)
    expect(sale.cursor).toBe(next)
    if (i === 55) expect(encode(replay(encode(w)))).toEqual(encode(w))
  }
  expect(sale.status).toBe('交货')
  expect(sale.escrow).toBe(0)
  expect(sale.end).toBe(sale.start + total)
  expect(w.flow!.shipments).not.toContain(sale)
  expect(w.flow!.receipts).toContain(sale)
  expect(b.eco.sails).toBe(8)
  expect(b.eco.deals.at(-1)).toMatchObject({ quantity: 6, woven: true, partner: 0 })
  expect(w.life!.payments.find((p) => p.reason === '货运交割 #' + sale.id)).toMatchObject({
    from: { kind: '托管' },
    to: { town: 0, kind: '国库' },
    amount: cost,
  })
  expect(encode(replay(encode(w)))).toEqual(encode(w))
})

it('水上单刻走四格，途中经过的地块被造陆也会断航，退货超出仓容先封存', () => {
  const { w, sale } = firstSale()
  step(w)
  advancePhase(w, 15)
  const previous = sale.cursor
  expect(nextCursor(sale) - previous).toBe(4)
  const tile = sale.route[previous + 2]
  w.map = { ...w.map, tiles: w.map.tiles.slice() }
  w.map.tiles[tile] = 3
  const reroute = freightLane(w, w.towns[0], w.towns[1])
  if (reroute?.sea) expect(reroute.route.slice(reroute.boarding, reroute.landing)).not.toContain(tile)
  const a = w.towns[0].eco,
    b = w.towns[1].eco
  a.stock.纤维 = 120
  b.stock.纤维 = 118
  const cash = b.cash,
    escrow = sale.escrow
  w.flow!.phase++
  advanceCargo(w, () => w.nextId++)
  expect(sale).toMatchObject({ status: '退还', escrow: 0, cursor: previous })
  expect(b.cash).toBe(cash + escrow)
  expect(sumGold(w)).toBe(960)
  expect(a.stock.纤维 + b.stock.纤维).toBe(240)
  expect(w.flow!.depot).toEqual([
    { town: 0, good: '纤维', quantity: 6 },
    { town: 1, good: '纤维', quantity: 4 },
  ])
  a.stock.纤维 -= 3
  b.stock.纤维 -= 4
  w.flow!.phase++
  advanceCargo(w, () => w.nextId++)
  expect(w.flow!.depot).toEqual([{ town: 0, good: '纤维', quantity: 3 }])
  expect(a.stock.纤维 + b.stock.纤维).toBe(240)
  expect(w.life!.payments.filter((p) => p.reason === '货运退款 #' + sale.id)).toHaveLength(1)
})

it('陆运粮食按实际货量逐格送达，空城或禁运时撤单，两种结局守恒', () => {
  for (const outcome of ['送达', '空城', '禁运']) {
    const w = start(),
      f = w.flow!,
      seller = w.towns[0],
      buyer = w.towns[2]
    advancePhase(w, 12)
    const lane = freightLane(w, seller, buyer)!
    expect(lane.sea).toBe(false)
    adjacent(w, lane.route)
    const [a, b] = [seller.food, buyer.food],
      cash = buyer.eco.cash
    const emit = () => w.nextId++
    dispatch(w, seller, buyer, '粮食', 2, 3, false, lane, emit)
    expect(seller.food).toBe(a - 2)
    expect(buyer.food).toBe(b)
    if (outcome === '空城') buyer.pop = 0
    if (outcome === '禁运') {
      intervene(w, { town: 0, target: 2, power: '争端' })
      intervene(w, { town: 0, target: 2, power: '断交' })
    }
    // Isolate transport from harvest, seasonal consumption and other orders.
    for (let i = 0; f.shipments.length && i < lane.route.length; i++) {
      if (f.phase === 24) {
        w.tick++
        f.phase = 0
      }
      f.phase++
      advanceCargo(w, emit)
      expect(sumGold(w)).toBe(960)
    }
    expect(f.shipments).toHaveLength(0)
    expect(seller.food + buyer.food).toBe(a + b)
    expect(buyer.food).toBe(outcome === '送达' ? b + 2 : b)
    expect(buyer.eco.cash).toBe(outcome === '送达' ? cash - 6 : cash)
    expect(f.receipts[0].status).toBe(outcome === '送达' ? '交货' : '退还')
  }
})

it('多种地形与年代的货运和公库守恒，收据有界且不重复发货', () => {
  for (const seed of ['AURORA-01', 'RIVER', 'ARCHIPELAGO']) {
    const w = start(seed),
      f = w.flow!
    for (let k = 0; k < 160; k++) {
      step(w)
      expect(sumGold(w)).toBe(960)
      expect(f.receipts.length).toBeLessThanOrEqual(12)
      expect(f.shipments.length).toBeLessThanOrEqual(w.towns.length * 2)
      const goods = new Set(f.shipments.map((s) => s.to + s.good))
      expect(goods.size).toBe(f.shipments.length)
      for (const s of f.shipments) {
        expect(s.escrow).toEqual(s.n * s.price)
        expect(s.start % 24).toEqual(12)
      }
    }
  }
}, 30000)
