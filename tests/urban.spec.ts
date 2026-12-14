import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { advancePhase, intervene, replay } from '../src/core'
import { encode } from '../src/core/rules'
import { btn, load, playTo, snapshot } from './seasonControl'

const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
const data = (label: string) => JSON.parse(readFileSync('scenarios/' + label + '.json', 'utf8'))

async function offline(page: Page) {
  const errors: string[] = []
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()) })
  page.on('pageerror', e => errors.push(e.message))
  await page.context().setOffline(true)
  await page.goto(file)
  await expect(btn(page, '主街')).toBeVisible()
  return errors
}

async function scene(p: Page, name: string) {
  await btn(p, '新世界').click()
  await p.locator('.samples summary').click()
  await p.locator('.samples button').filter({ hasText: name }).click()
  await expect(p.locator('dialog[open]')).toHaveCount(0, { timeout: 15000 })
  const atlas = p.getByRole('region', { name: '主街与街巷' })
  await expect(atlas).toBeVisible()
  return atlas
}

test('离线新世界默认有主街。筑街、街宅和百年地契可以查看，拖动历史不改变当前存档', async ({ page }) => {
  const issues = await offline(page)
  await btn(page, '主街').click()
  await expect(page.locator('.streetAtlas')).toContainText('主街')
  await btn(page, '收起街巷').click()
  let atlas = await scene(page, '云汀筑街')
  await expect(atlas).toContainText('主街3/6段')
  await expect(atlas.getByRole('progressbar')).toHaveAttribute('value', '11')
  expect((await snapshot(page)).digest).toBe(data('2.12/01-云汀筑街').digest)
  atlas = await scene(page, '百年云汀')
  const mature = replay(data('2.12/05-百年云汀')).industry.cities[0]
  const last = Math.max(...mature.sites.map(s => s.tick), ...mature.urban!.rebuilt.map(r => r.tick))
  expect(mature.houses).toBeGreaterThan(8)
  await expect(atlas).toContainText('街宅' + mature.houses + '栋')
  await atlas.getByRole('button', { name: '街宅' }).click()
  await expect(page.locator('.urbanInfo')).toContainText('街宅住户')
  await expect(page.locator('.streethomes button').first()).toBeVisible()
  await btn(page, '返回主街').click()
  await btn(page, '沿革').click()
  const range = page.getByRole('slider', { name: '街区验收记录' })
  await expect(range).toHaveAttribute('aria-valuetext', '第 ' + last + ' 季')
  await expect(range).toBeInViewport()
  await range.press('Home')
  await expect(page.locator('.deedTotals')).toContainText('住宅 0 栋')
  await range.press('End')
  await expect(page.locator('.deedTotals')).toContainText('住宅 ' + mature.houses + ' 栋')
  await btn(page, '返回街景').click()
  expect((await snapshot(page)).digest).toBe(data('2.12/05-百年云汀').digest)
  expect(issues).toEqual([])
})

test('同一订单直送和绕行都按实际路线行进，读档、暂停、修路与独立内核逐一核对', async ({ page }) => {
  const issues = await offline(page)
  await page.setViewportSize({ width: 1280, height: 720 })
  const direct = await scene(page, '青岚直送')
  await expect(direct).toContainText('还需 5 段')
  expect((await snapshot(page)).digest).toBe(data('2.12/03-青岚直送').digest)
  const atlas = await scene(page, '青岚封路绕行')
  await expect(atlas).toContainText('绕开 #41 · 多走 4 段')
  await expect(atlas).toContainText('还需 9 段')
  const w = replay(data('2.12/04-青岚封路绕行'))
  await playTo(page, 205, 6, 2)
  advancePhase(w, 6)
  await expect(atlas).toContainText('路口让行')
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
  await playTo(page, 205, 12, 2)
  advancePhase(w, 12)
  await expect(atlas).toContainText('地块 51')
  await btn(page, '街区账本').click()
  await expect(page.getByTitle('地块 41 · 阻断', { exact: true })).toBeVisible()
  await btn(page, '修路').click()
  intervene(w, { town: 2, power: '修路', target: 41 })
  if (await page.locator('dialog[open]').count()) await btn(page, '关闭').click()
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
  expect(issues).toEqual([])
})

