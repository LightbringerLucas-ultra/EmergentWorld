import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { create } from '../src/core'

const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
test('第一轮 · 地图追查转职时的分数，跨季区分现况、指派和未成年', async ({ page: p, context }) => {
  await context.setOffline(true)
  await p.goto(file)
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const find = async (id: number) => {
    await btn('寻人').click()
    await p.getByLabel('查找居民').fill('#' + id)
    await btn('定位').click()
  }
  await find(32)
  const panel = p.locator('.vpanel')
  await expect(panel).toContainText('自主生产')
  await expect(panel).toContainText('工棚')
  await btn('下一季').click()
  await expect(panel).toContainText('篝火')
  await panel.getByText('查看择业依据').click()
  await expect(panel.locator('.vrecord')).toContainText('生产 124')
  await expect(panel.locator('.vrecord')).toContainText('1年春')
  await expect(panel).toContainText('生产 39')
  if (process.env.FRAME_DIR) await p.screenshot({ path: join(process.env.FRAME_DIR, '择业.png') })
  await panel.getByText('查看择业依据').click()
  await expect(panel).toContainText('#32')
  await panel.getByLabel('指派职业').selectOption('采集')
  await btn('指派 24 季').click()
  await expect(panel).toContainText('受指派采集')
  await btn('下一季').click()
  await expect(panel).toContainText('剩余 23 季')
  const child = create('AURORA-01')
    .towns.flatMap((t) => t.people.alive)
    .find((r) => r.age < 60)!
  await find(child.id)
  await expect(panel).toContainText('成长中')
  await expect(panel.locator('details')).toHaveCount(0)
})
