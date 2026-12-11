import { test, expect } from '@playwright/test'
import { pathToFileURL } from 'node:url'
import { advancePhase, create, intervene, step } from '../src/core'
import { defaults, encode } from '../src/core/rules'
import { btn, load, playTo, snapshot } from './seasonControl'

test('万人规则预取时暂停、存档、施展神迹、手动推进和换世界均从屏幕时刻提交', async ({ page }) => {
  test.setTimeout(75000)
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (message, options) {
      if (message?.command?.type === 'pulse') {
        document.documentElement.dataset.workerPulses = String(
          1 + Number(document.documentElement.dataset.workerPulses || 0),
        )
      }
      return Reflect.apply(post, this, [message, options])
    }
  })
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(process.env.GAME_FILE || 'dist/文明涌现.html').href + '?personal=1')
  const w = create('AURORA-01', { ...defaults, flow: true, traffic: true, start: 1000 })
  advancePhase(w, 4)
  await load(page, w)
  await playTo(page, 1, 10, 16)
  advancePhase(w, 10)
  const phase = page.getByTestId('phase')
  await expect(phase).toHaveText('10')
  // Six displayed beats from 4 to 10. More requests prove the live
  // background cursor actually passed the beat where playback stopped.
  expect(Number(await page.locator('html').getAttribute('data-worker-pulses'))).toBeGreaterThan(6)
  await page.waitForTimeout(250)
  expect((await snapshot(page)).digest).toBe(encode(w).digest)
  await btn(page,'工具与设置').click()
  await btn(page,'神迹').click()
  await page.getByRole('button', { name: /^赐粮/ }).click()
  await btn(page, '关闭').click()
  await expect(phase).toHaveText('10')
  const changed = await snapshot(page)
  const action = changed.actions.at(-1)
  expect(action.power).toBe('赐粮')
  intervene(w,{town:action.town,power:'赐粮'})
  expect(changed.digest).toBe(encode(w).digest)
  await playTo(page,2,3,16)
  advancePhase(w,24)
  advancePhase(w,3)
  expect((await snapshot(page)).digest).toBe(encode(w).digest)

  await btn(page, '工具与设置').click()
  await page.getByText('城市、原野、社会与星际').click()
  await btn(page, '城市与企业').click()
  await btn(page, '推进一季').click()
  await expect(phase).toHaveText('24')
  await btn(page, '关闭').click()
  step(w)
  expect((await snapshot(page)).digest).toBe(encode(w).digest)

  // Leave work in the former worker when replacing the timeline. The
  // newly imported seed has its own future, even at the same season.
  await playTo(page, 3, 5, 16)
  const fresh = create('NEW-FORECAST-28', { ...defaults, flow: true, personal: true, start: 1000 })
  advancePhase(fresh, 5)
  await load(page, fresh)
  await playTo(page, 1, 9, 16)
  advancePhase(fresh, 9)
  expect((await snapshot(page)).digest).toBe(encode(fresh).digest)
})
