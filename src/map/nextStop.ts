import type { XY } from './travel'
import type { C } from './draw'

// Clip a bearing to the viewport. It describes the current goal, not a path
// or an event history. Distances are CSS pixels regardless of zoom / DPR.
export function bearing(from: XY, to: XY, radius: number, width: number, height: number) {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    length = Math.hypot(dx, dy)
  if (!length) return
  const ux = dx / length,
    uy = dy / length
  let begin = radius + 2,
    end = length
  for (const [pos, dir, max] of [
    [from.x, ux, width],
    [from.y, uy, height],
  ]) {
    const pad = Math.min(16, max * 0.25)
    if (dir === 0) {
      if (pos < pad || pos > max - pad) return
      continue
    }
    const a = (pad - pos) / dir,
      b = (max - pad - pos) / dir
    begin = Math.max(begin, Math.min(a, b))
    end = Math.min(end, Math.max(a, b))
  }
  if (end <= begin) return
  return {
    a: { x: from.x + begin * ux, y: from.y + begin * uy },
    ux,
    uy,
    span: end - begin,
    offscreen: end < length,
  }
}

export function nextStop(c: C, from: XY, to: XY, radius: number, width: number, height: number) {
  const line = bearing(from, to, radius, width, height)
  if (!line) return
  const { a, ux, uy, span, offscreen } = line
  const ink = '#233044',
    gold = '#ffdc78',
    white = '#fff4c9'
  c.save()
  c.translate(a.x, a.y)
  c.rotate(Math.atan2(uy, ux))
  c.lineJoin = c.lineCap = 'round'
  c.setLineDash([6, 7])
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(span, 0)
  c.strokeStyle = ink
  c.lineWidth = 5
  c.stroke()
  c.strokeStyle = gold
  c.lineWidth = 2.5
  c.stroke()
  c.setLineDash([])
  function arrow(x: number, s: number) {
    c.beginPath()
    c.moveTo(x, 0)
    c.lineTo(x - 11 * s, -6 * s)
    c.lineTo(x - 8 * s, 0)
    c.lineTo(x - 11 * s, 6 * s)
    c.closePath()
    c.strokeStyle = ink
    c.lineWidth = 4
    c.stroke()
    c.fillStyle = gold
    c.fill()
  }
  // Include a bearing near the person in case a panel covers the far edge.
  for (let x = 28; x < span - 24; x += 128) arrow(x, 1)
  if (offscreen) arrow(span + 3, Math.min(1.45, span / 11))
  else {
    c.translate(span, 0)
    c.rotate(-Math.atan2(uy, ux))
    const r = Math.min(10, Math.max(4, span))
    c.beginPath()
    c.moveTo(0, -r)
    c.lineTo(r, 0)
    c.lineTo(0, r)
    c.lineTo(-r, 0)
    c.closePath()
    c.fillStyle = ink
    c.fill()
    c.strokeStyle = ink
    c.lineWidth = 6
    c.stroke()
    c.strokeStyle = gold
    c.lineWidth = 2.5
    c.stroke()
    c.fillStyle = white
    c.fillRect(-2, -2, 4, 4)
  }
  c.restore()
}
