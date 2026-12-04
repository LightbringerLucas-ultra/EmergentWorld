import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'

const browser = await chromium.launch({ channel: 'msedge' })
try {
  console.log('Edge', browser.version())
  for (const follow of [true, false]) {
    const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
    await p.context().setOffline(true)
    await p.goto(pathToFileURL(process.argv[2] ?? 'dist/文明涌现.html').href)
    const select = p.getByLabel('选择居民或地点')
    await select.waitFor()
    if (follow) {
      await select.selectOption('r-736')
      await p.locator('[data-follow="736"]').waitFor()
    }
    await p.waitForTimeout(900)
    const px = Number(await p.locator('.tools output').getAttribute('data-px'))
    for (const [speed, from, to] of [
      [1, 0, 9],
      [16, 9, 34],
    ]) {
      await p.getByLabel('连续倍速').selectOption(String(speed))
      const seconds = await p.evaluate(
        (end) =>
          new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject('clock stalled'), 30000)
            const button = (text) =>
              [...document.querySelectorAll('button')].find((q) => q.textContent.trim() === text)
            const read = (name) => Number(document.querySelector('[data-testid=' + name + ']').textContent)
            const start = performance.now()
            const watcher = new MutationObserver(() => {
              if (read('phase') + read('tick') * 24 !== end) return
              watcher.disconnect()
              clearTimeout(timeout)
              button('暂停').click()
              resolve((performance.now() - start) / 1000)
            })
            watcher.observe(document.querySelector('footer'), {
              childList: true,
              subtree: true,
              characterData: true,
            })
            button('播放').click()
          }),
        to,
      )
      console.log(
        JSON.stringify({
          pop: 100,
          follow,
          px,
          from,
          to,
          speed,
          seconds,
          achieved: (0.65 * (to - from)) / seconds,
        }),
      )
    }
    await p.close()
  }
} finally {
  await browser.close()
}
