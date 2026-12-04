import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { create } from '../src/core'
import { defaults } from '../src/core/rules'
const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1'
test('从大陆在光标下连续放大进入聚落，再缩回，画布和季数不变', async ({ page: p, context }) => {
  await context.setOffline(true)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(file)
  const map = p.locator('.canvas canvas')
  const original = await map.elementHandle()
  const level = p.locator('.lens output')
  await expect(level).toHaveAttribute('data-px', /.+/)
  const box = (await map.boundingBox())!
  const scale = Number(await level.getAttribute('data-px'))
  const w = create(),
    t = w.towns[0]
  const x = Math.round(box.width / 2 + scale * (t.x + 0.5 - w.map.width / 2))
  const y = Math.round(box.height / 2 + scale * (t.y + 0.5 - w.map.height / 2))
  const shot = async (name: string) => {
    if (process.env.FRAME_DIR) {
      await p.waitForTimeout(850)
      await p.screenshot({ path: join(process.env.FRAME_DIR, name + '.png') })
    }
  }
  await shot('大陆')
  await p.getByTitle('展开地图').click()
  await expect(p.locator('main.expanded')).toBeVisible()
  await expect.poll(async () => (await map.boundingBox())!.width).toBeGreaterThan(box.width)
  await p.getByTitle('还原界面').click()
  await expect.poll(async () => (await map.boundingBox())!.width).toBe(box.width)
  await p.mouse.move(box.x + x, box.y + y)
  for (let i = 0; i < 9; i++) {
    await p.mouse.wheel(0, -100)
    await p.waitForTimeout(95)
  }
  await expect(p.getByLabel('选择居民或地点')).toBeVisible()
  await expect(p.locator('.vtop')).toContainText(t.name)
  await expect(map).toHaveCount(1)
  expect(await map.evaluate((e, old) => e === old, original)).toBe(true)
  await shot('街巷')
  for (let i = 0; i < 12; i++) {
    await p.mouse.wheel(0, 100)
    await p.waitForTimeout(90)
  }
  await expect(level).toHaveText('1×')
  await expect(p.locator('.village')).toHaveCount(0)
  await map.dblclick({ position: { x, y } })
  await expect(p.locator('.vtop')).toContainText(t.name)
  await p.getByRole('button', { name: '世界', exact: true }).click()
  await expect(level).toHaveText('1×')
  await expect(p.getByTestId('tick')).toHaveText('0')
  expect(errors).toEqual([])
})

test('窄屏使用导航图跨城，触屏双指缩放', async ({ page: p, context, browserName }) => {
  await context.setOffline(true)
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto(file)
  const map = p.locator('.canvas canvas')
  await expect(map).toBeVisible()
  const btn = (n: string) => p.getByRole('button', { name: n, exact: true })
  await btn('导航图').click()
  const survey = p.locator('svg.radar')
  await expect(survey.locator('image')).toHaveAttribute('href', /^data:image/)
  const b = (await survey.boundingBox())!
  const town = create().towns[3]
  await survey.click({
    position: {
      x: Math.round(((town.x + 0.5) * b.width) / 256),
      y: Math.round(((town.y + 0.5) * b.height) / 256),
    },
  })
  await expect(p.locator('.vtop')).toContainText(town.name)
  await btn('导航图').click()
  const scale = async () => Number(await p.locator('.lens output').getAttribute('data-px'))
  await expect.poll(scale).toBeGreaterThan(60)
  if (browserName === 'chromium') {
    const box = (await map.boundingBox())!
    const client = await context.newCDPSession(p)
    const start = await scale(),
      x = Math.round(box.x + box.width / 2),
      y = Math.round(box.y + box.height / 2)
    const pts = (d: number) => [
      { x: x - d, y, id: 1 },
      { x: x + d, y, id: 2 },
    ]
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(30) })
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(72) })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect.poll(scale).toBeGreaterThan(start * 1.8)
    await client.detach()
  }
  await expect(p.getByTestId('tick')).toHaveText('0')
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('万人开局从姓名编号定位到末位居民，放到最大倍率仍能点击本人', async ({ page: p, context }) => {
  await context.setOffline(true)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(file)
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  await btn('新世界').click()
  await p.locator('#seed').fill('AURORA-01')
  await p.getByLabel('人口上限').selectOption('10000')
  await p.getByLabel('初始人口').selectOption('10000')
  await btn('生成大陆').click()
  await expect(p.locator('.metrics')).toContainText('10,000')
  const w = create('AURORA-01', { ...defaults, start: 10000, limit: 10000 })
  const person = w.towns.at(-1)!.people.alive.at(-1)!
  await btn('减少动态效果').click()
  await btn('寻人').click()
  await expect(p.locator('.locator')).toContainText('10,000 人')
  await p.getByLabel('查找居民').fill('#' + person.id)
  await expect(p.locator('.roster')).toContainText(person.name)
  await btn('定位').click()
  await expect(p.locator('.vname')).toContainText('#' + person.id)
  await p.getByLabel('地图缩放').fill('1000')
  await expect
    .poll(async () => Math.round(Number(await p.locator('.lens output').getAttribute('data-px'))))
    .toBe(700)
  await p.getByTitle('收起', { exact: true }).click()
  const map = p.locator('.canvas canvas')
  await map.click()
  await expect(p.locator('.vname')).toContainText('#' + person.id)
  await btn('档案').click()
  await expect(p.locator('.pp-head')).toContainText(person.name)
  await btn('地图定位').click()
  await expect(p.locator('.vname')).toContainText(person.name)
  if (process.env.FRAME_DIR) {
    await p.waitForTimeout(800)
    await p.screenshot({ path: join(process.env.FRAME_DIR, '万人寻人.png') })
  }
  await expect(p.getByTestId('tick')).toHaveText('0')
  expect(errors).toEqual([])
})
