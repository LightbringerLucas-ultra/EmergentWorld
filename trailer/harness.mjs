// Deterministic footage capture for the trailer.
// The page clock (performance.now + requestAnimationFrame) is virtualised so every
// recorded frame is exactly 1/fps apart, regardless of how long rendering or the
// simulation worker take. The worker still runs the real, unmodified simulation.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'

export const gameUrl = pathToFileURL(resolve('dist/文明涌现.html')).href

const clockScript = () => {
  const realRAF = window.requestAnimationFrame.bind(window)
  const realCAF = window.cancelAnimationFrame.bind(window)
  const realNow = performance.now.bind(performance)
  let virtual = false,
    vnow = 0,
    nextId = 1e7
  const queue = new Map()
  performance.now = () => (virtual ? vnow : realNow())
  window.requestAnimationFrame = (cb) => {
    if (!virtual) return realRAF(cb)
    const id = nextId++
    queue.set(id, cb)
    return id
  }
  window.cancelAnimationFrame = (id) => {
    if (queue.has(id)) queue.delete(id)
    else realCAF(id)
  }
  let pending = 0
  const RealWorker = window.Worker
  window.Worker = class extends RealWorker {
    constructor(...a) {
      super(...a)
      this.addEventListener('message', (e) => {
        if (!e.data || e.data.type !== 'progress') pending = Math.max(0, pending - 1)
      })
    }
    postMessage(...a) {
      pending++
      return super.postMessage(...a)
    }
  }
  window.__vt = {
    start() {
      vnow = realNow()
      virtual = true
    },
    stop() {
      virtual = false
      const q = [...queue.values()]
      queue.clear()
      for (const cb of q) realRAF(cb)
    },
    step(ms) {
      vnow += ms
      const q = [...queue.values()]
      queue.clear()
      for (const cb of q) {
        try {
          cb(vnow)
        } catch (e) {
          console.error(e)
        }
      }
      return q.length
    },
    pending: () => pending,
    resetPending: () => (pending = 0),
  }
}

export const cinemaCss = `
  header, footer.panel, aside, nav.rail { display: none !important; }
  section.workspace { position: fixed !important; inset: 0 !important; padding: 0 !important; margin: 0 !important; display: block !important; }
  div.left, div.stage { position: fixed !important; inset: 0 !important; padding: 0 !important; margin: 0 !important; }
  .map.panel { position: fixed !important; inset: 0 !important; border: 0 !important; border-radius: 0 !important; margin: 0 !important; padding: 0 !important; box-shadow: none !important; }
  .map.panel > .canvas { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; border-radius: 0 !important; }
  .map.panel > :not(.canvas) { visibility: hidden !important; }
  .map.panel > :not(.canvas) * { visibility: hidden !important; }
  dialog, .toast, [role="status"] { visibility: hidden !important; }
`

