import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { advancePhase, create, step } from '../src/core'
import { defaults, encode } from '../src/core/rules'
import { btn, load, playTo, snapshot } from './seasonControl'

const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?personal=1'
const opening = () => create('AURORA-01', { ...defaults, flow: true, personal: true })

test.beforeEach(async ({ page }) => {
  await page.context().setOffline(true)
  await page.goto(file)
  await expect(btn(page, '播放')).toBeEnabled()
})

test('个人交货 · 每笔库存、名册和跨季跟拍与核心一致', async ({ page }) => {
  const w = opening()
  advancePhase(w, 0)
  const crew = w.landUse!.find((l) => l.town === 0 && l.kind === '伐木')!.crew!
  const times = [...new Set(crew.map((c) => c.schedule!.arrive))].sort((a, b) => a - b)
  expect(times.length).toBeGreaterThan(1)
  const person = crew.find((c) => c.schedule!.arrive === times[0])!.person
  const canvas = page.locator('.canvas canvas')
  await btn(page, '正在发生').click()
  const menu = page.locator('.streamPopup')
  await menu.getByRole('button', { name: '伐木', exact: true }).click()
  await page.getByLabel('查找现场').fill('云汀')
  await menu.locator('.liveRows button').first().click()
  await page.getByLabel('跟看现场').getByRole('button', { name: '详情' }).click()
  const manifest = page.getByLabel('逐人交仓记录')
  await expect(manifest.getByRole('button', { name: /^跟随 / })).toHaveCount(crew.length)
  await expect(manifest.getByRole('button', { name: new RegExp('^[^ ]+ #' + person + '$') })).toBeVisible()
  await manifest.getByRole('button', { name: new RegExp('^跟随 .*#' + person + '$') }).click()
  await expect(canvas).toHaveAttribute('data-follow', String(person))
  for (const mark of times) {
    advancePhase(w, mark)
    expect(crew.filter((c) => c.status === '已交')).toHaveLength(
      crew.filter((c) => c.schedule!.arrive <= mark).length,
    )
    await playTo(page, 1, mark, 16)
    await expect(canvas).toHaveAttribute('data-follow', String(person))
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
  }
  await canvas.evaluate((node) => {
    const samples: number[][] = []
    Object.assign(window, { journeyReadings: samples })
    new MutationObserver(() => {
      const d = (node as HTMLCanvasElement).dataset
      if (d.follow && d.location)
        samples.push([Number(d.follow), Number(d.clock), ...d.location.split(',').map(Number)])
    }).observe(node, { attributes: true, attributeFilter: ['data-clock'] })
  })
  await playTo(page, 2, 1, 16)
  const samples = await page.evaluate(
    () => (window as unknown as { journeyReadings: number[][] }).journeyReadings,
  )
  expect(samples.length).toBeGreaterThan(8)
  let crossed = false
  for (let i = 1; i < samples.length; i++) {
    const [, a, x, y] = samples[i - 1],
      [id, b, u, v] = samples[i]
    expect(id).toBe(person)
    expect(b - a).toBeGreaterThanOrEqual(-0.0001)
    expect(b - a).toBeLessThanOrEqual(1.001)
    if (a < 24 && b >= 24) {
      crossed = true
      expect(Math.hypot(u - x, v - y)).toBeLessThan(0.08)
    }
  }
  expect(crossed).toBe(true)
  const position = await canvas.getAttribute('data-location')
  await page.waitForTimeout(180)
  expect(await canvas.getAttribute('data-location')).toBe(position)
  advancePhase(w, 24)
  advancePhase(w, 1)
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
})

test('栖霞开工 · 跟着具名工人领料、卸料，逐拍核对实际工地', async ({ page }) => {
  test.setTimeout(100000)
  const w = opening()
  for (let i = 1; i < 113; i++) step(w)
  advancePhase(w, 0)
  const village = w.towns.find((t) => t.housing?.shift)!
  const h = village.housing!,
    shift = h.shift!,
    lot = h.lots.find((l) => l.plot === shift.plot)!
  const worker = shift.workers[0]
  await load(page, w)
  await btn(page, '寻人').click()
  await page.getByLabel('查找居民').fill('#' + worker.person)
  await btn(page, '定位').first().click()
  await expect(page.locator('.canvas canvas')).toHaveAttribute('data-follow', String(worker.person))
  let samples = 0,
    carried = false,
    stocked = false,
    built = false
  while (!lot.finished && w.flow!.phase < 20) {
    const oldMaterials = lot.wood + lot.stone,
      oldWork = lot.work
    const oldCarried = worker.depart
    advancePhase(w, w.flow!.phase + 1)
    if (worker.depart === oldCarried && oldMaterials === lot.wood + lot.stone && oldWork === lot.work)
      continue
    carried ||= worker.depart !== undefined && !worker.unloaded
    stocked ||= lot.wood + lot.stone > 0 && lot.work === 0
    built ||= lot.work > 0 && lot.finished === undefined
    await playTo(page, 113, w.flow!.phase, 16)
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
    samples++
  }
  expect([carried, stocked, built, !!lot.finished]).toEqual([true, true, true, true])
  expect(samples).toBeGreaterThanOrEqual(5)
  expect(h.lots.filter((l) => l.finished)).toHaveLength(1)
})

test('旧版季中备份升级，只从下一季开始个人行动', async ({ page }) => {
  const old = create('AURORA-01', { ...defaults, flow: true, individual: true })
  advancePhase(old, 11)
  await load(page, old)
  await btn(page, '存档').click()
  await btn(page, '备份并启用个人交货与建村').click()
  await expect(btn(page, '关闭')).toHaveCount(0)
  await playTo(page, 2, 5, 16)
  const data = await snapshot(page)
  expect(data.setup.personal).toBeUndefined()
  expect(data.actions.at(-1).power).toBe('启用个人交货与建村')
  const { replay } = await import('../src/core')
  const restored = replay(data)
  expect(restored.flow?.personal).toBe(true)
  expect(encode(restored).digest).toBe(data.digest)
})