test('320 至 1440 像素视口下主街操作和沿革滑块均能直接使用，临水入口定位到本城码头', async ({ page }) => {
  const issues = await offline(page)
  for (const [width, height] of [[320, 649], [390, 844], [1280, 720], [1440, 900]]) {
    await page.setViewportSize({ width, height })
    const atlas = await scene(page, '青岚封路绕行')
    await expect(atlas).toContainText('还需 9 段')
    const fits = await atlas.evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1)
    expect(fits, width + ' 像素的货路面板不应裁切').toBe(true)
    await btn(page, '沿革').click()
    const sheet = page.getByRole('region', { name: '街区沿革' })
    await expect(sheet).toBeVisible()
    expect(await sheet.evaluate(el => el.scrollHeight <= el.clientHeight + 1), width + ' 像素的地契时间轴可见').toBe(true)
    await btn(page, '上一次').click()
    await btn(page, '返回街景').click()
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await scene(page, '河岸市集与码头')
  await btn(page, '码头').click()
  await expect(page.locator('.urbanInfo')).toContainText('码头')
  const top = await page.locator('.urbanInfo').boundingBox(), menu = await page.locator('.streamMenu').boundingBox()
  if (top && menu) expect(top.y).toBeGreaterThanOrEqual(menu.y + menu.height)
  await btn(page, '返回主街').click()
  await btn(page, '显示货路').click()
  await expect(page.locator('.streetRoute')).toContainText('公仓')
  expect((await snapshot(page)).digest).toBe(data('2.12/02-河岸市集与码头').digest)
  expect(issues).toEqual([])
})

test('2.11 在途存档备份后下季接管，旧分支仍可独立读取', async ({ page }) => {
  const issues = await offline(page)
  const old = data('2.11/02-梯田春耕与秋收'), w = replay(old)
  await load(page, w)
  await btn(page, '存档').click()
  await btn(page, '备份并启用街巷生长').click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  intervene(w, { town: 0, power: '启用街巷生长' })
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
  advancePhase(w, 24)
  advancePhase(w, 1)
  await playTo(page, w.tick, 1, 8)
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
  await btn(page, '存档').click()
  await page.locator('.records').getByRole('button', { name: '读取' }).first().click()
  await expect(page.locator('dialog[open]')).toHaveCount(0)
  expect((await snapshot(page)).digest).toBe(old.digest)
  expect(issues).toEqual([])
})

test('新建时可以单独关闭街巷，关闭连续世界也不会留下冲突开关', async ({ page }) => {
  const issues = await offline(page)
  for (const label of ['街巷生长与货车绕行', '连续世界（']) {
    await btn(page, '新世界').click()
    await page.locator('#seed').fill('城镇可选规则')
    if (!await page.locator('.worldOptions').evaluate((e: HTMLDetailsElement) => e.open))
      await page.locator('.worldOptions summary').click()
    await page.getByLabel(label).uncheck()
    await btn(page, '生成大陆').click()
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    const record = await snapshot(page)
    expect(record.setup.urban).toBeUndefined()
    expect(!!record.setup.seasons).toBe(label.startsWith('街巷'))
  }
  expect(issues).toEqual([])
})

test('沿革打开时切换同城同季的存档，自动回到新分支的货路', async ({ page }) => {
  const issues = await offline(page)
  await scene(page, '青岚直送')
  await btn(page, '沿革').click()
  const sheet = page.getByRole('region', { name: '街区沿革' })
  await expect(sheet).toBeVisible()
  await btn(page, '上一次').click()
  const atlas = await scene(page, '青岚封路绕行')
  await expect(sheet).toHaveCount(0)
  await expect(atlas).toContainText('绕开 #41 · 多走 4 段')
  expect((await snapshot(page)).digest).toBe(data('2.12/04-青岚封路绕行').digest)
  expect(issues).toEqual([])
})
