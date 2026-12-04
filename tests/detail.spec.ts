import { test, expect } from '@playwright/test'
import { build } from 'vite'
import { create, intervene } from '../src/core'
import type { World } from '../src/core/types'

// Exercise the rasterizer on a real canvas without depending on the camera's
// animation timings, browser zoom level or availability of a dev server.
test('地貌逐级放大、跨格平移、造山和还原后逐像素一致', async ({ page, context }) => {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, lib: { entry: 'src/map/detail.ts', name: 'Chart', formats: ['iife'] } },
  })
  const output = Array.isArray(result) ? result[0] : result
  if (!('output' in output)) throw Error('地貌模块构建失败')
  const code = output.output[0].code
  await context.setOffline(true)
  await page.setContent('<canvas width="750" height="450"></canvas>')
  await page.addScriptTag({ content: code })
  const world = create(),
    x = 54,
    y = 115
  const original = world.map.tiles.slice()
  intervene(world, { town: 0, power: '造山', x, y })
  const peak = world.map.tiles.slice()
  intervene(world, { town: 0, power: '水域', x, y })
  const water = world.map.tiles.slice()
  intervene(world, { town: 0, power: '造陆', x, y })
  const land = world.map.tiles.slice()
  const stats = await page.evaluate(
    ({ x, y, world, original, peak, water, land }) => {
      const { Chart } = window as unknown as { Chart: typeof import('../src/map/detail') }
      const d = Chart.detailTerrain()
      const w = world as World
      w.map.tiles = original
      const c = document.querySelector('canvas')!.getContext('2d', { willReadFrequently: true })!
      c.scale(1.25, 1.25)
      function draw(px = 217, dx = 0, dy = 0, time = 0) {
        for (let i = 0; i < 200; i++) {
          c.clearRect(0, 0, 600, 360)
          d.draw(
            c,
            w,
            (a, b) => ({ x: 300.31 + (a - x - dx) * px, y: 180.16 + (b - y - dy) * px }),
            px,
            600,
            360,
            time ? time + i / 30 : 0,
          )
          if (d.settled()) return c.getImageData(0, 0, 750, 450).data
        }
        throw Error('切换镜头后细节未就绪')
      }
      const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
        let count = 0
        for (let i = 0; i < a.length; i += 4)
          if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3])
            count++
        return count / (a.length / 4)
      }
      const alpha = (a: Uint8ClampedArray, min: number) => {
        for (let i = 3; i < a.length; i += 4) if (a[i] < min) return false
        return true
      }
      const base = draw(),
        initial = JSON.stringify(w)
      const clear = [33, 35, 59, 64, 136.25, 167.5, 208, 700].every((px) => alpha(draw(px), 254))
      const far = draw(12)[3],
        enter = draw(14)[3]
      draw(91, 7.3, -46)
      const pan = diff(base, draw())
      w.map.tiles = peak.slice()
      const mountains = draw()
      // In-place map edits and replacement maps must both invalidate the cache.
      water.forEach((v, i) => (w.map.tiles[i] = v))
      const sea = draw()
      const flow = diff(sea, draw(217, 0, 0, 7))
      w.map.tiles = land
      const grass = draw()
      w.map.tiles = original
      const undo = diff(base, draw())
      d.clear()
      const reset = diff(base, draw())
      return {
        clear,
        far,
        enter,
        pan,
        peak: diff(base, mountains),
        water: diff(mountains, sea),
        land: diff(sea, grass),
        flow,
        undo,
        reset,
        same: initial === JSON.stringify(w),
      }
    },
    { x, y, world, original, peak, water, land },
  )
  expect(stats).toMatchObject({ clear: true, far: 0, pan: 0, undo: 0, reset: 0, same: true })
  expect(stats.enter).toBeGreaterThan(0)
  expect(stats.enter).toBeLessThan(24)
  expect(stats.peak).toBeGreaterThan(0.5)
  expect(stats.water).toBeGreaterThan(0.5)
  expect(stats.land).toBeGreaterThan(0.5)
  expect(stats.flow).toBeGreaterThan(0)
})
