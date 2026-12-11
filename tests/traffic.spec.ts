import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { create, advancePhase, intervene, step } from '../src/core'
import { defaults, encode } from '../src/core/rules'
import { btn, load, playTo, snapshot } from './seasonControl'

const url = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?traffic=1'
async function follow(page: Page, id: number) {
  await btn(page, '寻人').click()
  await page.getByLabel('查找居民').fill('#' + id)
  await btn(page, '定位').first().click()
  await expect(page.locator('.canvas canvas')).toHaveAttribute('data-follow', String(id))
}
test.beforeEach(async ({ page }) => {
  await page.context().setOffline(true)
  await page.goto(url)
  await expect(btn(page, '播放')).toBeEnabled()
})

test('仓门里外同屏播放，等候者持货，轮到本人卸完才入账', async ({ page }) => {
  const w = create('AURORA-01', { ...defaults, flow: true, traffic: true })
  advancePhase(w, 0)
  const crew = () => w.landUse!.filter(l => l.town === 0).flatMap(l => l.crew ?? [])
  // Find an actual queue with at least two people in front of this load.
  let person = crew().find(m => (m.traffic?.rank ?? 0) >= 2)
  while (!person && w.flow!.phase < 22) {
    advancePhase(w, w.flow!.phase + 1)
    person = crew().find(m => (m.traffic?.rank ?? 0) >= 2 && m.traffic?.start === undefined)
  }
  expect(person).toBeDefined()
  const target = person!, id = target.person
  expect(target.status).toBe('在途')
  expect(target.cargo.some(g => g.amount > 0)).toBe(true)
  await load(page, w)
  await follow(page, id)
  const canvas = page.locator('.canvas canvas')
  await canvas.evaluate(el => {
    const samples: number[][] = []
    Object.assign(window, { gateSamples: samples })
    new MutationObserver(() => {
      const d = (el as HTMLCanvasElement).dataset
      if (d.location && d.clock) samples.push([Number(d.clock), ...d.location.split(',').map(Number)])
    }).observe(el, { attributes: true, attributeFilter: ['data-clock'] })
  })
  let unloaded = false
  for (let mark = w.flow!.phase + 1; mark <= 23; mark++) {
    advancePhase(w, mark)
    await playTo(page, 1, mark, 2)
    await expect(canvas).toHaveAttribute('data-follow', String(id))
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
    if (target.status === '已交') { unloaded = true; break }
  }
  expect(unloaded).toBe(true)
  expect(target.traffic!.done).toBe(target.traffic!.start! + 1)
  const samples = await page.evaluate(() => (window as unknown as {gateSamples:number[][]}).gateSamples)
  let stationary = 0
  for (let i = 1, since = 0; i < samples.length; i++) {
    const [t,x,y] = samples[i], [,a,b] = samples[since]
    if (Math.hypot(x-a,y-b) > 0.001) since = i
    else stationary = Math.max(stationary, t-samples[since][0])
  }
  expect(stationary).toBeGreaterThan(0.12)
})

test('旧村升级后同季再运木，出发、实领、到场、交工四次核账', async ({ page }) => {
  test.setTimeout(100000)
  const w = create('AURORA-01', { ...defaults, flow: true, personal: true })
  while (w.tick < 112) step(w)
  advancePhase(w, 20)
  await load(page,w)
  await btn(page,'存档').click()
  await btn(page,'备份并启用排队与补运').click()
  await expect(btn(page,'关闭')).toHaveCount(0)
  intervene(w,{town:0,power:'启用排队与补运'})
  advancePhase(w,24)
  advancePhase(w,9)
  await playTo(page,114,9,16)
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
  const town = w.towns[4], shift = town.housing!.shift!, lot = town.housing!.lots.find(l=>l.plot===shift.plot)!
  const id = 1025, hand = shift.workers.find(a=>a.person===id)!
  await follow(page,id)
  let dispatched=false, picked=false, delivered=false
  const initialWood = lot.wood
  for(let mark=10;mark<=23;mark++) {
    const before = hand.runs!.length
    advancePhase(w, mark)
    const run = hand.runs!.at(-1)!
    const out = run.to === '公仓' && !!run.request && hand.runs!.length > before
    const back = dispatched && run.to === '工地' && run.wood > 0 && hand.runs!.length > before
    const arrived: boolean = picked && !delivered && lot.wood > initialWood
    dispatched ||= out
    picked ||= back
    delivered ||= arrived
    if (!out && !back && !arrived && lot.finished === undefined) continue
    await playTo(page,114,mark,16)
    await expect(page.locator('.canvas canvas')).toHaveAttribute('data-follow',String(id))
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
    if(lot.finished !== undefined) break
  }
  expect([dispatched,picked,delivered,!!lot.finished]).toEqual([true,true,true,true])
})

test('普通居民往返穿过同一处院巷，会停脚候行并再次跟上队伍', async ({ page }) => {
  const w = create('AURORA-01', { ...defaults, flow: true, traffic: true, start: 400 })
  advancePhase(w, 1)
  await load(page, w)
  await follow(page, 1697)
  const canvas = page.locator('.canvas canvas')
  await canvas.evaluate(el => {
    const times: { t: number; xy: string; label: string }[] = []
    Object.assign(window, { alleySamples: times })
    new MutationObserver(() => {
      const d = (el as HTMLCanvasElement).dataset
      if (d.location && d.clock) times.push({ t: Number(d.clock), xy: d.location, label: document.querySelector('.routeLabel')?.textContent ?? '' })
    }).observe(el, { attributes: true, attributeFilter: ['data-clock'] })
  })
  await playTo(page, 1, 4, 1)
  await playTo(page, 1, 12, 16)
  await playTo(page, 1, 15, 1)
  const times = await page.evaluate(() => (window as unknown as { alleySamples: {t:number; xy:string; label:string}[] }).alleySamples)
  for (const word of ['巷口排队', '返家排队']) {
    const holds = times.filter(s => s.label.includes(word))
    expect(holds.length).toBeGreaterThan(1)
    expect(holds.some((s,i) => holds.slice(i+1).some(other => other.xy === s.xy && other.t-s.t>0.06))).toBe(true)
  }
  advancePhase(w, 15)
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
})
