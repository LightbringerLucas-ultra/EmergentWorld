import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { advancePhase, create, intervene, replay, step, type World } from './index'
import { defaults, encode, recipe } from './rules'
import { sumGold, sumMoney } from './household'
import { checkEco } from './economy'
import { addStock, advanceCargo } from './freight'
import { current, shortfall, supplyOf, seasonWindow } from './provision'
import { pendingOre, reserveTargets } from './provisionOrders'
import { recallMoment, recallSupply } from '../macroRecall'
import { stepSupply } from '../supplyWatch'
import { grainView, grainTrade, oreView, oreOnRoad, oreSources, pitsFor, sourceTile, supplyFocus,
  recentInterruptions, freightTo, behindGate, type StopName, type SupplyTopic } from '../provisionView'
import { supplyCases } from '../supplySamples'
import { sampleView } from '../macroSamples'
import { atNote } from '../macroView'
import { mealSequence, furnaceSequence } from '../supplyTiming'

function example(i: number) {
  const s=supplyCases[i-1]
  return JSON.parse(readFileSync(new URL('../../scenarios/2.15/'+String(i).padStart(2,'0')+'-'+s.title+'.json',import.meta.url),'utf8'))
}
const fresh=(seed='AURORA-01')=>create(seed,{...defaults,flow:true,macro:true,provision:true})
const money=(w:World)=>[sumGold(w),sumMoney(w)]
function go(w:World,tick:number,beat:number) {
  if(w.flow!.phase<24 && w.tick<tick) step(w)
  while (w.tick<tick-1) step(w)
  if (w.tick!==tick || w.flow!.phase!==beat) advancePhase(w,beat)
  expect([w.tick,w.flow!.phase]).toEqual([tick,beat])
}
function hit(w:World,topic:SupplyTopic,town:number,stop:StopName,n=40) {
  for(let i=0;i<n;i++){
    const e=stepSupply(w,{topic,town,stop})
    if (e) {
      expect([e.tick,e.phase]).toEqual([w.tick,w.flow!.phase])
      return e
    }
  }
  throw Error('未遇到 '+stop)
}
const same=(w:World)=>expect(encode(replay(encode(w)))).toEqual(encode(w))

