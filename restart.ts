import { chromium, firefox, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'
import { create, intervene, replay, step } from './src/core'
import { encode } from './src/core/rules'
import { sumGold, sumMoney } from './src/core/household'
const b = process.env.BROWSER_CHANNEL || 'msedge'
async function session(fun: (p: Page) => Promise<void>) {
  const browser = await (b === 'firefox' ? firefox.launch() : chromium.launch({ channel: b }))
  try {
    const ctx = await browser.newContext({ offline: true }),
      p = await ctx.newPage()
    await p.goto(pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href)
    await fun(p)
  } finally {
    await browser.close()
  }
}
const press = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true }).click({ timeout: 15000 })
async function extract(p: Page) {
  await press(p, '存档')
  const dl = p.waitForEvent('download')
  await press(p, '导出当前')
  const out = await readFile(await (await dl).path())
  await press(p, '关闭')
  return out
}
const w = create(),
  person = w.towns[0].people.alive.find((p) => p.age >= 64)!.id
let record: Buffer = Buffer.alloc(0)
await session(async (p) => {
  await press(p, '新世界')
  await p.locator('#seed').fill(w.seed)
  await press(p, '生成大陆')
  await press(p, '小镇')
  await p.getByLabel('选择居民或地点').selectOption('r-' + person)
  await press(p, '附身')
  await p.getByLabel('选择居民或地点').selectOption('r-' + person)
  await p.getByLabel('指派职业').selectOption('研究')
  await press(p, '指派 24 季')
  await expect(p.getByRole('status')).toContainText('研究')
  intervene(w, { town: 0, power: '指派', person, job: '研究' })
  await press(p, '世界')
  await press(p, '下次渡海')
  await expect(p.locator('.tripPanel')).toContainText('渡海', { timeout: 20000 })
  while (w.tick < 4000 && !w.trips.some((r) => r.mode === '渡海')) step(w)
  await press(p, '保存')
  await expect(p.getByRole('status')).toContainText('已保存')
  record = await extract(p)
  const file = JSON.parse(record.toString())
  // Different insertion order of action keys can change the string hash. Compare full states too.
  assert.deepEqual(replay(file), w)
  console.log(
    b,
    w.tick,
    person,
    w.trips.map((r) => r.id),
    file.digest,
    sumGold(w),
    sumMoney(w),
  )
})
await session(async (p) => {
  await press(p, '存档')
  await expect(p.getByRole('button', { name: '导入', exact: true })).toBeEnabled()
  await p.locator('#import').setInputFiles({ name: 'x.json', buffer: record, mimeType: 'application/json' })
  await expect(p.locator('.tripPanel')).toContainText('渡海', { timeout: 20000 })
  assert.deepEqual(await extract(p), record)
  await press(p, '下次公投')
  do {
    step(w)
  } while (w.tick < 4000 && w.polls.at(-1)?.tick !== w.tick)
  await expect(p.getByTestId('tick')).toHaveText(String(w.tick), { timeout: 20000 })
  await press(p, '关闭')
  const bytes = await extract(p),
    world = replay(JSON.parse(bytes.toString()))
  assert.deepEqual(world, w)
  assert(w.polls.length > 0)
  console.log(
    b,
    w.tick,
    w.polls.map((s) => [s.yes, s.no]),
    encode(world).digest,
    sumGold(w),
    sumMoney(w),
    'OK',
  )
})
