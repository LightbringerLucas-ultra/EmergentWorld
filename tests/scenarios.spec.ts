import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import samples from '../src/samples.json' with { type: 'json' }
test('网页从各历史场景恢复真实世界，离线单文件复演饥荒', async ({ page: p, context }) => {
  test.setTimeout(120000)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const server = 'http://127.0.0.1:' + (process.env.TEST_PORT || 4191)
  p.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(server + '/')) errors.push(r.url())
  })
  const btn = (s: string) => p.getByRole('button', { name: s, exact: true })
  const choose = async (label: string, n: number) => {
    await btn('新世界').click()
    await p.locator('.samples summary').click()
    await p.locator('.samples button').filter({ hasText: label }).click()
    await expect(p.locator('.samples')).toHaveCount(0, { timeout: 20000 })
    await expect(p.getByTestId('tick')).toHaveText(String(n))
    if (await p.locator('dialog').count()) await p.keyboard.press('Escape')
  }
  await p.goto(server + '/?classic=1')
  for (const [label, file] of Object.entries(samples)) {
    await choose(label, file.tick)
    await btn('存档').click()
    const dl = p.waitForEvent('download')
    await btn('导出当前').click()
    const exported = JSON.parse(await readFile(await (await dl).path(), 'utf8'))
    expect(exported, label).toEqual(file)
    await btn('关闭').click()
  }
  await context.setOffline(true)
  await p.goto(pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1')
  await choose('饥荒谷底', 266)
  await expect(p.locator('.metrics>div').first()).toContainText('42')
  await btn('下一季').click()
  await expect(p.getByTestId('tick')).toHaveText('267')
  expect(errors).toEqual([])
})
