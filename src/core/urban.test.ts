import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { advancePhase, create, intervene, replay, step, type World } from './index'
import { defaults, encode } from './rules'
import { sumGold, sumMoney } from './household'
import { adjacent, front, parcel, streetEra } from './streetPlan'
import { freightRoute, interrupted } from './urban'
import { streetRoute } from './streetNetwork'
import { doorIndex, stoop } from './address'
import { homeAt } from './homeGeometry'
import { materials } from './industry'

const options = { ...defaults, flow: true, urban: true }
const fresh = (seed = 'AURORA-01') => create(seed, options)
function until(w: World, tick: number) {
  while (w.tick < tick) step(w)
  return w
}
const balances = (w: World) => [sumMoney(w), sumGold(w)]
const example = (file: string) => JSON.parse(readFileSync(new URL('../../scenarios/' + file + '.json', import.meta.url), 'utf8'))

describe('因地择街，按地契扩建', () => {
  it('起点在工坊门前，终点接仓。道路不穿楼，不跨行串地块，街心与装卸位独立', () => {
    expect(adjacent(8)).not.toContain(9)
    expect(adjacent(0)).toEqual([1, 9])
    const variants = new Set<string>()
    for (const seed of ['AURORA-01', 'RIVER-02', 'G003', 'G004', 'G005', 'G006', 'G007', 'G008', 'G009', 'G010']) {
      const w = fresh(seed)
      for (const c of w.industry.cities) {
        const u = c.urban!, roads = u.trunk
        variants.add(roads.join('-'))
        expect(roads.length).toBeGreaterThanOrEqual(5)
        expect(roads.length).toBeLessThanOrEqual(7)
        const p = c.project!
        expect(p.title).toBe('主街')
        const entries = [...p.sites.map(s => s.tile), u.yard, u.square]
        expect(new Set(entries).size).toBe(entries.length)
        expect(entries.every(i => i >= 0 && i < 63)).toBe(true)
        expect(adjacent(roads[0])).toContain(p.sites.find(s => s.type === '工坊')!.tile)
        expect(adjacent(roads.at(-1)!)).toContain(p.sites.find(s => s.type === '仓库')!.tile)
        for (let j = 1; j < roads.length; j++) expect(adjacent(roads[j - 1])).toContain(roads[j])
        expect(freightRoute(c)).toHaveLength(0)
        expect(u.pads.length).toBeGreaterThanOrEqual(10)
      }
    }
    expect(variants.size).toBeGreaterThan(20)
  })

  it('扩建、翻修均有真实材料和工钱。最早住宅、工坊和公仓原址保留，两种货币守恒', () => {
    const w = fresh(), totals = balances(w)
    const city = w.industry.cities[0]
    const trunk = city.urban!.trunk.slice()
    until(w, 40)
    const original = structuredClone(city.sites)
    expect(original.filter(s => s.type === '住宅').length).toBeGreaterThan(0)
    for (let i = 41; i <= 205; i++) {
      step(w)
      expect(balances(w)).toEqual(totals)
      for (const c of w.industry.cities) {
        if (!c.urban || c.warehouse < 0 || c.block >= 0) continue
        if (!freightRoute(c).length) throw Error('公仓断路 ' + i)
        const tiles = [c.urban.square, c.urban.yard, ...c.sites.map(s => s.tile)]
        if (tiles.length !== new Set(tiles).size) throw Error('重复占地 ' + i)
      }
    }
    expect(city.sites.slice(0, original.length)).toEqual(original)
    expect(city.road.slice(0, trunk.length)).toEqual(trunk)
    expect(city.road.length).toBeGreaterThan(trunk.length + 5)
    for (const start of city.road) {
      expect(freightRoute(city, start)).toEqual(streetRoute(city.road, start, trunk.at(-1)))
    }
    expect(city.houses).toBeGreaterThan(8)
    expect(city.projects!.map(p => p.title)).toEqual(expect.arrayContaining(['里巷', '市街', '作坊街', '仓巷', '翻修']))
    for (const p of city.projects!) {
      expect(p.done).toBe(p.total)
      expect(p.paid).toBe(p.cost)
      expect(p).toMatchObject({ ...materials(p), stage: '启用' })
    }
    const u = city.urban!
    const historical = [city.workshop, city.warehouse, city.sites.find(s => s.type === '住宅')!.tile]
    for (const entry of u.rebuilt) {
      expect(historical).not.toContain(entry.tile)
      const site = city.sites.find(s => s.tile === entry.tile)!
      expect(entry.tick - site.tick).toBeGreaterThanOrEqual(28)
      expect(streetEra(city, site, w.towns[0].era)).toBeGreaterThanOrEqual(entry.era)
    }
    for (const s of city.sites) {
      if (s.type !== '道路') expect(adjacent(s.tile)).toContain(front(city, s.tile))
    }
    advancePhase(w, 0)
    const t = w.towns[0], ids = u.rooms.flatMap(r => r.occupants)
    expect(ids.length).toBeGreaterThan(6)
    expect(new Set(ids).size).toBe(ids.length)
    for (const [j, r] of u.rooms.entries()) {
      expect(r.occupants.length).toBeLessThanOrEqual(6)
      const base = parcel(r.tile), door = parcel(front(city, r.tile)!)
      expect(r.gate).toEqual({ x: (base.x + door.x) / 2, y: (base.y + door.y) / 2 })
      for (const id of r.occupants) {
        const p = t.people.alive.find(p => p.id === id)!
        expect(doorIndex(u.rooms, p)).toBe(8 + j)
        expect(homeAt(w, t, p)).toEqual(stoop(r, id))
      }
    }
  })
})

