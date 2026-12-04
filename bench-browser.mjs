// node bench-browser.mjs path/to/1.3.html path/to/2.0.html
// Windows Chromium only. Each case owns a new browser, isolated profile and offline page.
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const files = process.argv.slice(2)
if (files.length !== 2 || process.platform !== 'win32')
  throw Error('Supply the 1.3 and 2.0 offline HTML paths on Windows.')
const cmd = `
while(($line=[Console]::ReadLine()) -ne $null){
  [long]$sum=0
  foreach($n in $line.Split(' ')){
    try{
      $proc=[Diagnostics.Process]::GetProcessById([int]$n)
      $sum+=$proc.PrivateMemorySize64
      $proc.Dispose()
    } catch {}
  }
  [Console]::WriteLine($sum)
}
`
const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { windowsHide: true })
ps.stderr.pipe(process.stderr)
const reader = createInterface({ input: ps.stdout })
const emit = (v) => console.log(JSON.stringify(v))
const rounded = (n) => +n.toFixed(2)
const dist = (values) => {
  const a = values.slice().sort((x, y) => x - y)
  return Object.fromEntries(
    [50, 95, 100].map((k) => ['p' + k, rounded(a[Math.ceil((a.length * k) / 100) - 1])]),
  )
}

async function run(n, version, path) {
  const browser = await chromium.launch({ channel: process.env.CHANNEL || 'msedge' })
  const cdp = await browser.newBrowserCDPSession()
  let timer,
    reading,
    failed,
    peak = 0
  const sample = () => {
    if (!reading) {
      reading = (async () => {
        const info = await cdp.send('SystemInfo.getProcessInfo')
        const ids = Array.from(new Set(info.processInfo.map((p) => p.id)))
        const waiting = once(reader, 'line', { signal: AbortSignal.timeout(10000) })
        ps.stdin.write(ids.join(' ') + '\n')
        const mib = Number((await waiting)[0]) / 1048576
        if (!(mib > 0)) throw Error('Process memory unavailable')
        peak = Math.max(peak, mib)
        return rounded(mib)
      })().finally(() => {
        reading = undefined
      })
    }
    return reading
  }
  try {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      reducedMotion: 'no-preference',
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push('external request')
    })
    await p.context().setOffline(true)
    const tick = async () => Number(await p.getByTestId('tick').textContent())
    const btn = (name) => p.getByRole('button', { name, exact: true })
    const click = (name) => btn(name).click()
    const wait = (t) =>
      p.waitForFunction((n) => Number(document.querySelector('[data-testid=tick]')?.textContent) === n, t, {
        timeout: 180000,
      })
    await sample()
    timer = setInterval(
      () =>
        sample().catch((e) => {
          failed = e
        }),
      500,
    )
    await p.goto(pathToFileURL(path).href)
    await click('新世界')
    await p.locator('#seed').fill('AURORA-01')
    await p.getByLabel('人口上限').selectOption(String(n))
    await p.getByLabel('初始人口').selectOption(String(n))
    await click('生成大陆')
    await p.locator('dialog').waitFor({ state: 'detached' })
    await p.waitForTimeout(1000)
    const people = async () =>
      Number((await p.locator('.metrics').innerText()).replaceAll(',', '').match(/\d+/)?.[0])
    const sha256 = createHash('sha256')
      .update(await readFile(path))
      .digest('hex')
    if ((await people()) !== n) throw Error('Population mismatch')
    emit({ version, n, browser: browser.version(), sha256, readyMiB: await sample() })
    // Measure in the page. Initial locator waits and automation transport are excluded.
    await p.evaluate(() => {
      const tick = document.querySelector('[data-testid=tick]')
      const capture = (ev) => {
        const item = ev.target.closest('button')
        if (!item || !['下一季', '推进 1000 年'].includes(item.textContent.trim())) return
        const start = ev.timeStamp,
          previous = tick.textContent
        window.lastTiming = null
        const watcher = new MutationObserver(() => {
          if (tick.textContent === previous) return
          const dom = performance.now() - start
          watcher.disconnect()
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              window.lastTiming = { dom, frames: performance.now() - start }
            }),
          )
        })
        watcher.observe(tick, { characterData: true, childList: true, subtree: true })
      }
      document.addEventListener('click', capture, true)
    })
    for (const view of ['map', 'town']) {
      if (view === 'town') await click('小镇')
      const result = []
      for (let i = 0; i < 40; i++) {
        await click('下一季')
        await p.waitForFunction(() => window.lastTiming != null)
        if (i >= 8) result.push(await p.evaluate(() => window.lastTiming))
      }
      emit({
        version,
        n,
        view,
        dom: dist(result.map((v) => v.dom)),
        twoRAF: dist(result.map((v) => v.frames)),
        tick: await tick(),
        people: await people(),
        mib: await sample(),
        peak: rounded(peak),
      })
    }
    if ((await tick()) !== 80) throw Error('Missing step')
    await click('世界')
    await click('实验')
    await click('推进 1000 年')
    await wait(4080)
    await p.waitForFunction(() => window.lastTiming != null)
    const elapsed = await p.evaluate(() => window.lastTiming.dom)
    await click('关闭')
    emit({
      version,
      n,
      mode: '1000y',
      seconds: rounded(elapsed / 1000),
      people: await people(),
      mib: await sample(),
      peak: rounded(peak),
    })
    await click('小镇')
    await click('8×')
    await click('开始')
    const start = performance.now(),
      first = await tick()
    for (let i = 1; i <= 4; i++) {
      await p.waitForTimeout(Math.max(0, start + i * 15000 - performance.now()))
      if (i === 4) await click('暂停')
      emit({
        version,
        n,
        mode: 'timer',
        seconds: rounded((performance.now() - start) / 1000),
        ticks: (await tick()) - first,
        people: await people(),
        mib: await sample(),
        peak: rounded(peak),
      })
    }
    await p.waitForTimeout(2500)
    emit({ version, n, mode: 'idle', mib: await sample(), peak: rounded(peak) })
    if (failed) throw failed
    if (errors.length) throw Error(errors.join('\n'))
  } finally {
    clearInterval(timer)
    try {
      await reading
    } finally {
      await browser.close()
    }
  }
}
try {
  for (const n of [1000, 10000])
    for (const i of [0, 1]) {
      if (process.env.CASE && process.env.CASE !== n + '-' + i) continue
      await run(n, i ? '2.0' : '1.3', files[i])
    }
} finally {
  ps.stdin.end()
  reader.close()
}
