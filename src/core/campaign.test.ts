import { expect, it } from 'vitest'
import { create, intervene, step, replay, type World } from './index'
import { defaults, encode } from './rules'
import { canDispute, embargo, social } from './social'
import { allied, deployed } from './campaign'
import { sumMoney, sumGold, issuance } from './household'
import { effort, jobs, labor } from './people'
import { politics } from './polity'
import { negotiate } from './conflict'

const start = () => create('AURORA-01', { ...defaults, progressive: true })

it('协商逐季记账，四季中至少三季具备和解条件才自行和解，末季断交仍阻止和解', () => {
  for (const scenario of ['三季', '两季', '断交']) {
    const w = start(),
      [a, , b] = w.towns
    intervene(w, { power: '争端', town: 0, target: 2 })
    const c = w.society.cases[0]
    for (let k = 1; k <= 4; k++) {
      w.tick = k
      b.polity.cult = scenario === '两季' && k === 1 ? '其他信仰' : a.polity.cult
      a.food = a.pop
      b.food = b.pop - (k === 4 ? 1 : 0)
      if (scenario === '断交' && k === 4) intervene(w, { power: '断交', town: 0, target: 2 })
      negotiate(w, c, () => w.nextId++)
    }
    expect(c.campaign!.concord).toBe(scenario === '两季' ? 2 : 3)
    expect(c.stage).toBe(scenario === '三季' ? '结束' : '战事')
  }
  const w = start(),
    c = conflict(w)
  intervene(w, { power: '接济', town: 0, target: 2 })
  step(w)
  expect(c.stage).toBe('结束')
  expect(c.gift).toBeGreaterThan(0)
})
function until(w: World, done: () => boolean) {
  for (let i = 0; i < 48 && !done(); i++) step(w)
  expect(done()).toBe(true)
}
function conflict(w: World) {
  for (const power of ['争端', '断交'] as const) intervene(w, { power, town: 0, target: 2 })
  return w.society.cases[0]
}
function mission(w: World, power: '结盟' | '解盟' = '结盟') {
  intervene(w, { power, town: 0, target: 2 })
  return w.society.missions!.at(-1)!
}

it('真实居民暂停工作，随队逐季行军，交锋轮换攻守并追溯伤亡、耗粮、赔款和重建', () => {
  const w = start(),
    a = w.towns[0],
    b = w.towns[2],
    c = conflict(w),
    g = c.campaign!
  expect(g.phase).toBe('交涉')
  until(w, () => g.phase === '集结')
  expect(w.tick).toBe(4)
  expect(embargo(w, a, b)).toBe(true)
  const volunteers = g.sides.map((s) => s.ids.slice())
  const assigned = deployed(w)
  expect(assigned.size).toBeGreaterThan(1)
  for (const t of [a, b])
    for (const j of jobs) {
      const present = t.people.alive.filter((p) => p.job === j && !assigned.has(p.id))
      expect(labor(w, t)[j]).toBe(present.reduce((sum, p) => sum + effort(p), 0) / 100)
    }
  const p = a.people.alive.find((p) => assigned.has(p.id))!
  const completed = p.completed
  step(w)
  expect(g.phase).toBe('行军')
  expect(g.sides[0].cursor).toBeGreaterThan(0)
  expect(g.sides[1].cursor).toBeLessThan(g.route.length - 1)
  until(w, () => g.phase === '交锋')
  expect(p.completed).toBe(completed)
  expect(g.sides[1].cursor - g.sides[0].cursor).toBe(1)
  expect(g.round).toBe(0)
  until(w, () => c.stage === '重建')
  expect(embargo(w, a, b)).toBe(false)
  const bouts = w.history.filter((e) => e.kind === '交锋')
  expect(bouts).toHaveLength(g.round)
  expect(bouts[0].town).toBe(0)
  expect(bouts[1].town).toBe(2)
  expect(bouts[1].parents).toContain(bouts[0].id)
  for (let i = 0; i < 2; i++) {
    const s = c.sides[i]
    expect(s.food).toBeGreaterThan(0)
    for (const id of [...s.hurt, ...s.lost]) expect(volunteers[i]).toContain(id)
    for (const id of s.lost)
      expect(w.towns[s.town].people.dead.find((p) => p.id === id)?.cause).toContain('战事 #' + c.id)
  }
  expect(c.sides.flatMap((s) => s.lost)).toHaveLength(1)
  expect(c.transfer).toBeGreaterThan(0)
  expect(canDispute(w, a)).toBe(false)
  expect(deployed(w).size).toBeGreaterThan(0)
  until(w, () => c.stage === '结束')
  expect(deployed(w).size).toBe(0)
  expect(c.sides.some((s) => s.wood > 0)).toBe(true)
  expect(sumGold(w)).toBe(960)
  expect(sumMoney(w)).toBe(issuance * w.setup.start)
  expect(encode(replay(encode(w)))).toEqual(encode(w))
})

