import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { create, step } from '../src/core'
import { encode } from '../src/core/rules'

test('离线寻人可定位飞船乘员和晨星居民，点击微缩人物查实际经历', async ({ context, page: p }) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1'
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const w = create()
  while (w.tick < 2000 && !w.orbit.flights[0]?.people.length) step(w)
  const flight = w.orbit.flights[0],
    who = flight.people[0],
    due = flight.due
  const placed = () => p.locator('.star-frame button[aria-current]')
  const label = '传记 ' + who.name + ' #' + who.id
  async function locate(spot: string, id: number) {
    await btn('寻人').click()
    await p.getByLabel('查找居民').fill('#' + id)
    const row = p.locator('.roster')
    await expect(row).toContainText(spot)
    await expect(row.getByRole('button', { name: '定位' })).toHaveCount(0)
    await row.getByRole('button', { name: '星际' }).click()
    await expect(placed()).toBeInViewport()
  }
  const frame = p.locator('.star-frame')
  await context.setOffline(true)
  await p.goto(file)
  await btn('星际').click()
  await btn('推演至起飞').click()
  await expect(frame.locator('button')).toHaveCount(flight.people.length, { timeout: 18000 })
  await btn('关闭').click()
  await locate('星际航班', who.id)
  await expect(placed()).toHaveAttribute('aria-label', label)
  if (process.env.FRAME_DIR) await p.screenshot({ path: process.env.FRAME_DIR + '/飞船客舱.png' })
  await btn('放大星际人物').click()
  await expect(p.locator('.occupants output')).toHaveText('4×')
  await placed().click()
  await expect(p.getByLabel('传记居民编号')).toHaveValue(String(who.id))
  await btn('重建传记').click()
  await expect(p.locator('.lifeBook')).toContainText('前往晨星')
  await btn('关闭').click()
  await locate('星际航班', who.id)
  await btn('推演至抵达').click()
  while (w.tick < due) step(w)
  const base = w.orbit.colony!
  await expect(p.getByTestId('tick')).toHaveText(String(w.tick))
  await expect(p.getByLabel('曙港穹顶')).toBeVisible()
  await expect(frame.locator('button')).toHaveCount(base.pop)
  await expect(placed()).toHaveAttribute('aria-label', label)
  if (process.env.FRAME_DIR) await p.screenshot({ path: process.env.FRAME_DIR + '/曙港穹顶.png' })
  await btn('关闭').click()
  await locate('晨星 · 曙港', who.id)
  await btn('缩小星际人物').click()
  await placed().focus()
  await placed().press('Enter')
  await btn('重建传记').click()
  await expect(p.locator('.lifeBook')).toContainText('抵达晨星')
  await btn('关闭').click()
  await btn('存档').click()
  const pending = p.waitForEvent('download')
  await btn('导出当前').click()
  expect(JSON.parse(await readFile(await (await pending).path(), 'utf8'))).toEqual(encode(w))
  expect(errors).toEqual([])
})
