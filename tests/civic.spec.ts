import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { advancePhase, replay, step } from '../src/core'
import { encode } from '../src/core/rules'
import { civicCases } from '../src/civicSamples'
import { civicEvents } from '../src/civicEvents'
import { civicSpace, civicLayout, localBoards } from '../src/map/civicLayout'
import { cityPlan } from '../src/map/cityPlan'
import { btn, playTo, snapshot } from './seasonControl'

const file = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
const sample = (n: number) =>
  JSON.parse(
    readFileSync('scenarios/2.13/' + String(n).padStart(2, '0') + '-' + civicCases[n - 1].title + '.json', 'utf8'),
  )
async function offline(p: Page) {
  const issues: string[] = []
  p.on('request', (req) => {
    if (/^https?:/.test(req.url())) issues.push(req.url())
  })
  p.on('pageerror', (e) => issues.push(e.message))
  p.on('console', (log) => {
    if (log.type() === 'error') issues.push(log.text().slice(0, 200))
  })
  await p.context().setOffline(true)
  await p.goto(file)
  await expect(btn(p, '城镇公事')).toBeVisible()
  return issues
}
const panel = (p: Page) => p.getByRole('region', { name: '城镇公事' })
const choose = (p: Page, kind: string) => p.locator('.civicList button').filter({ hasText: kind }).first().click()
async function scene(p: Page, n: number) {
  if (!(await panel(p).count())) await btn(p, '城镇公事').click()
  await btn(p, '城镇公事实例').click()
  const c = civicCases[n - 1]
  await p.locator('.civicGallery button').filter({ hasText: c.title }).click()
  await expect(p.locator('dialog[open]')).toHaveCount(0, { timeout: 26000 })
  await expect(panel(p)).toBeVisible()
  await expect(p.getByTestId('phase')).toHaveText(String(c.phase ?? 22))
  await expect(p.getByLabel('选择城镇', { exact: true })).toHaveValue(String(c.town))
  await expect(btn(p, c.level === '现场' ? '近看现场' : c.level)).toHaveAttribute('aria-pressed', 'true')
}
test('城镇公事从全境定位到学堂，重看不推进世界，原进度可以恢复', async ({ page: p }) => {
  const issues = await offline(p)
  const original = await snapshot(p)
  await btn(p, '城镇公事').click()
  await expect(panel(p)).toContainText('城镇储粮')
  await btn(p, '议政').click()
  await expect(panel(p)).toContainText('暂无议政记录')
  await btn(p, '快进至下轮表决').click()
  await expect(panel(p)).toContainText('居民议政')
  await expect(p.getByTestId('tick')).toHaveText('4')
  const advanced = await snapshot(p)
  expect(advanced.digest).not.toBe(original.digest)
  await scene(p, 1)
  await expect(p.locator('.civicVotes b')).toHaveText(['3 票', '6 票', '7 票', '4 票'])
  await choose(p, '公学开课')
  await btn(p, '近看现场').click()
  await expect(p.locator('.civicTitle')).toContainText('知识 +2')
  await btn(p, '重看动作').click()
  const a = await p.locator('.canvas canvas').first().screenshot()
  await p.waitForTimeout(1200)
  const b = await p.locator('.canvas canvas').first().screenshot()
  expect(a.equals(b)).toBe(false)
  expect((await snapshot(p)).digest).toBe(sample(1).digest)
  await scene(p, 5)
  await expect(p.locator('.civicTitle')).toContainText('缺少纤维')
  await choose(p, '议决开办公学')
  await expect(panel(p)).toContainText('最高票并列')
  await expect(p.locator('.civicVotes b')).toHaveText(['0 票', '2 票', '3 票', '3 票'])
  await btn(p, '城镇公事实例').click()
  await btn(p, '返回原世界').click()
  await expect(panel(p)).toContainText('居民议政')
  expect((await snapshot(p)).digest).toBe(advanced.digest)
  await p.keyboard.press('Escape')
  await expect(btn(p, '城镇公事')).toBeVisible()
  expect(issues).toEqual([])
})
test('缺粮、转入公仓、重新配给严格分期，两城粮援能走到两端', async ({ page: p }) => {
  const issues = await offline(p)
  await scene(p, 4)
  await expect(p.locator('.civicTitle')).toContainText('青岚 → 栖霞  7 份')
  await p.locator('.civicOther').click()
  await expect(p.getByLabel('选择城镇', { exact: true })).toHaveValue('2')
  await p.locator('.civicOther').click()
  await expect(p.getByLabel('选择城镇', { exact: true })).toHaveValue('4')
  await choose(p, '分会成立')
  await expect(p.locator('.civicTitle')).toContainText('树灵分会成立')
  await scene(p, 6)
  const w = replay(sample(6))
  await expect(panel(p)).toContainText('11 人缺粮')
  await expect(panel(p)).not.toContainText('开仓 107')
  await playTo(p, 184, 22, 1)
  advancePhase(w, 22)
  await choose(p, '开仓 107')
  await expect(p.locator('.civicTitle')).toContainText('义仓 → 公仓')
  await expect(panel(p)).toContainText('107 → 0')
  expect((await snapshot(p)).digest).toBe(encode(w).digest)
  await btn(p, '民生').click()
  await btn(p, '快进至下次配给').click()
  await expect(p.locator('.civicTitle')).toContainText('116 / 116 人')
  await expect(panel(p)).toContainText('恢复足额配给')
  step(w)
  step(w)
  expect((await snapshot(p)).digest).toBe(encode(w).digest)
  expect(issues).toEqual([])
})

