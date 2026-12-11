import { describe, expect, it } from 'vitest'
import { advancePhase, create, intervene, replay, step } from './index'
import { encode, defaults } from './rules'
import { assignedResidents } from './assignments'
import { teachBeat, type School } from './apprenticeship'
import { stockAt } from './resources'
import { sumMoney } from './household'
import { advanceLines, type ProductionLine } from './productionLines'
import { citizenScene } from '../map/citizenScene'
import { cityPlan } from '../map/cityPlan'

function open() {
  const w=create('AURORA-01',{...defaults,flow:true,transitions:true,community:true})
  for(let n=0;n<40;n++){
    advancePhase(w,0)
    if(w.towns[0].eco.lines?.find(l=>l.kind==='梯田')?.school?.stage==='领样')return w
    advancePhase(w,24)
  }
  throw Error('百人开局没有农业试制')
}
const farm=(w:ReturnType<typeof open>)=>w.towns[0].eco.lines!.find(l=>l.kind==='梯田')!
const noop=()=>0
describe('一户人的试制、学艺与独立生产',()=>{
  it('师徒从不同家门实走；会合前无法示范，暂停、换段、读档坐标连续',()=>{
    const w=open(),town=w.towns[0],school=farm(w).school!
    const plan=cityPlan(w,town),scene=citizenScene(()=>plan)
    const pose=(id:number,p:number)=>scene.at(w,id,p)!
    const gap=(a:{x:number;y:number},b:{x:number;y:number})=>Math.hypot(a.x-b.x,a.y-b.y)
    const ids=[school.student!,school.teacher!]
    expect(ids[0]).not.toBe(ids[1])
    for(const id of ids) {
      expect(assignedResidents(w,town.id).has(id)).toBe(true)
      expect(w.landUse?.flatMap(r=>(r.crew??[]).map(m=>m.person))).not.toContain(id)
      expect(gap(pose(id,0),pose(id,0.5))).toBeGreaterThan(.005)
    }
    for(let p=1;p<=18;p++){
      const last=ids.map(id=>pose(id,p))
      advancePhase(w,p)
      ids.forEach((id,i)=>expect(gap(last[i],pose(id,p))).toBeLessThan(.0001))
      if(p===3) {expect(school.stage).toBe('运样');expect(school.contact).toBe(0)}
      if(p===7){
        const snap=encode(w);expect(encode(replay(snap))).toEqual(snap)
        expect(pose(ids[1],p+.3)).toEqual(pose(ids[1],p+.3))
      }
    }
    expect(school.stage).toBe('已归')
  })
  it('用真实种粮和两段地力试验，质量合格才转岗，学费和首班工钱有收有付',()=>{
    const w=open(),t=w.towns[0],l=farm(w),s=l.school!
    const pupil=t.people.alive.find(p=>p.id===s.student)!,master=t.people.alive.find(p=>p.id===s.teacher)!
    const oldJob=pupil.job
    advancePhase(w,1)
    const food=t.food
    advancePhase(w,2)
    expect(t.food).toBe(food-1);expect(s.sample).toEqual({粮食:1})
    expect(s.fromJob).toBe(oldJob)
    advancePhase(w,6)
    const before=stockAt(w,l.tile,'地力')!.after
    advancePhase(w,7)
    expect(s.oldSample).toMatchObject({tile:l.tile,asset:'地力',taken:2,left:before-2})
    expect(t.eco.tech.耕作).toBeUndefined()
    advancePhase(w,12)
    expect(pupil.job).toBe(oldJob)
    const wealth=pupil.wealth,wage=master.wealth,total=sumMoney(w)
    advancePhase(w,13)
    expect(s.newSample).toMatchObject({tile:l.tile,taken:1,left:before-3})
    expect(pupil.job).toBe('采集');expect(pupil.job).not.toBe(oldJob)
    expect(pupil.wealth).toBe(wealth-1);expect(master.wealth).toBe(wage+1);expect(sumMoney(w)).toBe(total)
    expect(s.contact).toBe(3);expect(s.practice).toBe(3);expect(s.firstReceipt).toBeUndefined()
    for(let k=0;k<220 && !s.firstReceipt;k++)advancePhase(w,w.flow!.phase===24?0:w.flow!.phase+1)
    expect(s.firstReceipt).toMatchObject({paid:3,due:3,natural:{kind:'地力',amount:2,tile:l.tile}})
    expect(l.wage?.person).toBe(pupil.id);expect(t.eco.tech.耕作).toBeDefined()
    expect(s.firstReceipt!.goods.粮食).toBeGreaterThan(1)
  })
  it('中途调走师傅会取消未完成的试验，师徒空手回家；没有合格试制就不能推广',()=>{
    const w=open(),t=w.towns[0],s=farm(w).school!
    advancePhase(w,8)
    const firstTeacher=s.teacher
    intervene(w,{town:t.id,power:'指派',person:s.teacher,job:'贸易'})
    advancePhase(w,9)
    expect(s.stage).toBe('返家');expect(s.failures).toBe(1);expect(s.qualified).toBeUndefined()
    expect(s.oldSample).toBeUndefined()
    advancePhase(w,24);advancePhase(w,0)
    expect(s.teacher).not.toBe(firstTeacher)
    advancePhase(w,5)
    intervene(w,{town:t.id,power:'指派',person:s.teacher,job:'贸易'})
    advancePhase(w,24)
    expect(t.eco.tech.耕作).toBeUndefined()
    expect(s.qualified).toBeUndefined()
    expect(encode(replay(encode(w)))).toEqual(encode(w))
  })
  it('同一地块同一气候同一批种粮，受训者用两份地力，替班工需三份才能做出同量收成',()=>{
    const w=open(),l=farm(w)
    for(let n=0;n<200;n++){
      advancePhase(w,w.flow!.phase===24?0:w.flow!.phase+1)
      if(l.stage==='运料' && l.cargo.粮食 && l.school?.graduate===l.person)break
    }
    expect(l.stage).toBe('运料')
    const b=replay(encode(w)),other=farm(b)
    const sub=b.towns[0].people.alive.find(p=>p.id!==other.person && p.job==='采集')!
    other.person=sub.id
    const pickup=(batch:ProductionLine)=>batch.lastOutput.粮食
    for(let p=w.flow!.phase+1;p<=23 && !pickup(l);p++) {advanceLines(w,p,noop);advanceLines(b,p,noop)}
    expect(l.natural?.amount).toBe(2);expect(other.natural?.amount).toBe(3)
    expect(pickup(l)).toBe(pickup(other));expect(pickup(l)).toBeGreaterThan(1)
  })
  it('仓里没有试样就等，未发货前无法试作或转岗',()=>{
    const w=open(),t=w.towns[0],l=farm(w),s=l.school!
    t.food=0
    for(let p=2;p<=5;p++) teachBeat(w,t,l,p,noop)
    expect(s.stage).toBe('领样');expect(s.sample).toEqual({})
    expect(s.contact).toBe(0);expect(s.oldSample).toBeUndefined()
    t.food=1
    teachBeat(w,t,l,6,noop)
    expect(t.food).toBe(0);expect(s.sample).toEqual({粮食:1})
    expect(s.studentLeg!.from).toBe('公仓');expect(s.studentLeg!.start).toBe((w.tick-1)*24+6)
  })
  it('从三份实运进口矿中分出两个试样，不在无矿的地块生成矿石',()=>{
    const w=open(),t=w.towns[0],l=farm(w),s=l.school as School
    l.kind='炭炉';l.tech='冶炼';s.job='生产'
    t.eco.ore=0;t.eco.stock.矿石=2;t.eco.stock.木材=4
    teachBeat(w,t,l,2,noop)
    expect(s.stage).toBe('领样');expect(t.eco.stock.木材).toBe(4)
    t.eco.stock.矿石=3
    for(let p=3;p<=24;p++)teachBeat(w,t,l,p,noop)
    expect(s.oldSample).toMatchObject({taken:2})
    expect(s.newSample).toMatchObject({taken:1})
    expect(s.oldSample?.asset).toBeUndefined();expect(s.newSample?.asset).toBeUndefined()
    expect(s.sample).toEqual({});expect(t.eco.stock.矿石).toBe(0);expect(t.eco.stock.木材).toBe(3);expect(t.eco.ore).toBe(0)
  })
  it('没有开启新规则的世界按2.9研究流程推进',()=>{
    const w=create('AURORA-01',{...defaults,flow:true,transitions:true})
    for(let i=0;i<14;i++)step(w)
    expect(w.towns[0].eco.tech.耕作).toBeDefined()
    expect(farm(w).school).toBeUndefined()
  })
})

