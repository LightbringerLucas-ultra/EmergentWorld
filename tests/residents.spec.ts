import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { create, advancePhase, intervene, replay, step, type World } from '../src/core'
import { defaults, encode } from '../src/core/rules'

const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })

const phase = (p: Page) => p.getByTestId('phase')
function at(n: number, mark: number, individual = true) {
  const w = create('AURORA-01', { ...defaults, flow: true, individual })
  for (let i = 1; i < n; i++) step(w)
  advancePhase(w, mark)
  return w
}
async function load(p: Page, w: World) {
  await btn(p, '存档').click()
  await expect(btn(p, '导入')).toBeEnabled()
  await p.locator('#import').setInputFiles({
    name: '季中进度.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(encode(w))),
  })
  await expect(p.locator('dialog[open]')).toHaveCount(0, { timeout: 15000 })
  await expect(phase(p)).toHaveText(String(w.flow!.phase))
  await expect(btn(p, '播放')).toBeVisible()
}
async function snapshot(p: Page) {
  await btn(p, '存档').click()
  const dl = p.waitForEvent('download')
  await btn(p, '导出当前').click()
  const data = JSON.parse(await readFile(await (await dl).path(), 'utf8'))
  await btn(p, '关闭').click()
  return data
}
async function playTo(p: Page, n: number, mark: number, speed = 4) {
  const elapsed = n - Number(mark < 24)
  await p.getByLabel('连续倍速').selectOption(String(speed))
  await p.evaluate(
    ([tick, beat]) => {
      const observer = new MutationObserver(() => {
        if (
          document.querySelector('[data-testid="tick"]')?.textContent !== String(tick) ||
          document.querySelector('[data-testid="phase"]')?.textContent !== String(beat)
        )
          return
        observer.disconnect()
        const pause = Array.from(document.querySelectorAll('button')).find(
          (b) => b.textContent?.trim() === '暂停',
        )
        pause?.click()
      })
      observer.observe(document.body, { childList: true, characterData: true, subtree: true })
    },
    [elapsed, mark],
  )
  await btn(p, '播放').click()
  await p.mouse.move(6, 6)
  await expect(p.getByTestId('tick')).toHaveText(String(elapsed), { timeout: 30000 })
  await expect(phase(p)).toHaveText(String(mark), { timeout: 20000 })
  await expect(btn(p, '播放')).toBeVisible()
}
async function pixels(p: Page) {
  return p.locator('.canvas canvas').evaluate(async (node) => {
    await new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())))
    const c = node as HTMLCanvasElement
    // Avoid repeated CPU reads on the live Chromium canvas. They can switch
    // its raster backend and change antialiasing even when nothing has moved.
    const copy = document.createElement('canvas')
    copy.width = c.width
    copy.height = c.height
    const ctx = copy.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(c, 0, 0)
    const buffer = ctx.getImageData(0, 0, c.width, c.height).data.buffer
    let hash = 2166136261
    for (const pixel of new Uint32Array(buffer)) hash = Math.imul(hash ^ pixel, 16777619)
    return hash
  })
}
import { homeAt } from '../src/map/homes'
const canvas = (p: Page) => p.locator('.canvas canvas')
async function seek(p: Page, id: number) {
  await btn(p, '寻人').click()
  await p.getByLabel('查找居民').fill('#' + id)
  await btn(p, '定位').first().click()
  await expect(canvas(p)).toHaveAttribute('data-follow', String(id))
}
async function capture(p: Page) {
  await canvas(p).evaluate((c) => {
    const samples: number[][] = []
    ;(window as unknown as { samples: number[][] }).samples = samples
    new MutationObserver(() => {
      const data = (c as HTMLCanvasElement).dataset
      if (data.clock !== undefined && data.location)
        samples.push([Number(data.clock), ...data.location.split(',').map(Number)])
    }).observe(c, { attributes: true, attributeFilter: ['data-clock'] })
  })
}
async function verify(p: Page, id: number, across: boolean) {
  await expect(canvas(p)).toHaveAttribute('data-follow', String(id))
  const readings = await p.evaluate(() => (window as unknown as { samples: number[][] }).samples)
  let largest = 0,
    seam = 0,
    cross = false
  for (let i = 1; i < readings.length; i++) {
    const [a, x, y] = readings[i - 1],
      [b, u, v] = readings[i]
    const dist = Math.hypot(u - x, v - y)
    expect(b - a).toBeGreaterThanOrEqual(-0.0001)
    expect(b - a).toBeLessThan(0.501)
    largest = Math.max(largest, dist)
    if (Math.floor(a / 24) !== Math.floor(b / 24)) {
      cross = true
      seam = Math.max(seam, dist)
    }
  }
  expect(readings.length).toBeGreaterThan(12)
  if (across) expect(cross).toBe(true)
  const px = Number(await p.locator('.tools output').getAttribute('data-px'))
  const rect = (await canvas(p).boundingBox())!
  console.log(
    'resident',
    id,
    'frames',
    readings.length,
    'maxPx',
    Math.round(px * largest),
    'seasonPx',
    Math.round(px * seam),
  )
  expect(px * largest).toBeLessThan(Math.max(34, 0.1 * Math.min(rect.width, rect.height)) + 1)
  const file = await snapshot(p)
  expect(encode(replay(file)).digest).toBe(file.digest)
}
test.beforeEach(async ({ page: p }) => {
  p.on('pageerror', (e) => {
    throw e
  })
  await p.goto(file)
  await expect(p.getByLabel('选择居民或地点')).toBeVisible()
})