test('全部公事实例可离线重演，现场及分城投票和内核一致', async ({ page: p }) => {
  test.setTimeout(240000)
  const issues = await offline(p)
  await btn(p, '新世界').click()
  await btn(p, '城镇公事实例').click()
  await expect(p.locator('.civicGallery section button')).toHaveCount(civicCases.length)
  await btn(p, '关闭').click()
  for (let n = 1; n <= civicCases.length; n++) {
    await scene(p, n)
    const c = civicCases[n - 1],
      data = sample(n)
    const action = civicEvents(replay(data)).find((e) => e.town === c.town && e.kind === c.kind)!
    await expect(p.locator('.civicTitle')).toContainText(action.title)
    await expect(p.locator('.civicTitle')).toContainText(action.value)
    if (c.title === '晨星独立公投') await expect(p.locator('.civicVotes b')).toHaveText(['16 票', '8 票'])
    expect((await snapshot(p)).digest).toBe(data.digest)
  }
  await scene(p, 17)
  await expect(p.locator('.civicVotes b')).toHaveText(['103 票', '17 票'])
  await p.locator('.civicLinks button').filter({ hasText: '望舒' }).click()
  await expect(p.getByLabel('选择城镇', { exact: true })).toHaveValue('1')
  await expect(p.locator('.civicTitle')).toContainText('留在原国家')
  await expect(p.locator('.civicVotes b')).toHaveText(['2 票', '97 票'])
  expect(issues).toEqual([])
})

