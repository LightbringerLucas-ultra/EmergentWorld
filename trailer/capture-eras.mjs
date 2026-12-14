// Time-lapse capture: import each era save of the same world and film the same street.
//   node trailer/capture-eras.mjs <erasDir> <outDir> [lanes]
import { launchBrowser, newPage, cinema, record, importFile, setRate, play, btn } from './harness.mjs'
import { readdirSync, existsSync, writeFileSync } from 'node:fs'

const [src, out] = process.argv.slice(2, 4)
const lanes = Number(process.argv[4] || 4)
const scale = 4 / 3
const files = readdirSync(src).filter((f) => f.endsWith('.json')).sort()
const queue = files.map((f) => ({ f, id: f.includes('百年') ? 'era-400' : f.replace('.json', '') })).filter((j) => !existsSync(`${out}/${j.id}/done.json`))

async function lane() {
  const browser = await launchBrowser()
  for (;;) {
    const j = queue.shift()
    if (!j) break
    const page = await newPage(browser, { scale })
    try {
      await importFile(page, j.f.startsWith('..') ? `${src}/${j.f}` : `${src}/${j.f}`)
      // Same camera for every era: whole continent, enter 云汀, then the main-street view.
      // Enter 云汀 through the person finder (search by settlement), leave any close-up.
      await btn(page, '寻人').click()
      await page.getByLabel('查找居民').fill('云汀')
      await page.waitForTimeout(400)
      await btn(page, '定位').first().click()
      await page.waitForTimeout(1500)
      for (let i = 0; i < 3 && !(await page.locator('button.streetEntry').count()); i++) {
        await page.keyboard.press('Escape')
        await page.waitForTimeout(600)
      }
      if (!/云汀/.test((await page.locator('.village .vtop b').first().textContent()) ?? '')) throw Error('not in 云汀')
      await page.waitForTimeout(1500)
      const ok = await page.evaluate(() => {
        const b = document.querySelector('button.streetEntry')
        b?.click()
        return !!b
      })
      if (!ok) throw Error('no street entry')
      await page.waitForTimeout(1200)
      await cinema(page)
      await page.waitForTimeout(1200)
      await setRate(page, 1)
      await play(page)
      const frames = await record(page, `${out}/${j.id}`, { seconds: 1.5, scale, label: j.id })
      writeFileSync(`${out}/${j.id}/done.json`, JSON.stringify({ frames }))
      console.log('done', j.id)
    } catch (e) {
      console.log('FAIL', j.id, e.message.split('\n')[0])
    }
    await page.context().close()
  }
  await browser.close()
}
await Promise.all(Array.from({ length: lanes }, () => lane()))
