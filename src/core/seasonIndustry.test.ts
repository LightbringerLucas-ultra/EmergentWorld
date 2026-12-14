import { describe, expect, it } from 'vitest'
import { create, advancePhase, intervene, replay } from './index'
import { defaults, encode } from './rules'
import { sumMoney } from './household'
import { advanceLines, linePeopleTowns, planLines, type ProductionLine } from './productionLines'
import { assignedResidents } from './assignments'
import { stockAt } from './resources'
import { adjustedCost, availableDrive, equipment } from './equipment'
import { drawWater, ripeness } from './terraces'
import { citizenScene } from '../map/citizenScene'
import { cityPlan } from '../map/cityPlan'
import { familyStudies } from '../FamilyWork'
import type { World } from './types'

const noop = () => 0
it.each([false,true])('旧档已启用城防=%s 时，四季升级跨季生效且可从原始规则重建', community => {
  const w = create('旧档续玩', { ...defaults, flow: true, transitions: true, community })
  advancePhase(w, 7)
  const upgrade = { town: 0, power: '启用四季与舟运生产' } as const
  intervene(w, upgrade)
  expect(w.flow!.seasons).toBeFalsy()
  expect(w.flow!.nextSeasons).toBe(true)
  expect(() => intervene(w, upgrade)).toThrow('已启用四季与舟运生产')
  expect(encode(replay(encode(w)))).toEqual(encode(w))
  advancePhase(w, 24)
  advancePhase(w, 1)
  expect(w.flow!.seasons).toBe(true)
  expect(w.flow!.community).toBe(true)
  expect(w.setup.seasons).toBeFalsy()
  expect(encode(replay(encode(w)))).toEqual(encode(w))
})
const start = () => create('AURORA-01', { ...defaults, flow:true, community:true, seasons:true })
const farm = (w:World) => w.towns[0].eco.lines!.find(l => l.kind === '梯田')!
function findSeason(test:(line:ProductionLine)=>boolean) {
  const w=start()
  for (let tick=1;tick<=100;tick++) {
    advancePhase(w,0)
    const line = w.towns[0].eco.lines?.find(l => l.kind === '梯田')
    if (line && test(line)) return w
    advancePhase(w,24)
  }
  throw Error('找不到所需的梯田工序')
}
const planted = () => findSeason(l => l.fieldJob === '春播' && l.person !== undefined && !l.delivered)
function afterHarvest() {
  const w=planted()
  for(let i=0;i<3;i++) {
    advancePhase(w,24)
    if(i!==2)advancePhase(w,0)
  }
  return w
}