test('万人连续世界中全境配给等于四城合计，四城分别表决，切换城镇不改动存档', async ({ page: p }) => {
  const issues = await offline(p)
  await scene(p, 23)
  await expect(p.locator('.civicTitle')).toContainText('2500 / 2500 人')
  await btn(p, '全境').click()
  await expect(p.locator('.civicTotals')).toHaveText('本季已结算 4 城 · 10000 人领粮 · 0 人缺粮')
  const towns = p.getByLabel('选择城镇', { exact: true })
  const choices = p.getByLabel('选择公事', { exact: true })
  const data = sample(23)
  const w = replay(data)
  expect(w.setup.start).toBe(10000)
  for (const t of w.towns.filter((town) => town.pop)) {
    await towns.selectOption(String(t.id))
    await choices.selectOption({ label: '4 季 · 分发口粮' })
    await expect(p.locator('.civicTitle')).toContainText('2500 / 2500 人')
  }
  await btn(p, '议政').click()
  await expect(p.locator('.civicTotals')).toContainText('4 城表决')
  const votes = civicEvents(w).filter((a) => a.kind === '议政' && a.tick === w.tick)
  expect(votes).toHaveLength(4)
  for (const e of votes) {
    await towns.selectOption(String(e.town))
    await choices.selectOption(e.key)
    expect(e.counts!.reduce((s, n) => s + n, 0)).toBe(2000)
    await expect(p.locator('.civicVotes b')).toHaveText(e.counts!.map((n) => n + ' 票'))
  }
  expect(await snapshot(p)).toEqual(data)
  expect(issues).toEqual([])
})
test('窄屏、矮屏、横屏和减少动态效果时可在地图分步查看', async ({ page: p }) => {
  const issues = await offline(p)
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await scene(p, 7)
  for (const [width, height] of [
    [320, 649],
    [390, 844],
    [620, 710],
    [568, 320],
    [667, 375],
    [720, 420],
    [844, 390],
    [874, 604],
    [1280, 720],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height })
    await btn(p, '全境').click()
    await btn(p, '城内').click()
    await btn(p, '近看现场').click()
    await expect(btn(p, '起始')).toBeInViewport()
    await btn(p, '起始').click()
    await btn(p, '过程').click()
    await btn(p, '结果').click()
    if (await btn(p, '详情').isVisible()) {
      await btn(p, '详情').click()
      await expect(panel(p)).toContainText('107 → 0')
      await btn(p, '收起').click()
    }
    const failure = await p.evaluate(() => {
      const all = [
        '.civicTopics button',
        '.civicNav button',
        '.civicActions button',
        '.civicSelect select',
        '.civicSelect button',
        'footer button',
        'footer select',
      ].join(',')
      return [...document.querySelectorAll<HTMLElement>(all)]
        .filter((el) => {
          const b = el.getBoundingClientRect()
          if (!b.width) return false
          const match = document.elementFromPoint(b.x + b.width * 0.5, b.y + b.height * 0.5)
          return b.x < 0 || b.right > innerWidth || b.y < 0 || b.bottom > innerHeight || !el.contains(match)
        })
        .map((el) => el.innerText)
    })
    expect(failure, '窗口宽度 ' + width).toEqual([])
  }
  expect(issues).toEqual([])
})

test('从公事实例导入原始 2.12 百年存档，经典规则不添加公事入口', async ({ page: p }) => {
  const issues = await offline(p)
  await scene(p, 1)
  const path = 'scenarios/2.12/05-百年云汀.json'
  const old = JSON.parse(readFileSync(path, 'utf8'))
  await btn(p, '存档').click()
  await expect(btn(p, '导入')).toBeEnabled()
  await p.locator('#import').setInputFiles(path)
  await expect(p.locator('dialog[open]')).toHaveCount(0, { timeout: 40000 })
  await expect(p.getByTestId('phase')).toHaveText(String(old.phase ?? 24))
  await btn(p, '城镇公事').click()
  await expect(panel(p)).toContainText('公仓')
  expect(await snapshot(p)).toEqual(old)
  await p.goto(file + '?classic=1')
  await expect(btn(p, '开始')).toBeVisible()
  await expect(btn(p, '城镇公事')).toHaveCount(0)
  expect(issues).toEqual([])
})

test('沿选中公事快进，在同一世界跟完救济、两次复核与首班跨星航行', async ({ page: p }) => {
  test.setTimeout(95000)
  const issues = await offline(p)
  const title = p.locator('.civicTitle')
  await scene(p, 6)
  await btn(p, '快进至本季结算').click()
  await expect(title).toContainText('开仓济急')
  await expect(p.locator('.civicStock')).toContainText('6 → 113')
  await btn(p, '快进至下次配给').click()
  await expect(title).toContainText('116 / 116 人')
  await p.locator('.civicLinks button').filter({ hasText: '11 人缺粮' }).click()
  await expect(title).toContainText('105 / 116 人')
  await p.locator('.civicLinks button').filter({ hasText: '口粮补足' }).click()
  await expect(title).toContainText('116 / 116 人')
  expect(await p.locator('.civicBody').evaluate((el) => el.scrollTop)).toBe(0)
  await scene(p, 10)
  await btn(p, '快进至下次施工').click()
  await expect(title).toContainText('3 / 4 季')
  await btn(p, '快进至下次施工').click()
  await expect(title).toContainText('9 / 60')
  await scene(p, 12)
  await btn(p, '快进至航程中点').click()
  await expect(title).toContainText('6 / 12 季')
  await expect(panel(p).getByRole('progressbar')).toHaveAttribute('value', '0.5')
  await btn(p, '快进至到港季').click()
  await expect(title).toContainText('20 人抵达')
  await expect(panel(p)).toContainText('建成曙港')
  await expect(p.locator('.civicList')).toContainText('星贸启航')
  await scene(p, 13)
  await btn(p, '快进至下季进展').click()
  await expect(panel(p)).toContainText('3/4')
  await btn(p, '快进至期满复核').click()
  await expect(title).toContainText('已撤回')
  await scene(p, 16)
  await btn(p, '快进至下季进展').click()
  await expect(panel(p)).toContainText('3/4')
  await btn(p, '快进至期满复核').click()
  await expect(title).toContainText('累计离世 57 人')
  expect(issues).toEqual([])
})

