import { chromium, firefox } from '@playwright/test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { cpus, platform, release } from 'node:os'
import { pathToFileURL } from 'node:url'

const file = process.env.GAME_FILE || 'dist/文明涌现.html'
const channel = process.env.BROWSER_CHANNEL || 'msedge'
const quick = process.argv.includes('--quick')
const viewport = { width: 1440, height: 900 }
const settle = quick ? 400 : 2100
const duration = quick ? 700 : 5000
const trials = quick ? 4 : 20
const digest = () => createHash('sha256').update(readFileSync(file)).digest('hex')
const sha256 = digest()
const browser = await (channel === 'firefox' ? firefox.launch() : chromium.launch({ channel }))
const rounded = (v) => +v.toFixed(2)
function summary(values) {
  values = values.slice().sort((a, b) => a - b)
  return {
    p50: rounded(values[Math.ceil(0.5 * values.length) - 1]),
    p95: rounded(values[Math.ceil(0.95 * values.length) - 1]),
    max: rounded(values[values.length - 1]),
  }
}
// Phaser 3.90 CanvasRenderer.preRender clears the entire canvas once. Probe
// only that operation on the visible world canvas. No frame reads, extra
// render passes, requestAnimationFrame counters or simulation instrumentation.
function probe() {
  const stats = (window.stats = {
    frames: [],
    interactions: [],
    active: false,
    last: null,
    px: 0,
    input: null,
  })
  document.addEventListener(
    'input',
    (e) => {
      if (e.isTrusted && e.target.matches('[aria-label="地图缩放"]'))
        stats.input = { start: performance.now(), before: stats.px }
    },
    true,
  )
  const proto = CanvasRenderingContext2D.prototype
  const original = proto.clearRect
  proto.clearRect = function (x, y, w, h) {
    const canvas = this.canvas
    if (
      x === 0 &&
      y === 0 &&
      w === canvas.width &&
      h === canvas.height &&
      canvas.isConnected &&
      canvas.getAttribute('aria-label')?.startsWith('大陆地图')
    ) {
      const start = performance.now()
      queueMicrotask(() => {
        const end = performance.now()
        const px = Number(document.querySelector('output[data-px]')?.dataset.px)
        if (!Number.isFinite(px)) return
        stats.px = px
        stats.last = { start, end, px, width: w, height: h }
        if (stats.active) stats.frames.push(stats.last)
        if (stats.input && px !== stats.input.before && start >= stats.input.start) {
          stats.interactions.push(end - stats.input.start)
          stats.input = null
        }
      })
    }
    return original.call(this, x, y, w, h)
  }
}
async function run(start) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1, reducedMotion: 'no-preference' })
  await context.setOffline(true)
  const p = await context.newPage()
  const faults = []
  p.on('pageerror', (e) => faults.push(String(e)))
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) faults.push(r.url())
  })
  await p.addInitScript(probe)
  const button = (name) => p.getByRole('button', { name, exact: true })
  const slider = p.getByLabel('地图缩放')
  const check = async (fn, value) => p.waitForFunction(fn, value, { timeout: 12000 })
  await p.goto(pathToFileURL(file).href)
  if (start === 10000) {
    await button('新世界').click()
    await p.locator('#seed').fill('AURORA-01')
    await p.getByLabel('人口上限').selectOption('10000')
    await p.getByLabel('初始人口').selectOption('10000')
    await button('生成大陆').click()
    await p.locator('.metrics').filter({ hasText: '10,000' }).waitFor()
  }
  await button('下一季').click()
  await check(() => document.querySelector('[data-testid=tick]')?.textContent === '1' && window.stats.last)
  await p.locator('[title="复位视角"]').click()
  await check(() => document.querySelector('[aria-label="地图缩放"]').value === '0' && window.stats.px < 12)
  const fit = await p.evaluate(() => window.stats.px)
  const level = async (target) => {
    // React receives the range's normal input event for setup. Timed probes use
    // trusted keyboard input and start counting inside the page, not the driver.
    const value = Math.ceil((1000 * Math.log(target / fit)) / Math.log(700 / fit))
    await slider.evaluate((el, value) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(value))
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, value)
    await check((t) => Math.abs(window.stats.px / t - 1) < 0.009, target)
  }
  const sample = async (scene) => {
    await p.waitForTimeout(settle)
    const frames = await p.evaluate(async (duration) => {
      const s = window.stats
      s.frames = []
      s.interactions = []
      s.active = true
      await new Promise((resolve) => setTimeout(resolve, duration))
      s.active = false
      return s.frames
    }, duration)
    assert(frames.length >= 3, 'Missing active Phaser frames')
    const { width, height, px } = frames[0]
    assert(
      frames.every((f) => Math.abs(f.px - px) < 0.01),
      'Unsettled camera',
    )
    await p.evaluate(() => {
      window.stats.frames = []
      window.stats.active = true
    })
    for (let n = 0; n < trials; n++) {
      await slider.press(n % 2 ? 'ArrowLeft' : 'ArrowRight')
      await check((i) => window.stats.interactions.length === i + 1, n)
      await p.waitForTimeout((17 * n) % 47)
    }
    const { interactions, live } = await p.evaluate(() => {
      window.stats.active = false
      return { interactions: window.stats.interactions, live: window.stats.frames }
    })
    const interactiveFps = rounded((1000 * (live.length - 1)) / (live.at(-1).start - live[0].start))
    const gaps = frames.slice(1).map((f, i) => f.start - frames[i].start)
    const fps = rounded((1000 * gaps.length) / (frames.at(-1).start - frames[0].start))
    const output = {
      start,
      scene,
      px: rounded(px),
      canvas: [width, height],
      frames: frames.length,
      fps,
      interactiveFps,
      gapMs: summary(gaps),
      drawMs: summary(frames.map((f) => f.end - f.start)),
      feedbackMs: summary(interactions),
    }
    console.log(JSON.stringify(output))
    assert.deepEqual(faults, [])
  }
  await sample('大陆')
  await button('小镇').click()
  await check(() => window.stats.px >= 80)
  const street = await p.evaluate(() => window.stats.px)
  await level(25)
  await sample('区域')
  await level(street)
  await sample('街区')
  const residents = p.getByLabel('选择居民或地点')
  await residents.selectOption(await residents.locator('option[value^="r-"]').first().getAttribute('value'))
  await level(450)
  await sample('居民')
  assert.equal(await p.getByTestId('tick').innerText(), '1')
  await context.close()
}
try {
  console.log(
    JSON.stringify({
      sha256,
      channel,
      browser: browser.version(),
      cpu: cpus()[0].model,
      platform: platform() + ' ' + release(),
      node: process.version,
      viewport,
      dpr: 1,
      settle,
      duration,
      trials,
    }),
  )
  for (const start of [100, 10000]) await run(start)
  assert.equal(digest(), sha256, 'Game file changed during measurement')
} finally {
  await browser.close()
}
