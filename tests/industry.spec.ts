import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
const dev = process.env.INDUSTRY_URL
const url = dev ?? pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
async function scene(p: Page) {
  if (!dev) await p.context().setOffline(true)
  await p.goto(url + (url.includes('?') ? '&classic=1' : '?classic=1'))
  await p.getByRole('button', { name: '下一季', exact: true }).click()
  await expect(p.getByTestId('tick')).toHaveText('1')
  await p.getByRole('button', { name: '城市', exact: true }).click()
  const d = p.getByRole('dialog')
  await expect(d).toContainText('城市与企业')
  await expect(d.locator('.ip-map button')).toHaveCount(63)
  await expect(d).toContainText('工人实收 5 铜')
  return d
}
test('街区货车遇阻，修路后原单入库并结算', async ({ page: p }) => {
  const d = await scene(p)
  const btn = (name: string) => d.getByRole('button', { name, exact: true })
  const ip = d.locator('.ip')
  const first = await ip.locator('.ip-actions button[aria-pressed=true]').innerText()
  await btn('阻路').click()
  await expect(btn('修路')).toBeEnabled()
  await btn('推进一季').click()
  await expect(ip).toContainText('滞留')
  await expect(ip).toContainText('托管 11 铜待验收')
  await btn('修路').click()
  await expect(btn('阻路')).toBeEnabled()
  await btn('推进一年').click()
  await expect(ip).toContainText('入库')
  await btn(first).click()
  await expect(ip).toContainText('工坊实收 11 铜')
  await ip.locator('.ip-detail button').first().click()
  await expect(ip).not.toBeVisible()
})
test('窄屏街图支持键盘逐格选择，道路可直接阻断', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  const d = await scene(p)
  const active = d.locator('.ip-map [aria-pressed=true]')
  const first = await active.getAttribute('aria-label')
  await active.press('ArrowLeft')
  await expect(active).not.toHaveAttribute('aria-label', first!)
  await d.getByRole('button', { name: '阻路', exact: true }).press('Enter')
  await expect(active).toHaveAttribute('aria-label', /阻断/)
  await expect(d.getByRole('button', { name: '修路', exact: true })).toBeEnabled()
  expect(await d.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
})
