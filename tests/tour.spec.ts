import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { create, step } from '../src/core'
import { encode, defaults } from '../src/core/rules'
const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1'
test('五种时代的近景与人物互动', async ({ context, page: p }) => {
  test.setTimeout(90000)
  await context.setOffline(true)
  await p.setViewportSize({ width: 1366, height: 768 })
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (n: string) => p.getByRole('button', { name: n, exact: true })
  const w = create()
  await p.goto(file)
  const saveFrame = async (name: string) => {
    if (process.env.SCREEN_DIR) {
      await p.waitForTimeout(500)
      await p.screenshot({ path: process.env.SCREEN_DIR + '/' + name + '.png' })
    }
  }
  for (let era = 0; era < 5; era++) {
    while (!w.towns.some((t) => t.era === era) && w.tick < 800) step(w)
    const id = w.towns.findIndex((t) => t.era === era)
    expect(id).toBeGreaterThanOrEqual(0)
    await btn('存档').click()
    await expect(btn('导入')).toBeEnabled()
    await p.locator('#import').setInputFiles({
      name: 'tour.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(encode(w))),
    })
    await expect(p.locator('dialog')).toHaveCount(0)
    if (w.trips.length) await p.getByTitle('结束追踪').click()
    await p.locator('.row').nth(id).click()
    await btn('进入小镇').click()
    await expect(p.getByLabel('选择居民或地点')).toBeVisible()
    await expect(btn('下一季')).toBeVisible()
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    if (process.env.SCREEN_DIR) await expect(p.getByRole('status')).not.toBeVisible()
    await saveFrame('stage' + era)
    if (era === 0) {
      const adult = w.towns[0].people.alive.find((r) => r.age >= 64 && r.wealth > 0)!
      const child = w.towns[0].people.alive.find((r) => r.age < 64)!
      const chooser = p.getByLabel('选择居民或地点')
      await chooser.selectOption('r-' + adult.id)
      await btn('附身').click()
      await chooser.selectOption('r-' + child.id)
      await btn('相助').click()
      await expect(p.getByRole('status')).toContainText(child.name)
    }
    await btn('世界').click()
  }
  expect(errors).toEqual([])
})
test('史诗物种设置与本机快照续跑', async ({ page: p }) => {
  const btn = (n: string) => p.getByRole('button', { name: n, exact: true })
  await p.goto(file)
  await btn('新世界').click()
  await p.locator('#seed').fill('城邦')
  await p.getByLabel('初始物种').selectOption('分居')
  await p.getByLabel('研究门槛').selectOption('80')
  await btn('生成大陆').click()
  await btn('下一季').click()
  await expect(p.getByTestId('tick')).toHaveText('1')
  await btn('保存').click()
  await expect(p.getByRole('status')).toContainText('已保存')
  const snap = await p.evaluate(async () => {
    const request = indexedDB.open('emergent-world-v6')
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const q = db.transaction('snapshots').objectStore('snapshots').get(1)
    return await new Promise<unknown>((resolve, reject) => {
      q.onsuccess = () => {
        resolve(q.result)
        db.close()
      }
      q.onerror = () => reject(q.error)
    })
  })
  const w = create('城邦', { ...defaults, species: '分居', pace: 80 })
  step(w)
  expect(snap).toEqual(w)
  await p.reload()
  await btn('存档').click()
  await btn('读取').click()
  await expect(p.getByTestId('tick')).toHaveText('1')
  await btn('下一季').click()
  await expect(p.getByTestId('tick')).toHaveText('2')
})
