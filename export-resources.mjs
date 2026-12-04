// Gallery of habitat variants. Does not affect the world or any stored inventory.
import { build } from 'esbuild'
import { chromium } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
const bundle = await build({
  entryPoints: ['src/map/resourceArt.ts'],
  write: false,
  bundle: true,
  format: 'iife',
  globalName: 'Art',
})
const browser = await chromium.launch({
  channel: process.env.CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
})
try {
  const page = await browser.newPage()
  await page.context().setOffline(true)
  await page.addScriptTag({ content: bundle.outputFiles[0].text })
  const png = await page.evaluate(() => {
    const el = document.createElement('canvas')
    el.width = el.height = 160 * 5
    const ctx = el.getContext('2d', { willReadFrequently: true })
    const rows = [['林木'], ['矿石'], ['煤炭'], ['矿石', '煤炭'], ['鱼群']]
    rows.forEach((kinds, y) => {
      for (let x = 0; x < 5; x++) {
        ctx.save()
        ctx.translate(160 * x + 80, 160 * y + 80)
        Art.habitat(
          ctx,
          110 * 256 + 54,
          kinds.map((kind) => ({ kind, before: 16, grew: 0, taken: x * 4, max: 16, after: 16 - x * 4 })),
        )
        ctx.restore()
        const { data } = ctx.getImageData(160 * x, 160 * y, 160, 160)
        let filled = false
        for (let i = 3; i < data.length; i += 4) {
          if (!data[i]) continue
          filled = true
          const cell = i >> 2
          if ([0, 159].includes(cell % 160) || [0, 159].includes(Math.floor(cell / 160)))
            throw Error('图块边界不空白')
        }
        if (!filled) throw Error('空图块')
      }
    })
    return el.toDataURL().split(',')[1]
  })
  await writeFile(process.argv[2] || 'resources.png', Buffer.from(png, 'base64'))
} finally {
  await browser.close()
}
