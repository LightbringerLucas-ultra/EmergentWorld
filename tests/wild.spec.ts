import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { create, step, type World } from '../src/core'
import { encode } from '../src/core/rules'
import { territory } from '../src/core/territory'
const url = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

async function snapshot(p: Page) {
  await btn(p, '保存').click()
  await expect(p.getByRole('status')).toContainText('已保存')
  return JSON.parse(
    await p.evaluate(async () => {
      const request = indexedDB.open('emergent-world-v6')
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      const q = db.transaction('snapshots').objectStore('snapshots').openCursor(null, 'prev')
      return await new Promise<string>((resolve, reject) => {
        q.onsuccess = () => {
          resolve(JSON.stringify(q.result?.value))
          db.close()
        }
        q.onerror = () => reject(q.error)
      })
    }),
  ) as World
}

test('同一公投前后 160 季，三种镜头的完整快照和疆域逐项相同', async ({ page: p, context }) => {
  test.setTimeout(120000)
  await context.setOffline(true)
  const w = create()
  while (w.tick < 4000 && !w.polls.length) step(w)
  expect(w.polls.length).toBeGreaterThan(0)
  const initial = create()
  while (initial.tick < Math.max(0, w.tick - 160)) step(initial)
  const adult = initial.towns[0].people.alive.find(
    (a) => a.age >= 64 && w.towns[0].people.alive.some((q) => q.id === a.id),
  )!
  const data = JSON.stringify(encode(initial))
  let baseline: World | undefined
  for (const mode of ['atlas', 'switch', 'person']) {
    await p.goto(url)
    await btn(p, '存档').click()
    await expect(btn(p, '导入')).toBeEnabled()
    await p
      .locator('#import')
      .setInputFiles({ name: 'test.json', mimeType: 'application/json', buffer: Buffer.from(data) })
    await expect(p.locator('dialog')).toHaveCount(0)
    if (await p.locator('.tripPanel').isVisible()) await p.locator('.tripPanel button.plain').first().click()
    if (mode === 'person') {
      await btn(p, '小镇').click()
      for (let page = Math.floor(initial.towns[0].people.alive.indexOf(adult) / 26); page > 0; page--)
        await p.getByTitle('下一组居民').click()
      await p.getByLabel('选择居民或地点').selectOption('r-' + adult.id)
      await btn(p, '附身').click()
    }
    for (let k = 0; k < 4; k++) {
      if (mode === 'switch') await btn(p, '小镇').click()
      if (mode === 'person') await p.keyboard.press('w')
      await btn(p, '十年').click()
      await expect(p.getByTestId('tick')).toHaveText(String(initial.tick + 40 * k + 40))
      if (mode === 'switch') await btn(p, '世界').click()
      if (mode === 'person') await expect(btn(p, '离身')).toBeVisible()
    }
    const result = await snapshot(p)
    expect(result.polls.length).toBeGreaterThan(0)
    if (baseline) {
      expect(result).toEqual(baseline)
      expect(territory(result)).toEqual(territory(baseline))
    }
    baseline = result
  }
})

test('390 像素宽离线界面，键盘进入主街、切换动态和控制原野', async ({ page: p, context }) => {
  await context.setOffline(true)
  await p.setViewportSize({ width: 390, height: 844 })
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await p.goto(url)
  const press = (name: string) => btn(p, name).press('Enter')
  const motion = btn(p, '减少动态效果')
  await expect(motion).toHaveAttribute('aria-pressed', 'true')
  await press('减少动态效果')
  await expect(motion).toHaveAttribute('aria-pressed', 'false')
  await press('减少动态效果')
  const onScreen = async () => {
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  await onScreen()
  const atlas = p.getByLabel(/大陆地图。WASD/)
  await atlas.press('w')
  await atlas.press('Enter')
  await press('原野')
  await press('试验流域')
  await press('对照 24 代')
  await expect(p.locator('dialog')).toContainText('旱原草蛾')
  await expect(p.getByTestId('tick')).toHaveText('0')
  await press('隔离')
  await expect(btn(p, '连通')).toBeEnabled()
  await press('断源')
  await expect(btn(p, '推进 12 年')).toBeEnabled()
  await press('推进 12 年')
  await expect(p.getByTestId('tick')).toHaveText('48')
  await expect(p.locator('dialog')).toContainText('祖先 原野草蛾')
  await onScreen()
  await p.keyboard.press('Escape')
  await press('小镇')
  await press('主街实景')
  const chosen = p.locator('.parcels button[aria-pressed=true]')
  const label = await chosen.getAttribute('aria-label')
  await chosen.press('ArrowRight')
  expect(await chosen.getAttribute('aria-label')).not.toBe(label)
  await expect(p.getByTestId('tick')).toHaveText('48')
  await onScreen()
  const w = await snapshot(p),
    c = w.industry.cities[0]
  for (const site of c.sites.filter((s) => s.type !== '道路'))
    await expect(p.locator('.parcels button').nth(site.tile)).toHaveAttribute(
      'aria-label',
      new RegExp(site.type + '|货车'),
    )
  if (c.orders.at(-1)?.escrow)
    await expect(p.locator('.parcels button').nth(c.orders.at(-1)!.cell)).toContainText('货车')
})
