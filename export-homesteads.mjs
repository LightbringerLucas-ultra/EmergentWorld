import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { build } from 'esbuild'

const bundle = await build({
  write: false, bundle: true, format: 'iife', globalName: 'HomesteadGame',
  stdin: {
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
    contents: `
      export { create, step, advancePhase } from './src/core'
      export { defaults } from './src/core/rules'
      export { cityPlan } from './src/map/cityPlan'
      export { homesteads } from './src/map/homesteads'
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
  const png = await page.evaluate(() => {
    const game = window.HomesteadGame
    const world = game.create('AURORA-01', { ...game.defaults, flow: true, personal: true })
    while (world.tick < 112) game.step(world)
    game.advancePhase(world, 0)
    const town = world.towns.find(t => t.name === '栖霞')
    const lot = town?.housing?.lots.find(l => l.plot === 6)
    if (!lot || town.housing.shift?.plot !== lot.plot) throw Error('未找到栖霞开工的 7 号院')
    const plan = game.cityPlan(world, town)
    const at = plan.homes[lot.plot]
    const beats = [0, 9, 10, 11, 12, 13, 14]
    const tile = document.createElement('canvas')
    tile.width = tile.height = 64
    const c = tile.getContext('2d', { willReadFrequently: true })
    const sheet = document.createElement('canvas')
    sheet.width = 128 * beats.length
    sheet.height = 128
    const output = sheet.getContext('2d')
    output.imageSmoothingEnabled = false
    const unique = new Set()
    beats.forEach((beat, index) => {
      if (beat) game.advancePhase(world, beat)
      const wood = index === 0 ? 0 : index === 1 ? 1 : 3
      if (lot.work !== Math.max(0, index - 1) || lot.wood !== wood || lot.stone !== Number(index > 0) ||
          (lot.finished !== undefined) !== (index === beats.length - 1)) {
        throw Error('第 ' + beat + ' 刻的实际进度已变化，请核对默认世界的施工记录')
      }
      c.clearRect(0, 0, tile.width, tile.height)
      c.save()
      // Crop the genuine town layer to a single courtyard at its native pixel grid.
      c.translate(32 - Math.round(100 * at.x), 35 - Math.round(100 * at.y))
      c.scale(100, 100)
      game.homesteads(c, town, plan)
      c.restore()
      const { data } = c.getImageData(0, 0, 64, 64)
      let painted = false
      for (let i = 0; i < 64 * 64; i++) {
        if (data[i * 4 + 3] === 0) continue
        painted = true
        if (i < 64 || i >= 64 * 63 || i % 64 === 0 || i % 64 === 63) throw Error('图块越界')
      }
      if (!painted) throw Error('空白施工帧')
      unique.add(tile.toDataURL())
      output.drawImage(tile, index * 128, 0, 128, 128)
    })
    if (unique.size !== beats.length) throw Error('施工图块含重复帧')
    return sheet.toDataURL('image/png').split(',')[1]
  })
  await writeFile(process.argv[2] || '新村建屋图集-2.7.png', Buffer.from(png, 'base64'))
} finally {
  await browser.close()
}
