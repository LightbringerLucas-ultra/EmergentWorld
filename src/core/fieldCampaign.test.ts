import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { advancePhase, create, intervene, replay } from './index'
import { defaults, encode } from './rules'
import { beginField, fieldClock, fieldStep } from './fieldCampaign'
import { deployed } from './campaign'
import { changeFlag } from './nations'
import { busyCarriers } from './traffic'
import { disabledSite, repairSites } from './warSites'
import type { World } from './types'

const fixture = (name: string) => replay(JSON.parse(readFileSync(new URL('../../scenarios/2.9/' + name + '.json', import.meta.url), 'utf8')))
const march = () => fixture('01-边境整队与出征')
const siege = () => fixture('02-城内交接与建筑受损')
const phase = (w: World) => w.flow!.phase
const next = (w: World) => advancePhase(w,phase(w) === 24 ? 0 : phase(w) + 1)
function until(w: World, pred: () => boolean) {
  for (let i=0; i<800 && !pred(); i++) next(w)
  expect(pred()).toBe(true)
}
const now = (w: World) => fieldClock(w,phase(w))

it('实际整队名单来自闲置居民，抵达抽中的实际地块以后每三刻交锋，跨季位置连续，地块随种子改变', () => {
  const w = march(), c = w.society.cases.at(-1)!, cm = c.campaign!, f = cm.field!
  expect(f.stage).toBe('整队')
  expect(f.battle).toBeGreaterThan(0)
  expect(f.battle).toBeLessThan(cm.route.length-1)
  for (const [i,s] of cm.sides.entries()) {
    const town = w.towns[c.sides[i].town]
    const busy = busyCarriers(w, town.id, phase(w))
    expect(s.ids.length).toBeGreaterThan(0)
    for (const id of s.ids) {
      expect(town.people.alive.some(p=>p.id===id)).toBe(true)
      expect(busy.has(id)).toBe(false)
      expect(town.eco.lines?.some(l=>l.person===id)).toBeFalsy()
    }
  }
  const sample = structuredClone(w), copy = sample.society.cases.at(-1)!
  const meets = new Set<number>()
  for (const seed of ['河谷','流沙','湖岸','望舒','AURORA-01']) {
    sample.seed = seed
    beginField(sample,copy)
    meets.add(copy.campaign!.field!.battle)
  }
  expect(meets.size).toBeGreaterThan(1)
  const id = cm.sides[0].ids[0]
  until(w,()=>f.stage==='出征')
  const start = fieldStep(cm,0,now(w),id)
  const half = fieldStep(cm,0,now(w)+1.5,id)
  expect(half).toBeGreaterThan(start)
  expect(half).toBeLessThan(f.battle)
  while (f.stage==='出征') {
    expect(cm.round).toBe(0)
    const before = fieldStep(cm,0,now(w),id), time = now(w)
    next(w)
    if (time===now(w)) expect(fieldStep(cm,0,now(w),id)).toBe(before)
  }
  expect(f.stage).toBe('野外交锋')
  for (const side of [0,1] as const) for(const person of cm.sides[side].ids)
    expect(fieldStep(cm,side,now(w),person)).toBe(f.battle)
  until(w,()=>now(w)===f.since+2)
  expect(cm.round).toBe(0)
  next(w)
  expect(cm.round).toBe(1)
  const restored = replay(encode(w))
  expect(encode(restored)).toEqual(encode(w))
})

it('真正进城之后分三刻损伤具体工坊，驻留完成才易帜；维修工在仓领料、到场工作、耗时返家', () => {
  const w = siege(), c = w.society.cases.at(-1)!, cm = c.campaign!, f=cm.field!, goal=f.site!
  const town=w.towns[goal.town], city=w.industry.cities[town.id], start=f.since, old=town.polity.nation
  expect(city.sites.some(s => s.type===goal.kind && s.tile===goal.tile)).toBe(true)
  for (const [after,amount] of [[5,0],[6,1],[9,2],[12,3],[15,3]] as const) {
    until(w,()=>now(w)===start+after)
    expect(goal.damage).toBe(amount)
    expect(disabledSite(city,goal.kind)).toBe(amount===3)
    expect(town.polity.nation).toBe(old)
  }
  next(w)
  expect(c.flag).toBeGreaterThanOrEqual(0)
  expect(town.polity.nation).toBe(w.towns[c.winner].polity.nation)
  expect(cm.sides.some(s=>s.ids.length)).toBe(true)
  const scar=city.warSites!.find(s=>s.tile===goal.tile)!
  until(w,()=>!!scar.repair)
  const run=scar.repair!
  expect(deployed(w,town.id).has(run.person)).toBe(true)
  until(w,()=>now(w)===run.load)
  expect(run.carried).toBe(true)
  expect(scar.damage).toBe(3)
  until(w,()=>now(w)===run.arrive)
  expect(run.delivered && !run.carried).toBe(true)
  expect(scar.damage).toBe(3)
  until(w,()=>now(w)===run.finish)
  expect(run.worked).toBe(true)
  expect(scar.damage).toBe(2)
  expect(disabledSite(city,goal.kind)).toBe(true)
  until(w,()=>now(w)===run.home)
  expect(scar.repair).toBeUndefined()
  until(w,()=>!disabledSite(city,goal.kind))
  expect(scar.damage).toBe(0)
  expect(c.flag).toBeGreaterThanOrEqual(0)
  expect(encode(replay(encode(w)))).toEqual(encode(w))
})

