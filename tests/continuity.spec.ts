import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { replay, step, intervene } from '../src/core'
import { encode } from '../src/core/rules'
const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1'
for (const [fixture, kind] of [
  ['build12', '拓殖'],
  ['split12', '分裂'],
]) {
  test('旧版 1.2 存档保持当季世界，再按新规则推演' + kind, async ({ context, page: p }) => {
    await context.setOffline(true)
    const path = 'tests/fixtures/' + fixture + '.json'
    const record = JSON.parse(await readFile(path, 'utf8'))
    const w = replay(record)
    expect(w.actions).toHaveLength(0)
    await p.goto(file)
    const btn = (name: string) => p.getByRole('button', { name, exact: true })
    await btn('存档').click()
    await expect(p.getByRole('button', { name: '导入', exact: true })).toBeEnabled()
    await p.locator('#import').setInputFiles(path)
    await expect(p.getByTestId('tick')).toHaveText(String(w.tick))
    await btn('下一季').click()
    step(w)
    expect(w.source).toEqual(record)
    if (kind === '拓殖') expect(w.trips.length).toBeGreaterThan(0)
    if (kind === '分裂' && w.history.some((e) => e.tick === w.tick && e.kind === '分裂'))
      expect(w.polls.some((q) => q.passed)).toBe(true)
    await btn('存档').click()
    const pending = p.waitForEvent('download')
    await btn('导出当前').click()
    expect(JSON.parse(await readFile(await (await pending).path(), 'utf8'))).toEqual(encode(w))
  })
}
test('离线接续旧版 11 城，核对议政、生态、账目和新档', async ({ page: p, context }) => {
  await context.setOffline(true)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const fixture = 'tests/fixtures/v11.json'
  const w = replay(JSON.parse(await readFile(fixture, 'utf8')))
  await p.goto(file)
  await btn('存档').click()
  await expect(p.getByRole('button', { name: '导入', exact: true })).toBeEnabled()
  await p.locator('#import').setInputFiles(fixture)
  await expect(p.getByTestId('tick')).toHaveText('587', { timeout: 25000 })
  await btn('下一季').click()
  step(w)
  await expect(p.getByTestId('tick')).toHaveText('588')
  await btn('生境').click()
  await p.locator('.row').first().click()
  await btn('生态').click()
  await btn('祈雨').click()
  intervene(w, { town: 0, power: '祈雨' })
  await expect(p.locator('.notice')).toContainText('降水')
  await btn('关闭').click()
  await btn('民生').click()
  await p.locator('.hh-chips button').first().click()
  await expect(p.locator('dialog')).toContainText('账目')
  await btn('关闭').click()
  await btn('国家').click()
  await btn('地方议政').click()
  await p.getByText('查看当届选票示例').click()
  await expect(p.locator('dialog')).toContainText('家族偏好')
  await btn('关闭').click()
  await btn('保存').click()
  await btn('实验').click()
  await p.getByLabel('比较指标').selectOption('1')
  await expect(p.locator('dialog table')).toContainText('效忠')
  await btn('关闭').click()
  await p.reload()
  await btn('存档').click()
  await btn('读取').first().click()
  await expect(p.getByTestId('tick')).toHaveText('588')
  await btn('存档').click()
  const pending = p.waitForEvent('download')
  await btn('导出当前').click()
  expect(JSON.parse(await readFile(await (await pending).path(), 'utf8'))).toEqual(encode(w))
  expect(errors).toEqual([])
})
