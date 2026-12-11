import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { advancePhase, create, intervene, replay } from './index'
import { defaults, encode } from './rules'
import {
  advanceLines,
  designs,
  linePeopleTowns,
  lineTravel,
  planLines,
  type ProductionLine,
} from './productionLines'
import { assignedResidents } from './assignments'
import { stockAt } from './resources'
import { sumMoney, transfer } from './household'
import samples from '../samples.json'

const read = (file: string) =>
  replay(JSON.parse(readFileSync(new URL('../../scenarios/2.9/' + file + '.json', import.meta.url), 'utf8')))
const plot = (w: ReturnType<typeof read>) => w.towns[0].eco.lines!.find((l) => l.kind === '梯田')!
const emit = () => 0
it('耕作解锁后才选址，工人领建材、搭设、试作，下季从地块耕出第一茬', () => {
  const w = read('03-云汀初学耕作'),
    t = w.towns[0]
  expect(t.eco.tech.耕作).toBeUndefined()
  advancePhase(w, 24)
  expect(t.eco.tech.耕作).toBeDefined()
  expect(t.eco.lines).toBeUndefined()
  advancePhase(w, 0)
  const l = plot(w)
  expect(l.stage).toBe('去公仓')
  expect(l.person).toBe(160)
  const timber = t.eco.stock.木材
  advancePhase(w, 2)
  expect(t.eco.stock.木材).toBe(timber - 2)
  expect(l.cargo).toEqual({ 木材: 2, 石料: 1 })
  advancePhase(w, 5)
  expect(l.stage).toBe('踏勘')
  advancePhase(w, 8)
  expect(l.stage).toBe('搭建')
  expect(l.built).toBe(false)
  advancePhase(w, 10)
  expect(l.stage).toBe('试作')
  advancePhase(w, 12)
  expect(l.built).toBe(true)
  expect(l.cycles).toBe(0)
  advancePhase(w, 24)
  advancePhase(w, 4)
  const before = stockAt(w, l.tile, '地力')!.after
  expect(l.cargo).toEqual({ 粮食: 1 })
  advancePhase(w, 5)
  expect(l.natural).toEqual({ kind: '地力', tile: l.tile, amount: 3, left: before - 3 })
  expect(l.lastInput).toEqual({ 粮食: 1 })
  expect(l.cargo).toEqual({})
  advancePhase(w, 11)
  expect(l.lastOutput).toEqual({ 粮食: 13 })
  expect(l.stage).toBe('送仓')
  expect(l.delivered).toBe(0)
})
it('车间与采运共用一个收货口；地块占用、居民名册与交货中途重演保持一致', () => {
  const w = read('04-云汀梯田首茬'),
    l = plot(w),
    t = w.towns[0]
  const id = l.person!
  expect(assignedResidents(w, t.id).has(id)).toBe(true)
  expect(t.streetExits!.flat()).not.toContain(id)
  expect(w.landUse?.flatMap((x) => (x.crew ?? []).map((a) => a.person))).not.toContain(id)
  let sawEarlier = false
  for (let p = 3; p <= 16; p++) {
    advancePhase(w, p)
    const crew = (w.landUse ?? [])
      .filter((a) => a.town === t.id)
      .flatMap((a) => (a.crew ?? []).map((m) => ({ a, m })))
    const inDoor = crew.filter(
      ({ a, m }) =>
        m.status === '在途' &&
        m.traffic?.start !== undefined &&
        m.traffic.start === (w.tick - a.tick) * 24 + p,
    )
    const production = t.eco.lines!.filter((x) => x.stage === '卸货')
    expect(inDoor.length + production.length).toBeLessThanOrEqual(1)
    if (p===14 || p===15 || p===16) {
      expect(l.rankAt).toBe((w.tick-1)*24+p)
      if(p>14) expect(l.rankBefore).toBe(l.rank!+1)
    }
    if (l.stage === '候卸' && inDoor.length) {
      sawEarlier = true
      expect(l.cargo.粮食).toBe(13)
      const { a, m } = inDoor[0]
      expect((a.tick - 1) * 24 + m.traffic!.gate).toBeLessThanOrEqual(l.gate!)
    }
  }
  expect(sawEarlier).toBe(true)
  expect(l.stage).toBe('卸货')
  const copy = replay(encode(w))
  const food = t.food
  advanceLines(w, 17, emit)
  expect(t.food - food).toBe(13)
  expect(l.lastDelivered).toBe((w.tick - 1) * 24 + 17)
  expect([l.rank,l.rankAt,l.rankBefore]).toEqual([undefined,undefined,undefined])
  expect(l.cargo).toEqual({})
  advanceLines(w, 17, emit)
  expect(t.food - food).toBe(13)
  // Whole-world continuation, including ordinary seasonal consumption.
  const file = encode(copy)
  const again = replay(file)
  advancePhase(copy, 23)
  advancePhase(again, 23)
  expect(encode(copy).digest).toBe(encode(again).digest)
  expect(stockAt(copy, l.tile, '地力')!.after).toBe(15)
  advancePhase(copy, 24)
  advancePhase(copy, 0)
  expect(stockAt(copy, l.tile, '地力')!.after).toBeGreaterThan(15)
})
it('九条工艺分别实物投料、加工与入库，煤层、耕地、林木和弃渣各有真实来源', () => {
  const w = replay(samples['星际移民'])
  intervene(w, { town: 0, power: '启用战役与工艺转型' })
  const delivered = new Map<string, ProductionLine>()
  for (let season = 0; season < 8; season++) {
    advancePhase(w, 0)
    for (let phase = 1; phase <= 24; phase++) {
      advancePhase(w, phase)
      for (const t of w.towns)
        for (const l of t.eco.lines ?? []) {
          if (!l.delivered || delivered.has(l.kind)) continue
          delivered.set(l.kind, structuredClone(l))
        }
    }
  }
  expect([...delivered.keys()].sort()).toEqual(designs.map((d) => d.kind).sort())
  expect(delivered.get('梯田')!.natural?.kind).toBe('地力')
  expect(delivered.get('灵圃')!.natural?.kind).toBe('林木')
  expect(delivered.get('蒸汽工场')!.lastOutput).toMatchObject({ 机件: 2 })
  expect(delivered.get('灵能工场')!.lastInput).toEqual({ 灵晶: 2, 金属: 2 })
  expect(delivered.get('芯片工坊')!.lastInput).toEqual({ 石料: 2, 金属: 1, 能量: 3 })
  expect(delivered.get('循环工场')!.natural?.kind).toBe('弃渣')
  expect(delivered.get('循环工场')!.lastOutput).toEqual({ 金属: 2 })
  expect(delivered.get('风场')!.lastOutput.能量).toBeGreaterThan(0)
  expect(delivered.get('机体装配线')!.lastMachine).toBeGreaterThan(0)
}, 30000)
it('两份弃渣与电力才能回熔；开工遇损保存在制材料，修复后续工并送仓', () => {
  const w = read('05-工艺转产与弃渣复用')
  const t = w.towns.find((t) => t.eco.lines?.some((l) => l.kind === '循环工场' && l.stage === '运料'))!
  const line = t.eco.lines!.find((l) => l.kind === '循环工场')!
  const source = t.eco.lines!.find((l) => l.kind === '炭炉')!
  expect(line.tile).toBe(source.tile)
  const arrive = line.until - (w.tick - 1) * 24
  advancePhase(w, arrive - 1)
  const slag = source.residues
  expect(line.cargo).toEqual({ 能量: 2 })
  advancePhase(w, arrive)
  expect(slag - source.residues).toBe(2)
  expect(line.reservedResidues).toBe(2)
  const city = w.industry.cities[t.id]
  city.warSites = [{ kind: '工坊', town: t.id, tile: city.workshop, damage: 3, max: 3, ruined: true }]
  const work = line.work
  advanceLines(w, arrive + 2, emit)
  expect(line.work).toBe(work)
  expect(line.reason).toContain('受损')
  expect(line.reservedResidues).toBe(2)
  city.warSites[0].ruined = false
  advanceLines(w, arrive + 3, emit)
  expect(line.work).toBe(work + 1)
  advanceLines(w, arrive + 5, emit)
  advanceLines(w, arrive + 7, emit)
  expect(line.reservedResidues).toBe(0)
  expect(line.cargo).toEqual({ 金属: 2 })
  expect(line.stage).toBe('送仓')
  const halfway = lineTravel(line, (line.since + line.until) / 2)
  expect(halfway).toEqual({ from: '现场', to: '公仓', progress: 0.5 })
})
it('资源被其他工人先用完，缺席与缺料不会变出产物，旧世界不启用新产线', () => {
  const w = read('04-云汀梯田首茬'),
    l = plot(w),
    t = w.towns[0]
  t.people.alive = t.people.alive.filter((p) => p.id !== l.person)
  advanceLines(w, 5, emit)
  expect(l.cargo).toEqual({})
  expect(l.lost).toEqual({ 粮食: 1 })
  expect(l.cycles).toBe(0)
  expect(l.person).toBeUndefined()
  const old = create('AURORA-01', { ...defaults, flow: true, traffic: true })
  for (let i = 0; i < 13; i++) advancePhase(old, 24)
  expect(old.towns.some((t) => t.eco.lines)).toBe(false)
  expect(stockAt(old, l.tile, '地力')).toBeUndefined()
})

