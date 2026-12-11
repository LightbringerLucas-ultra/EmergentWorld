import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { advancePhase, replay } from '../src/core'
import { encode } from '../src/core/rules'
import assembly from '../scenarios/2.9/07-首台机体从装配到验收.json' with { type:'json' }
import farm from '../scenarios/2.9/04-云汀梯田首茬.json' with { type:'json' }
import { btn, playTo, snapshot } from './seasonControl'

const url = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
test('从离线内置现场进入梯田，追踪工人、地力、分步加工以及公仓实收', async ({page}) => {
  await page.context().setOffline(true)
  await page.goto(url)
  await btn(page,'新世界').click()
  await page.locator('.samples summary').click()
  await page.locator('.samples button').filter({hasText:'云汀梯田首茬'}).click()
  const w = replay(farm)
  const town = w.towns[0]
  const line = town.eco.lines!.find(l=>l.kind==='梯田')!
  const person = line.person!
  await expect(page.getByRole('region',{name:'跟看进程',exact:true})).toContainText('梯田')
  await btn(page,'查看进程详情').click()
  const detail=page.locator('.line-details')
  await detail.locator('summary').click()
  await expect(detail).toContainText('割穗脱粒')
  await detail.getByRole('button',{name:new RegExp('#'+person+'$')}).click()
  const canvas=page.locator('.canvas canvas')
  await expect(canvas).toHaveAttribute('data-follow',String(person))
  const xy=()=>canvas.getAttribute('data-location')
  const start=await xy()
  await playTo(page,w.tick,4,1)
  expect(await xy()).not.toBe(start)
  const paused=await xy()
  await page.waitForTimeout(220)
  expect(await xy()).toBe(paused)
  const phases = [5,9,11,14,16,17]
  const receipts = line.delivered
  const observed: string[]=[]
  for(const phase of phases){
    advancePhase(w,phase)
    await playTo(page,w.tick,phase,4)
    observed.push(line.stage)
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
    await expect(canvas).toHaveAttribute('data-follow',String(person))
  }
  expect(observed).toContain('加工')
  expect(observed).toContain('送仓')
  expect(line.natural?.kind).toBe('地力')
  expect(line.delivered).toBe(receipts+1)
  expect(line.lastOutput.粮食).toBeGreaterThan(0)
  expect(line.wage?.person).toBe(person)
  expect(line.wage?.paid).toBeGreaterThan(0)
})

test('机架出厂仍由工人承运，抵仓验收才登记机器和计件收入',async({page})=>{
  test.setTimeout(90000)
  await page.context().setOffline(true)
  await page.goto(url)
  await btn(page,'新世界').click()
  await page.locator('.samples summary').click()
  await page.locator('.samples button').filter({hasText:'首台机体从装配到验收'}).click()
  await expect(page.getByRole('region',{name:'跟看进程',exact:true})).toContainText('机体装配线',{timeout:25000})
  const w=replay(assembly)
  const town=w.towns.find(t=>t.eco.lines?.some(l=>l.kind==='机体装配线' && l.person!==undefined))!
  const line=town.eco.lines!.find(l=>l.kind==='机体装配线')!
  const initial=town.machines
  let sawFrame=false, accepted=false
  for(let mark=w.flow!.phase+1;mark<=23;mark++){
    advancePhase(w,mark)
    const unregistered=line.chassis===true && !sawFrame
    accepted=town.machines>initial
    if(!unregistered && !accepted) continue
    await playTo(page,w.tick,mark,8)
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
    if(unregistered){sawFrame=true;expect(town.machines).toBe(initial)}
    if(accepted)break
  }
  expect(sawFrame && accepted).toBe(true)
  expect(line.lastMachine).toBe(town.eco.units.at(-1)!.id)
  expect(line.wage?.paid).toBeGreaterThan(0)
})

test('2.8 世界主动升级后才运行新工艺，原来的备份仍可重演', async ({page})=>{
  const { create, intervene } = await import('../src/core')
  const { defaults } = await import('../src/core/rules')
  const { load } = await import('./seasonControl')
  const prior=create('AURORA-01',{...defaults,flow:true,traffic:true})
  advancePhase(prior,9)
  const original=encode(prior)
  await page.context().setOffline(true)
  await page.goto(url + '?transitions=1')
  await load(page,prior)
  await btn(page,'存档').click()
  await btn(page,'备份并启用战役与工艺转型').click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  intervene(prior,{town:0,power:'启用战役与工艺转型'})
  expect(prior.flow?.transitions).toBeUndefined()
  expect((await snapshot(page)).digest).toBe(encode(prior).digest)
  await playTo(page,2,1,16)
  advancePhase(prior,24)
  advancePhase(prior,1)
  expect(prior.flow?.transitions).toBe(true)
  expect((await snapshot(page)).digest).toBe(encode(prior).digest)
  expect(encode(replay(original))).toEqual(original)
})