it('停战指令可在入城后、破坏前生效；城门驻留中断不会强制易帜或扣料', () => {
  const w=siege(), c=w.society.cases.at(-1)!, f=c.campaign!.field!, town=w.towns[f.site!.town]
  const nation=town.polity.nation
  intervene(w,{power:'和谈',town:0,target:2})
  next(w)
  expect(f.stage).toBe('撤回')
  expect(c.flag).toBe(-1)
  expect(f.site!.damage).toBe(0)
  until(w,()=>f.stage==='已归')
  expect(town.polity.nation).toBe(nation)
  expect(c.campaign!.sides.flatMap(s=>s.ids)).toEqual([])
  expect(encode(replay(encode(w)))).toEqual(encode(w))
})

it('缺料保留废墟，工人真实领不到料就空手返回，途中人员离开时归还带出的货', () => {
  const w=siege(), c=w.society.cases.at(-1)!, f=c.campaign!.field!, town=w.towns[f.site!.town], city=w.industry.cities[town.id]
  until(w,()=>!!city.warSites?.[0].repair)
  const site=city.warSites![0], run=site.repair!
  const good=site.kind==='道路'?'石料':'木材'
  town.eco.stock[good]=0
  repairSites(w,run.load,()=>1)
  expect(run.carried).toBe(false)
  expect(run.home).toBe(run.load+3)
  repairSites(w,run.home,()=>1)
  expect(site.damage).toBe(3)
  expect(site.repair).toBeUndefined()
  town.eco.stock[good]=1
  repairSites(w,now(w),()=>1)
  const second=site.repair!
  repairSites(w,second.load,()=>1)
  expect(town.eco.stock[good]).toBe(0)
  expect(second.carried).toBe(true)
  town.people.alive=town.people.alive.filter(p=>p.id!==second.person)
  repairSites(w,second.load+1,()=>1)
  expect(town.eco.stock[good]).toBe(1)
  expect(site.repair).toBeUndefined()
  expect(site.damage).toBe(3)
})

it('占领多城国家的首都时其他城推举新首都，只有目标城转归胜方', () => {
  const w=create('AURORA-01',{...defaults,flow:true,transitions:true})
  const [win,old,rest]=w.towns
  rest.polity.nation=old.id
  expect(changeFlag(w,win,old,()=>42,3)).toBe(-1)
  expect(changeFlag(w,win,old,()=>42,3,true)).toBe(42)
  expect(old.polity.nation).toBe(win.id)
  expect(rest.polity.nation).toBe(rest.id)
})

it('仓库全毁后实际货物留在运货人手上，修复后原队首先卸完才可入仓', () => {
  const w=create('AURORA-01',{...defaults,flow:true,transitions:true})
  advancePhase(w,0)
  const crew = () => w.landUse!.filter(l=>l.town===0).flatMap(l=>l.crew??[])
  until(w,()=>crew().some(m=>m.status==='在途' && m.traffic?.start!==undefined))
  const waiting = crew().find(m=>m.status==='在途' && m.traffic?.rank===0)!
  const city=w.industry.cities[0]
  // Isolate collapse during an existing unloading beat. Capture, real
  // site selection and real material repairs are covered by the siege above.
  city.warSites=[{town:0,tile:city.warehouse,kind:'仓库',damage:3,max:3,ruined:true}]
  const cargo=structuredClone(waiting.cargo)
  next(w)
  expect(waiting.traffic!.start).toBeUndefined()
  expect(waiting.status).toBe('在途')
  expect(waiting.cargo).toEqual(cargo)
  next(w)
  expect(waiting.status).toBe('在途')
  delete city.warSites[0].ruined
  city.warSites[0].damage=0
  next(w)
  expect(waiting.status).toBe('在途')
  expect(waiting.traffic!.start).toBeDefined()
  next(w)
  expect(waiting.status).toBe('已交')
})

it('途中遇封闭地块会退回，未到会合地不伤人、不占领、不发战果', () => {
  const w=march(), c=w.society.cases.at(-1)!, cm=c.campaign!, f=cm.field!
  until(w,()=>f.stage==='出征')
  w.map.tiles[cm.route[1]]=7
  until(w,()=>f.stage==='撤回')
  expect(cm.round).toBe(0)
  expect(c.flag).toBe(-1)
  expect(c.sides.flatMap(s=>[...s.hurt,...s.lost])).toEqual([])
  until(w,()=>f.stage==='已归')
  expect(cm.sides.every(s=>s.ids.length===0)).toBe(true)
})