it('同一笔工资由公账支付，余额不足留欠薪，补发后不会二次入账', () => {
  const w = read('04-云汀梯田首茬')
  advancePhase(w, 16)
  const t = w.towns[0],
    l = plot(w),
    p = t.people.alive.find((p) => p.id === l.person)!
  t.people.bank = 1
  const total = sumMoney(w),
    money = p.wealth,
    skill = p.skill
  expect(linePeopleTowns(w, 17)).toContain(t.id)
  w.flow!.phase = 17
  advanceLines(w, 17, emit)
  expect(l.wage).toMatchObject({ person: p.id, due: 3, paid: 1 })
  expect(p.wealth).toBe(money + 1)
  expect(p.skill).toBe(Math.min(48, skill + 2))
  expect(p.memories.at(-1)?.[1]).toContain('梯田交付')
  expect(w.life?.payments.some((r) => r.reason === '工艺计件' && r.amount === 1 && r.to.id === p.id)).toBe(
    true,
  )
  expect(sumMoney(w)).toBe(total)
  const donor = t.people.alive.find((x) => x.id !== p.id && x.wealth >= 2)!
  transfer(w, t, donor, null, 2, 6)
  w.tick++
  w.flow!.phase = 2
  expect(linePeopleTowns(w, 2)).toContain(t.id)
  advanceLines(w, 2, emit)
  expect(l.wage).toMatchObject({ due: 3, paid: 3, recipient: p.id })
  expect(p.wealth).toBe(money + 3)
  expect(sumMoney(w)).toBe(total)
  advanceLines(w, 2, emit)
  expect(p.wealth).toBe(money + 3)
  expect(sumMoney(w)).toBe(total)
})