describe('粮矿规则与旧世界',()=>{
  it('保留旧档和原有商路，升级从下一季首刻开始，第一次配给不会冒认上一季',()=>{
    expect(()=>create('B',{...defaults,flow:true,provision:true})).toThrow()
    const saved=create('AURORA-01',{...defaults,flow:true,macro:true})
    const off=create('AURORA-01',{...defaults,flow:true,macro:true,provision:false})
    expect(encode(saved)).toEqual(encode(off))
    go(saved,42,9)
    const copy=encode(saved)
    expect(()=>replay({...copy,setup:{...copy.setup,provision:true}})).toThrow()
    const refs=structuredClone(saved.macro!.receipts)
    expect(refs.length).toBeGreaterThan(0)
    intervene(saved,{town:0,power:'启用粮矿演变'})
    expect(saved.flow?.nextProvision).toBe(true)
    expect(()=>intervene(saved,{town:0,power:'启用粮矿演变'})).toThrow()
    const w=replay(encode(saved))
    step(w)
    expect(w.macro?.provision).toBeUndefined()
    const stores=w.towns.map(t=>t.food)
    advancePhase(w,0)
    expect(w.macro?.provision?.start).toBe(43)
    expect(w.macro!.receipts).toEqual(expect.arrayContaining(refs))
    w.towns.forEach((t,i)=>{
      expect(current(w,t)).toMatchObject({opening:stores[i],served:-1,closing:-1})
      expect(grainView(w,t).ration).toBeUndefined()
    })
    same(w)
    expect(encode(replay(copy))).toEqual(copy)
    const bare=create('SAND')
    intervene(bare,{town:0,power:'启用粮矿演变'})
    step(bare)
    expect(bare.flow?.urban && bare.macro?.provision?.start).toBe(1)
    same(bare)
  })
  it('同一刻多次干预可逐次回看，手工补充矿脉不会伪造交货',()=>{
    const w=fresh()
    go(w,25,10)
    const t=w.towns[0]
    const stored=t.eco.stock.矿石
    intervene(w,{town:0,power:'干旱'})
    const dry=w.macro!.notes.at(-1)!
    expect(dry.stage).toBe('手动干旱')
    const after=encode(w)
    intervene(w,{town:0,power:'祈雨'})
    intervene(w,{town:0,power:'矿脉'})
    expect(t.eco.ore).toBeGreaterThan(0)
    expect(t.eco.stock.矿石).toBe(stored)
    expect(w.macro!.notes.at(-1)!.stage).toBe('增补矿脉')
    expect(encode(recallMoment(recipe(w),dry))).toEqual(after)
    same(w)
  })
  it('按季回看包含同刻全部干预，不带入后续操作，可越过账本保留期并继续推进',()=>{
    const w=fresh()
    go(w,4,0)
    const opening=encode(w)
    go(w,4,10)
    intervene(w,{town:0,power:'干旱'})
    const e=w.macro!.notes.at(-1)!
    const one=encode(w)
    intervene(w,{town:0,power:'祈雨'})
    const two=encode(w)
    go(w,4,11)
    intervene(w,{town:0,power:'矿脉'})
    go(w,4,24)
    const atEnd=encode(w)
    go(w,34,12)
    const original=encode(w),data=recipe(w)
    expect(supplyOf(w,w.towns[0])!.rows[0].tick).toBeGreaterThan(4)
    expect(encode(recallMoment(data,e))).toEqual(one)
    expect(encode(recallSupply(data,{town:0,tick:4,phase:0}))).toEqual(opening)
    expect(encode(recallSupply(data,{town:0,tick:4,phase:10}))).toEqual(two)
    const end=recallSupply(data,{town:0,tick:4,phase:24})
    expect(encode(end)).toEqual(atEnd)
    go(end,34,12)
    expect(encode(end)).toEqual(original)
    expect(encode(w)).toEqual(original)
  })
  it('回看拒绝尚未启用的粮矿日期、尚未建城、未来和非法时刻',()=>{
    const w=create('AURORA-01',{...defaults,flow:true,macro:true})
    go(w,4,8)
    intervene(w,{town:1,power:'启用粮矿演变'})
    go(w,5,0)
    const first=encode(w)
    go(w,6,11)
    const data=recipe(w),here={town:0,tick:5,phase:0}
    expect(encode(recallSupply(data,here))).toEqual(first)
    for(const args of [{tick:4,phase:24},{tick:6,phase:12},{tick:7},{phase:-1},{phase:25},{phase:1.5},
      {tick:5.75},{town:-1},{town:2.5},{town:10},{tick:NaN}])
      expect(()=>recallSupply(data,{...here,...args})).toThrow()
    const later=fresh()
    go(later,200,24)
    const outpost=later.towns[4]
    expect(outpost.founded).toBeGreaterThan(0)
    expect(()=>recallSupply(recipe(later),{town:4,tick:outpost.founded,phase:24})).toThrow()
    expect(current(recallSupply(recipe(later),{town:4,tick:outpost.founded+1,phase:0}),outpost)?.served).toBe(-1)
  })
})

