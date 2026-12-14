// Render the game's own pixel globe icon (header sprite) at high resolution for the end card.
import { launch } from './harness.mjs'
const out = process.argv[2]
const { browser, page: p } = await launch({ scale: 1 })
const svg = await p.evaluate(() => document.querySelector('header svg').outerHTML)
await p.setContent(`<html><body style="margin:0;background:transparent"><div id="g" style="width:512px;height:512px">${svg}</div></body></html>`)
await p.evaluate(() => {
  const s = document.querySelector('#g svg')
  s.setAttribute('width', '512'); s.setAttribute('height', '512')
  s.style.shapeRendering = 'crispEdges'; s.style.imageRendering = 'pixelated'
})
await p.locator('#g').screenshot({ path: out, omitBackground: true })
await browser.close()
