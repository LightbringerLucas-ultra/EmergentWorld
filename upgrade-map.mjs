import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
const b = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' })
try {
  const c = await b.newContext({ offline: true })
  async function session(path, previous) {
    const p = await c.newPage()
    const press = (name) => p.getByRole('button', { name, exact: true }).click({ timeout: 10000 })
    await p.goto(pathToFileURL(path).href + '?classic=1')
    if (previous) {
      await press('存档')
      await p.waitForFunction(() => !document.getElementById('import').disabled)
      await p
        .locator('#import')
        .setInputFiles({ buffer: previous, name: '2.0.json', mimeType: 'application/json' })
      await p.locator('dialog').waitFor({ state: 'detached' })
    } else {
      await press('下次渡海')
      await press('援粮')
      await press('保存')
    }
    async function record() {
      await press('存档')
      const capture = p.waitForEvent('download')
      await press('导出当前')
      const file = await readFile(await (await capture).path())
      await press('关闭')
      return file
    }
    const start = await record()
    if (previous) {
      await press('寻人')
      await p.getByLabel('查找居民').fill('1121')
      await press('定位')
    }
    for (let i = 0; i < 4; i++) await press('下一季')
    const end = await record()
    await p.close()
    return [start, end]
  }
  const base = await session(process.argv[2] || '../文明涌现-2.0.html')
  const next = await session(process.argv[3] || 'dist/文明涌现.html', base[0])
  assert.deepEqual(next, base)
  for (const bytes of next) {
    const f = JSON.parse(bytes)
    assert.equal(f.actions.at(-1).power, '援粮')
    console.log(f.tick, f.digest, f.summary.length)
  }
  console.log(b.version(), 'upgrade byte-identical', process.argv[2], process.argv[3])
} finally {
  await b.close()
}
