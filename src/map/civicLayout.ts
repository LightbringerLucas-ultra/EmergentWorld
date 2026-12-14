import { concerns, localLabel, type CivicEvent } from '../civicEvents'
import type { Town } from '../core/types'
import type { XY } from './travel'

export type CivicBox = XY & { w: number; h: number }
export type CivicMarker = {
  town: number
  anchor: XY
  item: CivicEvent
  label: string
  chosen: boolean
  linked: boolean
  box?: CivicBox
  compact: boolean
}
export function civicSpace(width: number, height: number) {
  const stacked = width < 810
  const y = stacked ? 54 : 63
  const controls = !stacked ? 62 : height < 350 ? 135 : 181
  return {
    x: 9,
    y,
    w: width - (stacked ? 18 : 318),
    h: Math.max(72, height - y - controls),
  }
}
export function intersects(a: CivicBox, b: CivicBox, pad = 4) {
  return a.x + a.w + pad > b.x && a.x < b.x + b.w + pad && a.y + a.h + pad > b.y && a.y < b.y + b.h + pad
}
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export function linkControl(a: XY, b: XY): XY {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const bow = Math.min(0.3, 71 / Math.max(1, Math.hypot(dx, dy)))
  return { x: (a.x + b.x) / 2 + dy * bow, y: (a.y + b.y) / 2 - dx * bow }
}
export function onLink(a: XY, control: XY, b: XY, t: number): XY {
  const u = 1 - t
  return {
    x: u * u * a.x + 2 * t * u * control.x + t * t * b.x,
    y: u * u * a.y + 2 * t * u * control.y + t * t * b.y,
  }
}
// Allow enough room for the curved path, its outline and arrowheads.
// If the map is too dense the labels on the two ends still take priority.
function reserveLink(a: XY, b: XY, used: CivicBox[]) {
  const control = linkControl(a, b)
  const n = Math.min(128, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 9))
  for (let i = 1; i < n; i++) {
    const p = onLink(a, control, b, i / n)
    used.push({ x: p.x - 5, y: p.y - 5, w: 10, h: 10 })
  }
}
export function placeCard(at: XY, width: number, height: number, gap: number, area: CivicBox, used: CivicBox[]) {
  if (width > area.w || height > area.h) return
  let best: CivicBox | undefined,
    cost = Infinity
  for (const sep of [gap, gap + 24, gap + 53, gap + 85]) {
    for (const [dx, dy] of [
      [0, -1],
      [0, 1],
      [1, 0],
      [-1, 0],
      [0.74, -1],
      [-0.74, -1],
      [0.74, 1],
      [-0.74, 1],
      [1, 0.7],
      [-1, 0.7],
    ]) {
      const b = {
        x: Math.round(clamp(at.x + dx * (width / 2 + sep) - width / 2, area.x, area.x + area.w - width)),
        y: Math.round(clamp(at.y + dy * (height / 2 + sep) - height / 2, area.y, area.y + area.h - height)),
        w: width,
        h: height,
      }
      const a = Math.abs(b.x + width / 2 - at.x),
        d = Math.abs(b.y + height / 2 - at.y)
      const distance = Math.hypot(Math.max(0, a - width / 2), Math.max(0, d - height / 2))
      if (distance < gap * 0.7) continue
      const score = distance + a * 0.22 + d * 0.08 + (b.y > at.y ? 1 : 0)
      if (score >= cost || used.some((u) => intersects(u, b))) continue
      best = b
      cost = score
    }
    if (best && cost < gap + 25) break
  }
  return best
}

