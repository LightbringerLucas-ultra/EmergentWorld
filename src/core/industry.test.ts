import { describe, expect, it } from 'vitest'
import { create, intervene, step, replay, type World } from './index'
import { encode } from './rules'
import { sumMoney, sumGold } from './household'
import { intention } from './social'

function audit(w: World) {
  if (sumGold(w) !== 960 || sumMoney(w) !== 64000) throw Error('货币不守恒于季 ' + w.tick)
  for (const c of w.industry.cities) {
    let shipped = 0
    for (const o of c.orders) {
      if (o.end < 0) {
        if (!c.road.includes(o.cell) || o.escrow !== o.price) throw Error('在途失配')
        shipped += o.quantity
      } else if (o.escrow) throw Error('重复扣款')
    }
    if (c.made !== c.stock + shipped + c.supplies + c.used) throw Error('工料不守恒')
    for (const n of c.notes) {
      if (n.payments.reduce((s, p) => s + p[1], 0) !== n.paid) throw Error('还款不平')
      if (n.end >= 0 && n.paid + n.writeoff !== n.interest + n.principal) throw Error('借据与兑付不符')
      if (n.end < 0 && c.deposit + n.paid !== n.principal + c.bank) throw Error('银行资产不符')
    }
  }
}
function until(w: World, tick: number) {
  while (w.tick < tick) {
    step(w)
    audit(w)
  }
}
function launch() {
  const w = create()
  for (let i = 0; i < 50 && !w.industry.cities[0].orders.length; i++) until(w, w.tick + 1)
  const c = w.industry.cities[0],
    o = c.orders.at(-1)!
  expect(o.status).toBe('在途')
  expect(w.towns[0].people.alive.find((p) => p.id === o.worker.id)?.journal.slice(-4)).toEqual([
    w.tick,
    5,
    -1,
    15,
  ])
  return { w, c, o }
}
describe('街区、货物和银行', () => {
  it('同档分支的收入、通行、信用与清算可逐季复验', () => {
    const { w, c, o } = launch()
    const clear = replay(encode(w)),
      a = clear.industry.cities[0],
      start = w.tick
    intervene(w, { town: 0, power: '阻路', target: c.road[2] })
    const p = w.towns[0].people.alive.find((p) => p.id === o.worker.id)!
    expect(intention(w, p, 1, 0)).toBeLessThan(intention(clear, p, 1, 0))
    until(w, start + 1)
    expect(o.status).toBe('滞留')
    until(w, start + 6)
    until(clear, start + 6)
    expect(o.status).toBe('退货')
    expect(c.stock).toBe(4)
    expect(a.orders[0].status).toBe('入库')
    expect(a.orders.reduce((s, x) => s + x.wages, 0)).toBeGreaterThan(o.wages)
    expect(a.notes[0].paid).toBe(11)
    until(w, start + 20)
    expect(c.notes[0].end).toBe(-1)
    expect(c.notes[0].due).toBe(w.tick)
    until(w, start + 24)
    expect(c.notes[0].writeoff).toBeGreaterThan(0)
    expect(c.rescued).toBe(4)
    expect(c.firm).toBeNull()
    expect(w.history.some((e) => e.town === 0 && e.kind === '清算')).toBe(true)
    until(w, start + 64)
    expect(c.block).toBe(-1)
    expect(c.firm!.id).not.toBe(o.firm)
    expect(c.notes[1].interest).toBe(2)
    expect(encode(replay(encode(w)))).toEqual(encode(w))
  })
  it('非法地块不改变世界，修复后同批重发不重付工资', () => {
    const { w, c, o } = launch(),
      id = c.road[1],
      before = encode(w)
    expect(() => intervene(w, { town: 0, power: '阻路', target: c.warehouse })).toThrow()
    expect(encode(w)).toEqual(before)
    intervene(w, { town: 0, power: '阻路', target: id })
    until(w, w.tick + 7)
    intervene(w, { town: 0, power: '修路', target: id })
    until(w, w.tick + 1)
    const retry = c.orders[1]
    expect(retry.batch).toBe(o.batch)
    expect(retry.wages).toBe(0)
    expect(retry.worker).toEqual(o.worker)
    until(w, w.tick + 5)
    expect(retry.status).toBe('入库')
    expect(c.stock).toBe(0)
  })
  it('城市建设、业主更替及轨道殖民后每季资金和工料守恒', () => {
    const w = create()
    until(w, 800)
    expect(w.industry.cities).toHaveLength(w.towns.length)
    expect(w.industry.cities.some((c) => c.firm && c.firm.paid >= 6)).toBe(true)
    const seen = new Set<number>()
    for (const city of w.industry.cities) {
      const tiles = city.sites.map((s) => s.tile)
      expect(new Set(tiles).size).toBe(tiles.length)
      for (const order of city.orders) {
        expect(seen.has(order.id)).toBe(false)
        seen.add(order.id)
      }
    }
  }, 20000)
})
