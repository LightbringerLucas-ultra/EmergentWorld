import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const game = pathToFileURL(resolve(process.argv[2] || 'dist/文明涌现.html')).href
const population = Number(process.argv[3] || 10000)
const endOfRun = Number(process.argv[4] || 34)
if (!Number.isSafeInteger(endOfRun) || endOfRun <= 9) throw Error('结束刻须大于9')
const savedWorld = process.argv[5]
const chosenPerson = process.argv[6] ? Number(process.argv[6]) : undefined
if (savedWorld && !Number.isSafeInteger(chosenPerson)) throw Error('从存档测速需提供要跟随的居民号')
const browser = await chromium.launch({ channel: 'msedge' })
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  await page.context().setOffline(true)
  await page.goto(game)
  const button = (name) => page.getByRole('button', { name, exact: true })
  if (savedWorld) {
    await button('存档').click()
    await page.waitForFunction(() => !document.getElementById('import')?.disabled)
    await page.locator('#import').setInputFiles(resolve(savedWorld))
    await page.locator('dialog[open]').waitFor({state:'hidden',timeout:90000}).catch(async error => {
      throw Error((await page.locator('body').innerText()).slice(-2500), { cause: error })
    })
  } else if (population === 10000) {
    await button('新世界').click()
    await page.getByText(/高级设置 · 人口/).click()
    await page.locator('#seed').fill('AURORA-01')
    await page.getByLabel('人口上限').selectOption('10000')
    await page.getByLabel('初始人口').selectOption('10000')
    await button('生成大陆').click()
    await page.locator('dialog[open]').waitFor({ state: 'hidden' })
  }
  const person = chosenPerson ?? (population === 10000 ? 79968 : 736)
  await button('寻人').click()
  await page.getByLabel('查找居民').fill('#' + person)
  await button('定位').first().click()
  const canvas = page.locator('[data-follow="' + person + '"]')
  await canvas.waitFor()
  await page.waitForTimeout(700)
  const px = Number(await page.locator('.tools output').getAttribute('data-px'))
  console.log('Edge', browser.version(), '人口', population, '居民', person, '像素/格', px)
  const offset = savedWorld ? Number(await canvas.getAttribute('data-clock')) : 0
  for (const [speed, end] of [
    [1, offset+9],
    [16, offset+endOfRun],
  ]) {
    await page.getByLabel('连续倍速').selectOption(String(speed))
    const results = await canvas.evaluate(
      (canvas, end) =>
        new Promise((resolve, reject) => {
          const samples = []
          const read = () => {
            const d = canvas.dataset
            return [Number(d.clock), ...d.location.split(',').map(Number), performance.now()]
          }
          samples.push(read())
          const stop = setTimeout(() => {
            observer.disconnect()
            reject(Error('播放超时'))
          }, 90000)
          const observer = new MutationObserver(() => {
            const r = read()
            if (r[0] === samples.at(-1)[0]) return
            samples.push(r)
            if (r[0] < end) return
            clearTimeout(stop)
            observer.disconnect()
            const button = [...document.querySelectorAll('button')].find(
              (b) => b.textContent.trim() === '暂停',
            )
            button.click()
            resolve(samples)
          })
          observer.observe(canvas, { attributes: true, attributeFilter: ['data-clock'] })
          document.querySelectorAll('button').forEach((b) => {
            if (b.textContent.trim() === '播放') b.click()
          })
        }),
      end,
    )
    const [first, last] = [results[0], results.at(-1)]
    const ms = last[3] - first[3],
      intervals = []
    const crossings = []
    let seam, maxClock = 0
    for (let i = 1; i < results.length; i++) {
      const [a, x, y, prev] = results[i - 1],
        [b, u, v, now] = results[i]
      intervals.push(now - prev)
      maxClock = Math.max(maxClock, b - a)
      if (b < a) throw Error('世界时钟倒退')
      if (Math.floor(a/24) !== Math.floor(b/24)) {
        const distance = Math.hypot(x - u, y - v)
        crossings.push({ clock: b, tiles: distance, span: b - a })
        seam ??= distance
      }
    }
    intervals.sort((a, b) => a - b)
    console.log(
      JSON.stringify({
        speed,
        seconds: ms / 1000,
        actual: ((last[0] - first[0]) * 650) / ms,
        movementSamples: intervals.length,
        intervalP95ms: intervals[Math.ceil(intervals.length * 0.95) - 1],
        maxClock,
        seasonTiles: seam,
        crossings,
      }),
    )
  }
} finally {
  await browser.close()
}
