import { test, expect } from '@playwright/test'
import { readFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { advancePhase, replay } from '../src/core'
import { encode } from '../src/core/rules'
import { btn, playTo, snapshot } from './seasonControl'

for (const file of readdirSync('scenarios/2.11').filter(f => f.endsWith('.json'))) {
  const label = file.slice(3, -5)
  test(label + ' 离线载入、播放、暂停并核对现场', async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await page.context().setOffline(true)
    const w = replay(JSON.parse(readFileSync('scenarios/2.11/' + file, 'utf8')))
    expect(w.flow?.seasons).toBe(true)
    await page.goto(pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href)
    await btn(page, '新世界').click()
    await page.locator('.samples summary').click()
    await page.locator('.samples button').filter({hasText: label}).click()
    await expect(page.locator('dialog[open]')).toHaveCount(0)
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
    const to = file.startsWith('01') ? 5 : 9
    advancePhase(w, to)
    await playTo(page, w.tick, to, 2)
    await page.waitForTimeout(500)
    if (process.env.SEASON_SHOTS) await page.screenshot({path: process.env.SEASON_SHOTS + '/' + file.slice(0,2) + '.png'})
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
    expect(errors).toEqual([])
  })
}
