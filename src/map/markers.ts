import type { Town, World } from '../core/types'
import type { C } from './draw'
import { colors, pen } from './draw'
import { flag, village } from './sprites'
import { conditions } from './environment'
import type { CivicEvent } from '../civicEvents'

type Box = { x: number; y: number; w: number; h: number }
export type Layer = 'terrain' | 'territory' | 'diplomacy' | 'migration' | 'ecology'
type Marker = {
  t: Town
  x: number
  y: number
  size: number
  body: Box
  label?: Box
  rank: number
  capital: boolean
  nation: number
  hue: string
  tag: string
  note?: { tag: string; tint: string; event: CivicEvent }
}
function collides(a: Box, b: Box) {
  return a.x < b.x + b.w + 2 && a.y < b.y + b.h + 2 && b.x < a.x + a.w + 2 && b.y < a.y + a.h + 2
}
export function layout(
  w: World,
  point: (x: number, y: number) => { x: number; y: number },
  zoom: number,
  width: number,
  height: number,
  layer: Layer,
  selected: number | null,
  highlight?: number[],
  extent?: (t: Town) => number,
  headline?: (t: Town) => Marker['note'],
): Marker[] {
  const positions = w.towns.map((t) => point(t.x, t.y))
  const scale = layer === 'terrain' ? 1 : layer === 'migration' ? 0.61 : 0.78
  const base = Math.max(zoom, width < 515 ? 0.46 : 0.67)
  const markers: Marker[] = []
  for (const t of w.towns) {
    const { x, y } = positions[t.id]
    const nation = t.pop ? t.polity.nation : t.id
    const capital = t.pop > 0 && nation === t.id
    const max = Math.min(
      ...positions.filter((p) => p !== positions[t.id]).map((p) => Math.hypot(p.x - x, p.y - y)),
    )
    const size = Math.max(
      0.22,
      Math.min(max / 121, base * scale * (capital ? 1 : 0.86), layer === 'terrain' ? 2.2 : 1.1),
    )
    const half = size * 39
    const r = extent?.(t)
    const body =
      r !== undefined
        ? { x: x - r, y: y - r, w: r * 2, h: r * 2 }
        : { x: x - half, y: y - 65 * size, w: 2 * half, h: 81 * size }
    if (body.y > height || y + size * 16 < 0 || body.x > width || x + half < 0) continue
    const rank = t.id === selected ? 4 : highlight?.includes(t.id) ? 3 : capital ? 2 : t.pop ? 1 : 0
    const env = layer === 'ecology' && t.pop ? conditions(t) : undefined
    const hue = t.pop ? (env?.color ?? colors[nation]) : '#bfc8ce'
    const note = !env && t.pop ? headline?.(t) : undefined
    markers.push({ t, x, y, size, body, rank, capital, nation, hue, note, tag: env?.label ?? note?.tag ?? '' })
  }
  markers.sort((a, b) => b.rank - a.rank || a.t.id - b.t.id)
  const occupied = [...markers.map((m) => m.body)]
  for (const m of markers) {
    const { x, y, body } = m
    const h = 22,
      w = m.t.name.length * 13 + 27 + (m.note ? 7+13*m.tag.length : m.tag ? 31 : 0)
    const down = body.y + body.h + 3,
      up = body.y - h - 3,
      right = x + body.w / 2 + 4,
      left = x - body.w / 2 - w - 4
    const candidates = [
      [x - w / 2, down],
      [x - w / 2, up],
      [right, y - h],
      [left, y - h],
      [x - w + 6, down],
      [x - 6, down],
      [x - w + 6, up],
      [x - 6, up],
    ].map(([a, b]) => ({ x: Math.round(a), y: Math.round(b), w, h }))
    m.label = candidates.find(
      (q) =>
        q.x > 1 &&
        q.y > 1 &&
        q.x + w < width - 1 &&
        q.y + h < height - 1 &&
        occupied.every((box) => !collides(q, box)),
    )
    if (m.label) occupied.push(m.label)
  }
  return markers
}

export function markerAt(markers: Marker[], x: number, y: number) {
  const inside = (a: Box) => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h
  return (
    markers.find((m) => m.label && inside(m.label)) ??
    markers.find((m) => inside(m.body) || Math.hypot(x - m.x, y - m.y) < 10)
  )
}
function crown(c: C, color: string, x: number, y: number) {
  const { p, r } = pen(c, x, y)
  p(color, -6, -3, -2, 0, 0, -5, 2, 0, 6, -3, 5, 3, -5, 3)
  r(color, -5, 4, 10, 1)
}
export function atlasTowns() {
  const sprites = new Map<number, HTMLCanvasElement>()
  return (c: C, markers: Marker[], seconds: number, labelsOnly = false) => {
    const ordered = markers.slice().reverse()
    for (const { t, x, y, size, hue, nation, rank, capital } of labelsOnly ? [] : ordered) {
      const stage = t.pop < 1 ? 0 : t.pop < 40 ? 1 : t.pop < 100 ? 2 : t.pop < 150 ? 3 : 4
      const key = 1000 * t.era + 10 * nation + stage
      if (!sprites.has(key)) sprites.set(key, village(nation, stage, t.era))
      c.save()
      c.translate(x, y)
      if (rank > 2) {
        c.beginPath()
        c.ellipse(0, 0, 47 * size, 21 * size, 0, 0, 7)
        c.lineWidth = 5
        c.strokeStyle = '#1c303a'
        c.stroke()
        c.lineWidth = 2
        c.strokeStyle = rank === 4 ? hue : '#fff9b7'
        c.stroke()
      }
      if (size < 0.31) {
        const { o, p } = pen(c)
        o('#16233c', 0, -4, 9, 9)
        if (capital) crown(c, hue, 0, -5)
        else p(hue, 0, -10, 5, -4, 0, 2, -5, -4)
      } else {
        c.scale(size, size)
        c.drawImage(sprites.get(key)!, -50, -70)
        if (t.pop) flag(c, 1, -62, hue, seconds + t.id)
      }
      c.restore()
    }
    c.save()
    c.font = 'bold 13px "Microsoft YaHei",sans-serif'
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    for (const { t, label, rank, hue, capital, tag, note } of ordered) {
      if (!label) continue
      const { x, y, w, h } = label
      c.fillStyle = '#182637f5'
      c.strokeStyle = hue + (rank > 2 ? '' : 'b3')
      c.lineWidth = rank > 2 ? 2 : 1
      c.beginPath()
      c.roundRect(x + 0.5, y + 0.5, w, h, 5)
      c.shadowColor = '#061521aa'
      c.shadowBlur = 5
      c.shadowOffsetY = 2
      c.fill()
      c.shadowColor = 'transparent'
      c.stroke()
      if (capital) crown(c, hue, x + 11, y + 11)
      else pen(c, x, y).p(hue, 7, 11, 11, 7, 15, 11, 11, 15)
      c.fillStyle = t.pop ? '#fffaed' : '#b7bace'
      c.fillText(t.name, x + 20, y + 11)
      if (tag) {
        c.fillStyle = note?.tint ?? hue
        c.fillText(tag, note ? x+26+13*t.name.length : x+w-33, y+11)
      }
    }
    c.restore()
  }
}
