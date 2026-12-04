import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { create, step, intervene, replay } from '../src/core'
import { encode } from '../src/core/rules'
const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
async function shot(p: Page, name: string) {
  if (!process.env.FRAME_DIR) return
  await expect(p.getByRole('status')).not.toBeVisible({ timeout: 7000 })
  await p.waitForTimeout(900)
  await p.screenshot({ path: process.env.FRAME_DIR + '/' + name + '.png' })
}
async function read(p: Page) {
  await btn(p, '存档').click()
  const f = p.waitForEvent('download')
  await btn(p, '导出当前').click()
  const data = JSON.parse(await readFile(await (await f).path(), 'utf8'))
  await btn(p, '关闭').click()
  return data
}
async function load(p: Page, path: string) {
  await btn(p, '存档').click()
  await expect(p.getByRole('button', { name: '导入', exact: true })).toBeEnabled()
  await p.locator('#import').setInputFiles('tests/fixtures/' + path + '.json')
  await expect(p.locator('dialog')).not.toBeVisible({ timeout: 15000 })
}
test('从新手引导走到海上，期间读档、援粮、抵达另有史可查', async ({ context, page: p }) => {
  await context.setOffline(true)
  await p.goto(file)
  const click = (name: string) => btn(p, name).click()
  await click('新手引导')
  await click('选一座城')
  await expect(p.locator('.guide-title')).toContainText('1/16')
  await p.getByTitle('下一课').click()
  await click('推进一季')
  await expect(p.getByTestId('tick')).toHaveText('1')
  await p.getByTitle('收起引导').click()
  await click('下次出发')
  await expect(p.locator('.tripPanel')).toContainText('队伍追踪')
  await click('下一季')
  await shot(p, '赶路')
  await click('下次渡海')
  await expect(p.locator('.tripPanel')).toContainText('渡海')
  const expected = create()
  while (expected.tick < 4000 && !expected.trips.some((r) => r.mode === '渡海')) step(expected)
  const sea = encode(expected)
  expect(await read(p)).toEqual(sea)
  await shot(p, '渡海')
  await click('保存')
  await expect(p.getByRole('status')).toContainText('已保存')
  await p.reload()
  await click('存档')
  await btn(p, '读取').first().click()
  await expect(p.locator('.tripPanel')).toContainText('渡海')
  const w = replay(sea),
    trip = w.trips[0]
  await click('援粮')
  intervene(w, { town: trip.from, power: '援粮', target: trip.id })
  expect(await read(p)).toEqual(encode(w))
  while (w.trips.some((t) => t.id === trip.id)) {
    step(w)
    await click('下一季')
    await expect(p.getByTestId('tick')).toHaveText(String(w.tick))
  }
  expect(await read(p)).toEqual(encode(w))
  await expect(p.locator('.tripPanel')).toContainText('新村建成')
  await load(p, 'camp13')
  await expect(p.locator('.tripPanel')).toContainText('补给')
  await shot(p, '补给')
})
for (const [passed, path] of [
  [true, 'vote13'],
  [false, 'stay13'],
] as const) {
  test('独立表决' + (passed ? '通过' : '否决') + '，逐户票数与分歧可核对', async ({ context, page: p }) => {
    await context.setOffline(true)
    await p.goto(file)
    await load(p, path)
    const world = replay(JSON.parse(await readFile('tests/fixtures/' + path + '.json', 'utf8')))
    step(world)
    const poll = world.polls.find((q) => q.tick === world.tick && q.passed === passed)!
    const mixed = poll.votes!.find((v) =>
      poll.votes!.some((u) => u.household === v.household && u.score > 0 !== v.score > 0),
    )!
    await btn(p, '下次公投').click()
    await p.getByLabel('投票城市').selectOption({ index: 0 })
    await p.getByLabel('公投记录').selectOption(String(poll.id))
    await expect(p.locator('.ref-tally')).toContainText('赞成 ' + poll.yes)
    await expect(p.locator('.ref-tally')).toContainText('留国 ' + poll.no)
    await shot(p, passed ? '独立' : '留国')
    await p.getByLabel('按户筛选票据').selectOption('户内分歧')
    await p.getByLabel('查找公投选民').fill(String(mixed.household))
    await expect(p.locator('.ref-house')).toHaveCount(1)
    await expect(p.locator('.ref-house .ref-yes').first()).toBeVisible()
    await expect(p.locator('.ref-house .ref-no').first()).toBeVisible()
    await p.locator('.ref-vote').first().scrollIntoViewIfNeeded()
    if (passed) await shot(p, '户内分歧')
    await btn(p, '关闭').click()
    expect(await read(p)).toEqual(encode(world))
  })
}