describe('D1 储备、配给、救济和避旱',()=>{
  it('严酷气候允许回稳后再次短缺，失去最后两人、原货退回和确认空城分别结算',()=>{
    const w=replay(example(56)), t=w.towns[3]
    const funds=money(w)
    expect([t.food,t.pop,grainView(w,t).stage]).toEqual([10,6,'粮仓回稳'])
    go(w,60,19)
    expect(current(w,t)).toMatchObject({need:6,served:4,after:0})
    go(w,73,12)
    const order=freightTo(w,t,'粮情')!
    expect(order).toMatchObject({from:2,to:3,good:'粮食',n:5,escrow:10,status:'在途'})
    go(w,74,18)
    expect(t.pop).toBe(2)
    advancePhase(w,19)
    expect(encode(w)).toEqual(example(59))
    expect([t.pop,t.polity.vacant,order.status]).toEqual([0,false,'在途'])
    expect(current(w,t)).toMatchObject({need:2,served:0,losses:2})
    expect([grainView(w,t).stage,oreView(w,t).stage]).toEqual(['空城','空城'])
    const home=w.towns[2],before=home.food,cash=t.eco.cash
    advancePhase(w,20)
    expect(order.status).toBe('退还')
    expect([home.food,t.eco.cash,order.escrow]).toEqual([before+5,cash+10,0])
    expect(t.polity.vacant).toBe(false)
    expect(w.macro!.receipts.some(r=>r.order===order.id)).toBe(false)
    advancePhase(w,22)
    expect(t.polity.vacant).toBe(true)
    expect(encode(w)).toEqual(example(60))
    expect(money(w)).toEqual(funds)
  })
  it('旱季可以靠储备度过，旱情、田地缺水、配给短缺分别判断',()=>{
    const w=replay(example(15)), t=w.towns[2]
    expect(grainView(w,t).dry).toBe(true)
    const balances=money(w)
    for(let i=177;i<=185;i++){
      go(w,i,24)
      expect(shortfall(w,t)).toBe(0)
      expect(current(w,t)!.served).toBe(current(w,t)!.need)
    }
    expect(t.eco.nature.water).toBe(0)
    expect(t.food).toBeGreaterThan(0)
    expect(t.drought).toBe(0)
    go(w,189,18)
    expect(t.eco.nature.water).toBeGreaterThan(0)
    expect(encode(w)).toEqual(example(19))
    expect(money(w)).toEqual(balances)
  })
  it('逐刻停在领粮、开仓、离乡和下次足额，跨季保留原缺口',()=>{
    const w=replay(example(3)), t=w.towns[0]
    const balances=money(w)
    go(w,228,18)
    expect(current(w,t)).toMatchObject({need:180,served:64,after:0,charity:0})
    expect(t.food).toBe(0)
    const issued=encode(w)
    const e=hit(w,'粮情',0,'开仓调粮')
    expect(e.stage).toBe('义仓开仓')
    expect(encode(w)).toEqual(example(5))
    expect(t.food).toBe(153)
    expect(current(w,t)!.charity).toBe(153)
    expect(shortfall(w,t)).toBe(116)
    expect(grainView(w,t).trip?.people[0].name).toBe('徐云元')
    expect(supplyFocus(w,t,{topic:'粮情',tracking:true})).toBe('粮仓')
    go(w,229,0)
    expect(current(w,t)!.served).toBe(-1)
    expect(grainView(w,t).ration?.tick).toBe(228)
    expect(shortfall(w,t)).toBe(116)
    expect(supplyFocus(w,t,{topic:'粮情',point:'避旱'})).toBe('避旱')
    const e2=hit(w,'粮情',0,'恢复供粮')
    expect(e2.stage).toBe('恢复足额')
    expect(encode(w)).toEqual(example(7))
    expect(shortfall(w,t)).toBe(0)
    expect(t.eco.nature.water).toBe(0)
    expect(money(w)).toEqual(balances)
    expect(encode(replay(issued))).toEqual(issued)
  },60000)
  it('商埠缺粮也能收到实物救济，送达当刻先入仓再配给，无偿物资不计商贸额',()=>{
    const w=replay(example(8)), t=w.towns[0]
    const balances=money(w)
    expect(w.macro!.hub).toBe(t.id)
    expect(shortfall(w,t)).toBe(117)
    expect(grainTrade(w,t)).toMatchObject({bought:66,sold:110})
    const cargo=freightTo(w,t,'粮情')!
    expect(cargo).toMatchObject({purpose:'济粮',n:41,price:0,escrow:0,status:'在途'})
    expect(current(w,t)!.relief).toBe(0)
    expect(supplyFocus(w,t,{topic:'粮情',tracking:true})).toBe('粮仓')
    go(w,234,8)
    expect(supplyFocus(w,t,{topic:'粮情',tracking:true})).toBe('货队')
    go(w,235,17)
    const before=t.food
    expect(current(w,t)!.served).toBe(-1)
    const e=hit(w,'粮情',0,'邻城济粮')
    expect(e.stage).toBe('济粮入仓')
    expect(encode(w)).toEqual(example(10))
    const r=current(w,t)!
    expect(r.relief).toBe(cargo.n)
    expect(r.served).toBe(before+cargo.n)
    expect(r.need-r.served).toBe(95)
    const times=mealSequence(w,t,r)!
    expect(times.caption).toBe('同刻先收后发')
    expect(times.moments.map(e=>[e.phase,e.label,e.amount])).toEqual([[18,'济粮',41],[18,'实发',83]])
    expect(w.macro!.receipts.some(r=>r.order===cargo.id)).toBe(false)
    expect(grainTrade(w,t)).toMatchObject({bought:66,sold:110})
    expect(w.flow!.receipts.find(r=>r.id===cargo.id)?.status).toBe('交货')
    expect(supplyFocus(w,t,{topic:'粮情',point:'货队'})).toBe('粮仓')
    go(w,236,17)
    expect(t.drought).toBe(0)
    expect(shortfall(w,t)).toBeGreaterThan(0)
    go(w,237,16)
    expect(shortfall(w,t)).toBe(0)
    expect(supplyOf(w,t)!.grain.deficit).toBeTruthy()
    go(w,241,18)
    expect(grainView(w,t).stage).toBe('粮仓回稳')
    expect(supplyOf(w,t)!.grain.deficit).toBeUndefined()
    expect(t.food).toBeGreaterThanOrEqual(t.need)
    go(w,249,22)
    expect(encode(w)).toEqual(example(14))
    expect(grainView(w,t).trip).toBeUndefined()
    expect(money(w)).toEqual(balances)
    expect(w.actions).toHaveLength(0)
  },60000)
  it('暂缓收货时救济粮只留在货队，恢复后入仓一次且不追缴当季配给',()=>{
    const w=replay(example(9)), t=w.towns[0]
    const balances=money(w)
    const cargo=freightTo(w,t,'粮情')!
    go(w,235,17)
    intervene(w,{town:0,power:'暂缓收货'})
    advancePhase(w,18)
    expect(behindGate(cargo)).toBe(true)
    expect(current(w,t)!.relief).toBe(0)
    expect(shortfall(w,t)).toBe(95+cargo.n)
    const issued=current(w,t)!.served
    intervene(w,{town:0,power:'恢复收货'})
    advancePhase(w,19)
    expect(current(w,t)!.relief).toBe(41)
    expect(current(w,t)!.served).toBe(issued)
    const times=mealSequence(w,t,current(w,t)!)!
    expect(times.moments.map(e=>[e.phase,e.label,e.amount])).toEqual([[18,'实发',42],[19,'济粮',41]])
    expect(times.caption).toContain('发完又补 41 份')
    expect(t.food).toBeGreaterThanOrEqual(41)
    expect(w.flow!.receipts.filter(r=>r.id===cargo.id)).toHaveLength(1)
    expect(money(w)).toEqual(balances)
    same(w)
  },60000)
  it('望舒临发粮只差六份。正常运输可补齐，晚收一刻则本季无法补发',()=>{
    const w=fresh('WOOD')
    go(w,91,16)
    const before=encode(w), delayed=replay(before), t=w.towns[1], other=delayed.towns[1]
    expect([t.food,t.need]).toEqual([52,58])
    expect(freightTo(w,t,'粮情')).toMatchObject({purpose:'济粮',n:11,from:0})
    expect(before.actions).toHaveLength(0)
    intervene(delayed,{town:1,power:'暂缓收货'})
    advancePhase(w,17)
    advancePhase(delayed,17)
    expect(current(w,t)).toMatchObject({relief:11,served:58,after:5})
    expect(current(delayed,other)).toMatchObject({relief:0,served:52,after:0})
    intervene(delayed,{town:1,power:'恢复收货'})
    advancePhase(delayed,18)
    expect([other.food,shortfall(delayed,other)]).toEqual([11,6])
    const normal=mealSequence(w,t,current(w,t)!)!, late=mealSequence(delayed,other,current(delayed,other)!)!
    expect(normal.moments.map(m=>m.label)).toEqual(['济粮','实发'])
    expect(late.moments.map(m=>m.label)).toEqual(['实发','济粮'])
    expect(normal.moments[0].note?.stage).toBe('济粮入仓')
    expect(normal.moments[0].phase).toBe(normal.moments[1].phase)
    expect(late.moments[1].phase!-late.moments[0].phase!).toBe(1)
    expect(normal.caption).toContain('同刻')
    expect(late.caption).toContain('发完又补')
    same(w)
    same(delayed)
  },60000)
})

