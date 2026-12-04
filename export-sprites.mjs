// Run from the project directory. The local Vite instance serves only the game drawing modules.
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createServer } from 'vite'
import { chromium } from '@playwright/test'

const out = resolve(process.argv[2] || 'sprites')
const write = (name, data) => writeFile(join(out, name), data)
const png = (name, data) => write(name, Buffer.from(data.split(',')[1], 'base64'))

async function paint() {
  const { surface, rng, tree, peak, colors } = await import('/src/map/draw.ts')
  const { village, ship, flag, cloud } = await import('/src/map/sprites.ts')
  const { personSprite, pigment } = await import('/src/map/resident.ts')
  const { animal } = await import('/src/map/wildlife.ts')
  const { emblem } = await import('/src/map/convoy.ts')
  const { machine } = await import('/src/map/grounds.ts')
  const { craft } = await import('/src/spaceArt.ts')
  const { cart, barrier, crate, moth, premises } = await import('/src/map/avenue.ts')
  const { building } = await import('/src/map/building.ts')
  const { eras } = await import('/src/core/types.ts')

  // Use a generous scratch area. Trim each sprite to the alpha bounds and
  // include the pivot plus one transparent pixel to prevent texture bleeding.
  const groups = []
  function group(id, label, width, zoom) {
    const items = []
    groups.push({ id, label, width, zoom, items })
    return (name, label, render) => {
      const c = surface(256, 256)
      c.imageSmoothingEnabled = false
      c.translate(128, 128)
      render(c)
      const pixels = c.getImageData(0, 0, 256, 256).data
      let x0 = 128,
        x1 = 128,
        y0 = 128,
        y1 = 128,
        visible = false
      for (let k = 3; k < pixels.length; k += 4) {
        if (!pixels[k]) continue
        visible = true
        const i = (k - 3) / 4,
          x = i % 256,
          y = Math.floor(i / 256)
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
      if (!visible || x0 === 0 || y0 === 0 || x1 === 255 || y1 === 255)
        throw Error('Empty or clipped: ' + name)
      const w = x1 - x0 + 3,
        h = y1 - y0 + 3
      const img = surface(w, h)
      const rgba = c.getImageData(x0 - 1, y0 - 1, w, h)
      img.putImageData(rgba, 0, 0)
      items.push({ name, label, rgba, img: img.canvas, w, h, anchor: { x: 129 - x0, y: 129 - y0 } })
    }
  }

  const people = []
  const person = group('people', '居民', 256, 4)
  for (const elf of [false, true]) {
    const species = elf ? '森灵' : '人类'
    for (const [j, role] of [...Object.keys(pigment), '儿童', '长者'].entries()) {
      const p = {
        species,
        job: j < 5 ? role : '采集',
        age: j === 5 ? 48 : j === 6 ? 280 : 104,
        id: 32 * j + (elf ? 3 : 1),
        sex: j % 2 ? '女' : '男',
      }
      if (j < 5) people.push(p)
      const id =
        (elf ? 'elf_' : 'human_') + ['gather', 'make', 'research', 'trade', 'guard', 'child', 'elder'][j]
      for (let frame = 0; frame <= 2; frame++)
        for (const back of [false, true]) {
          person(
            id + '_' + (back ? 'back' : 'front') + frame,
            species + ' · ' + role + ' · ' + (back ? '背面' : '正面') + (frame ? '步' + frame : '静立'),
            (c) => personSprite(c, p, frame, back, false),
          )
        }
      if (j < 5)
        person(id + '_work', species + ' · ' + role + ' · 工作', (c) => personSprite(c, p, 0, false, true))
    }
  }
  const fauna = group('wildlife', '野生动物', 256, 4)
  for (const [name, label] of Object.entries({ stag: '雄鹿', deer: '鹿', wolf: '狼' })) {
    for (const [i, gait] of [0, 1, -1, 0].entries()) {
      if (name === 'wolf' && i === 3) continue
      const action = i === 0 ? '警戒' : i === 3 ? '采食' : '游走'
      fauna(name + i, label + ' · ' + action + (gait ? i : ''), (c) =>
        animal(
          c,
          { x: 0, y: 0, site: name === 'wolf' ? 11 : 7, stag: name === 'stag', left: false, action, gait },
          false,
        ),
      )
    }
  }
  const terrain = group('landscape', '林木、山峰与云', 256, 2)
  for (let k = 0; k < 5; k++)
    for (let j = 0; j < 3; j++)
      terrain('tree_' + k + '_' + j, '树木 ' + (k + 1) + ' · ' + (j + 1), (c) =>
        tree(c, 0, 0, k, rng('tree' + j * 1977)),
      )
  for (let j = 0; j < 6; j++)
    terrain('peak_' + j, j % 2 ? '雪峰' : '山地', (c) => peak(c, 0, 0, !!(j % 2), rng('peak' + j)))
  for (let j = 0; j < 3; j++) terrain('cloud_' + j, '浮云', (c) => c.drawImage(cloud('cloud' + j), -52, -21))
  const buildings = group('buildings', '镇内建筑', 448, 2)
  const towns = group('towns', '大陆聚落', 512, 2)
  towns('ruins', '遗址', (c) => c.drawImage(village(0, 0, 0), -50, -70))
  eras.forEach((era, i) => {
    const tint = i % 4
    for (const role of [0, 1, 2, 3, 4, 6])
      if (i || role !== 6)
        buildings(
          'building_' + i + '_' + role,
          era + ' · ' + ['采集', '生产', '研究', '贸易', '守护', '', '民居'][role],
          (c) => building(c, 0, 0, i, tint, role),
        )
    for (let stage = 1; stage <= 4; stage++)
      towns('town_' + i + '_' + stage, era + ' · 规模 ' + stage, (c) =>
        c.drawImage(village(tint, stage, i), -50, -70),
      )
  })
  const travel = group('travel', '旗帜与队伍', 256, 3)
  for (let j = 0; j < colors.length; j++)
    travel('flag_' + j, '旗帜 ' + (j + 1), (c) => flag(c, 0, 0, colors[j], 0.3))
  travel('ship', '大陆帆船', (c) => c.drawImage(ship(), -20, -38))
  for (const [name, mode] of Object.entries({
    walking: '陆行',
    sailing: '渡海',
    supplies: '补给',
    camp: '扎营',
  })) {
    travel(name, '队伍 · ' + mode, (c) =>
      emblem(c, { mode, people: people.slice(0, 3), lead: people[0].id, to: -1 }, 0, false),
    )
  }
  for (const [i, name] of ['原野草蛾', '旱原草蛾', '泽地草蛾'].entries())
    fauna('moth' + i, name, (c) => moth(c, i))
  const street = group('street', '主街与货车', 256, 3)
  street('crate', '工料箱', (c) => crate(c))
  street('block', '路障', (c) => barrier(c))
  eras.forEach((era, i) => {
    street('cart_' + i, era + ' · 货车', (c) => cart(c, 0, 0, i))
    street('depot_' + i, era + ' · 仓库', (c) => premises(c, 0, 0, i, 3, '仓库'))
  })
  const star = group('star', '星际飞船与劳动机械', 160, 4)
  star('lightsail', '光帆', (c) => craft(c, 0, 0, false))
  star('spiritship', '灵航', (c) => craft(c, 0, 0, true))
  for (const [i, name] of ['休眠', '农务', '演算', '制造'].entries())
    star('machine' + i, '机械 · ' + name, (c) => machine(c, 0, 0, name, 0))
  return groups.map(({ items, width: width, id, label, zoom }) => {
    const frames = {},
      images = {}
    let x = 0,
      y = 0,
      row = 0
    for (const { name, label, img, anchor, w, h } of items) {
      if (x + w > width) {
        x = 0
        y += row
        row = 0
      }
      if (frames[name] || w > width) throw Error(name)
      frames[name] = {
        frame: { x, y, w, h },
        rotated: false,
        trimmed: false,
        sourceSize: { w, h },
        spriteSourceSize: { x: 0, y: 0, w, h },
        anchor,
        label,
      }
      images[name] = img.toDataURL()
      x += w
      row = Math.max(h, row)
    }
    const sheet = surface(width, y + row)
    items.forEach(({ name, rgba }) => {
      const { x, y } = frames[name].frame
      sheet.putImageData(rgba, x, y)
    })
    return {
      id,
      label,
      zoom,
      images,
      data: sheet.canvas.toDataURL(),
      json: { frames, meta: { image: id + '.png', size: { w: width, h: y + row }, scale: '1' } },
    }
  })
}

const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 0 },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    args: ['--disable-accelerated-2d-canvas'],
    channel: process.env.CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
  })
  const page = await browser.newPage()
  // Avoid starting the game and its storage workers.
  await page.route('**/export.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port + '/export.html')
  const groups = await page.evaluate(paint)
  const rows = ['sheet,name,label,x,y,w,h,anchorX,anchorY']
  const cards = []
  await mkdir(join(out, 'png'), { recursive: true })
  for (const { id, label, zoom, data, images, json } of groups) {
    await png(id + '.png', data)
    await write(id + '.json', JSON.stringify(json, null, 2))
    cards.push('<h2>' + label + ' <small>' + id + ' · ' + zoom + '×</small></h2><section>')
    for (const [name, { frame, anchor, label }] of Object.entries(json.frames)) {
      const file = 'png/' + name + '.png'
      await png(file, images[name])
      rows.push([id, name, label, frame.x, frame.y, frame.w, frame.h, anchor.x, anchor.y].join(','))
      cards.push(
        '<a href="' +
          file +
          '" download title="' +
          label +
          '"><img src="' +
          file +
          '" width="' +
          frame.w * zoom +
          '" alt="">' +
          label +
          '<small>' +
          name +
          '</small></a>',
      )
    }
    cards.push('</section>')
  }
  await write('index.csv', '\ufeff' + rows.join('\r\n'))
  await write(
    'preview.html',
    `<!doctype html><html lang="zh"><meta charset="utf-8">
 <title>文明涌现 · 像素图鉴</title>
 <style>body{background:#10202d;color:#f7eddb;margin:4vw;font:16px system-ui}h2{margin-top:48px;color:#74e8bf}small{font:13px monospace;color:#a3c4d2}section{display:flex;flex-wrap:wrap;gap:8px}a{display:flex;min-width:140px;flex-direction:column;align-items:center;justify-content:end;padding:14px 10px;background:#1c3546;border-radius:8px;color:inherit;text-decoration:none;font-size:13px}a:hover{background:#284d60}img{image-rendering:pixelated;margin:auto 6px 10px}</style>
 <h1>文明涌现 · 像素图鉴</h1><p>${groups.length} 组，${rows.length - 1} 帧。点击图像可取用原始尺寸透明 PNG。</p>${cards.join('')}</html>`,
  )
  await write(
    'README.md',
    `# 文明涌现 2.0 · 游戏像素素材

从游戏绘图函数导出的 ${groups.length} 组代表性素材，共 ${rows.length - 1} 帧。包含动画帧和尺寸、色彩变体。离线打开 preview.html 查看中文图鉴，png 文件夹内为单帧原图。

- 每组由同名 PNG 精灵表与 JSON 索引组成。PNG 保存原始分辨率和透明度，所有图块四周至少保留一像素空白。
- index.csv 提供全部坐标。从精灵表左上角向右量 x，向下量 y，截取宽 w、高 h 的矩形。
- anchorX、anchorY 是相对图块左上角的绘图原点，以像素为单位。显示在地图位置 X、Y 时，把图块左上角放在 X−anchorX、Y−anchorY。人物各帧对齐原点可保持脚底位置。
- JSON 使用 Phaser 可读取的 frames 对象。anchor 是自定义像素坐标。载入精灵表后可按 anchor.x / frame.w 和 anchor.y / frame.h 设置原点。显示时使用整数倍缩放与最近邻采样。
- 居民 front 和 back 的编号 0 表示站立，1 与 2 交替显示表示行走。动物朝右，可镜像朝左。建物只包含主体，场景中的道路、照明和部分附属物由游戏另行绘制。
- 如需更换外观，在源码目录修改 export-sprites.mjs 的绘制参数，安装项目开发依赖后运行 node export-sprites.mjs 输出路径。Windows 默认使用 Edge，其他平台需有 Playwright Chromium。也可用 CHANNEL 指定已安装的浏览器通道。
`,
  )
  console.log(rows.length - 1, 'frames in', out)
} finally {
  await browser?.close()
  await server.close()
}
