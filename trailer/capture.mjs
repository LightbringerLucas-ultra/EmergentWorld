// Capture trailer footage: node trailer/capture.mjs <outDir> [lanes] [idFilter...]
import { launchBrowser, newPage, cinema, record, openMacroScene, openCivic, openHistoric, importFile, follow } from './harness.mjs'
import { shots } from './shots.mjs'
import { existsSync, rmSync, writeFileSync } from 'node:fs'

const out = process.argv[2]
const lanes = Number(process.argv[3] || 3)
const filters = process.argv.slice(4)
const scale = Number(process.env.SCALE || 4 / 3)
const force = !!process.env.FORCE
const queue = shots.filter(
  (s) =>
    (!filters.length || filters.some((f) => s.id.startsWith(f))) &&
    (force || !existsSync(`${out}/${s.id}/done.json`)),
)
console.log('shots:', queue.map((s) => s.id).join(' '))

async function open(p, o) {
  if (o.kind === 'macro') await openMacroScene(p, o.title)
  else if (o.kind === 'civic') await openCivic(p, o.title)
  else if (o.kind === 'hist') await openHistoric(p, o.label)
  else if (o.kind === 'file') {
    await importFile(p, o.file)
    if (o.follow) await follow(p, o.follow)
  }
}

async function lane(n) {
  const browser = await launchBrowser()
  for (;;) {
    const s = queue.shift()
    if (!s) break
    const dir = `${out}/${s.id}`
    for (let attempt = 0; attempt < 2; attempt++) {
      let page
      try {
        if (existsSync(dir)) rmSync(dir, { recursive: true, force: true })
        const t0 = Date.now()
        page = await newPage(browser, { scale })
        await open(page, s.open)
        await cinema(page)
        await page.waitForTimeout(600)
        if (s.prep) await s.prep(page)
        const frames = await record(page, dir, { seconds: s.seconds, scale, each: s.each, label: s.id })
        writeFileSync(`${dir}/done.json`, JSON.stringify({ frames, ms: Date.now() - t0 }))
        console.log(`done ${s.id} ${frames}f ${((Date.now() - t0) / 1000).toFixed(0)}s`)
        await page.context().close()
        break
      } catch (e) {
        console.log(`FAIL ${s.id} attempt ${attempt}: ${e.message.split('\n')[0]}`)
        await page?.context().close().catch(() => {})
      }
    }
  }
  await browser.close()
}
await Promise.all(Array.from({ length: lanes }, (_, i) => lane(i)))
console.log('all done')