describe('D2 采矿、运输、转仓、冶炼',()=>{
  it('采空时仍有人背矿，矿工实际交仓才增加库存，两个矿点复原到地块',()=>{
    const w=fresh(), t=w.towns[0]
    const e=hit(w,'矿源',0,'矿点采空')
    expect(e.stage).toBe('本地采空')
    expect(encode(w)).toEqual(example(21))
    expect(oreView(w,t)).toMatchObject({local:0,warehouse:57})
    expect(oreOnRoad(w,t)).toBe(3)
    const lens=atNote({topic:'矿源',close:true},e)
    expect(sourceTile(w,t,lens)).toBe(e.subject)
    const pits=pitsFor(w,t)
    expect(pits).toHaveLength(2)
    expect(pits.reduce((n,p)=>n+p.n,0)).toBe(oreSources(w,t).local)
    expect(pits.find(p=>p.tile===e.subject)?.left).toBe(18)
    const alt=pits.find(p=>p.tile!==e.subject)!
    expect(sourceTile(w,t,{...lens,mine:alt.tile})).toBe(alt.tile)
    advancePhase(w,19)
    expect(encode(w)).toEqual(example(22))
    expect(oreOnRoad(w,t)).toBe(0)
    expect(oreView(w,t).warehouse).toBe(60)
    expect(current(w,t)!.local).toBe(3)
    expect(supplyOf(w,t)!.rows).toHaveLength(seasonWindow)
    same(w)
  })
  it('留矿待需与真正缺矿分开，精确停在第 0 刻，实际交割、加工和交仓各记一次',()=>{
    const w=replay(example(24)),t=w.towns[0]
    const balances=money(w)
    expect(oreView(w,t)).toMatchObject({hold:true,wait:false})
    go(w,91,12)
    const bought=freightTo(w,t,'矿源')!
    expect(bought).toMatchObject({from:2,n:8})
    expect(oreSources(w,t).list.some(r=>r.id===2)).toBe(false)
    const stopped=hit(w,'矿源',0,'炭炉待矿')
    expect([stopped.tick,stopped.phase]).toEqual([93,0])
    expect(encode(w)).toEqual(example(26))
    expect(oreView(w,t)).toMatchObject({wait:true,ready:false,feed:false,warehouse:0})
    go(w,94,6)
    expect(current(w,t)!.imports).toBe(8)
    expect(oreSources(w,t).list.find(r=>r.id===2)?.amount).toBe(8)
    expect(oreView(w,t)).toMatchObject({ready:true,wait:false,feed:false,warehouse:8})
    expect(w.macro!.receipts.filter(r=>r.order===bought.id)).toHaveLength(1)
    const fed=hit(w,'矿源',0,'复炉过程')
    expect([fed.stage,fed.tick,fed.phase]).toEqual(['重新投料',95,9])
    expect(oreView(w,t)).toMatchObject({feed:true,warehouse:4})
    expect(current(w,t)).toMatchObject({fed:4,ingots:0})
    const delivered=hit(w,'矿源',0,'复炉过程')
    expect(delivered.stage).toBe('复炉交货')
    expect(encode(w)).toEqual(example(29))
    expect(current(w,t)!.ingots).toBe(2)
    expect(supplyOf(w,t)!.ore.wait).toBeUndefined()
    expect(encode(recallMoment(recipe(w),stopped))).toEqual(example(26))
    const stable=hit(w,'矿源',0,'复炉过程')
    expect(stable.stage).toBe('供矿回稳')
    expect(encode(w)).toEqual(example(30))
    expect(money(w)).toEqual(balances)
  })
  it('禁运导致货物退回，本城另寻供货地，成交之前不标作供矿实绩',()=>{
    const w=replay(example(31)), t=w.towns[3], funds=money(w)
    const first=freightTo(w,t,'矿源')!
    expect(first.from).toBe(2)
    expect(first.escrow).toBeGreaterThan(0)
    go(w,176,23)
    expect(first.status).toBe('退还')
    expect(first.reason).toContain('禁运')
    expect(first.escrow).toBe(0)
    expect(recentInterruptions(w,'矿源')).toContain(first)
    expect(w.macro!.receipts.some(r=>r.order===first.id)).toBe(false)
    expect(money(w)).toEqual(funds)
    go(w,181,12)
    expect(recentInterruptions(w,'矿源')).not.toContain(first)
    const next=freightTo(w,t,'矿源')!
    expect(next).toMatchObject({from:1,n:12})
    const n=()=>oreSources(w,t).list.find(r=>r.id===1)?.amount??0
    const before=n()
    go(w,183,23)
    expect(n()-before).toBe(12)
    expect(encode(w)).toEqual(example(35))
    go(w,184,13)
    expect(oreView(w,t).feed).toBe(true)
    expect(encode(w)).toEqual(example(36))
    expect(money(w)).toEqual(funds)
    expect(w.actions).toHaveLength(0)
  })
  it('星矿航行、关仓、公仓、领矿、投料、金属运送和成品入库分别核算',()=>{
    const w=replay(example(37)), t=w.towns[3], funds=money(w)
    const flight=oreView(w,t).star!
    expect([flight.departed,flight.due,flight.cargo.矿石]).toEqual([284,296,4])
    const view=()=>oreView(w,t)
    const focus=()=>supplyFocus(w,t,{topic:'矿源',town:3,tracking:true})
    expect(view().flight).toBe(0)
    go(w,290,22)
    expect(view().flight).toBe(.5)
    go(w,294,0)
    expect(view().wait).toBe(true)
    expect(focus()).toBe('关仓')
    go(w,296,21)
    expect(view().flight).toBeCloseTo(287/288)
    expect(view().customs).toBe(0)
    go(w,296,22)
    expect(view()).toMatchObject({star:undefined,customs:4,warehouse:0,feed:false})
    expect(current(w,t)!.customs).toBe(0)
    expect(pendingOre(w,t)).toBe(4)
    expect(focus()).toBe('关仓')
    go(w,297,22)
    expect(view()).toMatchObject({customs:0,warehouse:4,feed:false})
    expect(focus()).toBe('公仓')
    expect(current(w,t)!.customs).toBe(4)
    expect(pendingOre(w,t)).toBe(0)
    go(w,298,5)
    expect(view()).toMatchObject({warehouse:0,reserved:4,feed:false})
    expect(focus()).toBe('炉工')
    expect(current(w,t)!.fed).toBe(0)
    advancePhase(w,11)
    expect(view()).toMatchObject({reserved:0,feed:true})
    expect(view().line?.drive).toBe('鼓风箱')
    expect(view().line?.lastInput).toMatchObject({矿石:4,木材:1,能量:1})
    expect(current(w,t)).toMatchObject({fed:4,ingots:0})
    advancePhase(w,15)
    expect(view()).toMatchObject({metal:2,feed:false})
    expect(focus()).toBe('炉工')
    expect(current(w,t)!.ingots).toBe(0)
    advancePhase(w,22)
    expect(current(w,t)!.ingots).toBe(2)
    const cycle=furnaceSequence(w,t)!
    expect(cycle.caption).toBe('待矿到交仓相隔 4 季')
    expect(cycle.moments.map(e=>[e.tick,e.phase,e.label])).toEqual([
      [294,0,'待矿'],[296,22,'抵港'],[297,22,'通关'],[298,9,'投炉'],[298,22,'交仓'],
    ])
    expect(cycle.moments.every(m=>w.macro!.notes.includes(m.note!))).toBe(true)
    expect(encode(w)).toEqual(example(43))
    expect(money(w)).toEqual(funds)
    w.towns.forEach(a=>checkEco(w,a))
  },60000)
  it('暂停公仓收货时关仓不放行，恢复后只释放一次，待转星矿抵扣需求',()=>{
    const w=replay(example(39)), t=w.towns[3]
    intervene(w,{town:3,power:'暂缓收货'})
    go(w,297,22)
    expect(oreView(w,t)).toMatchObject({customs:4,warehouse:0})
    expect(current(w,t)!.customs).toBe(0)
    expect(pendingOre(w,t)).toBe(4)
    expect(reserveTargets(w,t).矿石??0).toBeLessThanOrEqual(Math.max(0,supplyOf(w,t)!.ore.target-4))
    intervene(w,{town:3,power:'恢复收货'})
    go(w,298,22)
    expect(oreView(w,t).customs).toBe(0)
    expect(current(w,t)!.customs).toBe(4)
    go(w,299,22)
    expect(current(w,t)!.customs).toBe(0)
    same(w)
  },60000)
  it('领不到鼓风能量，下一班改用木材。途中不换料，晚到的能量不会补扣',()=>{
    const w=replay(example(44)), t=w.towns[3], funds=money(w)
    const line=oreView(w,t).line!
    expect(line.drive).toBe('鼓风箱')
    expect(t.eco.stock).toMatchObject({木材:120,能量:0,矿石:8})
    expect(hit(w,'矿源',3,'炉工换料').stage).toBe('鼓风缺能')
    expect(current(w,t)!.powerMiss).toBe(true)
    expect(line.cargo).toEqual({})
    expect(t.eco.stock).toMatchObject({木材:120,能量:0,矿石:8})
    expect(encode(w)).toEqual(example(45))
    go(w,309,18)
    expect(t.eco.stock.能量).toBe(15)
    expect(line.drive).toBe('鼓风箱')
    expect(encode(w)).toEqual(example(46))
    go(w,310,0)
    expect(current(w,t)!.woodShift).toBe(true)
    expect(line.drive).toBeUndefined()
    expect(line.cargo).toEqual({})
    expect(hit(w,'矿源',3,'炉工换料').stage).toBe('改用木材')
    expect(t.eco.stock).toMatchObject({木材:118,能量:0,矿石:4})
    expect(line.cargo).toEqual({木材:2,矿石:4})
    expect(encode(w)).toEqual(example(47))
    expect(current(w,t)).toMatchObject({woodPicked:true,fed:0})
    go(w,310,11)
    expect(line.lastInput).toEqual({木材:2,矿石:4})
    expect(line.operation).toBe('焙烧矿料')
    expect(current(w,t)).toMatchObject({fed:4,ingots:0})
    go(w,310,23)
    expect(line.upgrades?.at(-1)?.model).toBe('鼓风箱')
    expect(current(w,t)).toMatchObject({ingots:2})
    expect(encode(w)).toEqual(example(49))
    expect(money(w)).toEqual(funds)
    same(w)
  },60000)
  it('满仓溢出入栈房，放行只扣可容纳的份数，不重复计入城际交割',()=>{
    const w=fresh(),t=w.towns[0]
    go(w,1,4)
    t.eco.stock.矿石=119
    expect(addStock(w,t,'矿石',12)).toBe(11)
    expect(oreView(w,t)).toMatchObject({depot:11,warehouse:120})
    t.eco.receivingPaused=true
    t.eco.stock.矿石-=5
    advanceCargo(w,()=>0)
    expect(pendingOre(w,t)).toBe(11)
    t.eco.receivingPaused=false
    advanceCargo(w,()=>0)
    expect(oreView(w,t)).toMatchObject({depot:6,warehouse:120})
    expect(current(w,t)).toMatchObject({imports:0,released:5})
    expect(oreSources(w,t).total).toBe(0)
  })
})

it('七组实景按时间顺序独立演进，不注入行动，镜头和读数不改变世界',()=>{
  for (const seed of new Set(supplyCases.map(s=>s.seed!))) {
    const climate=supplyCases.find(s=>s.seed===seed)?.climate??defaults.climate
    const w=create(seed,{...defaults,climate,flow:true,macro:true,provision:true})
    const stops=supplyCases.map((s,i)=>({s,i})).filter(({s})=>s.seed===seed)
      .sort(({s:a},{s:b})=>a.tick-b.tick||a.phase-b.phase)
    for(const {s,i} of stops) {
      go(w,s.tick,s.phase)
      const lens=sampleView(s,w)
      const city=w.towns[s.town!]
      if(s.stage) expect(w.macro!.notes.find(e=>e.id===lens.key)?.stage).toBe(s.stage)
      if(s.point && s.close) expect(supplyFocus(w,city,lens)).toBe(s.point)
      expect(w.actions).toHaveLength(0)
      expect(encode(w),s.title).toEqual(example(i+1))
    }
  }
},90000)
