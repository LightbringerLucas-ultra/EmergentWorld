import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { advancePhase, create, intervene, replay, type World } from './index'
import { defaults, encode } from './rules'
import { stockAt } from './resources'
import { sumMoney } from './household'
import { botanicalPayees } from './extraction'
import { citizenScene } from '../map/citizenScene'
import { cityPlan } from '../map/cityPlan'

function example(name: string) {
  const file = new URL('../../scenarios/2.10/' + name + '.json', import.meta.url)
  return replay(JSON.parse(readFileSync(file, 'utf8')))
}
function minutes(w: World, count: number) {
  for (let n = 0; n < count; n++) advancePhase(w, w.flow!.phase === 24 ? 0 : w.flow!.phase + 1)
}
it('每人实到地块才采。药株与野麻的扣减分别等于领取的载货量，闭门时公仓不增加', () => {
  const w = create('AURORA-01', { ...defaults, flow:true, community:true })
  advancePhase(w,0)
  intervene(w, { town:0, power:'暂缓收货' })
  const hands = w.landUse!.filter(a => a.town === 0 && (a.kind === '采药' || a.kind === '割麻'))
  expect(hands).toHaveLength(2)
  const t = w.towns[0], map = cityPlan(w,t), scene = citizenScene(() => map)
  const start = new Map(hands.map(a => [a.id, stockAt(w, a.tile, a.kind === '采药' ? '药草' : '野麻')!.after]))
  for (let phase=1; phase<=15; phase++) {
    advancePhase(w, phase)
    for (const a of hands) {
      const good = a.kind === '采药' ? '草药' : '纤维'
      expect(t.eco.stock[good]).toBe(0)
      const taken = a.crew!.filter(m => m.status === '在途')
        .reduce((n,m) => n+m.cargo.reduce((total,c) => total+c.amount,0), 0)
      expect(stockAt(w,a.tile,good === '草药' ? '药草' : '野麻')!.after).toBe(start.get(a.id)!-taken)
      for (const m of a.crew!) if (m.status === '在途') {
        const pose = scene.at(w,m.person,phase+0.05)
        expect(pose?.label).toContain(good + ' ×' + m.cargo[0].amount)
        expect(pose?.x).toBe(scene.at(w,m.person,phase+0.05)?.x)
      }
    }
  }
  expect(hands.every(a => a.crew!.some(m=>m.status==='在途' && m.traffic?.joined !== undefined))).toBe(true)
})
it('望舒复收前两户均持有原物。头位采药人交货并领工钱的同刻，等料学徒才领到药', () => {
  const closed = example('05-望舒采药人与候料灵圃')
  const open = replay(encode(closed))
  const t = open.towns[1]
  const task = open.landUse!.find(a => a.town === 1 && a.kind === '采药')!
  const worker = task.crew!.find(m => m.traffic?.rank === 0)!
  const person = t.people.alive.find(p => p.id === worker.person)!
  const shelf = t.eco.lines!.find(l=>l.kind==='灵圃')!.school!
  const money = sumMoney(open)
  const openingPurse = person.wealth
  expect(t.eco.stock.草药).toBe(0)
  expect(shelf.stage).toBe('领样')
  expect(shelf.issued).toBeUndefined()
  expect(worker.cargo).toEqual([{good:'草药',amount:1}])
  intervene(open,{town:1,power:'恢复收货'})
  advancePhase(open,11)
  expect(worker.status).toBe('在途')
  expect(shelf.issued).toBeUndefined()
  expect(botanicalPayees(open,12)).toContainEqual({town:1,id:worker.person})
  advancePhase(open,12)
  advancePhase(closed,12)
  expect(worker.status).toBe('已交')
  expect(worker.paid).toBe(1)
  expect(person.wealth).toBe(openingPurse+1)
  expect(shelf.sample.草药).toBe(1)
  expect(shelf.issued).toBe((open.tick-1)*24+12)
  expect(t.eco.stock.草药).toBe(0)
  expect(open.flow!.shipments.some(s=>s.to===1 && s.good === '草药')).toBe(true)
  expect(closed.towns[1].eco.lines!.find(l=>l.kind==='灵圃')!.school!.sample.草药).toBeUndefined()
  expect(sumMoney(open)).toBe(money)
  expect(encode(replay(encode(open)))).toEqual(encode(open))
})
it('松风割麻从本人出发、采收到仓门候卸，前方搬运者先卸，风场领用实收的唯一份纤维', () => {
  const closed = example('06-松风割麻与风场等料')
  const t=closed.towns[5], school=t.eco.lines!.find(l=>l.kind==='风场')!.school!
  const task=closed.landUse!.find(a=>a.town===5 && a.kind==='割麻' && a.tick===closed.tick)!
  const hand=task.crew![0], start=stockAt(closed,task.tile,'野麻')!.after
  expect(hand.status).toBe('待采')
  advancePhase(closed,15)
  expect(hand.status).toBe('在途')
  expect(hand.traffic?.rank).toBeGreaterThan(0)
  expect(school.issued).toBeUndefined()
  expect(stockAt(closed,task.tile,'野麻')!.after).toBe(start-1)
  const open=replay(encode(closed))
  intervene(open,{town:5,power:'恢复收货'})
  const lead = (open.landUse ?? []).filter(a=>a.town===5).flatMap(a=>a.crew??[])
    .find(m=>m.status==='在途' && m.traffic?.rank===0)!
  const mine=open.landUse!.find(a=>a.id===task.id)!.crew![0]
  advancePhase(open,17)
  expect(lead.status).toBe('已交')
  expect(mine.status).toBe('在途')
  expect(mine.cargo).toEqual([{good:'纤维',amount:1}])
  advancePhase(open,18)
  expect(mine.status).toBe('已交')
  expect(mine.paid).toBe(1)
  expect(open.towns[5].eco.lines!.find(l=>l.kind==='风场')!.school?.sample.纤维).toBe(1)
  minutes(closed,14)
  expect(closed.tick).toBe(open.tick+1)
  expect(closed.towns[5].eco.stock.纤维).toBe(0)
  expect(hand.status).toBe('在途')
  expect(school.issued).toBeUndefined()
})
it('投产后的灵圃缺药时在公仓候料，复收后同一名生产工领到实物再运走', () => {
  // Isolate the recurring production shift from the apprentice trial in this scenario.
  const w=example('05-望舒采药人与候料灵圃'), t=w.towns[1]
  const line=t.eco.lines!.find(l=>l.kind==='灵圃')!, school=line.school!
  const worker=school.student!
  school.stage='已归'
  line.person=worker
  line.stage='去公仓'
  line.from='家'
  line.to='公仓'
  line.until=(w.tick-1)*24+11
  expect(line.built).toBe(true)
  advancePhase(w,11)
  expect(line.stage).toBe('候料')
  expect(line.cargo).toEqual({})
  expect(t.eco.stock.草药).toBe(0)
  intervene(w,{town:1,power:'恢复收货'})
  advancePhase(w,12)
  expect(line.stage).toBe('候料')
  advancePhase(w,13)
  expect(line.person).toBe(worker)
  expect(line.stage).toBe('运料')
  expect(line.cargo).toEqual({草药:1})
  expect(t.eco.stock.草药).toBe(0)
})
it('旧规则保留季中草药纤维结算，旧存档不能使用新仓门指令', () => {
  const w = create('AURORA-01',{...defaults,flow:true,transitions:true})
  advancePhase(w,12)
  expect(w.landUse!.every(a=>a.kind!=='采药' && a.kind!=='割麻')).toBe(true)
  expect(w.towns[0].eco.stock.草药).toBeGreaterThan(0)
  expect(()=>intervene(w,{town:0,power:'暂缓收货'})).toThrow()
  expect(encode(replay(encode(w)))).toEqual(encode(w))
})
