import { it, expect, vi } from 'vitest'
import { create, step, intervene, advancePhase } from '../core'
import { defaults } from '../core/rules'
import { units } from './processData'
import { processScene } from './processScene'
import { fieldPose } from './fieldPose'
import { homeAt } from './homes'
import { cityPlan,parcelPos } from './cityPlan'
import { citizenMotion } from './citizenMotion'
import type { C } from './draw'

vi.mock('./resident',()=>({personSprite:()=>{}}))
const context=new Proxy({} as C,{get:()=>()=>{}})
function border() {
  const w=create('AURORA-01',{...defaults,flow:true,transitions:true})
  for(let j=0;j<12;j++)step(w)
  for(const power of ['争端','断交'] as const)intervene(w,{town:0,target:2,power})
  while(w.tick<15)step(w)
  advancePhase(w,22)
  return w
}
it('整队从真实家庭院门出发，人与人独立，画面、命中与镜头同位，季界和回家连续',()=>{
  const w=border(), c=w.society.cases.at(-1)!, army=c.campaign!, resident=w.towns[0].people.alive.find(p=>p.id===32)!
  const h=homeAt(w,w.towns[0],resident), door={x:w.towns[0].x+h.x,y:w.towns[0].y+h.y}
  const scene=processScene()
  const time=(u=w.flow!.phase)=>1+((w.tick-1)*24+u)*0.65
  const foot=(u=w.flow!.phase)=>scene.personAt(w,32,time(u))!
  expect(foot()).toEqual(door)
  const seams:number[]=[]
  for(let j=0; j<155 && army.field!.stage!=='已归';j++) {
    const p=w.flow!.phase
    if(p===24){
      const old=foot()
      advancePhase(w,0)
      const next=foot()
      if(old && next)seams.push(Math.hypot(old.x-next.x,old.y-next.y))
    } else {
      const before=foot(p+.9999999)
      advancePhase(w,p+1)
      const after=foot()
      if (before && after) expect(Math.hypot(before.x-after.x,before.y-after.y)).toBeLessThan(.00001)
    }
    const display=w.flow!.phase, field=army.field!, elapsed=(w.tick-1)*24+display-field.since
    if(field.stage==='野外交锋' && elapsed===0){
      const target=units(w).find(row=>row.target.town===0 && row.campaign)!
      const pose=fieldPose(w,target,target.members.findIndex(p=>p.id===32),time())
      expect(foot()).toEqual({x:pose.x,y:pose.y})
      expect(Math.hypot(foot(display+0.6).x-pose.x,foot(display+0.6).y-pose.y)).toBeGreaterThan(.01)
      for(const px of [24,180]) {
        const project=(x:number,y:number)=>({x:320+(x-pose.x)*px,y:220+(y-pose.y)*px})
        scene.draw(context,w,project,px,640,450,time(),null,[],false)
        expect(scene.personHit(320,220-7*px*.012)).toBe(32)
      }
    }
    if(field.stage==='解散' && elapsed===5 && display<24) {
      const finish=foot(display+.99999)
      expect(Math.hypot(door.x-finish.x,door.y-finish.y)).toBeLessThan(.0001)
    }
  }
  expect(seams.length).toBeGreaterThan(3)
  expect(Math.max(...seams)).toBeLessThan(1e-8)
  const after=citizenMotion(w,w.towns[0],cityPlan(w,w.towns[0]),resident,w.flow!.phase)
  expect([w.towns[0].x+after.x,w.towns[0].y+after.y]).toEqual([door.x,door.y])
})
it('战损工坊的具名维修者领取后才背料，到实际地块挥锤，完工沿街回家',()=>{
  const w=border()
  while(w.tick<19){ advancePhase(w,24);advancePhase(w,0) }
  advancePhase(w,22)
  const t=w.towns[2], scar=w.industry.cities[2].warSites!.find(s=>s.tile===38)!, work=scar.repair!
  const person=t.people.alive.find(p=>p.id===work.person)!, plan=cityPlan(w,t)
  const pose=(q:number)=>citizenMotion(w,t,plan,person,q)
  const home=homeAt(w,t,person)
  expect(pose(22)).toMatchObject(home)
  advancePhase(w,24)
  expect(pose(24).material).toContain('木材')
  const end=pose(24)
  advancePhase(w,0)
  expect([pose(0).x,pose(0).y]).toEqual([end.x,end.y])
  advancePhase(w,3)
  const tile=parcelPos(scar.tile)
  expect(pose(3)).toMatchObject({x:tile.x+.15,y:tile.y+.17,hammer:true,work:true})
  advancePhase(w,7)
  expect(scar.damage).toBe(2)
  expect(pose(7).label).toContain('回家')
  advancePhase(w,10)
  expect(pose(10)).toMatchObject(home)
})