export async function launchBrowser({ headless = true } = {}) {
  return chromium.launch({
    channel: 'msedge',
    headless,
    args: ['--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  })
}

export async function newPage(browser, { width = 1920, height = 1080, scale = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, acceptDownloads: true })
  await ctx.addInitScript(clockScript)
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.log('[pageerror]', e.message))
  await page.goto(gameUrl)
  await page.getByRole('button', { name: '全境演变', exact: true }).waitFor({ timeout: 90000 })
  await page.waitForTimeout(800)
  return page
}

export async function launch(opts = {}) {
  const browser = await launchBrowser(opts)
  const page = await newPage(browser, opts)
  return { browser, ctx: page.context(), page }
}

export const btn = (p, name) => p.getByRole('button', { name, exact: true })

export async function cinema(p, on = true) {
  if (on) {
    await p.evaluate((css) => {
      let s = document.getElementById('__cinema')
      if (!s) {
        s = document.createElement('style')
        s.id = '__cinema'
        document.head.appendChild(s)
      }
      s.textContent = css
      window.dispatchEvent(new Event('resize'))
    }, cinemaCss)
  } else await p.evaluate(() => document.getElementById('__cinema')?.remove())
}

async function settle(p, limit = 30000) {
  const t0 = Date.now()
  for (;;) {
    const n = await p.evaluate(
      () => new Promise((r) => setTimeout(() => setTimeout(() => r(window.__vt.pending()), 0), 0)),
    )
    if (n === 0) return
    if (Date.now() - t0 > limit) {
      console.log('  settle timeout, pending', n)
      await p.evaluate(() => window.__vt.resetPending())
      return
    }
    await new Promise((r) => setTimeout(r, 3))
  }
}

// Record `seconds` of footage. `each(frameIndex, page)` may move the camera etc.
export async function record(p, dir, { seconds, fps = 30, quality = 90, scale = 1, each, label = '' } = {}) {
  mkdirSync(dir, { recursive: true })
  const cdp = await p.context().newCDPSession(p)
  await p.evaluate(() => window.__vt.start())
  const dt = 1000 / fps
  const frames = Math.round(seconds * fps)
  const t0 = Date.now()
  for (let i = 0; i < frames; i++) {
    if (each) await each(i, p)
    await p.evaluate((ms) => window.__vt.step(ms), dt)
    await settle(p)
    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality,
      clip: { x: 0, y: 0, width: 1920, height: 1080, scale },
    })
    writeFileSync(`${dir}/${String(i).padStart(5, '0')}.jpg`, Buffer.from(data, 'base64'))
    if (i % 90 === 0) console.log(`  ${label} ${i}/${frames} ${((Date.now() - t0) / (i + 1)).toFixed(0)}ms/f`)
  }
  await p.evaluate(() => window.__vt.stop())
  await cdp.detach()
  return frames
}

export async function openMacroScene(p, title) {
  if (!(await p.locator('.macroLens').count())) await btn(p, '全境演变').click()
  await btn(p, '实景选段').click()
  await p.locator('.macroGallery section button').filter({ hasText: title }).first().click()
  await p.waitForTimeout(300)
  await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 240000 })
  await p.waitForTimeout(1000)
}

export async function openCivic(p, title) {
  if (!(await p.getByRole('region', { name: '城镇公事' }).count())) await btn(p, '城镇公事').click()
  await btn(p, '城镇公事实例').click()
  await p.locator('.civicGallery button').filter({ hasText: title }).first().click()
  await p.waitForTimeout(300)
  await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 240000 })
  await p.waitForTimeout(1200)
}

export async function openHistoric(p, label) {
  await btn(p, '新世界').click()
  await p.locator('.samples summary').click()
  await p.locator('.samples button').filter({ hasText: label }).first().click()
  await p.locator('.samples').waitFor({ state: 'detached', timeout: 240000 })
  await p.waitForTimeout(500)
  if (await p.locator('dialog[open]').count()) await p.keyboard.press('Escape')
  await p.waitForTimeout(1200)
}

export async function importFile(p, file) {
  await btn(p, '存档').click()
  await btn(p, '导入').waitFor()
  await p.locator('#import').setInputFiles({
    name: 'scene.json',
    mimeType: 'application/json',
    buffer: readFileSync(file),
  })
  await p.waitForTimeout(300)
  await p.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 240000 })
  await p.waitForTimeout(1200)
}

export async function follow(p, id) {
  await btn(p, '寻人').click()
  await p.getByLabel('查找居民').fill('#' + id)
  await btn(p, '定位').first().click()
  await p.waitForTimeout(1500)
  await p.keyboard.press('Escape').catch(() => {})
}

export async function setRate(p, r) {
  await p.getByLabel('连续倍速').selectOption(String(r), { force: true })
}

const clickText = (p, text) =>
  p.evaluate((t) => {
    const b = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === t)
    b?.click()
    return !!b
  }, text)
export const play = (p) => clickText(p, '播放')
export const pause = (p) => clickText(p, '暂停')

export async function wheel(p, x, y, ticks, dy = -100, gap = 140) {
  await p.mouse.move(x, y)
  for (let i = 0; i < ticks; i++) {
    await p.mouse.wheel(0, dy)
    await p.waitForTimeout(gap)
  }
  await p.waitForTimeout(700)
}
