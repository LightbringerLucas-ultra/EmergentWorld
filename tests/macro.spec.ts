import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { advancePhase, intervene, replay, step } from '../src/core'
import { encode } from '../src/core/rules'
import { macroSpace } from '../src/macroView'
import { macroCases } from '../src/macroSamples'
import { btn, load, playTo, snapshot } from './seasonControl'

const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
const example = (n: number) =>
  JSON.parse(
    readFileSync(
      'scenarios/2.14/' + String(n).padStart(2, '0') + '-' + macroCases[n - 1].title + '.json',
      'utf8',
    ),
  )
const map = (p: Page) => p.locator('.canvas canvas').first()
const lens = (p: Page) => p.locator('.macroLens')
const tab = (p: Page, key: string) => p.locator('.mxNav').getByRole('button', { name: key, exact: true })
const px = async (p: Page) => Number(await p.locator('.lens output').getAttribute('data-px'))
async function open(p: Page) {
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  await p.context().setOffline(true)
  await p.goto(file)
  await expect(btn(p, '全境演变')).toBeVisible({ timeout: 30000 })
  return errors
}
async function scene(p: Page, n: number) {
  if (!(await lens(p).count())) await btn(p, '全境演变').click()
  await btn(p, '实景选段').click()
  const s = macroCases[n - 1]
  await p.locator('.macroGallery section button').filter({ hasText: s.title }).click()
  await expect(p.locator('dialog[open]')).toHaveCount(0, { timeout: 100000 })
  await expect(p.locator('.mxScenes')).toContainText(s.title)
  await expect(tab(p, s.topic)).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByTestId('phase')).toHaveText(String(s.phase))
  await expect.poll(() => px(p), { timeout: 10000 })[s.close ? 'toBeGreaterThan' : 'toBeLessThan'](30)
}
async function checkBounds(p: Page) {
  const issues = await p.evaluate(() => {
    const panel = document.querySelector('.map.panel')!.getBoundingClientRect()
    const elements = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.mxNav,.mxPanel,.mxTools,.mxScenes,.mxActions,.mxTown,.mxScroll',
      ),
    )
    const problems = []
    for (const el of elements) {
      const a = el.getBoundingClientRect()
      if (
        a.left < panel.left - 2 ||
        a.top < panel.top - 2 ||
        a.bottom > panel.bottom + 2 ||
        a.right > panel.right + 2 ||
        el.scrollWidth > el.clientWidth + 2
      )
        problems.push(el.className + ' 超出地图 ' + JSON.stringify(a.toJSON()))
    }
    const bars = elements.filter((el) => el.parentElement?.classList.contains('macroLens'))
    for (const [i, x] of bars.entries())
      for (const y of bars.slice(i + 1)) {
        const a = x.getBoundingClientRect(),
          b = y.getBoundingClientRect()
        if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1)
          problems.push(x.className + ' 压住 ' + y.className)
      }
    return problems
  })
  expect(issues).toEqual([])
}

