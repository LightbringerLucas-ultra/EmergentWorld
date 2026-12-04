import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { create, step, replay } from '../src/core'
import { encode } from '../src/core/rules'
import { create as oldCreate, step as oldStep } from '../src/v13'
import { encode as oldEncode } from '../src/v13/rules'
const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function upload(p: Page, record: unknown) {
  await expect(btn(p, '导入')).toBeEnabled()
  await p
    .locator('#import')
    .setInputFiles({
      name: '记录.json',
      mimeType: 'application/json',
      buffer: Buffer.from(typeof record === 'string' ? record : JSON.stringify(record)),
    })
}
async function backup(p: Page) {
  await btn(p, '存档').click()
  const pending = p.waitForEvent('download')
  await btn(p, '导出当前').click()
  const record = JSON.parse(await readFile(await (await pending).path(), 'utf8'))
  await btn(p, '关闭').click()
  return record
}
test.beforeEach(async ({ context, page }) => {
  await context.setOffline(true)
  await page.goto(file)
})
test('取消回溯和导入重演，损坏档案不覆盖原世界或创建额外分支', async ({ page: p }) => {
  test.setTimeout(90000)
  const click = (name: string) => btn(p, name).click()
  await click('实验')
  await click('推进 1000 年')
  await expect(p.getByTestId('tick')).toHaveText('4000', { timeout: 40000 })
  await click('关闭')
  const before = await backup(p)
  await click('实验')
  await p.getByLabel('已过季数').fill('3999')
  await click('从此季分支')
  await click('取消重演')
  await expect(p.locator('dialog')).toContainText('已取消重演')
  await click('关闭')
  expect(await backup(p)).toEqual(before)
  await click('下一季')
  const prior = await backup(p)
  expect(prior.tick).toBe(4001)
  await click('存档')
  await upload(p, before)
  await click('取消重演')
  await expect(p.locator('dialog')).toContainText('已取消重演')
  await upload(p, '{bad json')
  await expect(p.locator('dialog')).toContainText('文件格式损坏')
  const bad = encode(create())
  bad.check[0]++
  await upload(p, bad)
  await expect(p.locator('dialog')).toContainText('请检查文件或使用备份')
  await click('关闭')
  expect(await backup(p)).toEqual(prior)
  await click('实验')
  await expect(p.getByText(/本机分支树 · 0 个节点/)).toBeVisible()
})
test('快照空间不足自动保存精简记录，所有写入失败时原档和当前世界不变，可沿分支树恢复', async ({
  page: p,
}) => {
  const click = (name: string) => btn(p, name).click()
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  await click('下一季')
  const before = await backup(p)
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === 'snapshots') throw new DOMException('Cache full', 'QuotaExceededError')
      return put.call(this, value, key)
    }
  })
  await click('保存')
  await expect(p.getByRole('status')).toContainText('已保存')
  await click('下一季')
  const current = await backup(p)
  await p.evaluate(() => {
    const add = IDBObjectStore.prototype.add
    IDBObjectStore.prototype.add = function (value, key) {
      if (this.name === 'worlds') throw new DOMException('Disk full', 'QuotaExceededError')
      return add.call(this, value, key)
    }
  })
  await click('实验')
  await p.getByLabel('已过季数').fill('0')
  await click('从此季分支')
  await expect(p.locator('dialog')).toContainText('存储空间不足')
  await click('关闭')
  expect(await backup(p)).toEqual(current)
  await click('下一季')
  await expect(p.getByTestId('tick')).toHaveText('3')
  await p.reload()
  await click('实验')
  await p.getByText(/本机分支树 · 1 个节点/).click()
  await p.getByRole('button', { name: /读取 #/ }).click()
  await expect(p.locator('dialog')).not.toBeVisible()
  expect(await backup(p)).toEqual(before)
  await click('下一季')
  await click('实验')
  await p.getByLabel('已过季数').fill('0')
  await click('从此季分支')
  await expect(p.getByTestId('tick')).toHaveText('0')
  await click('保存')
  await expect(p.getByRole('status')).toContainText('已保存')
  await click('实验')
  await p.getByText(/本机分支树 · 3 个节点/).click()
  await expect(p.locator('.branches small')).toHaveCount(2)
  await p
    .getByRole('button', { name: /读取 #/ })
    .nth(1)
    .click()
  await expect(p.locator('dialog')).not.toBeVisible()
  expect(await backup(p)).toEqual(current)
  expect(errors).toEqual([])
})
test('接续 1.3 在途队伍与已过期的公投，重演旧票时不改当前时间', async ({ page: p }) => {
  test.setTimeout(90000)
  const click = (name: string) => btn(p, name).click()
  const old = oldCreate()
  while (old.tick < 6000 && !(old.polls.length && !old.polls[0].votes && old.trips.length)) oldStep(old)
  expect(old.trips.length).toBeGreaterThan(0)
  expect(old.polls[0].votes).toBeUndefined()
  const poll = old.polls[0],
    file = oldEncode(old)
  const upgraded = replay(file)
  await click('存档')
  await upload(p, file)
  await expect(p.locator('.tripPanel')).toContainText('队伍追踪', { timeout: 40000 })
  expect(await backup(p)).toEqual(encode(upgraded))
  await click('国家')
  await click('公投')
  await p.getByLabel('投票城市').selectOption('-1')
  await p.getByLabel('公投记录').selectOption(String(poll.id))
  await click('重演查看逐户票据')
  await expect(p.locator('.ref-house').first()).toBeVisible({ timeout: 30000 })
  await expect(p.locator('.ref-tally')).toContainText('赞成 ' + poll.yes)
  await expect(p.locator('.ref-tally')).toContainText('留国 ' + poll.no)
  await click('关闭')
  await click('下一季')
  step(upgraded)
  expect(await backup(p)).toEqual(encode(upgraded))
})