it('第一台机体领足芯片和零件后逐刻装配，实物到门验收后下季才能投工', () => {
  const w = read('07-首台机体从装配到验收')
  const t = w.towns.find(
    (t) => !t.machines && t.eco.lines?.some((l) => l.kind === '机体装配线' && l.stage === '运料'),
  )!
  const l = t.eco.lines!.find((l) => l.kind === '机体装配线')!
  expect(t.eco.tech.机械生命).toBeDefined()
  expect(l.cargo).toEqual({ 芯片: 2, 机件: 4, 能量: 10 })
  const ops = new Set<string>()
  let sawPhysical = false
  for (let phase = 3; phase <= 24; phase++) {
    advancePhase(w, phase)
    if (l.stage === '加工') ops.add(l.operation)
    if (l.chassis) {
      sawPhysical = true
      expect(t.machines).toBe(0)
      expect(t.eco.units).toHaveLength(0)
    }
    if (l.lastMachine) break
  }
  expect([...ops]).toEqual(['组装机架', '安装芯片', '加载程序', '校验机体'])
  expect(sawPhysical).toBe(true)
  expect(l.lastMachine).toBe(1)
  expect(l.wage?.paid).toBe(6)
  expect(t.eco.units[0]).toMatchObject({ id: 1, task: '休眠', wear: 0 })
  advancePhase(w, 24)
  advancePhase(w, 0)
  expect(t.eco.active).toBe(1)
  expect(t.eco.units[0].wear).toBe(1)
})

it('无本地矿层也能用公仓进口矿石建炉，实际领料后加工且不会再扣地块', () => {
  const w = read('04-云汀梯田首茬'),
    t = w.towns[0]
  w.map = { ...w.map, tiles: w.map.tiles.map(() => 3) }
  t.eco.lines = []
  t.eco.tech = { 冶炼: 0 }
  t.eco.ore = 0
  t.eco.stock.木材 = 8
  t.eco.stock.石料 = 4
  t.eco.stock.矿石 = 8
  planLines(w)
  const l = t.eco.lines.find((l) => l.kind === '炭炉')!
  expect(l.route.length).toBeGreaterThan(1)
  expect(stockAt(w, l.tile, '矿石')).toBeUndefined()
  for (let ph = 1; ph <= 24; ph++) advanceLines(w, ph, emit)
  expect(l.built).toBe(true)
  w.tick++
  planLines(w)
  advanceLines(w, 2, emit)
  expect(l.cargo).toEqual({ 木材: 2, 矿石: 4 })
  expect(t.eco.stock.矿石).toBe(4)
  for (let ph = 3; ph <= 24; ph++) advanceLines(w, ph, emit)
  expect(l.lastOutput).toEqual({ 金属: 2 })
  expect(l.natural).toBeUndefined()
  expect(l.residues).toBe(2)
})