it('改变储粮和工料能逆转战果，补给按实际支出扣除', () => {
  const base = start(),
    c = conflict(base)
  until(base, () => c.campaign!.phase === '交锋')
  const outcomes = []
  for (const [full, short] of [
    [0, 2],
    [2, 0],
  ]) {
    const w = structuredClone(base),
      f = w.society.cases[0],
      stock = w.industry.cities[full]
    stock.supplies += 5
    stock.made += 5
    const before = stock.used
    for (let i = 0; i < 5 && f.stage === '战事'; i++) {
      w.tick++
      w.towns[full].food = 20
      w.towns[short].food = 0
      social(w, () => w.nextId++)
    }
    expect(stock.used - before).toBe(f.campaign!.round)
    expect(f.sides.find((s) => s.town === short)!.short).toBeGreaterThan(0)
    outcomes.push(f.winner)
  }
  expect(outcomes).toEqual([0, 2])
})

it('和谈、城址易主、道路受阻时撤回，不强制转账或易帜', () => {
  for (const why of ['和谈', '国家', '地形']) {
    const w = start(),
      c = conflict(w),
      g = c.campaign!
    until(w, () => g.phase === '行军')
    if (why === '和谈') intervene(w, { town: 2, power: '和谈', target: 0 })
    if (why === '国家') w.towns[2].polity.nation = 3
    if (why === '地形') w.map.tiles[g.route[g.sides[0].cursor + 1]] = 7
    step(w)
    expect(c.stage).toBe('重建')
    expect(c.winner).toBe(-1)
    expect(c.transfer).toBe(0)
    expect(g.round).toBe(0)
    until(w, () => g.phase === '结束')
    expect(deployed(w).size).toBe(0)
  }
})

it('出访磋商和返程都完成才结盟或解盟，盟约在首都间共享知识并适用于属城', () => {
  const w = start(),
    a = w.towns[0],
    b = w.towns[2]
  for (const goal of ['结盟', '解盟'] as const) {
    const m = mission(w, goal),
      from = goal === '解盟'
    expect(deployed(w).has(m.envoy)).toBe(true)
    expect(allied(w, a, b)).toBe(from)
    const saved = encode(w)
    expect(() => mission(w, goal)).toThrow()
    expect(encode(w)).toEqual(saved)
    until(w, () => m.phase === '磋商')
    expect(m.cursor).toBe(m.route.length - 1)
    step(w)
    expect(m.phase).toBe('返程')
    expect(m.accepted).toBe(true)
    expect(allied(w, a, b)).toBe(from)
    until(w, () => m.phase === '结束')
    expect(m.cursor).toBe(0)
    expect(allied(w, a, b)).toBe(!from)
    expect(w.history.find((e) => e.id === m.log)?.parents).toContain(m.id)
    if (!from) {
      const x = structuredClone(w)
      x.towns[1].polity.nation = a.id
      expect(allied(x, x.towns[1], b)).toBe(true)
      x.tick = 8
      social(x, () => 0)
      expect(x.towns[0].eco.knowledge).toBe(a.eco.knowledge + 1 + b.era)
    }
  }
  expect(encode(replay(encode(w)))).toEqual(encode(w))
})

it('交涉受挫或返程期间盟约前提消失，不能签署；代表失去资格即时退出', () => {
  for (const reason of ['拒绝', '争端', '易帜', '离世', '阻路']) {
    const w = start(),
      m = mission(w),
      [a, , b] = w.towns
    if (reason === '阻路') w.map.tiles[m.route[1]] = 7
    else if (reason === '拒绝') a.polity.relations[b.id] = b.polity.relations[a.id] = -49
    else {
      until(w, () => m.phase === '返程')
      if (reason === '争端') conflict(w)
      if (reason === '易帜') b.polity.nation = 3
      if (reason === '离世') a.people.alive.find((p) => p.id === m.envoy)!.life = 64
    }
    until(w, () => m.phase === '结束')
    expect(m.accepted).toBe(false)
    expect(allied(w, a, b)).toBe(false)
    expect(m.outcome).toContain(reason === '拒绝' ? '拒绝' : '中止')
  }
})

it('关系跨越门槛时议会自动派出使团；旧档仍保持旧流程，途中开启只影响新争端', () => {
  const w = start(),
    [a, , b] = w.towns
  step(w)
  a.polity.relations[b.id] = b.polity.relations[a.id] = 59
  a.polity.contacts[b.id] += 6
  b.polity.cult = a.polity.cult
  w.tick = 4
  politics(w, () => w.nextId++)
  const m = w.society.missions![0]
  expect(m.goal).toBe('结盟')
  expect(allied(w, a, b)).toBe(false)
  const old = create(),
    c = conflict(old)
  expect(c.campaign).toBeUndefined()
  expect(old.society.allies).toBeUndefined()
  expect(() => mission(old)).toThrow()
  intervene(old, { power: '启用进程', town: 0 })
  until(old, () => c.stage === '重建')
  expect(old.tick).toBe(12)
  expect(c.campaign).toBeUndefined()
  expect(encode(replay(encode(old)))).toEqual(encode(old))
})
