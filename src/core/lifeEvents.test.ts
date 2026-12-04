import { describe, it, expect } from 'vitest'
import { create, step, intervene, replay, type World } from './index'
import { encode, defaults, recipe } from './rules'
import { transfer, sumGold, sumMoney } from './household'
import { paymentLimits, beginLife, capturePayments, type Account } from './lifeEvents'
import { packSeason, seasonStart, unpackSeason } from '../delta'
const start = () => create('AURORA-01', { ...defaults, living: true })
function balances(w: World) {
  const totals = new Map<string, number>()
  function add(kind: Account['kind'], id: number, n: number, unit = '铜') {
    totals.set(unit + kind + id, n)
  }
  for (const t of w.orbit.colony ? w.towns.concat(w.orbit.colony) : w.towns) {
    add('公账', t.id, t.people.bank)
    add('国库', t.id, t.eco.cash, '金')
    for (const p of t.people.alive) add('居民', p.id, p.wealth)
    const c = w.industry.cities[t.id]
    if (!c) continue
    add('银行', t.id, c.bank)
    if (c.firm) add('企业', c.firm.id, c.firm.cash)
    for (const r of c.orders) add('托管', r.id, r.escrow)
  }
  for (const r of [...w.trips, ...w.orbit.flights]) {
    const kind = 'purpose' in r ? '飞船' : '旅团'
    for (const p of r.people) add('居民', p.id, p.wealth)
    add(kind, r.id, r.bank)
    add(kind, r.id, r.cash, '金')
  }
  return totals
}
// Reconcile the signed transaction records independently for every account.
// Balances here are checks only; the simulator never generates events this way.
function reconcile(w: World, before: Map<string, number>, rows = w.life!.payments) {
  const log = w.life!
  if (log.totals.reduce((n, q) => n + q.payments, 0) !== rows.length) return false
  for (const q of rows) {
    if (!Number.isSafeInteger(q.amount) || q.amount <= 0) throw Error('非法金额')
    const from = q.unit + q.from.kind + q.from.id,
      to = q.unit + q.to.kind + q.to.id
    before.set(from, (before.get(from) ?? 0) - q.amount)
    before.set(to, (before.get(to) ?? 0) + q.amount)
  }
  const after = balances(w)
  for (const k of new Set([...before.keys(), ...after.keys()])) {
    if ((before.get(k) ?? 0) !== (after.get(k) ?? 0))
      throw Error('第 ' + w.tick + ' 季 ' + k + ' 流水推算 ' + before.get(k) + ' 实有 ' + after.get(k))
  }
  return true
}
describe('现场人口与资金凭据', () => {
  it('万人开局第0季与第4季补回全部凭据，包括同季玩家赠款，逐户对账且世界存档不变', () => {
    const w = create('AURORA-01', { ...defaults, living: true, start: 10000, limit: 10000 })
    let before = new Map<string, number>()
    for (const town of w.towns) {
      before.set('铜公账' + town.id, 640 * town.pop)
      before.set('金国库' + town.id, town.eco.cash)
    }
    function verify() {
      const original = encode(w)
      const data = structuredClone(recipe(w))
      const recovered = capturePayments(data.tick, () => {
        const copy = replay(data, data.tick)
        expect(encode(copy).digest).toEqual(original.digest)
        return copy
      })
      expect(recovered.length).toBeGreaterThan(2000)
      const rows = w.life!.payments.concat(recovered)
      expect(rows.length).toBe(w.life!.totals.reduce((n, v) => n + v.payments, 0))
      expect(reconcile(w, before, rows)).toBe(true)
      expect(encode(w)).toEqual(original)
      return recovered
    }
    const adults = w.towns[0].people.alive.filter((p) => p.age >= 64 && p.wealth >= 5)
    const recipient = adults[100]
    for (const p of adults.slice(0, 100))
      intervene(w, { power: '相助', town: 0, person: p.id, target: recipient.id })
    const gifts = verify().filter((q) => q.from.kind === '居民' && q.to.id === recipient.id)
    expect(gifts.length).toBe(100 - paymentLimits[2])
    for (let i = 0; i < 3; i++) step(w)
    before = balances(w)
    step(w)
    verify()
  }, 30000)
  it('异常退出内层重演后继续收集外层溢出，不受其它季节或旧档影响', () => {
    const demo = () => create('NESTED', { ...defaults, living: true, start: 1000 })
    const expected = capturePayments(0, demo)
    expect(expected.length).toBeGreaterThan(0)
    const outer = capturePayments(0, () => {
      expect(() =>
        capturePayments(0, () => {
          demo()
          throw Error('interrupt')
        }),
      ).toThrow('interrupt')
      expect(() => capturePayments(0, () => create())).toThrow('没有现场')
      return demo()
    })
    expect(outer).toEqual(expected)
    expect(capturePayments(0, start)).toEqual([])
  })
  it('真实逐笔收付可核对所有钱包、公库、企业、银行、旅团和星贸托管余额', () => {
    const w = start(),
      reasons = new Set<string>()
    let checks = 0
    while (w.tick < 450) {
      const before = balances(w)
      step(w)
      if (reconcile(w, before)) checks++
      for (const p of w.life!.payments) reasons.add(p.reason.split(' ')[0])
    }
    expect(checks).toBeGreaterThan(260)
    for (const text of [
      '工坊入股',
      '工坊计件',
      '股东分配',
      '厂房租权',
      '工坊还款',
      '工料预付款',
      '工料入库',
      '启程携款',
      '旅团交存',
      '星际携款',
      '星际交存',
      '星贸预付款',
      '星贸交割',
    ])
      expect(reasons.has(text), text).toBe(true)
    expect(sumGold(w)).toBe(960)
    expect(sumMoney(w)).toBe(640 * w.setup.start)
  })
  it('同季付款和等额退款都保留，净额为零也有两张凭据', () => {
    const w = start(),
      t = w.towns[0],
      [a, b] = t.people.alive
    w.tick = 1
    transfer(w, t, null, a, 3, 1)
    transfer(w, t, a, b, 2, 10)
    transfer(w, t, b, a, 2, 10)
    const payments = w.life!.payments.slice(-2)
    expect(payments.map((v) => [v.from.id, v.to.id, v.amount])).toEqual([
      [a.id, b.id, 2],
      [b.id, a.id, 2],
    ])
    expect(w.life!.totals[t.id]).toMatchObject({ payments: 3, copper: 7, gold: 0 })
  })
  it('出生与疫情记录当时的家属和死因，Worker单季消息与存档回放一致', () => {
    const w = start()
    let snapshot = structuredClone(w),
      births = 0,
      deaths = 0
    while (w.tick < 22) {
      if (w.tick === 9) {
        intervene(w, { power: '疫病', town: 0 })
        snapshot = structuredClone(w)
      }
      const from = seasonStart(w)
      step(w)
      snapshot = unpackSeason(snapshot, structuredClone(packSeason(w, from)))
      expect(JSON.stringify(snapshot.life)).toEqual(JSON.stringify(w.life))
      if (w.tick === 3)
        expect(
          w.life!.payments.some((q) => q.reason === '街区建造' && q.to.name === '方冬玉' && q.amount === 3),
        ).toBe(true)
      if (w.tick === 4)
        expect(w.life!.births.find((q) => q.child.id === 832)).toMatchObject({
          mother: { id: 416 },
          father: { id: 448 },
        })
      if (w.tick === 10)
        expect(w.life!.deaths.some((d) => d.person.id === 224 && d.cause === '疫病')).toBe(true)
      for (const b of w.life!.births) {
        births++
        const t = w.towns[b.town]
        const p =
          t.people.alive.find((v) => v.id === b.child.id) ?? t.people.dead.find((v) => v.id === b.child.id)!
        expect([b.mother.id, b.father.id]).toEqual([p.mother, p.father])
        expect(b.child.age).toBe(0)
      }
      for (const d of w.life!.deaths) {
        deaths++
        const dead = w.towns[d.town].people.dead.find((v) => v.id === d.person.id)!
        expect(dead.cause).toBe(d.cause)
        expect(new Set(d.kin.map((a) => a.id)).size).toBe(d.kin.length)
      }
    }
    expect(births).toBeGreaterThan(0)
    expect(deaths).toBeGreaterThan(0)
    expect(encode(snapshot)).toEqual(encode(w))
    expect(encode(replay(encode(w)))).toEqual(encode(w))
  })
  it('路亡使用旅团当季所在的地块与同行亲属，原城户籍不冒充现场人员', () => {
    const w = start()
    while (w.tick < 450) {
      step(w)
      for (const trip of w.trips) {
        const child = trip.people.find((p) => p.mother && trip.people.some((q) => q.id === p.mother))
        if (!child) continue
        const m = trip.people.find((p) => p.id === child.mother)!
        const tile = trip.route[trip.cursor]
        m.age = m.life - 1
        step(w)
        const record = w.life!.deaths.find((d) => d.person.id === m.id)!
        expect(record).toMatchObject({ town: trip.from, trip: trip.id, tile, cause: '旅途年老' })
        expect(record.kin.some((p) => p.id === child.id && p.role === '子女')).toBe(true)
        expect(record.kin.every((p) => trip.people.some((q) => q.id === p.id))).toBe(true)
        return
      }
    }
    throw Error('未找到同行的母亲与子女')
  })
  it('战事离世者对应本人所在的地块，停战赔款与公库结算一致', () => {
    const w = start()
    for (const power of ['争端', '断交'] as const) intervene(w, { town: 0, target: 2, power })
    const c = w.society.cases[0],
      g = c.campaign!
    let found = false,
      paid = false
    while (w.tick < 48 && (!found || !paid)) {
      const tile = g.sides.map((s) => g.route[s.cursor])
      step(w)
      for (const d of w.life!.deaths)
        if (d.cause.startsWith('战事 #' + c.id + ' ')) {
          const i = c.sides.findIndex((q) => q.lost.includes(d.person.id))
          expect(i).toBeGreaterThanOrEqual(0)
          expect(d.tile).toBe(tile[i])
          found = true
        }
      for (const q of w.life!.payments)
        if (q.reason === '停战赔款') {
          expect(q.amount).toBe(c.transfer)
          expect(q.unit).toBe('金')
          paid = true
        }
    }
    expect(found && paid).toBe(true)
  })
  it('万人同季高频收付限制明细，人数笔数和金额仍精确，下一季重新计算', () => {
    const w = create('HUGE', { ...defaults, living: true, limit: 10000, start: 10000 })
    for (const t of w.towns) {
      const rich = t.people.alive.filter((v) => v.wealth > 0)
      expect(w.life!.totals[t.id]).toMatchObject({
        payments: rich.length,
        copper: rich.reduce((n, v) => n + v.wealth, 0),
      })
    }
    w.tick++
    for (const t of w.towns)
      for (const v of t.people.alive) {
        transfer(w, t, null, v, 2, 5)
        transfer(w, t, v, null, 1, 6)
        transfer(w, t, v, null, 1, 3)
      }
    const ledger = w.life!
    expect(ledger.payments.length).toBe(paymentLimits.reduce((a, b) => a + b, 0) * 4)
    expect(ledger.totals.reduce((a, b) => a + b.payments, 0)).toBe(30000)
    expect(ledger.totals.reduce((a, b) => a + b.copper, 0)).toBe(40000)
    w.tick++
    beginLife(w)
    expect(w.life!.payments).toHaveLength(0)
    expect(w.life).not.toBe(ledger)
  })
  it('旧档无现场字段，启用后从新事件开始，回溯时不伪造旧季凭据', () => {
    const w = create()
    step(w)
    const old = encode(w)
    step(w)
    expect('life' in w).toBe(false)
    intervene(w, { power: '启用现场', town: 0 })
    step(w)
    expect(w.life?.tick).toBe(3)
    const prior = replay(encode(w), 1)
    expect('life' in prior).toBe(false)
    expect(encode(prior)).toEqual(old)
    expect(encode(replay(encode(w)))).toEqual(encode(w))
  })
})
