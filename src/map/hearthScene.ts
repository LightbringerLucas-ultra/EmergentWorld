import type { World } from '../core/types'
import type { Account, Figure } from '../core/lifeEvents'
import { episodes, cast, caption, lifePosition, type Episode } from '../episodes'
import { farewell, welcome, payee, pay, coin, glint } from './hearthArt'
import { pen, type C } from './draw'
import type { XY } from './travel'
type Point = (x: number, y: number) => XY
type Stage = { e: Episode; at: XY; to?: XY; p?: Figure; q?: Figure }
type Box = XY & { width: number; height: number; target: string; title: string; info: string; hue: string }
const tint = { 收付: '#ffca76', 出生: '#ffa3ae', 离世: '#c6ccff', 地形: '#ffe9ab', 作业: '#a6efba' }
const offset = (q: XY, x: number, y: number) => ({ x: q.x + x, y: q.y + y })
export function hearthScene(site: (town: number, id: number) => XY) {
  let base: World | undefined,
    selected: string | undefined,
    rows: Stage[] = []
  let hits: Box[] = []
  function sync(w: World, focus?: string) {
    if (base === w && focus === selected) return rows
    base = w
    selected = focus
    rows = []
    if (!w.living) return rows
    const used = new Set<string>(),
      busy = new Set<number>()
    if (!focus) for (const a of w.landUse ?? []) if (a.person) busy.add(a.person)
    function person(a: Account) {
      if (a.kind !== '居民') return
      return (
        w.towns[a.town].people.alive.find((p) => p.id === a.id) ??
        w.life?.deaths.find((d) => d.person.id === a.id)?.person
      )
    }
    function hub(a: Account) {
      const r = a.kind === '旅团' ? w.trips.find((q) => q.id === a.id) : undefined
      if (r) {
        const tile = r.route[r.cursor]
        return { x: tile % w.map.width, y: Math.floor(tile / w.map.width) }
      }
      return offset(site(a.town, 3), 0, 0.29)
    }
    const list = episodes(w)
    for (const e of list) {
      if (focus && e.key !== focus) continue
      if (e.kind === '作业' || e.kind === '地形') continue
      const type = e.kind + e.town
      if (used.has(type)) continue
      if (!focus && w.flow && !(lifePosition(e, w.flow.phase) > 0 && lifePosition(e, w.flow.phase) < 1))
        continue
      const ids = cast(e)
      if (!focus && e.kind === '收付' && ids.some((id) => busy.has(id))) continue
      used.add(type)
      ids.forEach((id) => busy.add(id))
      if (e.kind === '收付') {
        const a = e.data.from,
          b = e.data.to,
          at = hub(a),
          to = hub(b)
        rows.push({ e, at, to: at.x !== to.x || at.y !== to.y ? to : undefined, p: person(a), q: person(b) })
      } else {
        const tile = e.kind === '离世' ? e.data.tile : undefined
        const at =
          tile !== undefined
            ? { x: tile % w.map.width, y: Math.floor(tile / w.map.width) }
            : offset(site(e.town, e.kind === '出生' ? 6 : 5), 0, 0.32)
        rows.push({ e, at })
      }
    }
    return rows
  }
  function center(w: World, e: Episode, width: number, height: number) {
    const row = sync(w, e.key)[0]
    if (!row) return
    const { at, to } = row
    if (!to) return { point: at, px: width > 650 ? 275 : 205 }
    return {
      point: { x: (at.x + to.x) / 2, y: (at.y + to.y) / 2 },
      px: Math.min(
        (width * 0.76) / (1 + Math.abs(at.x - to.x)),
        (height * 0.67) / (1 + Math.abs(at.y - to.y)),
        225,
      ),
    }
  }
  function draw(
    c: C,
    w: World,
    point: Point,
    px: number,
    width: number,
    height: number,
    progress: number,
    focus?: string,
  ) {
    hits = []
    for (const row of sync(w, focus)) {
      const { e, at, to } = row,
        here = point(at.x, at.y)
      if (!focus && (here.x < -70 || here.x > width + 70 || here.y < -70 || here.y > height + 70)) continue
      const u = w.flow ? lifePosition(e, progress) : progress
      const label = w.flow ? caption(e, progress) : e.title
      const hue = tint[e.kind]
      const marker = (q: XY, ex: number, ey: number) =>
        hits.push({
          x: q.x - ex,
          y: q.y - ey,
          width: 2 * ex,
          height: 2 * ey,
          target: e.key,
          title: label,
          info: w.towns[e.town].name + ' · ' + e.kind,
          hue,
        })
      if (!focus && (px < 65 || u >= 1)) {
        // Keep the endpoint available without covering the street for the rest of the season.
        if (e.kind === '收付' && px < 20) continue
        const dir = e.kind === '离世' ? -1 : 1
        const q = offset(here, px < 28 ? dir * 23 : 0, px < 28 ? -4 : -16)
        c.save()
        const { r, o } = pen(c, q.x, q.y)
        o('#142637ef', 0, 0, 10, 10)
        if (e.kind === '收付') coin(c, q.x, q.y, e.data.unit === '铜')
        else if (e.kind === '出生') {
          r(hue, -5, -4, 4, 4)
          r(hue, 1, -4, 4, 4)
          for (let i = 0; i < 6; i++) r(hue, i - 5, i - 1, 11 - 2 * i, 1)
        } else glint(c, q.x, q.y, hue)
        c.restore()
        marker(q, 11, 11)
        continue
      }
      const z = focus ? Math.min((width - 70) / 68, Math.max(1.8, px / 49)) : Math.min(4, px / 64)
      const dest = to ? point(to.x, to.y) : here
      c.save()
      c.translate(Math.round(here.x), Math.round(here.y))
      c.scale(z, z)
      if (focus) {
        // Lighting and ground shadow isolate the performers without replacing the world.
        const f = c.createRadialGradient(0, -4, 4, 0, -4, 33)
        f.addColorStop(0, '#fff0b876')
        f.addColorStop(1, '#fff0b800')
        c.fillStyle = f
        c.fillRect(-34, -38, 68, 68)
      }
      pen(c).o('#23304b39', 0, 1, 24, 5)
      if (e.kind === '出生') welcome(c, e.data, u)
      if (e.kind === '离世') farewell(c, e.data, u)
      if (e.kind === '收付') {
        const dx = to ? (dest.x - here.x) / z : 27,
          dy = to ? (dest.y - here.y) / z : 0
        if (!to) c.translate(-13, 0)
        const sign = dx < 0 ? -1 : 1
        payee(c, row.p, e.data.from, -sign, u)
        c.translate(dx, dy)
        payee(c, row.q, e.data.to, sign, u)
        c.translate(-dx, -dy)
        pay(c, dx, dy, e.data.amount, e.data.unit === '铜', u)
      }
      c.restore()
      marker(offset(here, 0, -8 * z), 28 * z, 16 * z)
      if (to) marker(dest, 14 * z, 18 * z)
      if (focus) {
        // Names and units only after selecting a specific record.
        const tag = (at: XY, label: string) => {
          c.save()
          c.font = 'bold 14px "Microsoft YaHei",sans-serif'
          c.textAlign = 'center'
          const half = Math.min(width / 2 - 12, c.measureText(label).width / 2 + 12)
          const x = Math.min(width - half - 4, Math.max(half + 4, at.x)),
            y = at.y + 7 * z
          c.fillStyle = '#152536ed'
          c.beginPath()
          c.roundRect(x - half, y, half * 2, 27, 6)
          c.fill()
          c.fillStyle = hue
          c.fillText(label, x, y + 18, half * 2 - 9)
          c.restore()
        }
        if (e.kind === '收付') {
          if (to) {
            tag(here, e.data.from.name)
            tag(dest, e.data.to.name + (w.flow && u < 0.78 ? ' 待收 ' : ' +') + e.data.amount + e.data.unit)
          } else tag(here, e.data.from.name + ' → ' + e.data.to.name + ' · ' + e.data.amount + e.data.unit)
        } else tag(here, label)
      }
    }
  }
  return {
    draw,
    center,
    sync,
    hit(x: number, y: number) {
      return hits.find((b) => x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height)
    },
  }
}