test('直接点击两端的地图标记，然后在城内点广场上的议案', async ({ page: p }) => {
  const issues = await offline(p)
  await scene(p, 4)
  const w = replay(sample(4))
  const canvas = p.locator('.canvas canvas').first()
  const { width, height } = await canvas.evaluate((el) => ({ width: el.clientWidth, height: el.clientHeight }))
  const space = civicSpace(width, height)
  const cx = space.x + space.w / 2,
    cy = space.y + space.h / 2
  const px = async () => Number(await p.locator('.lens output').getAttribute('data-px'))
  const mid = (a: number[]) => 0.5 * (Math.min(...a) + Math.max(...a))
  const x = mid(w.towns.map((t) => t.x)),
    y = mid(w.towns.map((t) => t.y))
  const pool = civicEvents(w)
  const focus = pool.find((a) => a.kind === '粮援' && a.town === 4)!
  await expect.poll(px).toBeLessThan(25)
  const scale = await px()
  const marks = civicLayout(
    w.towns,
    pool,
    focus,
    (t) => ({ x: cx + (t.x - x) * scale, y: cy + (t.y - y) * scale }),
    width,
    height,
    scale,
  )
  const donor = marks.find((m) => m.town === 2)!.box!
  await canvas.click({ position: { x: donor.x + donor.w * 0.5, y: donor.y + donor.h * 0.5 } })
  await expect(p.getByLabel('选择城镇', { exact: true })).toHaveValue('2')
  await btn(p, '全境').click()
  await expect.poll(px).toBeLessThan(25)
  const card = marks.find((m) => m.town === 4)!.box!
  await canvas.click({ position: { x: card.x + card.w * 0.5, y: card.y + card.h * 0.5 } })
  await expect(btn(p, '城内')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(px).toBeGreaterThan(32)
  const size = await px(),
    plan = cityPlan(w, w.towns[4])
  const hubs = [2, 4, 5, 8, 10].map((j) => plan.hubs[j])
  const sx = mid(hubs.map((v) => v.x)),
    sy = mid(hubs.map((v) => v.y))
  const groups = localBoards(
    pool,
    4,
    focus,
    (i) => ({ x: cx + (plan.hubs[i].x - sx) * size, y: cy + (plan.hubs[i].y - sy + 0.18) * size }),
    space,
    size,
  )
  const square = groups.find((q) => q.site === 5)!
  const b = square.bounds!,
    line = square.events.findIndex((r) => r.kind === '议政')
  expect(line).toBeGreaterThanOrEqual(0)
  await canvas.click({
    position: { x: b.x + b.w * 0.5, y: b.y + 4 + ((b.h - 8) * (line + 0.5)) / square.events.length },
  })
  await expect(btn(p, '近看现场')).toHaveAttribute('aria-pressed', 'true')
  await expect(panel(p)).toContainText('最高票并列')
  expect((await snapshot(p)).digest).toBe(sample(4).digest)
  expect(issues).toEqual([])
})

test('跟随一名正在交货的居民，未领粮记录不抢占运输，下一季按当季重新核对', async ({ page: p }) => {
  const issues = await offline(p)
  for (const n of [6, 8]) {
    await scene(p, n)
    await btn(p, '退出城镇公事').click()
    await btn(p, '寻人').click()
    await p.getByLabel('查找居民').fill('#2434')
    await btn(p, '定位').click()
    await expect(p.locator('.vname')).toContainText('#2434')
    const detail = btn(p, '详情')
    if (await detail.count()) await detail.first().click()
    await expect(p.locator('.vpanel')).toContainText(n === 6 ? '未领到口粮' : '刻领到口粮')
    if (n === 6) await expect(p.locator('.routeLabel')).toContainText(/仓|队|行/)
    expect((await snapshot(p)).digest).toBe(sample(n).digest)
  }
  expect(issues).toEqual([])
})

// Read the text coordinates painted by the game. This avoids hard-coded
// screen coordinates, and exercises the public entry outside the atlas.
test('普通地图的城名旁可直接点拨粮、开仓、星港和公投，四次查看均保留原档', async ({ page: p }) => {
  test.setTimeout(120000)
  await p.addInitScript(() => {
    const fill = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (label, x, y, maxWidth) {
      const canvas = this.canvas
      if (
        canvas.isConnected &&
        canvas.closest('.canvas') &&
        /^(拨粮 7 份|开仓 107 份|星港建设 2\/4|公投已通过)$/.test(label)
      ) {
        const pos = this.getTransform().transformPoint(new DOMPoint(x, y))
        canvas.dataset.painted = JSON.stringify({
          text: label,
          x: (pos.x * canvas.clientWidth) / canvas.width,
          y: (pos.y * canvas.clientHeight) / canvas.height,
        })
      }
      if (maxWidth === undefined) fill.call(this, label, x, y)
      else fill.call(this, label, x, y, maxWidth)
    }
  })
  const issues = await offline(p)
  const canvas = p.locator('.canvas canvas').first()
  for (const [n, label, title] of [
    [4, '拨粮 7 份', '国内粮援'],
    [7, '开仓 107 份', '开仓济急'],
    [10, '星港建设 2/4', '星港建设'],
    [17, '公投已通过', '独立公投已通过'],
  ] as const) {
    await scene(p, n)
    await btn(p, '近看现场').click()
    await expect
      .poll(async () => Number(await p.locator('.lens output').getAttribute('data-px')))
      .toBeGreaterThan(100)
    await canvas.evaluate((el) => el.removeAttribute('data-painted'))
    await p.getByTitle('复位视角', { exact: true }).click()
    await expect(panel(p)).toHaveCount(0)
    await expect.poll(async () => JSON.parse((await canvas.getAttribute('data-painted')) || '{}').text).toBe(label)
    const { x, y } = JSON.parse((await canvas.getAttribute('data-painted'))!)
    await canvas.click({ position: { x: x + 7, y } })
    await expect(p.locator('.civicTitle')).toContainText(title)
    await expect(btn(p, '近看现场')).toHaveAttribute('aria-pressed', 'true')
    expect(await snapshot(p)).toEqual(sample(n))
  }
  expect(issues).toEqual([])
})

test('从操作说明进入实例，跨季保存后可回到原世界，再从本机读回救济记录', async ({ page: p }) => {
  const issues = await offline(p)
  const old = await snapshot(p)
  await btn(p, '工具与设置').click()
  await btn(p, '说明').click()
  const dialog = p.locator('dialog[open]')
  await expect(dialog).toContainText('返回原世界')
  await expect(dialog).toContainText('v2.15')
  await expect(dialog).toContainText('粮情')
  await expect(dialog).toContainText('矿源')
  await btn(p, '查看公事实例').click()
  await dialog.getByRole('button', { name: /青岚配给不足/ }).click()
  await expect(panel(p)).toContainText('11 人缺粮', { timeout: 20000 })
  await btn(p, '快进至本季结算').click()
  await expect(p.locator('.civicStock')).toContainText('6 → 113')
  await btn(p, '快进至下次配给').click()
  await expect(p.locator('.civicTitle')).toContainText('116 / 116 人')
  const after = await snapshot(p)
  await btn(p, '保存').click()
  await expect(p.getByRole('status')).toContainText('已保存')
  await btn(p, '城镇公事实例').click()
  await btn(p, '返回原世界').click()
  await expect(dialog).toHaveCount(0)
  expect(await snapshot(p)).toEqual(old)
  await p.reload()
  await btn(p, '存档').click()
  await expect(dialog).toContainText('2.0–2.15')
  await btn(p, '读取').click()
  await expect(dialog).toHaveCount(0)
  await btn(p, '城镇公事').click()
  await p.getByLabel('选择城镇', { exact: true }).selectOption('2')
  const activities = p.getByLabel('选择公事', { exact: true })
  await activities.selectOption({ label: '185 季 · 口粮补足' })
  await expect(p.locator('.civicTitle')).toContainText('116 / 116 人')
  await p.locator('.civicLinks button').filter({ hasText: '11 人缺粮' }).click()
  await expect(p.locator('.civicTitle')).toContainText('105 / 116 人')
  expect(await snapshot(p)).toEqual(after)
  expect(issues).toEqual([])
})
