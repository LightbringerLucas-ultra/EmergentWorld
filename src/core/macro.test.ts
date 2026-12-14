import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { create, replay, advancePhase, intervene, step, type World } from './index'
import { sumGold, sumMoney } from './household'
import { defaults, encode, recipe } from './rules'
import { recallMoment } from '../macroRecall'
import {
  beginMacro,
  recordedPath,
  supplyTarget,
  tradeBook,
  reviewTrade,
  generators,
  type Receipt,
} from './macro'
import { horizon, nextMacro, type MacroWatch } from '../macroView'
import { checkEco, reserve } from './economy'
import { migrate, musterTarget } from './migration'
import { fairOpen } from './competition'
import { routes } from '../map/macroScene'
import { campOffset, meetup } from '../map/muster'
import { fieldAt } from './streetPlan'
import { homeAt } from './homeGeometry'
import { macroCases, sampleView } from '../macroSamples'

const example = (name: string) =>
  JSON.parse(readFileSync(new URL('../../scenarios/' + name + '.json', import.meta.url), 'utf8'))
const fresh = (seed = 'AURORA-01') => create(seed, { ...defaults, flow: true, macro: true })
function until(w: World, tick: number) {
  while (w.tick < tick) step(w)
  return w
}
function find(w: World, watch: MacroWatch) {
  const tick = w.tick,
    phase = w.flow!.phase
  for (let i = 0; i < horizon; i++) {
    step(w)
    const event = nextMacro(w, watch, tick, phase)
    if (event) return event
  }
  throw Error('未遇到预期事件')
}
const balances = (w: World) => [sumMoney(w), sumGold(w)]
function verify(w: World) {
  const ids = w.towns
    .flatMap((t) => t.people.alive.map((p) => p.id))
    .concat(w.trips.flatMap((r) => r.people.map((p) => p.id)))
  expect(new Set(ids).size).toBe(ids.length)
  for (const town of w.towns) {
    expect(town.people.alive).toHaveLength(town.pop)
    checkEco(w, town)
  }
  expect(w.macro!.notes.length).toBeLessThanOrEqual(72)
  const receipts = w.macro!.receipts
  expect(receipts.every((r) => r.tick > w.tick - 64 && r.n > 0 && r.gold > 0)).toBe(true)
  expect(new Set(receipts.map((r) => r.order)).size).toBe(receipts.length)
}

describe('全境演变是新规则，历史世界按原样接续', () => {
  it('不污染旧档、同季存档或升级前的分支', () => {
    const data = example('2.13/01-青岚议政与公学')
    const w = replay(data)
    expect(w.macro).toBeUndefined()
    expect(encode(w)).toEqual(data)
    intervene(w, { power: '启用全境演变', town: 0 })
    expect(w.flow?.nextMacro).toBe(true)
    expect(w.macro).toBeUndefined()
    const pending = replay(encode(w))
    step(pending)
    expect(pending.macro).toBeUndefined()
    advancePhase(pending, 0)
    expect(pending.macro?.start).toBe(data.tick + 1)
    expect(pending.macro?.receipts).toEqual([])
    expect(() => intervene(pending, { power: '启用全境演变', town: 0 })).toThrow()
    until(pending, 36)
    const restored = replay(encode(pending))
    expect(encode(restored)).toEqual(encode(pending))
    expect(encode(replay(data))).toEqual(data)
    const old = create('AURORA-01')
    intervene(old, { power: '启用全境演变', town: 0 })
    step(old)
    expect(old.flow?.urban && old.macro).toBeTruthy()
    expect(encode(replay(encode(old)))).toEqual(encode(old))
  }, 30000)
  it('开局校验规则，有意篡改旧档的开关无法通过摘要验证', () => {
    expect(() => create('X', { ...defaults, macro: true })).toThrow()
    const old = example('2.13/01-青岚议政与公学')
    old.setup.macro = true
    expect(() => replay(old)).toThrow()
    const bare = create('AURORA-01', { ...defaults, flow: true, urban: true })
    const off = create('AURORA-01', { ...defaults, flow: true, urban: true, macro: false })
    expect(encode(off)).toEqual(encode(bare))
  })
})

