import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { create, step } from '../src/core'
import { encode } from '../src/core/rules'
import { procession } from '../src/map/procession'

test('断网在甲板上找到林庭棠，逐季追踪到登陆和建村', async ({ context, page: p }) => {
  const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?classic=1'
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  const btn = (name: string) => p.getByRole('button', { name, exact: true })
  const t = p.getByTestId('tick'),
    id = 1121
  async function where() {
    await btn('寻人').click()
    await p.getByLabel('查找居民').fill('#' + id)
    await expect(p.locator('.roster')).toContainText('林庭棠')
  }
  async function inspect() {
    const canvas = p.locator('canvas').first()
    await canvas.click()
    await expect(p.getByLabel('传记居民编号')).toHaveValue(String(id))
    await btn('重建传记').click()
    await expect(p.locator('.lifeBook')).toContainText('在途')
    await expect(p.locator('.lifeBook')).toContainText('登船')
    await btn('关闭').click()
  }
  const w = create()
  while (w.tick < 1000 && !w.trips.some((r) => r.mode === '渡海')) step(w)
  expect(w.trips.find((r) => r.mode === '渡海')?.people.some((x) => x.id === id)).toBe(true)
  await context.setOffline(true)
  await p.goto(file)
  await btn('下次渡海').click()
  await expect(t).toHaveText(String(w.tick))
  await where()
  await expect(p.locator('.roster')).toContainText('渡海')
  await btn('定位').click()
  await expect(p.locator('dialog')).not.toBeVisible()
  await p.waitForTimeout(400)
  if (process.env.FRAME_DIR) await p.screenshot({ path: process.env.FRAME_DIR + '/逐人渡海.png' })
  await inspect()
  // An off-centre child is independently selectable on the same deck.
  const child = w.trips.find((r) => r.mode === '渡海')!.people.find((p) => p.age < 64)!.id
  const group = procession(),
    centre = group.position(w, id)!,
    mark = group.position(w, child)!
  const scale = Number(await p.locator('output[data-px]').getAttribute('data-px'))
  const map = p.locator('canvas').first(),
    size = (await map.boundingBox())!
  await map.click({
    position: {
      x: size.width / 2 + scale * (mark.x - centre.x),
      y: size.height / 2 + scale * (mark.y - centre.y),
    },
  })
  await expect(p.getByLabel('传记居民编号')).toHaveValue(String(child))
  await btn('关闭').click()
  for (let i = 0; i < 4; i++) {
    step(w)
    await btn('下一季').click()
    await expect(t).toHaveText(String(w.tick))
    // Allow interpolation of the crossed tiles to reach the cursor.
    await p.waitForTimeout(380)
    expect(errors).toEqual([])
    if (i === 0 || i === 1) await inspect()
  }
  const place = w.towns.find((t) => t.people.alive.some((z) => z.id === id))!
  await expect(p.locator('.village')).toContainText(place.name)
  await expect(p.locator('.village')).toContainText('#' + id)
  await where()
  await expect(p.locator('.roster')).toContainText(place.name)
  await p.locator('.roster').getByRole('button', { name: '档案' }).click()
  await expect(p.locator('dialog')).toContainText('林庭棠')
  await btn('关闭').click()
  await btn('存档').click()
  const dl = p.waitForEvent('download')
  await btn('导出当前').click()
  expect(JSON.parse(await readFile(await (await dl).path(), 'utf8'))).toEqual(encode(w))
  expect(errors).toEqual([])
})
