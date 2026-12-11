import { expect, test, type Page } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { advancePhase, intervene, replay, type World } from '../src/core'
import { encode } from '../src/core/rules'
import gate from '../scenarios/2.10/01-青岚街口迎战.json' with { type: 'json' }
import { btn, playTo, snapshot } from './seasonControl'

const url = pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href
const next = (w: World) => advancePhase(w, w.flow!.phase === 24 ? 0 : w.flow!.phase + 1)
async function scene(page: Page) {
  await btn(page, '新世界').click()
  await page.locator('.samples summary').click()
  await page.locator('.samples button').filter({ hasText: '青岚街口迎战' }).click()
  await expect(page.getByRole('region', { name: '跟看进程' })).toContainText('街口迎战', { timeout: 30000 })
}
async function person(page: Page, id: number) {
  await btn(page, '寻人').click()
  await page.getByLabel('查找居民').fill('#' + id)
  await page.locator('dialog[open]').getByRole('button', {name:'定位',exact:true}).first().click()
  await expect(page.locator('.canvas canvas')).toHaveAttribute('data-follow', String(id))
}
async function evidence(page: Page, name: string) {
  if (!process.env.SIEGE_EVIDENCE) return
  await mkdir(process.env.SIEGE_EVIDENCE, { recursive: true })
  await page.screenshot({ path: resolve(process.env.SIEGE_EVIDENCE, name + '.png') })
}

test('同一离线抵城现场，跟随撤离者和逐栋作战的具名居民；召集街坊到场能改变战果', async ({ page }) => {
  test.setTimeout(150000)
  await page.context().setOffline(true)
  await page.goto(url)
  for (const rally of [false, true]) {
    await scene(page)
    const w = replay(gate),
      c = w.society.cases.at(-1)!,
      s = c.campaign!.field!.street!
    if (rally) {
      await btn(page, '查看进程详情').click()
      await page.locator('summary').filter({ hasText: '青岚 · 街口迎战' }).click()
      await btn(page, '召集城防').click()
      intervene(w, { town: s.town, power: '召集城防' })
      await expect(page.locator('details[open]').filter({ hasText: '已召后备' }).first()).toContainText(
        '已召后备 ' + s.reserve + ' 人',
      )
      const dialog = page.locator('dialog[open]')
      if (await dialog.count()) await btn(page, '关闭').click()
    }
    await person(page, rally ? s.actors.find((a) => a.role === '后备')!.id : 32)
    await expect(page.locator('.vtop b')).toContainText('名册')
    await expect(page.locator('.followRow')).toContainText(/家在|在外/)
    let sawDamage = false,
      sawReserve = false,
      sawCivil = false
    while (s.closed === undefined && w.tick <= 22) {
      next(w)
      const clock = (w.tick - 1) * 24 + w.flow!.phase
      if (!rally && !sawCivil && w.tick === 19 && w.flow!.phase === 2) {
        const evac = s.actors.find((a) => a.role === '避难')!
        await playTo(page, w.tick, w.flow!.phase, 8)
        await person(page, evac.id)
        await expect(page.locator('.routeLabel')).toContainText('撤往')
        const at = await page.locator('.canvas canvas').getAttribute('data-location')
        await page.waitForTimeout(220)
        expect(await page.locator('.canvas canvas').getAttribute('data-location')).toBe(at)
        await evidence(page, '01-青岚居民提包撤离')
        await person(page, 32)
        sawCivil = true
      }
      if (!rally && !sawDamage && s.strikes.length === 3) {
        await playTo(page, w.tick, w.flow!.phase, 8)
        expect((await snapshot(page)).digest).toBe(encode(w).digest)
        await evidence(page, '02-工坊损毁后继续向仓库行进')
        sawDamage = true
      }
      if (!rally && s.strikes.length === 4 && s.strikes.at(-1)!.clock === clock) {
        await playTo(page, w.tick, w.flow!.phase, 8)
        expect((await snapshot(page)).digest).toBe(encode(w).digest)
        await evidence(page, '04-工坊已毁而仓库首次受损')
      }
      if (
        rally &&
        !sawReserve &&
        s.contact?.clock === clock &&
        s.contact.defend.some((id) => s.actors.find((a) => a.id === id)?.role === '后备')
      ) {
        await playTo(page, w.tick, w.flow!.phase, 8)
        expect((await snapshot(page)).digest).toBe(encode(w).digest)
        await evidence(page, '03-城内后备到场迎敌')
        sawReserve = true
      }
    }
    await playTo(page, w.tick, w.flow!.phase, 8)
    expect((await snapshot(page)).digest).toBe(encode(w).digest)
    expect(s.stage).toBe(rally ? '守住' : '失守')
    expect(rally ? sawReserve : sawCivil && sawDamage).toBe(true)
    expect(s.strikes.some((h) => h.tile === 42)).toBe(!rally)
    expect(c.flag >= 0).toBe(!rally)
  }
})