test('全境总览可点城、收起、切主题。真实推进到第一次交货，普通地图能跟看，镜头操作不改档', async ({
  page: p,
}) => {
  test.setTimeout(120000)
  const errors = await open(p)
  const before = await snapshot(p),
    w = replay(before)
  expect(w.macro?.start).toBe(1)
  await btn(p, '全境演变').click()
  await expect(tab(p, '总览')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => px(p)).toBeLessThan(20)
  await checkBounds(p)
  const { width, height } = await map(p).evaluate((e) => ({ width: e.clientWidth, height: e.clientHeight }))
  const space = macroSpace(width, height)
  const scale = await px(p)
  const mid = (xs: number[]) => 0.5 * (Math.min(...xs) + Math.max(...xs))
  const town = w.towns[1]
  const x = space.x + space.width / 2 + (town.x - mid(w.towns.map((t) => t.x))) * scale
  const y = space.y + space.height / 2 + (town.y - mid(w.towns.map((t) => t.y))) * scale
  await map(p).click({ position: { x, y } })
  await expect(p.getByLabel('观察城市')).toHaveValue('1')
  await btn(p, '收起详情').click()
  await expect(p.locator('.mxPanel')).toHaveCount(0)
  await btn(p, '展开详情').click()
  for (const t of ['拓殖', '工业', '邦交', '商路']) await tab(p, t).click()
  expect(await snapshot(p)).toEqual(before)
  await btn(p, '下一次变化').click()
  await expect(p.getByTestId('tick')).toHaveText('8', { timeout: 30000 })
  await expect(lens(p)).toContainText('送达')
  await p.keyboard.press('Escape')
  await expect(btn(p, '全境演变')).toBeVisible()
  stepTo(w, 8)
  expect(await snapshot(p)).toEqual(encode(w))
  await p.locator('.macroSignal').click()
  await expect(tab(p, '商路')).toHaveAttribute('aria-pressed', 'true')
  expect(await snapshot(p)).toEqual(encode(w))
  expect(errors).toEqual([])
})
function stepTo(w: ReturnType<typeof replay>, tick: number) {
  while (w.tick < tick) step(w)
}
test('回看自己世界的集结时刻，副本可以续播，退出后返回原来的季中进度', async ({ page: p }) => {
  test.setTimeout(120000)
  const errors = await open(p)
  const w = replay(example(12))
  await load(p, w)
  await btn(p, '全境演变').click()
  await tab(p, '拓殖').click()
  await p.getByLabel('观察城市').selectOption('1')
  await expect(lens(p)).toContainText('全员到营')
  await btn(p, '回看此刻').click()
  await expect(p.locator('.mxScenes')).toContainText('临时副本', { timeout: 30000 })
  const past = replay(example(10))
  stepTo(past, 119)
  advancePhase(past, 22)
  expect(await snapshot(p)).toEqual(encode(past))
  await checkBounds(p)
  await playTo(p, 121, 8, 8)
  expect(await snapshot(p)).toEqual(example(11))
  await btn(p, '退出全境演变').click()
  await btn(p, '返回原世界').click()
  await expect(lens(p)).toContainText('全员到营', { timeout: 30000 })
  await expect(btn(p, '返回原世界')).toHaveCount(0)
  await expect(p.locator('.mxScenes:not(.mxLive)')).toHaveCount(0)
  await expect(p.locator('.mxLive')).toContainText('望舒的 8 人集结')
  await expect(p.getByLabel('观察城市')).toHaveValue('1')
  expect(await snapshot(p)).toEqual(encode(w))
  await p.locator('.mxLive button').click()
  await expect(p.locator('.mxLive')).toHaveCount(0)
  await expect(lens(p)).toContainText('全员到营')
  expect(await snapshot(p)).toEqual(encode(w))
  expect(errors).toEqual([])
})
test('停摆、补能在途、收货与部分复工逐步可查，选段前后翻页与返回不丢进度', async ({ page: p }) => {
  test.setTimeout(220000)
  const errors = await open(p),
    before = await snapshot(p)
  await scene(p, 1)
  await expect(lens(p)).toContainText('开机 43 / 43 台')
  expect(await snapshot(p)).toEqual(example(1))
  await btn(p, '下一段实景').click()
  await expect(p.locator('.mxScenes')).toContainText('全城停摆', { timeout: 70000 })
  await expect(lens(p)).toContainText('开机 0 / 44 台')
  await expect(lens(p)).toContainText('供能班组欠薪 12 铜')
  await p.locator('.mxGenerators summary').click()
  await expect(p.locator('.mxGenerators button')).toHaveCount(3)
  await p.locator('.mxGenerators button').filter({ hasText: '风场' }).click()
  await expect(lens(p)).toHaveCount(0)
  await btn(p, '返回工业').click()
  expect(await snapshot(p)).toEqual(example(2))
  const dark = await map(p).screenshot()
  await btn(p, '下一次变化').click()
  await expect(p.getByTestId('tick')).toHaveText('328', { timeout: 40000 })
  await expect(lens(p)).toContainText('补付工钱 12 铜')
  await expect(lens(p)).toContainText('现存 24')
  await expect(lens(p)).toContainText('开机 0 / 44 台')
  await btn(p, '下一次变化').click()
  await expect(p.getByTestId('tick')).toHaveText('329', { timeout: 40000 })
  await expect(lens(p)).toContainText('开机 24 / 44 台')
  const restored = await map(p).screenshot()
  expect(restored.equals(dark)).toBe(false)
  const check = replay(example(2))
  stepTo(check, 329)
  expect(await snapshot(p)).toEqual(encode(check))
  await scene(p, 6)
  await expect(lens(p)).toContainText('本地 95')
  await expect(lens(p)).toContainText('118/180 台次')
  expect(await snapshot(p)).toEqual(example(6))
  await btn(p, '返回原世界').click()
  await expect(btn(p, '返回原世界')).toHaveCount(0, { timeout: 40000 })
  await expect(p.locator('.mxScenes:not(.mxLive)')).toHaveCount(0)
  await expect(tab(p, '总览')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.getByTestId('tick')).toHaveText('0')
  expect(await snapshot(p)).toEqual(before)
  expect(errors).toEqual([])
})

