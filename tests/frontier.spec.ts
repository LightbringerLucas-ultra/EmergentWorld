import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { encode } from '../src/core/rules'
import { create, step } from '../src/core'
const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1'
test('自主建村、迁徙路线、新城干预、分裂与过去的版图', async ({ context, page: p }) => {
  test.setTimeout(90000)
  await context.setOffline(true)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const shot = async (name: string) => {
    if (process.env.FRAME_DIR) {
      await expect(p.getByRole('status')).not.toBeVisible()
      await p.waitForTimeout(280)
      await p.screenshot({ path: process.env.FRAME_DIR + '/' + name + '.png' })
    }
  }
  const backup = async () => {
    await btn('存档').click()
    const dl = p.waitForEvent('download')
    await btn('导出当前').click()
    const r = JSON.parse(await readFile(await (await dl).path(), 'utf8'))
    await btn('关闭').click()
    return r
  }
  const w = create()
  while (w.towns.length === 4 && w.tick < 4000) step(w)
  await p.goto(file)
  await btn('保存').click()
  await btn('下一聚落').click()
  await expect(p.getByTestId('tick')).toHaveText(String(w.tick))
  expect(await backup()).toEqual(encode(w))
  await expect(p.locator('.detail')).toContainText(w.towns[4].name)
  await btn('迁徙记录').click()
  await expect(p.locator('.frontier article').first()).toContainText(w.moves.at(-1)!.leaderName!)
  await p.locator('.cohort summary').first().click()
  await expect(p.locator('.cohort .members').first().locator('button')).toHaveCount(w.moves.at(-1)!.count)
  await btn('查看路线').first().click()
  await shot('拓殖')
  await btn('实验').click()
  await expect(p.locator('dialog table tbody tr')).toHaveCount(5)
  await expect(p.locator('dialog table tbody tr').last()).toContainText('—')
  await btn('关闭').click()
  await p.getByLabel('快进目标').selectOption('split')
  await btn('下次分裂').click()
  while (!w.events.some((e) => e.kind === '分裂') && w.tick < 4100) step(w)
  await expect(p.getByTestId('tick')).toHaveText(String(w.tick), { timeout: 20000 })
  expect(await backup()).toEqual(encode(w))
  await btn('返回').click()
  await shot('分裂')
  await btn('国家').click()
  await btn('国家沿革').click()
  await expect(p.getByRole('img', { name: '当时的国家疆域' })).toBeVisible()
  await shot('沿革')
  await p.getByTitle('上一张版图').click()
  await shot('前一版图')
  await btn('关闭').click()
  await p.locator('.row').last().click()
  await btn('神迹').click()
  await p.getByRole('button', { name: /赐粮/ }).click()
  await expect(p.locator('.notice')).toContainText('增加')
  await btn('关闭').click()
  await btn('下一季').click()
  const latest = await backup()
  expect(latest.actions.at(-1).town).toEqual(w.towns.length - 1)
  await btn('实验').click()
  await p.getByLabel('已过季数').fill('0')
  await btn('从此季分支').click()
  await expect(p.locator('.row')).toHaveCount(4)
  await btn('实验').click()
  await expect(p.locator('dialog table tbody tr')).toHaveCount(w.towns.length)
  await btn('关闭').click()
  await btn('存档').click()
  await btn('读取').first().click()
  expect(await backup()).toEqual(latest)
  expect(errors).toEqual([])
})