describe('主街订单与路网', () => {
  it('云汀用两块空地补路。未验收时不可通车，完工后可绕过三处断点', () => {
    const w = until(fresh(), 159)
    const c = w.industry.cities[0]
    const u = c.urban!
    const occupied = [u.yard, u.square, ...c.sites.map(s => s.tile)]
    const bypass = () => u.trunk.slice(1, -1).filter(tile => freightRoute({ ...c, block: tile }).length)
    expect(bypass()).toEqual([])
    step(w)
    const project = c.project!
    expect(project.title).toBe('联络巷')
    const reserved = project.sites.map(s => s.tile)
    expect(reserved).toEqual([5, 4])
    expect(reserved.every(i => !occupied.includes(i))).toBe(true)
    step(w)
    expect(project).toMatchObject({ wood: 1, stone: 2, paid: 0 })
    advancePhase(w, 12)
    expect(bypass()).toEqual([])
    expect(c.road.slice(-1)).toEqual([5])
    advancePhase(w, 14)
    expect(bypass()).toEqual([24, 23, 22])
    expect(project).toMatchObject({ paid: 5, cost: 5, done: 6, total: 6, stage: '启用' })
    expect(c.road.slice(-2)).toEqual(reserved)
    expect(encode(replay(encode(w)))).toEqual(encode(w))
  })

  it('同一笔青岚 249 号订单，封路绕行后验收推迟，少生产一批，库存用尽影响运输', () => {
    const direct = replay(example('2.12/03-青岚直送'))
    const detour = replay(example('2.12/04-青岚封路绕行'))
    const a = direct.industry.cities[2], b = detour.industry.cities[2]
    const baseline = balances(direct)
    const x = a.orders.at(-1)!, y = b.orders.at(-1)!
    expect(x).toEqual(y)
    expect(x.id).toBe(249)
    expect(b.block).toBe(41)
    expect(b.projects?.some(p => p.title === '联络巷')).toBe(false)
    expect(interrupted(b)).toBe(false)
    expect(freightRoute(a)).toEqual([50, 41, 32, 23, 22, 21])
    expect(freightRoute(b)).toEqual([50, 51, 52, 43, 34, 25, 24, 23, 22, 21])
    for (const w of [direct, detour]) {
      const c = w.industry.cities[2], f = c.urban!.flow!, before = c.urban!.delayed
      expect(f.waits).toBe(1)
      advancePhase(w, 6)
      expect(f.stop).toBe('路口让行')
      expect(c.urban!.delayed).toBe(before + 1)
      expect(f.route).toEqual([50])
      advancePhase(w, 18)
      expect(f.route).toEqual(w === direct ? [50, 41, 32] : [50, 51, 52])
      expect(c.orders.at(-1)!.escrow).toBe(11)
      advancePhase(w, 24)
      until(w, 208)
      expect(balances(w)).toEqual(baseline)
    }
    expect(x).toMatchObject({ end: 207, status: '入库', escrow: 0 })
    expect(y).toMatchObject({ status: '在途', escrow: 11 })
    expect([a.supplies, b.supplies]).toEqual([4, 0])
    expect(a.made - b.made).toBe(4)
    step(direct)
    advancePhase(detour, 18)
    expect(y.cell).toBe(b.urban!.trunk.at(-1))
    expect(y.escrow).toBe(11)
    advancePhase(detour, 22)
    expect(y).toMatchObject({ end: 209, cell: b.warehouse, status: '入库', escrow: 0 })
    advancePhase(detour, 24)
    expect([direct.towns[2].eco.shipping, detour.towns[2].eco.shipping]).toEqual([33, 31])
    expect(balances(detour)).toEqual(baseline)
    const saved = encode(detour)
    expect(encode(replay(JSON.parse(JSON.stringify(saved))))).toEqual(saved)
  })

  it('同一季修通死路后仅在下一次行车刻前进，暂停收货不会提前结算或碰掉在途货物', () => {
    const w = until(fresh(), 15)
    advancePhase(w, 0)
    const c = w.industry.cities[1], u = c.urban!, o = c.orders.at(-1)!, coins = balances(w)
    const blocked = u.trunk.at(-1)!
    intervene(w, { town: 1, power: '阻路', target: blocked })
    expect(interrupted(c)).toBe(true)
    advancePhase(w, 12)
    expect(o.status).toBe('滞留')
    expect(u.flow!.route).toEqual([23])
    intervene(w, { town: 1, power: '修路', target: blocked })
    advancePhase(w, 17)
    expect(o.cell).toBe(23)
    advancePhase(w, 18)
    expect(o.cell).toBe(32)
    expect(encode(replay(encode(w)))).toEqual(encode(w))
    advancePhase(w, 24)
    // Exercise the warehouse condition in isolation, without manufacturing
    // an input record claiming a player performed this internal setup.
    w.towns[1].eco.receivingPaused = true
    until(w, 18)
    expect(o.cell).toBe(blocked)
    expect(o.escrow).toBe(11)
    expect(o.status).toBe('滞留')
    w.towns[1].eco.receivingPaused = false
    step(w)
    expect(o.status).toBe('入库')
    expect(o.escrow).toBe(0)
    expect(balances(w)).toEqual(coins)
  })

  it('封住公仓唯一入口时，前五次仍持有托管金，第六次退货退款，复盘可接续', () => {
    const w = until(fresh(), 15)
    advancePhase(w, 0)
    const c = w.industry.cities[1], o = c.orders.at(-1)!
    const before = balances(w), stock = c.stock
    intervene(w, { town: 1, power: '阻路', target: c.urban!.trunk.at(-1)! })
    for (let n = 1; n <= 5; n++) {
      step(w)
      expect(o).toMatchObject({ wait: n, status: '滞留', escrow: 11 })
      expect(c.stock).toBe(stock)
      expect(balances(w)).toEqual(before)
    }
    const resumed = replay(encode(w))
    step(w)
    step(resumed)
    expect(o).toMatchObject({ wait: 6, status: '退货', escrow: 0, end: 21 })
    expect(c.stock).toBe(stock + o.quantity)
    expect(c.supplies).toBe(0)
    expect(balances(w)).toEqual(before)
    expect(encode(w)).toEqual(encode(resumed))
  })

  it('让行单独改变到货时点和下一季运输能力，按整季或逐刻推进结果完全相同', () => {
    const w = until(fresh(), 15)
    const full = structuredClone(w)
    advancePhase(w, 0)
    const f = w.industry.cities[1].urban!.flow!
    expect([f.people + f.loads * 2, f.capacity, f.waits]).toEqual([36, 34, 1])
    const free = structuredClone(w)
    // Counterfactual just for this test. Only the reservation differs.
    free.industry.cities[1].urban!.flow!.waits = 0
    for (let p = 1; p <= 24; p++) advancePhase(w, p)
    step(full)
    expect(encode(w).digest).toBe(encode(full).digest)
    advancePhase(free, 24)
    expect(w.industry.cities[1].supplies).toBe(0)
    expect(free.industry.cities[1].supplies).toBe(4)
    step(w); step(free)
    expect([w.towns[1].eco.shipping, free.towns[1].eco.shipping]).toEqual([10, 12])
  })
})