test('直接点家门口的第二位伐木工，运货、暂停、加速跨季仍跟同一人', async ({ page: p }) => {
  const w = at(1, 0),
    t = w.towns[0],
    id = 736
  const q = homeAt(
    w,
    t,
    t.people.alive.find((q) => q.id === id)!,
  )
  await expect(p.locator('.tools output')).toHaveAttribute('data-px', /.+/)
  const px = Number(await p.locator('.tools output').getAttribute('data-px'))
  const bounds = (await canvas(p).boundingBox())!
  await canvas(p).click({
    position: { x: bounds.width / 2 + px * q.x, y: bounds.height / 2 + px * (q.y - 0.22) },
  })
  await expect(canvas(p)).toHaveAttribute('data-follow', '736')
  await capture(p)
  await playTo(p, 1, 9, 8)
  await expect(p.locator('.routeLabel')).toContainText('木材 ×1')
  await p.waitForTimeout(900)
  const image = await pixels(p)
  await p.waitForTimeout(600)
  expect(await pixels(p)).toBe(image)
  await playTo(p, 2, 3, 16)
  await verify(p, id, true)
  await btn(p, '详情').click()
  await expect(btn(p, '档案')).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(p.locator('.following')).toHaveCount(0)
})

test('跟随工人从工坊施工到下一季竣工', async ({ page: p }) => {
  await load(p, at(11, 1))
  await seek(p, 96)
  await capture(p)
  await playTo(p, 11, 5, 8)
  await expect(p.locator('.routeLabel')).toContainText('施工')
  await playTo(p, 12, 7, 16)
  await verify(p, 96, true)
})
test('使者从家门出发，逐刻行路且能导出并重演', async ({ page: p }) => {
  const w = at(1, 11)
  intervene(w, { town: 0, power: '结盟', target: 2 })
  const id = w.society.missions![0].envoy
  await load(p, w)
  await seek(p, id)
  await capture(p)
  await playTo(p, 2, 11, 16)
  await expect(p.locator('.routeLabel')).toContainText('使团')
  await verify(p, id, true)
})
test('跟随普通迁民出城、跨季和抵达', async ({ page: p }) => {
  const w = at(104, 19)
  const clone = structuredClone(w)
  advancePhase(clone, 24)
  const r = clone.trips[0],
    id = r.people.find((q) => q.id !== r.lead)!.id
  await load(p, w)
  await seek(p, id)
  await capture(p)
  await playTo(p, 105, 9, 16)
  await expect(p.locator('.routeLabel')).toContainText('迁徙')
  await verify(p, id, true)
  let before = clone
  for (let i = 0; i < 25 && clone.trips.some((q) => q.id === r.id); i++) {
    advancePhase(clone, 17)
    before = structuredClone(clone)
    advancePhase(clone, 24)
  }
  expect(clone.trips.some((q) => q.id === r.id)).toBe(false)
  await load(p, before)
  await seek(p, id)
  await capture(p)
  await playTo(p, before.tick + 1, 3, 16)
  await expect(p.locator('.routeLabel')).not.toContainText('迁徙')
  await verify(p, id, true)
})
test('2.5 季中升级后保留原档及本季货物', async ({ page: p }) => {
  const w = at(1, 9, false)
  await load(p, w)
  await btn(p, '存档').click()
  await btn(p, '备份并启用居民行动').click()
  await expect(p.getByText(/已保存原进度/).first()).toBeVisible()
  await playTo(p, 2, 5, 8)
  const record = await snapshot(p)
  const restored = replay(record)
  expect(restored.flow?.individual).toBe(true)
  expect(encode(restored).digest).toBe(record.digest)
  await seek(p, 736)
})

test('窄屏跟随时缩放和展开详情都保留人物和关闭按钮', async ({ page: p, context, browserName }) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await seek(p, 736)
  const scale = async () => Number(await p.locator('.tools output').getAttribute('data-px'))
  const b = (await canvas(p).boundingBox())!,
    start = await scale(),
    x = Math.round(b.x + b.width / 2),
    y = Math.round(b.y + b.height / 2)
  if (browserName === 'chromium') {
    const client = await context.newCDPSession(p)
    const pts = (d: number) => [
      { x: x - d, y, id: 1 },
      { x: x + d, y, id: 2 },
    ]
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(30) })
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(60) })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await client.detach()
  } else {
    await p.mouse.move(x, y)
    await p.mouse.wheel(0, -120)
  }
  await expect.poll(scale).toBeGreaterThan(start * 1.2)
  await expect(canvas(p)).toHaveAttribute('data-follow', '736')
  await btn(p, '详情').click()
  expect((await p.locator('.following').boundingBox())!.y).toBeGreaterThan(y + 36)
  await p.locator('.following .vclose').click({ timeout: 3000 })
  await expect(p.locator('.following')).toHaveCount(0)
})
