import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { create, step } from '../src/core'
const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function snapshot(p: Page) {
  await button(p, '存档').click()
  const pending = p.waitForEvent('download')
  await button(p, '导出当前').click()
  const data = JSON.parse(await readFile(await (await pending).path(), 'utf8'))
  await button(p, '关闭').click()
  return data
}
for (const url of [file, 'http://127.0.0.1:4191']) {
  test(
    (url === file ? '离线文件' : '网站构建') + ' · Worker、存档与精确续跑',
    async ({ page: p, context, browser }) => {
      const errors: string[] = []
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('request', (req) => {
        if (/^https?:/.test(req.url()) && !req.url().startsWith(url + '/')) errors.push(req.url())
      })
      if (url === file) await context.setOffline(true)
      const start = Date.now()
      await p.goto(url)
      const tick = p.getByTestId('tick')
      await expect(tick).toHaveText('0')
      await expect(p.locator('canvas')).toBeVisible()
      console.log(browser.version(), 'launch to canvas visible (ms)', Date.now() - start)
      expect(p.workers()).toHaveLength(1)
      if (url === file && process.env.SHOT) {
        await p.waitForTimeout(650)
        await p.screenshot({ path: process.env.SHOT })
      }
      await button(p, '下一季').click()
      await expect(tick).toHaveText('1')
      await button(p, '保存').click()
      await expect(p.getByRole('status')).toContainText('已保存')
      await p.reload()
      await button(p, '存档').click()
      await button(p, '读取').click()
      await expect(tick).toHaveText('1')
      await button(p, '十年').click()
      await expect(tick).toHaveText('41')
      const expected = create('AURORA-01')
      for (let i = 0; i < 41; i++) step(expected)
      expect(await snapshot(p)).toEqual(expected)
      expect(errors).toEqual([])
    },
  )
}
test('地图、交互、时钟与新世界', async ({ page: p }) => {
  await p.goto(file)
  const canvas = p.locator('canvas')
  await canvas.click()
  await expect(p.locator('.tile')).toBeVisible()
  await button(p, '放大').click()
  await button(p, '复位视角').click()
  await p.locator('.row').first().click()
  await expect(p.locator('.detail')).toContainText('云汀')
  await button(p, '查看全部').click()
  await expect(p.locator('dialog details')).toHaveCount(1)
  await p.keyboard.press('Escape')
  await button(p, '8×').click()
  await p.keyboard.press('Space')
  await expect(p.getByTestId('tick')).not.toHaveText('0')
  await button(p, '暂停').click()
  await expect(button(p, '下一季')).toBeEnabled()
  const count = await p.getByTestId('tick').innerText()
  await p.waitForTimeout(450)
  await expect(p.getByTestId('tick')).toHaveText(count)
  await button(p, '新世界').click()
  await p.locator('#seed').fill('群岛')
  await button(p, '生成大陆').click()
  await expect(canvas).toHaveCount(1)
  expect(await snapshot(p)).toEqual(create('群岛'))
})
test('JSON 导入与拒绝损坏的快照', async ({ page: p }) => {
  await p.goto(file)
  const upload = (w: unknown) =>
    p
      .locator('#import')
      .setInputFiles({
        name: 'world.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(w)),
      })
  const w = create('back-up')
  step(w)
  await button(p, '存档').click()
  await expect(button(p, '导入')).toBeEnabled()
  await upload({ ...w, version: 900 })
  await expect(p.locator('.notice')).toBeVisible()
  await expect(p.getByTestId('tick')).toHaveText('0')
  await upload(w)
  await expect(p.getByTestId('tick')).toHaveText('1')
  expect(await snapshot(p)).toEqual(w)
})
