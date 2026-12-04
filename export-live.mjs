// Export representative animation frames using the actual game drawing functions.
import { build } from 'esbuild'
import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
const bundle = await build({
  write: false,
  format: 'iife',
  bundle: true,
  globalName: 'Live',
  stdin: {
    resolveDir: process.cwd(),
    contents: `
 export {create,step} from './src/core'
 export {defaults} from './src/core/rules'
 export {welcome,farewell,pay,payee} from './src/map/hearthArt'
 export {active,motion} from './src/map/natureTrace'
 export {site} from './src/map/natureLand'
 export {worker} from './src/map/natureCrew'
 export {shoal} from './src/map/natureSea'
`,
  },
})
const browser = await chromium.launch({
  channel: process.env.CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
})
try {
  const page = await browser.newPage()
  await page.context().setOffline(true)
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const src = await page.evaluate(() => {
    const G = Live
    const w = G.create('AURORA-01', { ...G.defaults, living: true })
    const el = document.createElement('canvas')
    el.width = 12 * 192
    el.height = 7 * 192
    const c = el.getContext('2d', { willReadFrequently: true })
    function row(j, paint) {
      for (let i = 0; i < 12; i++) {
        c.save()
        c.translate(i * 192 + 96, j * 192 + 96)
        paint(i / 11)
        c.restore()
      }
    }
    const reach = (t) => {
      while (w.tick < t) G.step(w)
    }
    reach(1)
    ;['伐木', '采矿', '捕鱼'].forEach((k, j) => {
      const a = G.active(w).find((a) => a.log.kind === k)
      row(j, (u) => {
        const f = G.motion(a, 0.28 + 0.4 * u)
        if (k === '捕鱼') G.shoal(c, f.p)
        else G.site(c, a, f.work)
        G.worker(c, a, f, 220, true)
      })
    })
    reach(3)
    const q = w.life.payments.find((q) => q.reason === '街区建造' && q.to.kind === '居民')
    const worker = w.towns[q.to.town].people.alive.find((p) => p.id === q.to.id)
    row(3, (u) => {
      c.translate(-14, 0)
      G.payee(c, undefined, q.from, -1, u)
      c.translate(27, 0)
      G.payee(c, worker, q.to, 1, u)
      c.translate(-27, 0)
      G.pay(c, 27, 0, q.amount, true, u)
    })
    reach(4)
    row(4, (u) => G.welcome(c, w.life.births[0], u))
    reach(60)
    const death = w.life.deaths.find((d) => d.person.id === 289)
    row(5, (u) => G.farewell(c, death, u))
    reach(121)
    const trade = G.active(w).find((a) => a.log.kind === '海贸')
    row(6, (u) => G.worker(c, trade, G.motion(trade, 0.2 + u * 0.6), 220, true))
    const { data } = c.getImageData(0, 0, el.width, el.height)
    const filled = new Set()
    for (let i = 0; i < el.width * el.height; i++) {
      if (!data[i * 4 + 3]) continue
      const x = i % el.width,
        y = Math.floor(i / el.width)
      if ([0, 191].includes(x % 192) || [0, 191].includes(y % 192)) throw Error('图块边界不空白')
      filled.add(Math.floor(x / 192) + Math.floor(y / 192) * 12)
    }
    if (filled.size !== 84) throw Error('素材帧缺失')
    return el.toDataURL()
  })
  await writeFile(process.argv[2] || 'atlas.png', Buffer.from(src.split(',')[1], 'base64'))
} finally {
  await browser.close()
}
