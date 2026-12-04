import { expect, test, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?living=1'
const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const tick = (p: Page) => p.getByTestId('tick')
const player = (p: Page) => p.locator('.livePlayer')
const bar = (p: Page) => p.getByRole('slider', { name: '现场回放' })

test.beforeEach(async ({ page: p, context }) => {
  // Stop ambient waves and foliage. Changes in the canvas should be caused
  // by scrubbing this scene, independent of wall-clock time.
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await context.setOffline(true)
  p.on('pageerror', (e) => {
    throw e
  })
  await p.goto(file)
  await expect(tick(p)).toHaveText('0')
})

async function next(p: Page, n: number) {
  await btn(p, '下一季').click()
  await expect(tick(p)).toHaveText(String(n))
}
async function pick(p: Page, kind: string, label = kind) {
  await btn(p, '地图现场').click()
  await btn(p, kind).click()
  const rows = p.locator('.liveRows button')
  await rows.filter({ hasText: label }).first().click()
  await expect(p.locator('.liveRows')).toBeHidden()
  await expect(player(p)).toContainText(label)
}
async function seek(p: Page, value: number) {
  const track = await bar(p).boundingBox()
  if (!track) throw Error('未找到回放滑块')
  const { x, y, width, height } = track
  const edge = await bar(p).evaluate(
    (el) =>
      8 +
      (CSS.supports('selector(input::-moz-range-track)')
        ? 0
        : parseFloat(getComputedStyle(el).paddingLeft) + parseFloat(getComputedStyle(el).borderLeftWidth)),
  )
  const cursor = (u: number) => x + edge + (width - 2 * edge) * u
  await p.mouse.move(cursor(Number(await bar(p).inputValue()) / 1000), y + height / 2)
  await p.mouse.down()
  await p.mouse.move(cursor(value), y + height / 2, { steps: 6 })
  await p.mouse.up()
  await p.mouse.move(5, 5)
  await expect.poll(async () => Math.abs(Number(await bar(p).inputValue()) - 1000 * value)).toBeLessThan(50)
}
// Hash pixels from the scene, avoiding HTML controls and their progress text.
async function pixels(p: Page) {
  return p.locator('.canvas canvas').evaluate(async (el) => {
    await new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())))
    const c = el as HTMLCanvasElement
    const rect = c.getContext('2d')!.getImageData(c.width / 4, c.height / 4, c.width / 2, c.height / 2)
    let hash = 2166136261
    for (const color of new Uint32Array(rect.data.buffer)) hash = Math.imul(hash ^ color, 16777619)
    return hash
  })
}
async function frame(p: Page, name: string, at = 0.56) {
  await expect(bar(p)).toHaveAttribute('min', '0')
  await expect(bar(p)).toHaveAttribute('max', '1000')
  const before = await tick(p).innerText()
  await seek(p, 0.08)
  const early = await pixels(p)
  await seek(p, at)
  await expect.poll(() => pixels(p), { message: name + ' 回放画面应变化' }).not.toBe(early)
  if (process.env.FRAME_DIR) {
    // Allow the detailed terrain chunks to finish painting after the camera move.
    await p.waitForTimeout(name === '地形' ? 1500 : 450)
    await p.screenshot({ path: join(process.env.FRAME_DIR, name + '.png') })
  }
  await expect(tick(p)).toHaveText(before)
}
async function dismiss(p: Page) {
  await btn(p, '收起现场').click()
  await expect(player(p)).toBeHidden()
}

test('首季地块作业可分别查看、拖动回放，重看不会推进世界', async ({ page: p }) => {
  await next(p, 1)
  for (const kind of ['伐木', '采矿', '捕鱼']) {
    await pick(p, kind)
    await frame(p, kind)
    await btn(p, '重看').click()
    await expect.poll(async () => Number(await bar(p).inputValue())).toBeLessThan(300)
    await expect(tick(p)).toHaveText('1')
    await dismiss(p)
  }
})

test('逐笔工钱、首名新生儿和年老离世可追到同季本人', async ({ page: p }) => {
  for (let n = 1; n <= 3; n++) await next(p, n)
  await pick(p, '收付', '街区建造')
  await expect(player(p)).toContainText('3 铜')
  await player(p).getByRole('button', { name: '详情' }).click()
  await expect(player(p)).toContainText('方冬玉')
  await frame(p, '收付')
  await dismiss(p)
  for (const [action, name, n, kind] of [
    ['等下次出生', '方望文', 4, '出生'],
    ['等年老离世', '沈枝棠', 48, '离世'],
  ] as const) {
    await btn(p, '地图现场').click()
    await btn(p, action).click()
    await expect(tick(p)).toHaveText(String(n))
    await expect(player(p)).toContainText(name)
    await player(p).getByRole('button', { name: '详情' }).click()
    await expect(player(p)).toContainText(kind === '出生' ? '方沐书与赵望棠' : '年老')
    await expect(btn(p, kind === '出生' ? '人物 #832' : '人物 #320')).toBeVisible()
    await frame(p, kind, kind === '出生' ? 0.6 : 0.75)
    await dismiss(p)
  }
})

