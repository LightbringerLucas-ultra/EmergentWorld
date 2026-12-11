import { expect, test } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { create, step, intervene, advancePhase, type World } from '../src/core'
import { defaults, encode } from '../src/core/rules'
import { btn, load, playTo, snapshot } from './seasonControl'

const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
function opening() {
  const w = create('AURORA-01',{...defaults,flow:true,transitions:true})
  for(let i=0;i<12;i++) step(w)
  for(const power of ['争端','断交'] as const) intervene(w,{power,town:0,target:2})
  while(w.tick<15) step(w)
  advancePhase(w,22)
  return w
}
function until(w:World, test:()=>boolean) {
  for(let j=0;j<280;j++) {
    if(test()) return
    advancePhase(w,w.flow!.phase===24 ? 0 : w.flow!.phase+1)
  }
  throw Error('在本次场景中未发生预期的阶段')
}
test('断网跟一位真实出征居民跨季会合、交锋、进城、工坊停用、交接并散队回乡', async({page}) => {
  test.setTimeout(110000)
  await page.context().setOffline(true)
  await page.goto(file)
  const w=opening(), c=w.society.cases.at(-1)!, campaign=c.campaign!, id=32
  expect(campaign.sides[0].ids).toContain(id)
  await load(page,w)
  await btn(page,'寻人').click()
  await page.getByLabel('查找居民').fill('#'+id)
  await btn(page,'定位').first().click()
  const canvas=page.locator('.canvas canvas'), label=page.locator('.routeLabel')
  await expect(canvas).toHaveAttribute('data-follow',String(id))
  await expect(label).toContainText('整队')
  await canvas.evaluate(el=>{
    const rows:{time:number;xy:string}[]=[]
    Object.assign(window,{armyRows:rows})
    new MutationObserver(()=>{
      const d=(el as HTMLCanvasElement).dataset
      if(d.clock&&d.location)rows.push({time:Number(d.clock),xy:d.location})
    }).observe(el,{attributes:true,attributeFilter:['data-clock']})
  })
  const stages=[['出征',2],['野外交锋',1],['向城行进',1],['城内争夺',3],
    ['城内争夺',12],['撤回',1],['解散',2],['已归',0]] as const
  for(const [state,elapsed] of stages) {
    until(w,()=>campaign.field!.stage===state && (w.tick-1)*24+w.flow!.phase-campaign.field!.since>=elapsed)
    const stage=state==='已归'?'在家':state
    await playTo(page,w.tick,w.flow!.phase,16)
    await expect(canvas).toHaveAttribute('data-follow',String(id))
    await expect(label).toContainText(stage)
    expect((await snapshot(page)).digest).toEqual(encode(w).digest)
    if (stage==='野外交锋') {
      const time=await canvas.getAttribute('data-clock'), foot=await canvas.getAttribute('data-location')
      await page.waitForTimeout(260)
      expect(await canvas.getAttribute('data-clock')).toBe(time)
      expect(await canvas.getAttribute('data-location')).toBe(foot)
    }
    if(state==='城内争夺' && elapsed===12) {
      expect(w.industry.cities[2].warSites?.find(s=>s.tile===38)).toMatchObject({kind:'工坊',damage:3,ruined:true})
      expect(w.towns[2].polity.nation).toBe(2)
    }
    if(state==='撤回') expect(w.towns[2].polity.nation).toBe(0)
  }
  const rows=await page.evaluate(()=>(window as unknown as {armyRows:{time:number;xy:string}[]}).armyRows)
  expect(rows.some((r,i)=>i>0 && r.xy!==rows[i-1].xy && Math.floor(r.time)===Math.floor(rows[i-1].time))).toBe(true)
  expect(rows.every((r,i)=>i===0 || r.time >= rows[i-1].time)).toBe(true)
})

