import { tileResources, type TileStock } from '../core/resources'
import type { World } from '../core/types'
import { type XY, location } from './travel'
import { type C, surface, pen } from './draw'
import { habitat, hue } from './resourceArt'
import { cover, seasonArt, type SeasonArt, type SeasonFrame } from './seasonArt'

type Plot = XY & { tile: number; stock: TileStock[]; color: string }
type Mark = XY & { r: number; plot: Plot }

export function plots(w: World): Plot[] {
  if (!w.flow) return []
  const changed = new Set(Object.keys(w.flow.resources).map(Number))
  for (const receipt of w.landUse ?? [])
    if (['伐木', '采矿', '捕鱼', '采药', '割麻'].includes(receipt.kind)) changed.add(receipt.tile)
  const out: Plot[] = []
  for (const tile of changed) {
    const stock = tileResources(w, tile)
    if (!stock.length) continue
    const least = stock.reduce((a, b) => (a.after / a.max < b.after / b.max ? a : b))
    out.push({ ...location(tile, w.map.width), tile, stock, color: hue(least) })
  }
  return out
}

export function resourceScene() {
  let last: World | undefined,
    tick = -1,
    beat = -1,
    actions = -1,
    data: Plot[] = []
  const pictures = new Map<number, { stamp: string; img: HTMLCanvasElement }>()
  const covers = new WeakMap<HTMLCanvasElement, SeasonArt>()
  let marks: Mark[] = []
  function sync(w: World) {
    if (w !== last || w.tick !== tick || w.flow?.phase !== beat || w.actions.length !== actions) {
      last = w
      tick = w.tick
      beat = w.flow?.phase ?? -1
      actions = w.actions.length
      data = plots(w)
    }
  }
  function picture(q: Plot) {
    const stamp = q.stock.map((s) => [s.kind, s.after, s.max, s.taken, s.grew].join('/')).join(';')
    const old = pictures.get(q.tile)
    if (old?.stamp === stamp) return old.img
    const c = surface(112, 122)
    c.translate(56, 68)
    habitat(c, q.tile, q.stock)
    if (pictures.size >= 256) pictures.delete(pictures.keys().next().value!)
    pictures.set(q.tile, { stamp, img: c.canvas })
    return c.canvas
  }
  function hit(x: number, y: number) {
    const mark = marks.find((q) => Math.abs(q.x - x) < q.r && Math.abs(q.y - y) < q.r)
    if (!mark) return
    const { plot } = mark
    const labels = plot.stock.map((s) => s.kind + ' ' + s.after + '/' + s.max + (s.after ? '' : ' 已耗尽'))
    const delta = plot.stock
      .map((s) => {
        if (!s.grew && !s.taken) return ''
        return s.kind + (s.grew ? ' +' + s.grew : '') + (s.taken ? ' −' + s.taken : '')
      })
      .filter(Boolean)
    return {
      x: plot.x,
      y: plot.y,
      hue: plot.color,
      title: labels.join(' · '),
      info: (delta.length ? '本季 ' + delta.join(' · ') + '　' : '') + '点击查看地块',
    }
  }
  function draw(c: C, w: World, point: (x: number, y: number) => XY, px: number, W: number, H: number, season?: SeasonFrame) {
    marks = []
    if (!w.flow) return
    sync(w)
    for (const plot of data) {
      const { x, y } = point(plot.x, plot.y)
      if (x + px < 0 || y + px < 0 || x - px > W || y - px > H) continue
      marks.push({ x, y, r: 0.5 * px, plot })
      if (px < 24) {
        const depleted = plot.stock.some((s) => s.after === 0)
        const changing = plot.stock.some((s) => s.grew || s.taken)
        if (!depleted && !changing) continue
        const k = Math.max(1, Math.round(px * 0.18))
        const { r } = pen(c, x, y)
        r('#20354d', -k - 1, -k - 1, 2 * k + 2, 2 * k + 2)
        r(plot.color, -k, -k, 2 * k, 2 * k)
        continue
      }
      c.save()
      c.imageSmoothingEnabled = false
      const image = picture(plot)
      c.drawImage(image, x - 0.56 * px, y - 0.68 * px, 1.12 * px, 1.22 * px)
      if (season && plot.stock.some(s => s.kind !== '鱼群')) {
        let sheet = covers.get(image)
        if (!sheet) {
          sheet = seasonArt(image, true)
          covers.set(image, sheet)
        }
        cover(c, sheet, season.at(plot.x, plot.y), x - 0.56 * px, y - 0.68 * px, 1.12 * px, 1.22 * px)
      }
      if (px >= 110) {
        // A small survey tag sits below the crew and terrain decoration.
        const labels = plot.stock.map((s) => s.kind + ' ' + (s.after || '耗尽'))
        const widths = labels.map((v) => Math.min(v.length * 11 + 8, (0.97 * px) / labels.length))
        const total = widths.reduce((a, b) => a + b, 0)
        let left = x - total / 2
        const top = y + px * 0.4 - 7
        c.fillStyle = '#14263aed'
        c.beginPath()
        c.roundRect(left, top, total, 18, 5)
        c.fill()
        c.font = 'bold 11px "Microsoft YaHei",sans-serif'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        labels.forEach((v, i) => {
          c.fillStyle = hue(plot.stock[i])
          c.fillText(v, left + widths[i] / 2, top + 9, widths[i] - 5)
          left += widths[i]
        })
      }
      c.restore()
    }
  }
  return {
    draw,
    hit,
    clear() {
      pictures.clear()
      last = undefined
      marks = []
      data = []
    },
  }
}