test('营地材料、八人集结、离营和落地。播放与按事件跳转可以交替使用', async ({ page: p }) => {
  test.setTimeout(180000)
  const errors = await open(p)
  await scene(p, 7)
  await expect(lens(p)).toContainText('立棚')
  await btn(p, '下一次变化').click()
  await expect(p.getByTestId('tick')).toHaveText('68', { timeout: 30000 })
  await expect(lens(p)).toContainText('营地木材 2/3')
  await p.getByLabel('等待的事件').selectOption('turn')
  await btn(p, '下一次变化').click()
  await expect(p.getByTestId('tick')).toHaveText('120', { timeout: 30000 })
  await expect(lens(p)).toContainText('集结 · 8 人')
  await playTo(p, 121, 16, 8)
  expect(await snapshot(p)).toEqual(example(12))
  await expect(lens(p)).toContainText('全员到营')
  await playTo(p, 122, 6, 8)
  await expect(lens(p)).toContainText('远征 · 8 人')
  await btn(p, '回全境').click()
  await btn(p, '下一次变化').click()
  await expect(p.getByTestId('tick')).toHaveText('129', { timeout: 30000 })
  await expect(lens(p)).toContainText('开拓栖霞')
  await expect(lens(p)).toContainText('新村落地 · 8 人')
  const q = replay(example(12))
  stepTo(q, 129)
  expect(await snapshot(p)).toEqual(encode(q))
  await scene(p, 13)
  await btn(p, '跟随远征队').click()
  await expect(lens(p)).toHaveCount(0)
  expect(await snapshot(p)).toEqual(example(13))
  await btn(p, '返回拓殖').click()
  await expect(lens(p)).toContainText('远征 · 8 人')
  await btn(p, '看现场').click()
  await playTo(p, 129, 22, 16)
  await expect(p.getByLabel('观察城市')).toHaveValue('4')
  await expect(lens(p)).toContainText('新村落地 · 8 人')
  expect(await snapshot(p)).toEqual(example(14))
  expect(errors).toEqual([])
})

test('二十四人按名单到营，四艇运送至星野，现场与全部存档一致', async ({ page: p }) => {
  test.setTimeout(150000)
  const errors = await open(p)
  await scene(p, 28)
  await expect(lens(p)).toContainText('集结 · 24 人')
  await expect(lens(p)).toContainText('分批前往营地')
  await expect(lens(p)).toContainText('带粮 131 · 补给 0 · 消耗 24')
  await expect(lens(p)).toContainText('4 艘自航艇')
  await checkBounds(p)
  expect(await snapshot(p)).toEqual(example(28))
  await playTo(p, 441, 16, 8)
  await expect(lens(p)).toContainText('全员到营')
  expect(await snapshot(p)).toEqual(example(29))
  await scene(p, 30)
  await expect(lens(p)).toContainText('渡海')
  await expect(lens(p)).toContainText('余粮 11')
  expect(await snapshot(p)).toEqual(example(30))
  await playTo(p, 447, 22, 8)
  await expect(p.getByLabel('观察城市')).toHaveValue('8')
  await expect(lens(p)).toContainText('云汀 → 星野')
  await expect(lens(p)).toContainText('新村落地 · 24 人')
  expect(await snapshot(p)).toEqual(example(31))
  expect(errors).toEqual([])
})

