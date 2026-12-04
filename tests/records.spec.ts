import { create, step } from '../src/core'
import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1'
test('在途传记与过期选票均可重建，主世界原样继续', async ({ context, page: p }) => {
  test.setTimeout(90000)
  await context.setOffline(true)
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  await p.goto(file)
  const w = create()
  while (w.tick < 4000 && !w.trips.some((r) => r.mode === '渡海')) step(w)
  const traveler = w.trips.find((r) => r.mode === '渡海')!.people[0],
    seaTick = w.tick
  await btn('下次渡海').click()
  await expect(p.locator('.tripPanel')).toContainText('渡海')
  await btn('人物').click()
  await btn('传记').click()
  await p.getByLabel('传记居民编号').fill(String(traveler.id))
  await btn('重建传记').click()
  await expect(p.locator('.lifeBook')).toContainText(traveler.name)
  await p.getByLabel('选择经历类型').selectOption('渡海')
  await expect(p.locator('.lifeBook ol')).toContainText('登船')
  await btn('关闭').click()
  await expect(p.getByTestId('tick')).toHaveText(String(seaTick))
  await btn('实验').click()
  await btn('推进 1000 年').click()
  await expect(p.getByTestId('tick')).toHaveText(String(seaTick + 4000), { timeout: 30000 })
  await btn('关闭').click()
  await btn('国家').click()
  await btn('公投').click()
  await p.getByLabel('投票城市').selectOption('-1')
  let first = -1
  while (w.tick < seaTick + 4000 && first < 0) {
    step(w)
    for (const q of w.polls)
      if (
        q.tick === w.tick &&
        q.votes?.some((a) => q.votes!.some((b) => a.household === b.household && a.score > 0 !== b.score > 0))
      ) {
        first = q.id
        break
      }
  }
  expect(first).toBeGreaterThan(0)
  await p.getByLabel('公投记录').selectOption(String(first))
  await btn('重演查看逐户票据').click()
  await p.getByLabel('按户筛选票据').selectOption('户内分歧')
  await expect(p.locator('.ref-house').first()).toContainText('留国')
  await btn('关闭').click()
  await expect(p.getByTestId('tick')).toHaveText(String(seaTick + 4000))
  await btn('下一季').click()
  await expect(p.getByTestId('tick')).toHaveText(String(seaTick + 4001))
  expect(errors).toEqual([])
})
