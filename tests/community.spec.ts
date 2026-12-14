import { expect, test, type Page } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { advancePhase, create, intervene, replay, type World } from '../src/core'
import { defaults, encode } from '../src/core/rules'
import { btn, load, playTo, snapshot } from './seasonControl'

const url = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
const scenes = readdirSync('scenarios/2.10')
async function enter(page: Page, number: number) {
  await page.context().setOffline(true)
  const name = scenes.find(n => n.startsWith(String(number).padStart(2,'0') + '-'))!
  const w = replay(JSON.parse(readFileSync('scenarios/2.10/'+name,'utf8')))
  await page.goto(url)
  await btn(page,'新世界').click()
  await page.locator('.samples summary').click()
  await page.locator('.samples button').filter({hasText:name.slice(3,-5)}).click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  return w
}
function next(w: World) {
  advancePhase(w,w.flow!.phase===24?0:w.flow!.phase+1)
}
test('工艺现场进入学徒一家，账本能返回地图跟人，看试制和转业',async({page})=>{
  test.setTimeout(100000)
  const w=await enter(page,3)
  const line=w.towns[0].eco.lines!.find(l=>l.kind==='梯田')!, school=line.school!
  await btn(page,'查看进程详情').click()
  const panel=page.getByRole('region',{name:'试制与学艺'})
  const history=panel.locator('details summary')
  if(await history.count())await history.first().click()
  await btn(page,'看学徒这一户').click()
  const study=page.locator('dialog[open] .hh-school').first()
  await study.locator('summary').click()
  await expect(study).toContainText(school.studentName!)
  await expect(study).toContainText(school.teacherName!)
  await study.getByRole('button',{name:new RegExp('#'+school.student+'$')}).click()
  const canvas=page.locator('.canvas canvas')
  await expect(canvas).toHaveAttribute('data-follow',String(school.student))
  const before=await canvas.getAttribute('data-location')
  for(let i=0; i<60 && school.qualified===undefined; i++)next(w)
  expect(school.oldSample!.taken).toBeGreaterThan(school.newSample!.taken)
  expect(school.fromJob).not.toBe(school.job)
  await playTo(page,w.tick,w.flow!.phase,8)
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
  await expect(canvas).toHaveAttribute('data-follow',String(school.student))
  const at=await canvas.getAttribute('data-location')
  expect(at).not.toBe(before)
  await page.waitForTimeout(240)
  expect(await canvas.getAttribute('data-location')).toBe(at)
})
test('学徒自己做完第一班，运回成品，家庭实际入账',async({page})=>{
  test.setTimeout(75000)
  const w=await enter(page,4)
  const line=w.towns[0].eco.lines!.find(l=>l.kind==='梯田')!, school=line.school!
  expect(school.firstReceipt).toBeUndefined()
  expect(line.person).toBe(school.student)
  for(let i=0;i<90 && !school.firstReceipt;i++)next(w)
  expect(school.firstReceipt?.paid).toBeGreaterThan(0)
  await playTo(page,w.tick,w.flow!.phase,8)
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
})
for (const [query, power] of [
  ['?community', '启用城防与师徒采运'],
  ['', '启用四季与舟运生产'],
] as const) {
  test('2.9 原档备份后下季' + power,async({page})=>{
    await page.context().setOffline(true)
    const w=create('延续的家园',{...defaults,flow:true,transitions:true})
    advancePhase(w,7)
    const old=encode(w)
    await page.goto(url + query)
    await load(page,w)
    await btn(page,'存档').click()
    await btn(page,'备份并' + power).click()
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    intervene(w,{town:0,power})
    expect(w.flow!.seasons).toBeFalsy()
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
    advancePhase(w,24); advancePhase(w,1)
    await playTo(page,w.tick,1,16)
    expect(w.flow!.community).toBe(true)
    expect(!!w.flow!.seasons).toBe(query === '')
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
    expect(encode(replay(old))).toEqual(old)
  })
}