describe('实物周转和跨城影响', () => {
  it('互市按双方生效，约满、合邦或手动交涉后不保留同价优先', () => {
    const w = until(fresh(), 20)
    const [a, b] = w.towns
    const c = Object.values(w.macro!.contacts).find((c) => c.a === 0 && c.b === 1)!
    expect(c.fair).toBe(36)
    expect(fairOpen(w, a, b)).toBe(true)
    expect(fairOpen(w, b, a)).toBe(true)
    expect(fairOpen({ ...w, tick: c.fair }, a, b)).toBe(false)
    const prev = b.polity.nation
    b.polity.nation = a.polity.nation
    expect(fairOpen(w, a, b)).toBe(false)
    b.polity.nation = prev
    intervene(w, { town: 1, target: 0, power: '争端' })
    expect(fairOpen(w, b, a)).toBe(false)
    expect(c.cooldown).toBeGreaterThan(w.tick)
  })
  it('回看精确到自动事件和同刻的每次手动操作，不预支之后的变化', () => {
    const w = until(fresh(), 19)
    advancePhase(w, 22)
    const auto = w.macro!.notes.find((e) => e.stage === '互市开张')!
    const orig = encode(w)
    intervene(w, { town: 1, target: 0, power: '争端' })
    const manual = w.macro!.notes.at(-1)!
    const first = encode(w)
    intervene(w, { town: 2, target: 3, power: '争端' })
    const next = w.macro!.notes.at(-1)!
    const second = encode(w)
    until(w, 23)
    const full = encode(w)
    expect(encode(recallMoment(recipe(w), auto))).toEqual(orig)
    expect(encode(recallMoment(recipe(w), manual))).toEqual(first)
    expect(encode(recallMoment(recipe(w), next))).toEqual(second)
    expect(() => recallMoment(recipe(w), { ...manual, phase: 21 })).toThrow(/未能复原/)
    expect(() => recallMoment(recipe(w), { ...manual, text: '篡改' })).toThrow(/未能复原/)
    expect(encode(w)).toEqual(full)
  })
  it('只累计到货，两个 32 季窗口不重叠，同方向改道仍保留原来路线', () => {
    const w = fresh(),
      m = w.macro!
    const start = w.towns[0].x + w.towns[0].y * w.map.width
    const shipment = (tick: number, path: string): Receipt => ({
      from: 0,
      to: 1,
      tick,
      phase: 21,
      id: tick,
      order: tick,
      good: '纤维',
      n: 6,
      gold: 12,
      sea: false,
      path,
    })
    // Distinct validated direction codes for a return to the same endpoint.
    m.receipts = [
      shipment(16, 'FFD'),
      shipment(17, 'FFD'),
      shipment(48, 'FFD'),
      shipment(49, 'F'),
      shipment(80, 'F'),
    ]
    w.tick = 80
    beginMacro(w)
    expect(m.receipts.map((r) => r.tick)).toEqual([17, 48, 49, 80])
    expect(recordedPath(w, m.receipts[0])).toEqual([start, start + 1, start + 2, start + 1])
    const book = tradeBook(w)
    expect(book.cities[0]).toMatchObject({
      imports: 0,
      exports: 12,
      amount: 12,
      prior: 12,
      orders: 2,
      gold: 24,
    })
    expect(book.cities[1]).toMatchObject({ imports: 12, exports: 0, amount: 12, prior: 12, orders: 2 })
    expect(routes(w).map((r) => [r.old, r.recent])).toEqual([
      [12, 0],
      [0, 12],
    ])
    expect(routes(w, '能量')).toHaveLength(0)
    expect(tradeBook(w, '能量').ranking).toHaveLength(0)
    w.tick = 145
    beginMacro(w)
    expect(m.receipts).toHaveLength(0)
  })
  it('商埠需要不同伙伴和稳定领先，货源切换需要两单、六份与领先四份', () => {
    const w = fresh(),
      m = w.macro!
    let seq = 0
    const add = (from: number, to: number, n: number, good: Receipt['good'] = '石料') => {
      const id = ++seq
      m.receipts.push({
        from,
        to,
        tick: w.tick,
        phase: 21,
        id,
        order: id,
        n,
        good,
        gold: n * 2,
        sea: false,
        path: 'F',
      })
    }
    const review = () => reviewTrade(w, () => ++seq)
    w.tick = 32
    for (let i = 0; i < 4; i++) add(0, 1, 5)
    review()
    expect(m.hub).toBe(-1)
    add(2, 0, 6, '纤维')
    review()
    expect(m.hub).toBe(0)
    add(1, 3, 8, '纤维')
    review()
    expect(m.hub).toBe(0)
    add(1, 3, 4, '纤维')
    review()
    expect(m.hub).toBe(1)
    add(3, 1, 22)
    review()
    expect(m.source['1/石料'].from).toBe(0)
    add(3, 1, 1)
    review()
    expect(m.source['1/石料'].from).toBe(0)
    add(3, 1, 1)
    review()
    expect(m.source['1/石料'].from).toBe(3)
    w.tick = 100
    beginMacro(w)
    review()
    expect(m.hub).toBe(-1)
    expect(Object.keys(m.source)).toHaveLength(0)
  })
  it('发货后断交会退回货款与两地纤维，不能用退款制造主供城', () => {
    const w = until(fresh(), 3)
    const wealth = balances(w)
    advancePhase(w, 12)
    const f = w.flow!,
      s = f.shipments[0]
    expect(s).toMatchObject({ good: '纤维', woven: true, n: 6 })
    const [seller, buyer] = [w.towns[s.from], w.towns[s.to]]
    const before = [buyer.eco.cash, seller.eco.stock.纤维, buyer.eco.stock.纤维]
    const gold = s.escrow
    intervene(w, { town: s.to, power: '争端', target: s.from })
    expect(w.macro!.notes.at(-1)).toMatchObject({ stage: '手动交涉', tick: 4, phase: 12 })
    advancePhase(w, 13)
    expect(f.receipts[0]).toMatchObject({ status: '退还', escrow: 0 })
    expect([buyer.eco.cash, seller.eco.stock.纤维, buyer.eco.stock.纤维]).toEqual([
      before[0] + gold,
      before[1] + s.n,
      before[2] + 6,
    ])
    expect(w.macro!.receipts).toHaveLength(0)
    expect(tradeBook(w).ranking).toHaveLength(0)
    expect(encode(replay(encode(w)))).toEqual(encode(w))
    expect(balances(w)).toEqual(wealth)
  })
  it('收货暂停时不入账，复收只计一笔', () => {
    const w = until(fresh(), 3)
    advancePhase(w, 12)
    const s = w.flow!.shipments[0]
    intervene(w, { power: '暂缓收货', town: s.to })
    until(w, 9)
    expect(s.status).toBe('在途')
    expect(s.cursor).toBe(s.route.length - 1)
    expect(s.escrow).toBeGreaterThan(0)
    expect(w.macro!.receipts.some((r) => r.order === s.id)).toBe(false)
    intervene(w, { power: '恢复收货', town: s.to })
    advancePhase(w, 1)
    expect(s.status).toBe('交货')
    step(w)
    expect(w.macro!.receipts.filter((r) => r.order === s.id)).toHaveLength(1)
    expect(encode(replay(encode(w)))).toEqual(encode(w))
  })
  it('撤营时仓库已满，多余建材存进栈房，空位恢复后不重复退还', () => {
    const w = fresh(),
      t = w.towns[0],
      m = w.macro!
    w.tick = 4
    t.expedition = 0
    t.eco.stock.木材 = t.eco.stock.石料 = reserve
    m.camps[t.id] = {
      wood: 3,
      stone: 1,
      level: 4,
      since: 0,
      prior: 0,
      target: 410,
      reason: '',
      last: -1,
      gain: 0,
    }
    const stock = () => w.flow!.depot.map((d) => [d.town, d.good, d.quantity])
    migrate(w, () => -1)
    expect(m.camps[t.id]).toMatchObject({ wood: 0, stone: 0, level: 0 })
    expect(stock()).toEqual([
      [0, '木材', 3],
      [0, '石料', 1],
    ])
    w.tick = 8
    t.food = 0
    t.eco.stock.木材 -= 3
    t.eco.stock.石料--
    migrate(w, () => -1)
    expect(stock()).toEqual([
      [0, '木材', 3],
      [0, '石料', 1],
    ])
    advancePhase(w, 1)
    expect(stock()).toHaveLength(0)
    expect(t.eco.stock.木材).toBe(reserve)
    expect(t.eco.stock.石料).toBe(reserve)
  })
  it('同一市场丢掉头名后仍可活跃，低至前期三分之一才转冷，恢复需真实交货', () => {
    const w = until(fresh(), 136)
    expect(w.macro!.hub).toBe(3)
    expect(w.macro!.markets[1].down).toBeUndefined()
    until(w, 204)
    expect(w.macro!.markets[1].down).toEqual({ tick: 204, prior: 95, amount: 19 })
    const before = tradeBook(w).cities[1]
    expect([before.prior, before.amount, before.orders]).toEqual([95, 19, 4])
    const m = w.macro!
    m.receipts = []
    w.tick = 240
    reviewTrade(w, () => -1)
    expect(m.markets[1].down).toBeDefined()
    for (let i = 0; i < 4; i++)
      m.receipts.push({
        id: i,
        order: i,
        tick: 239,
        phase: 22,
        from: i % 2 ? 2 : 0,
        to: 1,
        good: '木材',
        gold: 32,
        n: 16,
        sea: false,
        path: 'F',
      })
    reviewTrade(w, () => -1)
    expect(m.markets[1].down).toBeUndefined()
  })
  it('原定新址失效，回城的拓殖者不会继续显示为集结，身份、公款和装具完整退回', () => {
    const w = until(fresh(), 121),
      t = w.towns[1]
    const before = balances(w),
      r = w.trips.find((r) => r.from === 1 && r.tag === '开拓')!
    const ids = r.people.map((p) => p.id)
    // A synthetic terrain failure isolates turnaround from the editing UI.
    const tiles = w.map.tiles.slice()
    tiles[r.route.at(-1)!] = 1
    w.map = { ...w.map, tiles }
    advancePhase(w, 2)
    expect(r.returning).toBe(true)
    expect(r.musterThrough).toBeUndefined()
    advancePhase(w, 21)
    const stock = (key: '木材' | '石料') =>
      t.eco.stock[key] +
      w.flow!.depot.filter((d) => d.good === key && d.town === t.id).reduce((a, b) => a + b.quantity, 0)
    const wood = stock('木材'),
      stone = stock('石料')
    advancePhase(w, 22)
    expect(stock('木材')).toBe(wood + r.kit!.wood)
    expect(stock('石料')).toBe(stone + r.kit!.stone)
    expect(w.moves.find((v) => v.departure === r.id)).toMatchObject({
      from: 1,
      to: 1,
      returned: true,
      found: false,
    })
    expect(w.macro!.notes.filter((x) => x.subject === r.id).map((n) => n.stage)).toEqual([
      '集结',
      '折返',
      '返抵',
    ])
    expect(ids.every((id) => t.people.alive.some((p) => p.id === id))).toBe(true)
    expect(balances(w)).toEqual(before)
    verify(w)
  })
  it('备齐建材且有两季粮食的大城按人口招募，千人和万人开局只带走自愿报名的原居民', () => {
    for (const [seed, start, from, size, adults, rations, hulls] of [
      ['LUCAS', 1000, 3, 15, 12, 72, 3],
      ['AURORA-01', 10000, 0, 24, 24, 119, 4],
    ] as const) {
      const w = create(seed, { ...defaults, start, limit: 10000, flow: true, macro: true })
      const funds = balances(w)
      until(w, 47)
      advancePhase(w, 21)
      const t = w.towns[from],
        camp = w.macro!.camps[from]
      const ids = new Set(t.people.alive.map((p) => p.id))
      const stocked = { ...camp, wood: 3, stone: 1 }
      expect(musterTarget(t, stocked)).toBe(adults)
      expect(musterTarget({ ...t, food: 2 * t.pop - 1 }, stocked)).toBe(8)
      expect(musterTarget(t, { ...stocked, stone: 0 })).toBe(8)
      expect(musterTarget(t, undefined)).toBe(8)
      // Phase 22 settles the local guild stores before households leave.
      const grainInGuilds = () => w.society.guilds.reduce((n, g) => n + g.stores[from], 0)
      const reserve = grainInGuilds(),
        food = t.food
      advancePhase(w, 22)
      const group = w.trips.find((v) => v.musterThrough === 49)!
      expect(group.from).toBe(from)
      expect(group.people).toHaveLength(size)
      expect(group.people.filter((p) => p.age >= 64)).toHaveLength(adults)
      expect(t.pop + group.people.length).toBe(ids.size)
      expect(group.people.every((p) => ids.has(p.id))).toBe(true)
      const donated = grainInGuilds() - reserve
      expect(donated).toBe(seed === 'LUCAS' ? 19 : 3)
      expect(t.food + donated + group.food).toBe(food)
      expect(group.food).toBe(rations)
      expect(group.kit).toEqual({ wood: 3, stone: 1 })
      expect(group.boat?.hulls).toBe(hulls)
      expect(group.seats).toHaveLength(size)
      expect(balances(w)).toEqual(funds)
      verify(w)
      const saved = encode(w)
      expect(encode(replay(saved))).toEqual(saved)
    }
  }, 60000)
  it('星野建村的二十四人、四艘船和每一份口粮都能从云汀核对到终点', () => {
    const w = until(fresh('XIANG'), 440)
    const funds = balances(w)
    const r = w.trips.find((v) => v.from === 0 && v.musterThrough === 441)!
    expect(r.people).toHaveLength(24)
    expect(r.boat).toMatchObject({ kind: '自航艇', hulls: 4 })
    const ids = r.people.map((p) => p.id).sort((a, b) => a - b)
    expect(r.stored).toBe(131)
    let crossed = false
    while (w.tick < 447) {
      step(w)
      crossed ||= r.mode === '渡海'
      expect(r.stored + r.supply - r.ate).toBe(r.food)
      expect(balances(w)).toEqual(funds)
      verify(w)
    }
    expect(crossed).toBe(true)
    expect([r.supply, r.ate, r.food]).toEqual([25, 156, 0])
    expect(w.towns[8].name).toBe('星野')
    expect(w.towns[8].people.alive.map((p) => p.id).sort((a, b) => a - b)).toEqual(ids)
    expect(w.actions).toEqual([])
  }, 60000)
  it('商埠易位与改道均由同档交货驱动，远征从真实家庭集结、携带物资到落地', () => {
    const w = fresh(),
      balance = balances(w)
    const seen = new Set<number>()
    while (w.tick < 116) {
      const pairs = w.flow!.shipments.map((s) => [s.id, s.route] as const)
      step(w)
      for (const lot of w.macro!.receipts.filter((v) => v.tick === w.tick)) {
        const route = pairs.find(([id]) => id === lot.order)?.[1]
        if (route) expect(recordedPath(w, lot)).toEqual(route)
        const cells = recordedPath(w, lot),
          from = w.towns[lot.from],
          to = w.towns[lot.to]
        expect(cells[0]).toBe(from.x + from.y * w.map.width)
        expect(cells.at(-1)).toBe(to.x + to.y * w.map.width)
        expect(seen.has(lot.order)).toBe(false)
        seen.add(lot.order)
      }
      if ([36, 68, 104].includes(w.tick)) expect(w.macro?.hub).toBe(w.tick === 36 ? 0 : w.tick === 68 ? 2 : 1)
      if (w.tick === 60 || w.tick === 96) expect(w.macro!.source['0/纤维'].from).toBe(w.tick === 60 ? 2 : 1)
      if (w.tick % 12 === 0) verify(w)
    }
    expect(w.macro!.camps[1]).toMatchObject({ wood: 3, stone: 1, level: 4 })
    until(w, 119)
    const old = new Set(w.towns[1].people.alive.map((p) => p.id))
    step(w)
    const t = w.towns[1],
      r = w.trips.find((v) => v.tag === '开拓' && v.from === 1)!
    expect(r.people).toHaveLength(8)
    expect(r.kit).toEqual({ wood: 3, stone: 1 })
    expect(w.macro!.camps[1]).toMatchObject({ wood: 0, stone: 0, level: 0 })
    expect(r.people.every((p) => old.has(p.id) && !t.people.alive.some((v) => v.id === p.id))).toBe(true)
    const ids = r.people.map((p) => p.id),
      camp = campOffset(w, t),
      seat = { x: 0.1, y: 0.1 }
    expect(Math.hypot(camp.x, camp.y)).toBeGreaterThan(4)
    expect([0, 1, 8]).not.toContain(fieldAt(w, t, camp.x, camp.y))
    for (const p of r.people) {
      const home = homeAt(w, t, p)
      expect(meetup(w, t, home, seat, 0, 0.3)).toEqual(home)
      const raised = meetup(w, t, home, seat, 17, 0.3)
      expect(Math.hypot(raised.x - camp.x, raised.y - camp.y)).toBeLessThan(0.5)
      expect(meetup(w, t, home, seat, 28, 0.3)).toEqual(seat)
    }
    const food = r.food
    step(w)
    expect(r.cursor).toBe(0)
    expect(r.food).toBe(food - r.people.length)
    verify(w)
    advancePhase(w, 2)
    expect(r.musterThrough).toBeUndefined()
    expect(r.leg!.to).toBeGreaterThan(0)
    expect(w.macro!.notes.find((v) => v.subject === r.id && v.stage === '启程')?.phase).toBe(2)
    const saved = encode(w)
    step(w)
    until(w, 129)
    const village = w.towns[4]
    expect(village.name).toBe('栖霞')
    expect(village.people.alive.map((p) => p.id).sort()).toEqual(ids.sort())
    expect(balances(w)).toEqual(balance)
    verify(w)
    const other = replay(saved)
    step(other)
    until(other, 129)
    expect(encode(other)).toEqual(encode(w))
  }, 60000)

  it('贸易补能、全停和复工按开季调度，能量不能提前入库', () => {
    const w = fresh(),
      balance = balances(w)
    const q = () => w.macro!.grids[1]
    until(w, 319)
    verify(w)
    expect(q()).toMatchObject({ demand: 43, active: 43, lost: 0 })
    const storm = structuredClone(w)
    storm.orbit.seat[1].outage = 4
    until(storm, 321)
    expect(storm.macro!.grids[1]).toMatchObject({ outage: true, active: 0, lost: 2 })
    expect(storm.towns[1].eco.stock.能量).toBeGreaterThan(0)
    expect(supplyTarget(storm, storm.towns[1])).toBe(0)
    expect(storm.flow!.shipments.some((s) => s.good === '能量' && s.to === 1)).toBe(false)
    const event = find(w, { topic: '工业', town: 1, focus: true })
    expect([event.stage, event.tick, event.phase]).toEqual(['停摆', 324, 0])
    expect(q()).toMatchObject({ demand: 44, active: 0, supply: 0, lost: 2 })
    expect(supplyTarget(w, w.towns[1])).toBe(24)
    const s = w.flow!.shipments.find((r) => r.good === '能量' && r.to === 1)!
    expect(s).toMatchObject({ from: 0, n: 24 })
    expect(w.macro!.receipts.some((r) => r.order === s.id)).toBe(false)
    const route = s.route.slice()
    until(w, 327)
    advancePhase(w, 18)
    expect(generators(w.towns[1]).owed).toBe(12)
    advancePhase(w, 19)
    expect(generators(w.towns[1]).owed).toBe(0)
    expect(q().wages).toEqual({ tick: 328, amount: 12 })
    expect(q().retained).toEqual({ tick: 328, amount: 28 })
    const b = w.towns[1].people.budget
    expect(b.before + b.dues + b.bought + b.grant - b.paid - b.relief).toEqual(b.after)
    expect(b.dues).toBe(1006)
    advancePhase(w, 20)
    expect(q().lost).toBe(6)
    expect(w.towns[1].eco.stock.能量).toBe(0)
    advancePhase(w, 21)
    const deliveries = w.macro!.receipts.filter((r) => r.order === s.id)
    expect(deliveries).toHaveLength(1)
    expect(recordedPath(w, deliveries[0])).toEqual(route)
    expect(w.towns[1].eco.stock.能量).toBe(24)
    expect(q().active).toBe(0)
    step(w)
    const ready = encode(w)
    advancePhase(w, 0)
    expect(q()).toMatchObject({
      active: 24,
      demand: 44,
      supply: 24,
      lost: 0,
      low: 0,
      source: 0,
      delivered: 24,
    })
    expect(q().steps).toHaveLength(16)
    expect(w.towns[1].eco.units.filter((u) => u.task !== '休眠')).toHaveLength(24)
    expect(w.macro!.notes.some((n) => n.tick === 329 && n.stage === '复工')).toBe(true)
    expect(balances(w)).toEqual(balance)
    const recovered = replay(ready)
    advancePhase(recovered, 0)
    expect(encode(recovered)).toEqual(encode(w))
    expect(q().disrupted).toBe(324)
    step(w)
    until(w, 349)
    expect(q().recovered).toBe(349)
    expect(q().disrupted).toBeUndefined()
    expect(q().generated.slice(-4)).toEqual([30, 12, 38, 15])
    expect(
      w.macro!.notes.find((n) => n.tick === 349 && n.stage === '持续复苏' && n.town === 1)?.cause,
    ).toContain('118/180')
    expect(balances(w)).toEqual(balance)
    // The first exchange happened 341 seasons ago. Frequent later industry
    // and diplomacy updates must not evict all of the slower stages.
    const notes = w.macro!.notes
    expect(notes).toHaveLength(72)
    expect(notes.map((e) => e.tick)).toEqual(notes.map((e) => e.tick).sort((a, b) => a - b))
    expect(notes.map((e) => e.stage)).toEqual(
      expect.arrayContaining([
        '开市',
        '首次开机',
        '立棚',
        '备料',
        '装箱',
        '集结',
        '启程',
        '建村',
        '旧市转冷',
        '货源转移',
      ]),
    )
    const firstTrade = notes.find((e) => e.stage === '开市')!
    expect(firstTrade.tick).toBe(8)
    const recalled = recallMoment(recipe(w), firstTrade)
    expect(recalled.macro!.receipts).toHaveLength(1)
    expect(recalled.flow!.phase).toBe(firstTrade.phase)
    verify(w)
  }, 90000)
  it('相同的交涉期可以自行破裂，可以由第三城调停，手动断交仍有效', () => {
    const w = fresh()
    const from = find(w, { topic: '邦交', focus: true })
    expect([from.tick, from.stage]).toEqual([148, '边境交涉'])
    const after = find(w, { topic: '邦交', focus: true })
    expect([after.tick, after.stage]).toEqual([152, '交涉破裂'])
    expect(w.society.cases.at(-1)?.stage).toBe('战事')
    until(w, 160)
    expect(w.macro?.notes.some((e) => e.stage === '停战重建')).toBe(true)
    const friendly = until(fresh('XIANG'), 72)
    const halt = replay(encode(friendly))
    expect(friendly.society.cases.at(-1)?.mediation?.town).toBe(1)
    intervene(halt, { power: '断交', town: 0, target: 2 })
    until(halt, 76)
    until(friendly, 76)
    expect(halt.society.cases.at(-1)?.peace).toBe(false)
    expect(friendly.society.cases.at(-1)?.peace).toBe(true)
    expect(friendly.macro!.notes.some((e) => e.stage === '达成和解' && e.cause.includes('调停'))).toBe(true)
    expect(encode(replay(encode(halt)))).toEqual(encode(halt))
  }, 60000)
})
it('所有内置选段均能从零推演，镜头和记录不依赖手动干预', () => {
  for (const seed of ['AURORA-01', 'XIANG']) {
    const w = fresh(seed)
    const list = macroCases
      .map((s, i) => ({ s, i }))
      .filter((x) => (x.s.seed ?? 'AURORA-01') === seed)
      .sort((a, b) => a.s.tick - b.s.tick || a.s.phase - b.s.phase)
    for (const { s, i } of list) {
      const file = example('2.14/' + String(i + 1).padStart(2, '0') + '-' + s.title)
      expect(file.actions).toEqual([])
      if (w.flow!.phase < 24 && w.tick < s.tick) step(w)
      until(w, s.tick - 1)
      advancePhase(w, s.phase)
      expect(encode(w), s.title).toEqual(file)
      const choice = sampleView(s, w)
      if (s.stage) expect(choice.key).toBeDefined()
    }
  }
}, 90000)
