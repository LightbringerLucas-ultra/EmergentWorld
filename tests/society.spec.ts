import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { create, step, intervene } from '../src/core'
import { encode } from '../src/core/rules'

test('接济与断交的两种结局，易帜与受灾居民可以追查', async ({ page: p, context }) => {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1'
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const w = create()
  for (let i = 0; i < 2; i++) intervene(w, { town: 0, power: '迁入' })
  const importWorld = async () => {
    await btn('存档').click()
    await expect(btn('导入')).toBeEnabled()
    await p
      .locator('#import')
      .setInputFiles({
        name: 'crisis.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(encode(w))),
      })
    await expect(p.locator('dialog')).not.toBeVisible()
    await btn('社会').click()
    await p.getByLabel('交涉城市').selectOption('1')
  }
  await context.setOffline(true)
  await p.goto(file)
  await importWorld()
  await btn('争端').click()
  intervene(w, { town: 0, power: '争端', target: 1 })
  await btn('接济').click()
  await btn('推进一季').click()
  await expect(p.locator('.ref-card')).toContainText('粮援 7 份')
  await expect(p.locator('.ref-card')).toContainText('结束')
  await btn('关闭').click()
  await importWorld()
  await btn('断交').click()
  intervene(w, { town: 0, power: '断交', target: 1 })
  for (let i = 1; i <= 5; i++) {
    await btn('推进一年').click()
    for (let j = 0; j < 4; j++) step(w)
    await expect(p.getByTestId('tick')).toHaveText(String(w.tick))
    await expect(p.locator('.ref-card')).toContainText(w.society.cases[0].stage)
  }
  const crisis = w.society.cases[0]
  await expect(p.locator('.ref-card')).toContainText('易帜事件 #' + crisis.flag)
  await btn('信仰社团').click()
  await expect(p.locator('.ref-card')).toContainText('义仓余粮')
  await btn('外交危机').click()
  const victim = crisis.sides.flatMap((s) => s.lost)[0]
  await btn('遇难 #' + victim).click()
  await btn('传记').click()
  await expect(p.getByLabel('传记居民编号')).toHaveValue(String(victim))
  await btn('重建传记').click()
  await expect(p.locator('.lifeBook')).toContainText('遇难')
  await btn('事件 #' + crisis.id)
    .first()
    .click()
  await expect(p.locator('dialog')).toContainText('争端')
  await p.getByRole('button', { name: /结束争端/ }).click()
  await btn('人物 #' + victim).click()
  await btn('传记').click()
  await expect(p.getByLabel('传记居民编号')).toHaveValue(String(victim))
  await btn('关闭').click()
  await btn('存档').click()
  const download = p.waitForEvent('download')
  await btn('导出当前').click()
  expect(JSON.parse(await readFile(await (await download).path(), 'utf8'))).toEqual(encode(w))
  expect(errors).toEqual([])
})