// Always keep the selected town and the other end of a real link first.
// At high density some towns retain only a selectable marker.
export function civicLayout(
  towns: Town[],
  rows: CivicEvent[],
  selected: CivicEvent | undefined,
  anchor: (t: Town) => XY,
  width: number,
  height: number,
  px: number,
) {
  const area = civicSpace(width, height)
  const occupied: CivicBox[] = []
  const routes: CivicBox[] = []
  const markers: CivicMarker[] = []
  for (const t of towns) {
    const { x, y } = anchor(t)
    if (x < area.x - 6 || x > area.x + area.w + 6 || y < area.y - 8 || y > area.y + area.h + 8) continue
    const linked = !!selected && concerns(selected, t.id)
    const item = linked ? selected : rows.find((v) => concerns(v, t.id))
    if (t.pop || item) occupied.push({ x: x - 9, y: y - 9, w: 18, h: 18 })
    if (!item) continue
    markers.push({
      town: t.id,
      item,
      anchor: { x, y },
      chosen: selected?.town === t.id,
      linked,
      label: localLabel(item, t.id),
      compact: false,
    })
  }
  const order = (m: CivicMarker) => (m.chosen ? 2 : m.linked ? 1 : 0)
  markers.sort((a, b) => order(b) - order(a) || b.item.rank - a.item.rank || a.town - b.town)
  for (const e of rows) {
    if (e.other === undefined || e.state === 'withdrawn') continue
    const a = markers.find((m) => m.town === e.other),
      b = markers.find((m) => m.town === e.town)
    if (a && b && (a.linked || b.linked)) reserveLink(a.anchor, b.anchor, routes)
  }
  for (const m of markers) {
    const compact = area.w < 495 || area.h < 255
    const width = Math.max(137, Math.ceil(56 + m.label.length * 12.5))
    const gap = Math.min(34, Math.max(14, px * 3.5))
    const used = routes.length ? occupied.concat(routes) : occupied
    const box = !compact && placeCard(m.anchor, width, 50, gap, area, used)
    if (box) m.box = box
    else {
      m.compact = true
      const small = Math.max(75, Math.ceil(17 + m.label.length * 11.8))
      m.box = placeCard(m.anchor, small, 42, 13, area, used)
      if (!m.box && routes.length) m.box = placeCard(m.anchor, small, 42, 13, area, occupied)
    }
    if (m.box) occupied.push(m.box)
  }
  return markers
}

export type LocalBoard = {
  site: CivicEvent['site']
  anchor: XY
  events: CivicEvent[]
  labels: string[]
  bounds?: CivicBox
}
export function boardSize(boards: LocalBoard[], board: LocalBoard, base: number) {
  let size = base
  for (const b of boards) {
    if (b === board) continue
    const dx = Math.abs(b.anchor.x - board.anchor.x)
    const dy = Math.abs(b.anchor.y - board.anchor.y)
    size = Math.min(size, Math.max((dx - 2) / 1.09, (dy - 2) / 0.76))
  }
  return Math.max(14, Math.floor(size))
}
// Multiple decisions can share one square or use the same granary. Group
// their receipts at that door instead of overprinting a stack of badges.
export function localBoards(
  rows: CivicEvent[],
  town: number,
  selected: CivicEvent,
  at: (site: CivicEvent['site']) => XY,
  area: CivicBox,
  px: number,
) {
  const locations = new Map<number, LocalBoard>()
  const used: CivicBox[] = []
  const compact = area.w < 460 || area.h < 300
  const room = compact ? 2 : 3
  for (const e of [selected, ...rows]) {
    if (!concerns(e, town)) continue
    let board = locations.get(e.site)
    if (!board) {
      const anchor = at(e.site)
      if (anchor.x < area.x || anchor.y < area.y || anchor.x > area.x + area.w || anchor.y > area.y + area.h)
        continue
      board = { site: e.site, anchor, events: [], labels: [] }
      locations.set(e.site, board)
      const d = Math.min(25, px * 0.26)
      used.push({ x: anchor.x - d, y: anchor.y - d, w: d * 2, h: d * 2 })
    }
    if (board.events.includes(e) || board.events.length >= room) continue
    if (e.kind === '储备' && board.events.length) continue
    board.events.push(e)
    board.labels.push(localLabel(e, town))
  }
  const square = locations.get(5),
    school = locations.get(2)
  if (
    square &&
    school &&
    school.events.some(
      (e) =>
        e.kind === '公学' && square.events.some((a) => a.kind === '议政' && a.winner === 2 && a.tick === e.tick),
    )
  ) {
    reserveLink(square.anchor, school.anchor, used)
  }
  for (const b of locations.values()) {
    const text = Math.max(...b.labels.map((v) => v.length)) * (compact ? 11 : 13)
    const w = Math.max(compact ? 72 : 104, Math.ceil(text + 22))
    const gap = Math.max(16, Math.min(49, px * 0.46))
    const h = 8 + b.events.length * (compact ? 22 : 25)
    b.bounds = placeCard(b.anchor, w, h, gap, area, used) ?? placeCard(b.anchor, w, h, 13, area, used)
    if (b.bounds) used.push(b.bounds)
  }
  return [...locations.values()]
}