test('造山先圈地，推进后只回放当季改过的地块', async ({ page: p }) => {
  await btn(p, '工具与设置').click()
  await btn(p, '神迹').click()
  await p.getByRole('button', { name: /^造山/ }).click()
  await expect(p.locator('dialog[open]')).toHaveCount(0)
  await expect(player(p)).toContainText('造山')
  await expect(player(p)).toContainText('0/3 季')
  await expect(tick(p)).toHaveText('0')
  await next(p, 1)
  if (!(await player(p).isVisible())) await pick(p, '地形', '造山')
  await expect(player(p)).toContainText('造山')
  await expect(player(p)).toContainText('1/3 季')
  await frame(p, '地形')
  for (const season of [2, 3]) {
    await next(p, season)
    if (!(await player(p).isVisible())) await pick(p, '地形', '造山')
    await expect(player(p)).toContainText(season + '/3 季')
  }
  await player(p).getByRole('button', { name: '详情' }).click()
  await expect(player(p)).toContainText('改造结束')
})

test('窄屏可按居民号查找生育赠与，播放暂停后打开孩子档案', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  for (let n = 1; n <= 7; n++) await next(p, n)
  await btn(p, '地图现场').click()
  await btn(p, '收付').click()
  await p.getByLabel('查找现场').fill('864')
  const rows = p.locator('.liveRows button')
  await expect(rows).toHaveCount(2)
  await rows.filter({ hasText: '徐言彦' }).click()
  await expect.poll(async () => Number(await bar(p).inputValue())).toBeGreaterThan(5)
  await btn(p, '暂停画面').click()
  await expect(btn(p, '继续画面')).toBeVisible()
  await frame(p, '窄屏赠与')
  await player(p).getByRole('button', { name: '详情' }).click()
  await expect(player(p)).toContainText('徐言彦 → 姚晓南')
  await expect(player(p)).toContainText('3 铜')
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await btn(p, '人物 #864').click()
  await expect(p.locator('dialog[open]')).toContainText('姚晓南')
})

test('从海港跟到目的城，重看前后导出逐字节一致', async ({ page: p }) => {
  const { readFile } = await import('node:fs/promises')
  await btn(p, '地图现场').click()
  await btn(p, '等海贸船').click()
  await expect(player(p)).toContainText('海贸')
  await expect(player(p)).toContainText('→')
  async function save() {
    await btn(p, '存档').click()
    const get = p.waitForEvent('download')
    await btn(p, '导出当前').click()
    const data = await readFile(await (await get).path(), 'utf8')
    await p.locator('dialog[open] button[title="关闭"]').first().click()
    return data
  }
  const before = await save()
  await frame(p, '海贸')
  await btn(p, '重看').click()
  await seek(p, 1)
  await expect(player(p)).toContainText('交付')
  expect(await save()).toBe(before)
})

test('旧进程规则可备份、启用现场并还原', async ({ page: p }) => {
  await btn(p, '新世界').click()
  await p.getByText(/高级设置 · 人口/).click()
  await p.getByLabel(/地图现场与地貌作业/).uncheck()
  await p.locator('#seed').fill('AURORA-01')
  await btn(p, '生成大陆').click()
  await expect(btn(p, '地图现场')).toHaveCount(0)
  await next(p, 1)
  await p.getByText('此世界沿用旧规则').click()
  await btn(p, '保存并启用现场').click()
  await expect(btn(p, '地图现场')).toBeVisible()
  await next(p, 2)
  await pick(p, '伐木')
  await dismiss(p)
  await btn(p, '存档').click()
  await btn(p, '读取').first().click()
  await expect(btn(p, '地图现场')).toHaveCount(0)
  await expect(tick(p)).toHaveText('1')
})

test('万人开局找回第 80000 号居民的创村分配，读取后可重演且不会多付一次', async ({ page: p }) => {
  await btn(p, '新世界').click()
  await p.getByText(/高级设置 · 人口/).click()
  await p.locator('#seed').fill('AURORA-01')
  await p.getByLabel('人口上限').selectOption('10000')
  await p.getByLabel('初始人口').selectOption('10000')
  await btn(p, '生成大陆').click()
  await expect(p.locator('dialog[open]')).toHaveCount(0)
  await btn(p, '地图现场').click()
  await btn(p, '收付').click()
  const list = p.locator('.livePopup')
  await expect(list).toContainText('可重看 192 笔')
  await p.getByLabel('查找现场').fill('80000')
  await expect(list).toContainText('没有符合条件')
  await btn(p, '补齐本季收付').click()
  await expect(list).toContainText('可重看 9600 笔', { timeout: 12000 })
  await p.locator('.liveRows button').filter({ hasText: '陆文玉' }).click()
  await expect(player(p)).toContainText('19 铜')
  await frame(p, '万人收款')
  await next(p, 1)
  await expect(player(p)).toBeHidden()
  const dl = p.waitForEvent('download')
  await btn(p, '存档').click()
  await btn(p, '导出当前').click()
  const { readFile } = await import('node:fs/promises')
  const { create, step } = await import('../src/core')
  const { defaults, encode } = await import('../src/core/rules')
  const w = create('AURORA-01', { ...defaults, living: true, start: 10000, limit: 10000 })
  step(w)
  expect(JSON.parse(await readFile(await (await dl).path(), 'utf8'))).toEqual(encode(w))
})