describe('2.11 及更早存档', () => {
  it('季中切换次季生效，继承旧址、在途订单与托管金，回溯不带入新规则', () => {
    const original = example('2.11/02-梯田春耕与秋收')
    const w = replay(original)
    const action = { town: 0, power: '启用街巷生长' } as const
    intervene(w, action)
    expect(w.flow?.urban).toBeUndefined()
    expect(w.flow?.nextUrban).toBe(true)
    expect(() => intervene(w, action)).toThrow('已启用街巷生长')
    expect(encode(replay(encode(w)))).toEqual(encode(w))
    advancePhase(w, 24)
    const c = w.industry.cities[0]
    const before = structuredClone(c)
    expect(before.orders.at(-1)?.escrow).toBe(11)
    advancePhase(w, 0)
    expect(w.flow!.urban).toBe(true)
    expect(c.urban!.trunk).toEqual(before.road)
    expect(c.sites).toEqual(before.sites)
    expect(c.orders).toEqual(before.orders)
    const record = encode(w)
    expect(encode(replay(record))).toEqual(record)
    expect(encode(replay(record, 15))).toEqual(encode(replay(original, 15)))
    expect(encode(replay(original))).toEqual(original)
    expect(() => replay({ ...record, digest: 'deadbeef' })).toThrow()
  })

  it('接手施工一半的老街，保留已付工钱和在建地块。2.11 已满的街边仍能保留两块公共空间', () => {
    for (const n of [5, 230]) {
      const w = until(create('AURORA-01', { ...defaults, flow: true, seasons: true }), n)
      const old = structuredClone(w.industry.cities[0])
      intervene(w, { town: 0, power: '启用街巷生长' })
      advancePhase(w, 0)
      const c = w.industry.cities[0], u = c.urban!
      expect(c.sites).toEqual(old.sites)
      expect(c.project?.paid).toEqual(old.project?.paid)
      expect(c.project?.sites).toEqual(old.project?.sites)
      expect(u.trunk).toEqual(old.road.concat((old.project?.sites ?? []).filter(s => s.type === '道路').map(s => s.tile)))
      const occupied = [...c.sites, ...(c.project?.sites ?? [])].map(s => s.tile)
      expect(u.yard).toBeGreaterThanOrEqual(0)
      expect(u.square).toBeGreaterThanOrEqual(0)
      expect(new Set([...occupied, u.yard, u.square]).size).toBe(occupied.length + 2)
      until(w, n + 24)
      expect(encode(replay(encode(w)))).toEqual(encode(w))
    }
  })
  it('无连续世界的非法开关不能悄悄改变旧配方', () => {
    expect(() => create('无效', { ...defaults, urban: true })).toThrow('街巷生长需要连续世界')
    expect(encode(create('旧版', { ...defaults, flow: true, seasons: true, urban: false })))
      .toEqual(encode(create('旧版', { ...defaults, flow: true, seasons: true })))
  })
})