test('货源切换可比较两期交割、展开订单、查看商埠近景；两条争端路径皆可继续推进', async ({ page: p }) => {
  test.setTimeout(180000)
  const errors = await open(p)
  await scene(p, 18)
  await expect(lens(p)).toContainText('云汀购纤维 · 青岚 → 望舒')
  await expect(p.getByLabel('商路货品')).toHaveValue('纤维')
  await expect(p.locator('.mxLane.mxMain')).toContainText('望舒 → 云汀')
  await expect(p.locator('.mxLane.mxMain')).toContainText('0 → 12')
  await p.locator('.mxScroll summary').filter({ hasText: '笔交货' }).click()
  await expect(p.locator('.mxReceipt')).toHaveCount(5)
  await p.getByLabel('商路货品').selectOption('')
  await btn(p, '下一段实景').click()
  await expect(p.locator('.mxScenes')).toContainText('望舒兴起', { timeout: 30000 })
  await expect(lens(p)).toContainText('商埠易位 · 青岚 → 望舒')
  await p.locator('.mxGenerators summary').filter({ hasText: '跟看在途货物' }).click()
  await p.locator('.mxGenerators button').first().click()
  await expect(lens(p)).toHaveCount(0)
  await btn(p, '返回商路').click()
  await expect(p.getByLabel('观察城市')).toHaveValue('1')
  await btn(p, '看现场').click()
  await expect.poll(() => px(p)).toBeGreaterThan(80)
  expect(await snapshot(p)).toEqual(example(19))
  await scene(p, 22)
  await expect(lens(p)).toContainText('95 → 19 份')
  await scene(p, 23)
  await p.getByLabel('等待的事件').selectOption('turn')
  await btn(p, '下一次变化').click()
  await expect(p.locator('.mxSelected')).toContainText('开始动员', { timeout: 30000 })
  await scene(p, 26)
  await expect(lens(p)).toContainText('调停，符合条件 0/3 季')
  await p.getByLabel('等待的事件').selectOption('turn')
  await btn(p, '下一次变化').click()
  await expect(p.locator('.mxSelected')).toContainText('云汀与青岚和解', { timeout: 30000 })
  expect((await snapshot(p)).actions).toEqual([])
  expect(errors).toEqual([])
})
test('窄屏、横屏和减少动效时可触达选段、地图、步骤与实景返回', async ({ page: p }) => {
  test.setTimeout(140000)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  const errors = await open(p)
  await scene(p, 12)
  for (const [width, height] of [
    [320, 740],
    [375, 812],
    [390, 844],
    [540, 800],
    [768, 1024],
    [812, 375],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
  ]) {
    await p.setViewportSize({ width, height })
    await p.waitForTimeout(230)
    await checkBounds(p)
    await btn(p, '收起详情').click()
    await expect(p.locator('.mxPanel')).toHaveCount(0)
    await btn(p, '展开详情').click()
    await expect(btn(p, '下一次变化')).toBeInViewport()
  }
  expect(await snapshot(p)).toEqual(example(12))
  expect(errors).toEqual([])
})
test('2.13 实档默认不启用，手动升级前自动备份，升级与旧分支可以各自读回', async ({ page: p }) => {
  test.setTimeout(95000)
  const errors = await open(p)
  const old = JSON.parse(readFileSync('scenarios/2.13/01-青岚议政与公学.json', 'utf8'))
  const w = replay(old)
  await load(p, w)
  await expect(btn(p, '全境演变')).toHaveCount(0)
  await btn(p, '存档').click()
  await btn(p, '备份并启用全境演变').click()
  await expect(p.locator('dialog[open]')).toHaveCount(0)
  intervene(w, { power: '启用全境演变', town: 0 })
  expect(await snapshot(p)).toEqual(encode(w))
  advancePhase(w, 24)
  advancePhase(w, 1)
  await playTo(p, w.tick, 1, 8)
  await expect(btn(p, '全境演变')).toBeVisible()
  expect(await snapshot(p)).toEqual(encode(w))
  await btn(p, '存档').click()
  await p.locator('.records').getByRole('button', { name: '读取' }).first().click()
  await expect(p.locator('dialog[open]')).toHaveCount(0)
  expect(await snapshot(p)).toEqual(old)
  expect(errors).toEqual([])
})
