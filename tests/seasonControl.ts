import { expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import type { World } from '../src/core'
import { encode } from '../src/core/rules'
export const btn = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
export const phase = (p: Page) => p.getByTestId('phase')
export async function load(p: Page, w: World) {
  await btn(p, '存档').click()
  await expect(btn(p, '导入')).toBeEnabled()
  await p.locator('#import').setInputFiles({
    name: '季中进度.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(encode(w))),
  })
  await expect(p.locator('dialog[open]')).toHaveCount(0, { timeout: 15000 })
  await expect(phase(p)).toHaveText(String(w.flow!.phase))
  await expect(btn(p, '播放')).toBeVisible()
}
export async function snapshot(p: Page) {
  await btn(p, '存档').click()
  const dl = p.waitForEvent('download')
  await btn(p, '导出当前').click()
  const data = JSON.parse(await readFile(await (await dl).path(), 'utf8'))
  await btn(p, '关闭').click()
  return data
}
export async function playTo(p: Page, n: number, mark: number, speed = 4) {
  const elapsed = n - Number(mark < 24)
  await p.getByLabel('连续倍速').selectOption(String(speed))
  await p.evaluate(
    ([tick, beat]) => {
      const observer = new MutationObserver(() => {
        if (
          document.querySelector('[data-testid="tick"]')?.textContent !== String(tick) ||
          document.querySelector('[data-testid="phase"]')?.textContent !== String(beat)
        )
          return
        observer.disconnect()
        const pause = Array.from(document.querySelectorAll('button')).find(
          (b) => b.textContent?.trim() === '暂停',
        )
        pause?.click()
      })
      observer.observe(document.body, { childList: true, characterData: true, subtree: true })
    },
    [elapsed, mark],
  )
  await btn(p, '播放').click()
  await p.mouse.move(6, 6)
  await expect(p.getByTestId('tick')).toHaveText(String(elapsed), { timeout: 30000 })
  await expect(phase(p)).toHaveText(String(mark), { timeout: 20000 })
  await expect(btn(p, '播放')).toBeVisible()
}
