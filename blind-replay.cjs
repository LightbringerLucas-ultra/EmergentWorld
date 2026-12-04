// 运行方式见 USABILITY.md。仅通过可见控件操作独立的浏览器环境。
const { chromium } = require('playwright')
const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

async function main() {
  const file = process.argv[2] ? resolve(process.argv[2]) : resolve(__dirname, 'dist', '文明涌现.html')
  const sha256 = createHash('sha256').update(readFileSync(file)).digest('hex')
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' })
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
    page.setDefaultTimeout(10000)
    await page.goto(pathToFileURL(file).href)
    const panel = page.locator('dialog[open]')
    const click = label => page.getByText(label, { exact: true }).first().click()
    const resident = name => panel.getByRole('button', { name }).first().click()
    const close = () => page.keyboard.press('Escape')
    async function year() {
      for (let i = 0; i < 4; i++) await click('下一季')
      await page.getByText('第 2 年 · 春', { exact: true }).first().waitFor()
    }
    async function save() {
      await click('保存')
      await page.getByText(/已保存 · 第/).last().waitFor()
    }
    async function lookup() {
      await click('人物')
      await panel.locator('input').fill('416')
      await resident(/方沐书/)
      await click('账目')
    }
    async function check(job, expected) {
      const text = await panel.innerText()
      for (const token of ['方沐书 #416', '32 岁 · ' + job, '赵望棠', '方望文', '第2年春']) {
        assert(text.includes(token), '未找到 ' + token)
      }
      const values = [
        /交付报酬\s+云汀民生公账\s+\+(\d+)/,
        /存款 · 铜币\s+(\d+)/,
        /3 人 · 存款 (\d+)/,
      ].map(re => Number(text.match(re)?.[1]))
      assert.deepEqual(values, expected)
      return values
    }

    await click('民生')
    await resident(/石雨望/)
    await close()
    await year()
    await click('人物')
    const remembered = await panel.innerText()
    assert.match(remembered, /石雨望 #640/)
    assert.match(remembered, /最近 \d+ 笔流水/)
    assert.match(remembered, /第2年春/)
    await close()

    await click('民生')
    for (let i = 0; i < 4 && !(await panel.innerText()).includes('方沐书'); i++) await click('下页')
    await resident(/方沐书/)
    const original = await check('生产', [4, 7, 23])
    await close()
    await save()
    await click('实验')
    await click('从此季分支')
    await panel.waitFor({ state: 'hidden' })
    await click('民生')
    await resident(/方沐书/)
    await click('择业与指派')
    await page.getByLabel('指派职业').selectOption({ label: '采集' })
    await click('指派 6 年')
    await close()
    await year()
    await lookup()
    const modified = await check('采集', [3, 6, 22])
    await close()
    await save()
    await click('存档')

    const reads = panel.getByText('读取', { exact: true })
    await reads.nth(2).waitFor()
    const records = (await panel.innerText()).split(/\n读取(?:\n|$)/).slice(0, 3)
    const origin = records.findIndex(row => /#1 · AURORA-01\s+起点 · 0 次操作/.test(row))
    assert(origin >= 0, '未找到起点标识')
    assert(records.some(row => /#2 · AURORA-01 · 回溯前\s+来自 #1 第 4 季 · 0 次操作/.test(row)))
    assert(records.some(row => /#3 · AURORA-01\s+来自 #2 第 0 季 · 1 次操作 · 最近指派/.test(row)))
    await reads.nth(origin).click()
    await panel.waitFor({ state: 'hidden' })
    await lookup()
    const restored = await check('生产', original)
    console.log(JSON.stringify({ sha256, browser: browser.version(), original, modified, restored }))
    console.log('人物记忆与存档辨认通过。金额依次为交付报酬、个人存款、家庭存款。')
  } finally {
    await browser.close()
  }
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
