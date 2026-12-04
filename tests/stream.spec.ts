import { test, expect, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import { create, advancePhase, step, type World } from '../src/core'
import { defaults, encode } from '../src/core/rules'

const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?flow=1'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const scene = (p: Page) => p.getByLabel('跟看现场')
const phase = (p: Page) => p.getByTestId('phase')
function at(n: number, mark: number) {
  const w = create('AURORA-01', { ...defaults, flow: true })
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
async function observe(p: Page, tag: string, search = '') {
  await btn(p, '正在发生').click()
  const menu = p.locator('.streamPopup')
  await menu.getByRole('button', { name: tag, exact: true }).click()
  if (search) await p.getByLabel('查找现场').fill(search)
  await menu.locator('.liveRows button').first().click()
  await expect(scene(p)).toBeVisible()
  const more = scene(p).getByRole('button', { name: '详情' })
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click()
  await p.mouse.move(6, 6)
}
// Click the real pause control on the first DOM update with this exact beat.
// At 16x a round trip through the test runner could skip one or more beats.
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
async function saveFrame(p: Page, name: string) {
  if (process.env.FRAME_DIR) {
    await expect(p.getByRole('status').filter({ hasText: '已导入' })).toBeHidden()
    await p.screenshot({ path: join(process.env.FRAME_DIR, name + '.png') })
  }
}
async function pausedPixels(p: Page) {
  // Newly revealed terrain is baked over multiple frames. Require every
  // canvas pixel to stay fixed after that work finishes, on the same beat.
  const mark = await phase(p).innerText()
  let first = 0
  await expect
    .poll(
      async () => {
        first = await pixels(p)
        for (const interval of [180, 370]) {
          await p.waitForTimeout(interval)
          if ((await pixels(p)) !== first) return false
        }
        return true
      },
      { message: '地貌纹理载入后暂停的画面应静止' },
    )
    .toBe(true)
  await expect(phase(p)).toHaveText(mark)
  return first
}
test.beforeEach(async ({ page: p, context }) => {
  await context.setOffline(true)
  p.on('pageerror', (e) => {
    throw e
  })
  await p.goto(file)
  await expect(phase(p)).toHaveText('0')
  await expect(btn(p, '播放')).toBeVisible()
})

test('刚开局可跟看作业，第8刻装货第12刻入库，暂停画面与库存均不变', async ({ page: p }) => {
  await expect(p.getByLabel('连续倍速').locator('option')).toHaveCount(6)
  await observe(p, '伐木', '云汀')
  const before = await pixels(p)
  await playTo(p, 1, 7, 8)
  const tree = await pausedPixels(p)
  expect(tree).not.toBe(before)
  await expect(scene(p)).toContainText('取走 0')
  await saveFrame(p, '伐木')
  await playTo(p, 1, 8, 1)
  await expect(scene(p)).toContainText('取走 4')
  const wood = at(1, 8).towns[0].eco.stock.木材
  await expect(scene(p)).toContainText('木材 ' + wood)
  await saveFrame(p, '装载')
  for (const tag of ['采矿', '捕鱼']) {
    await observe(p, tag)
    await expect(scene(p).locator('.tileStock')).toContainText('取走')
    await saveFrame(p, tag)
  }
  await observe(p, '伐木', '云汀')
  await playTo(p, 1, 12)
  await expect(scene(p)).toContainText('入库')
  await expect(scene(p)).toContainText('木材 ' + at(1, 12).towns[0].eco.stock.木材)
  expect(await snapshot(p)).toEqual(encode(at(1, 12)))
})

test('季中导入，工钱从待付到实付且双方余额改变，导出保留当前刻', async ({ page: p }) => {
  const w = at(3, 20)
  await load(p, w)
  await observe(p, '收付', '方冬玉')
  const t = w.towns[0],
    worker = t.people.alive.find((v) => v.id === 32)!
  await expect(scene(p)).toContainText('待付 3 铜')
  await expect(scene(p)).toContainText('方冬玉 当前 ' + worker.wealth)
  await saveFrame(p, '付款')
  await playTo(p, 3, 22, 2)
  await expect(scene(p)).toContainText('实付 3 铜')
  // Two distinct construction wages settle together, 3 and 2 copper.
  const wages = w.flow!.plan!.payments.filter((q) => q.to.kind === '居民' && q.to.id === 32)
  expect(wages.map((q) => q.amount)).toEqual([3, 2])
  await expect(scene(p)).toContainText('方冬玉 当前 ' + (worker.wealth + 5))
  await expect(scene(p)).toContainText('云汀民生公账 当前 ' + (t.people.bank - 5))
  await saveFrame(p, '收讫')
  advancePhase(w, 22)
  expect(await snapshot(p)).toEqual(encode(w))
})

test('出生与年老离世在实际发生的刻数生效，可以查看当事人的档案', async ({ page: p }) => {
  for (const [season, tag, id, person, projected] of [
    [4, '出生', 832, '方望文', '待产'],
    [48, '离世', 320, '沈枝棠', '仍在世'],
  ] as const) {
    const w = at(season, 14)
    await load(p, w)
    await observe(p, tag, String(id))
    await expect(scene(p)).toContainText(projected)
    const count = w.towns[0].pop
    await expect(scene(p)).toContainText('现有 ' + count + ' 人')
    if (tag === '出生') await expect(btn(p, '人物 #' + id)).toHaveCount(0)
    await playTo(p, season, 16)
    advancePhase(w, 16)
    await expect(scene(p)).toContainText(person)
    await expect(scene(p)).toContainText(tag === '出生' ? '孩子出生' : '纪念')
    await expect(scene(p)).toContainText('现有 ' + w.towns[0].pop + ' 人')
    await playTo(p, season, 18)
    await saveFrame(p, tag)
    await btn(p, '人物 #' + id).click()
    await expect(p.locator('dialog[open]')).toContainText(person)
    await btn(p, '关闭').click()
  }
})

test('跨季追踪同一笔海贸，托管货款随到货交给卖方', async ({ page: p }) => {
  await load(p, at(5, 11))
  await playTo(p, 5, 12, 2)
  await observe(p, '海贸', '云汀')
  await expect(scene(p)).toContainText('托管 24 金')
  await expect(scene(p)).toContainText('已行 0/324 格')
  await playTo(p, 6, 17, 16)
  await expect(scene(p)).toContainText('云汀 → 望舒')
  await saveFrame(p, '海运')
  await pausedPixels(p)
  await playTo(p, 9, 20, 16)
  await expect(scene(p)).toContainText('托管 24 金')
  await playTo(p, 9, 21, 2)
  await expect(scene(p)).toContainText('交货')
  await expect(scene(p)).toContainText('云汀收到 24 金')
  await expect(scene(p)).toContainText('托管 0 金')
  await saveFrame(p, '交货')
  expect(await snapshot(p)).toEqual(encode(at(9, 21)))
})

test('窄屏半速时同一刻内地图连续移动，可中途暂停并换速继续', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await observe(p, '捕鱼', '望舒')
  await scene(p).getByRole('button', { name: '详情' }).click()
  await p.getByLabel('连续倍速').selectOption('0.5')
  const before = await pausedPixels(p)
  await btn(p, '播放').evaluate((b) => {
    b.addEventListener(
      'click',
      () =>
        setTimeout(() => {
          if (b.textContent?.trim() === '暂停') (b as HTMLButtonElement).click()
        }, 430),
      { once: true },
    )
  })
  await btn(p, '播放').click()
  await expect(btn(p, '播放')).toBeVisible()
  await expect(phase(p)).toHaveText('0')
  expect(await pausedPixels(p)).not.toBe(before)
  await playTo(p, 1, 6, 4)
  await expect(scene(p)).toContainText('望舒')
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await saveFrame(p, '窄屏捕鱼')
})

test('快进提高倍速，现场菜单暂时冻结时间，下一次出生自动定位并减速', async ({ page: p }) => {
  await load(p, at(2, 10))
  const rate = p.getByLabel('连续倍速')
  await rate.selectOption('2')
  await btn(p, '快进').click()
  await expect(rate).toHaveValue('4')
  await expect(btn(p, '暂停')).toBeVisible()
  await expect(phase(p)).not.toHaveText('10')
  await btn(p, '正在发生').click()
  await expect(btn(p, '关闭现场菜单')).toBeVisible()
  // Allow any pulse already in the Worker's queue to reach the UI.
  await p.waitForTimeout(240)
  const mark = await phase(p).innerText()
  const date = await p.getByTestId('tick').innerText()
  await pausedPixels(p)
  await expect(p.getByTestId('tick')).toHaveText(date)
  await btn(p, '关闭现场菜单').click()
  await expect(rate).toHaveValue('4')
  await expect(phase(p)).not.toHaveText(mark)
  await btn(p, '正在发生').click()
  await p.getByLabel('自动跟看').selectOption('出生')
  await expect(p.getByTitle('取消自动跟看')).toContainText('等出生')
  await btn(p, '快进').click()
  await expect(rate).toHaveValue('8')
  await expect(scene(p)).toContainText('方沐书 · 待产', { timeout: 15000 })
  await expect(rate).toHaveValue('1')
  await expect(p.getByTestId('tick')).toHaveText('3')
  await expect(p.getByTitle('取消自动跟看')).toBeHidden()
  await btn(p, '暂停').click()
  expect(Number(await phase(p).innerText())).toBeLessThan(16)
  await playTo(p, 4, 16, 8)
  await expect(scene(p)).toContainText('方望文出生')
})
