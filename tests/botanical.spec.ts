import { expect, test, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { advancePhase, intervene, replay } from '../src/core'
import { encode } from '../src/core/rules'
import { cityPlan } from '../src/map/cityPlan'
import { citizenScene } from '../src/map/citizenScene'
import herb from '../scenarios/2.10/05-望舒采药人与候料灵圃.json' with {type:'json'}
import fiber from '../scenarios/2.10/06-松风割麻与风场等料.json' with {type:'json'}
import { btn, playTo, snapshot } from './seasonControl'

const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
async function scene(page: Page, name: string) {
  await page.context().setOffline(true)
  await page.goto(file)
  await btn(page, '新世界').click()
  await page.locator('.samples summary').click()
  await page.locator('.samples button').filter({hasText:name}).click()
  const live=page.getByRole('region',{name:'跟看现场'})
  await live.getByRole('button',{name:'详情',exact:true}).click()
  return live
}
test('望舒实机在仓门恢复收货，上游真正交药，等待中的灵圃才接到这份药', async({page})=>{
  const w=replay(herb), t=w.towns[1]
  const job=w.landUse!.find(a=>a.town===1 && a.kind==='采药')!
  const hand=job.crew!.find(m=>m.traffic?.rank===0)!
  const school=t.eco.lines!.find(l=>l.kind==='灵圃')!.school!
  const live=await scene(page,'望舒采药人与候料灵圃')
  await expect(live).toContainText('草药实存 0 份')
  await expect(live).toContainText('学徒 #'+school.student)
  const row=live.locator('.carrierReceipt').filter({hasText:'#'+hand.person})
  await expect(row).toContainText('仓门等候')
  await live.getByRole('button',{name:'恢复收货',exact:true}).click()
  intervene(w,{town:1,power:'恢复收货'})
  await expect(live).toContainText('收货中')
  await row.getByRole('button',{name:/跟随/}).click()
  const map=page.locator('.canvas canvas')
  await expect(map).toHaveAttribute('data-follow',String(hand.person))
  const city=cityPlan(w,t), picture=citizenScene(()=>city)
  for(const mark of [11,12]){
    advancePhase(w,mark)
    await playTo(page,w.tick,mark,2)
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
    const u=Number(await map.getAttribute('data-clock'))-(w.tick-1)*24
    const xy=(await map.getAttribute('data-location'))!.split(',').map(Number)
    const expected=picture.at(w,hand.person,u)!
    expect(Math.hypot(xy[0]-expected.x,xy[1]-expected.y)).toBeLessThan(0.03)
  }
  expect(hand.paid).toBe(1)
  expect(school.sample.草药).toBe(1)
  expect(t.eco.stock.草药).toBe(0)
})
test('松风实机跟割麻人从家出发，公仓闭门时仍持货，重新开放才结清工钱和领料',async({page})=>{
  const w=replay(fiber), t=w.towns[5]
  const task=w.landUse!.find(a=>a.town===5 && a.kind==='割麻' && a.tick===w.tick)!
  const hand=task.crew![0]
  const live=await scene(page,'松风割麻与风场等料')
  await expect(live).toContainText('纤维实存 0 份')
  const row=live.locator('.carrierReceipt').filter({hasText:'#'+hand.person})
  await expect(row).toContainText('待采')
  await playTo(page,w.tick,15,4)
  advancePhase(w,15)
  await expect(row).toContainText('仓门等候')
  await expect(live).toContainText('风场')
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
  await live.getByRole('button',{name:'恢复收货',exact:true}).click()
  intervene(w,{town:5,power:'恢复收货'})
  await playTo(page,w.tick,18,4)
  advancePhase(w,18)
  await expect(row).toContainText('公账实付 1 铜')
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
  expect(t.eco.lines!.find(l=>l.kind==='风场')!.school?.sample.纤维).toBe(1)
  await row.getByTitle(new RegExp('#'+hand.person+'的人物档案$')).click()
  await btn(page,'账目').click()
  const purse=page.locator('.hh')
  const entry=purse.locator('.hh-row').filter({hasText:'采运计件'}).first()
  await expect(entry).toContainText('松风民生公账')
  await expect(entry.locator('.hh-income')).toHaveText('+1')
  await expect(purse.locator('.hh-stats > div').filter({hasText:'存款 · 铜币'}).locator('b'))
    .toHaveText(t.people.alive.find(p=>p.id===hand.person)!.wealth.toLocaleString('zh-CN'))
})