describe('农时、改装与技艺传承', () => {
  it('春耕先领种，再逐畦播下。无人留场时继续积温，夏季另派人照料，粮只在秋收卸毕入库', () => {
    const w=planted(), t=w.towns[0], l=farm(w)
    expect(w.tick % 4).toBe(0)
    const seed=t.food, before=stockAt(w,l.tile,'地力')!.after
    advancePhase(w,2)
    expect(t.food).toBe(seed-1)
    expect(l.cargo.粮食).toBe(1)
    const phases = new Set<string>()
    for(let p=3;p<=24;p++) {
      advancePhase(w,p)
      if (l.stage==='加工') phases.add(l.operation)
    }
    expect([...phases]).toEqual(['翻土开畦','沿沟下种','覆土镇压'])
    expect(l.natural?.left).toBe(before-l.crop!.soil)
    expect(l.person).toBeUndefined()
    expect(l.crop!.heat).toBeGreaterThan(0)
    expect(l.cycles).toBe(0)
    expect(l.delivered).toBe(0)
    const heat=l.crop!.heat
    advancePhase(w,0)
    expect(l.fieldJob).toBe('夏灌')
    expect(assignedResidents(w,t.id).has(l.person!)).toBe(true)
    advancePhase(w,6)
    const saved=encode(w), copy=replay(saved)
    expect(encode(copy)).toEqual(saved)
    advancePhase(w,24)
    advancePhase(copy,24)
    expect(encode(copy)).toEqual(encode(w))
    expect(l.crop!.heat).toBeGreaterThan(heat)
    expect(l.crop!.tender).toBeDefined()
    expect(l.cycles).toBe(0)
    advancePhase(w,0)
    expect(l.fieldJob).toBe('秋收')
    for(let p=1;p<24 && l.stage!=='送仓';p++)advancePhase(w,p)
    expect(l.crop).toBeUndefined()
    expect(l.lastCrop!.heat).toBe(ripeness)
    expect(l.cargo.粮食).toBe(l.lastCrop!.grain)
    expect(l.delivered).toBe(0)
    t.eco.receivingPaused=true
    advancePhase(w,24)
    expect(l.stage).toBe('候卸')
    expect(l.delivered).toBe(0)
    t.eco.receivingPaused=false
    advancePhase(w,0)
    advancePhase(w,24)
    expect(l.delivered).toBe(1)
    expect(l.school!.firstReceipt?.goods.粮食).toBe(l.lastCrop!.grain)
  })
  it('下田工人在畦间真实移动，工序的首尾坐标一致，暂停重复读取不漂移',()=>{
    const w=planted(), t=w.towns[0], l=farm(w)
    const plan=cityPlan(w,t), scene=citizenScene(()=>plan)
    const id=l.person!, pose=(p:number)=>scene.at(w,id,p)!
    const gap=(a:ReturnType<typeof pose>,b:ReturnType<typeof pose>)=>Math.hypot(a.x-b.x,a.y-b.y)
    let sweeps=0
    for(let phase=1;phase<23 && l.person!==undefined;phase++) {
      if(l.stage==='加工') {
        const a=pose(phase-.9), b=pose(phase-.43)
        expect(pose(phase-.43)).toEqual(b)
        if(gap(a,b)>.04)sweeps++
      }
      const last=pose(phase)
      advancePhase(w,phase)
      expect(gap(last,pose(phase)),l.stage+' '+phase).toBeLessThan(.001)
    }
    expect(sweeps).toBeGreaterThan(3)
  })
  it('研发只给图纸。领取金属和木材、送达、三道装配与试车后才可用铁犁，来春省下地力',()=>{
    const w=afterHarvest(), t=w.towns[0], l=farm(w)
    t.eco.tech.冶炼=1
    t.eco.stock.木材=9
    t.eco.stock.金属=5
    const money=sumMoney(w)
    advancePhase(w,0)
    expect(l.fitting?.model).toBe('铁犁')
    expect(l.upgrades).toBeUndefined()
    const before=t.eco.stock.金属
    const steps=new Set<string>()
    let pay=false
    for(let p=1;p<=24;p++) {
      w.flow!.phase=p
      if(l.stage==='试作' && l.until===(w.tick-1)*24+p)pay=linePeopleTowns(w,p).includes(t.id)
      advanceLines(w,p,noop)
      if (p===2) {
        expect(l.cargo).toEqual(equipment.铁犁.cost)
        expect(t.eco.stock.金属).toBe(before-1)
      }
      if (l.stage==='搭建') steps.add(l.operation)
      if (l.stage==='搭建'||l.stage==='试作') expect(l.upgrades).toBeUndefined()
    }
    expect([...steps]).toEqual(equipment.铁犁.parts)
    expect(pay).toBe(true)
    expect(l.upgrades?.[0].model).toBe('铁犁')
    expect(l.upgrades![0].accepted).toBeGreaterThan(l.upgrades![0].testing!)
    expect(sumMoney(w)).toBe(money)
    w.tick++
    w.flow!.phase=0
    t.food=1
    planLines(w)
    expect(l.drive).toBe('铁犁')
    const n=stockAt(w,l.tile,'地力')!.after
    for(let p=1;p<=14;p++)advanceLines(w,p,noop)
    expect(l.crop?.ploughed).toBe(true)
    expect(n-stockAt(w,l.tile,'地力')!.after).toBe(l.crop!.skilled?1:2)
  })
  it('工人缺席造成途中构件损失，公仓没有补发也不会凭空装上设备',()=>{
    const w=afterHarvest(), t=w.towns[0], l=farm(w)
    t.eco.tech.冶炼=1
    t.eco.stock.木材=9
    t.eco.stock.金属=5
    advancePhase(w,0)
    advanceLines(w,2,noop)
    expect(l.cargo).toEqual(equipment.铁犁.cost)
    t.people.alive=t.people.alive.filter(p=>p.id!==l.person)
    advanceLines(w,14,noop)
    expect(l.lost).toEqual(equipment.铁犁.cost)
    expect(l.fitting).toBeUndefined()
    expect(l.upgrades).toBeUndefined()
  })
  it('同一块田以手工和泵灌分支实际扣水、耗能、占用不同工时。枯水不倒扣',()=>{
    const original = planted()
    advancePhase(original,24)
    function branch(power:number) {
      const w=structuredClone(original), t=w.towns[0], l=farm(w)
      t.eco.stock.能量=power
      l.crop!.moisture=5
      l.upgrades = [
        {model:'铁犁',installer:1,ordered:0,tech:'冶炼',accepted:1},
        {model:'灌溉泵',installer:1,ordered:2,tech:'蒸汽动力',accepted:3},
      ]
      advancePhase(w,0)
      t.eco.nature.water=62
      const energy=t.eco.stock.能量
      let beats=0
      for(let p=1;p<=20;p++){
        w.flow!.phase=p
        advanceLines(w,p,noop)
        if(l.stage==='加工')beats++
      }
      const used=62-t.eco.nature.water
      t.eco.nature.water=0
      expect(drawWater(t)).toBe(false)
      expect(t.eco.nature.water).toBe(0)
      expect(used).toBe(l.crop!.irrigated)
      return {water:used, energy:energy-t.eco.stock.能量, beats, powered:l.crop?.pump}
    }
    expect(branch(0)).toEqual({water:3,energy:0,beats:7,powered:false})
    expect(branch(1)).toEqual({water:2,energy:1,beats:4,powered:true})
  })
  it('鼓风炉断电改用旧法，其他改装按批次实扣资源',()=>{
    const w=planted(), t=w.towns[0], l=farm(w)
    l.upgrades=[{model:'鼓风箱',installer:1,ordered:0,tech:'蒸汽动力',accepted:1}]
    t.eco.stock.能量=0
    expect(adjustedCost(availableDrive(t,l),{木材:2})).toEqual({木材:2})
    t.eco.stock.能量=1
    expect(adjustedCost(availableDrive(t,l),{木材:2})).toEqual({木材:1,能量:1})
    expect(adjustedCost('热交换器',{煤炭:2,金属:2})).toEqual({煤炭:1,金属:2})
    expect(adjustedCost('储晶槽',{金属:2,灵晶:2})).toEqual({金属:2,灵晶:1})
    expect(adjustedCost('晶片分选机',{石料:2,金属:1,能量:3})).toEqual({石料:1,金属:1,能量:3})
    expect(adjustedCost('余热炉',{能量:2})).toEqual({能量:1})
  })
  it('老学徒向成年子女实地示范，接班者必须独立复做，保留上届首班凭据',()=>{
    const w=afterHarvest(), t=w.towns[0], l=farm(w)
    const first=l.school!, teacher=t.people.alive.find(p=>p.id===first.graduate)!
    const learner=t.people.alive.find(p=>p.id!==teacher.id && p.age>=64 && p.age<=160)!
    teacher.age=205
    learner.mother=teacher.id
    first.firstReceipt!.at=(w.tick-5)*24
    w.tick++
    w.flow!.phase=0
    w.landUse=[]
    planLines(w)
    expect(l.school).toMatchObject({teacher:teacher.id,student:learner.id,handover:'子女',stage:'领样'})
    expect(l.alumni![0].firstReceipt).toEqual(first.firstReceipt)
    for(let p=1;p<=12;p++)advanceLines(w,p,noop)
    expect(l.school?.stage).toBe('独立复做')
    expect(l.school?.qualified).toBeUndefined()
    advanceLines(w,13,noop)
    expect(l.school?.graduate).toBe(learner.id)
    expect(l.school?.firstReceipt).toBeUndefined()
    expect(familyStudies(w).filter(s=>s.kind==='梯田' && s.town.id===t.id).map(s=>s.student))
      .toEqual([teacher.id,learner.id])
  })
})
