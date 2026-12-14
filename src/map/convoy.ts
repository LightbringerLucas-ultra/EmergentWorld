import { pen, type C } from './draw'
import { personSprite } from './resident'
import { ship } from './sprites'
import { tripColor, atStep, type Itinerary, type Trip, type XY } from './travel'

type Rect = XY & { w: number; h: number }
type Pin = { trip: Trip; moving: boolean; site: XY; box: Rect; end: XY; active: boolean }
const within = (r: Rect, p: XY) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h
export const pinAt = (pins: Pin[], pt: XY, routes = true) =>
  pins.find((i) => within(i.box, pt)) ??
  pins.find((i) => Math.hypot(pt.x - i.site.x, pt.y - i.site.y) < 10) ??
  pins.find(
    (i) => routes && i.trip.to === -1 && Math.abs(pt.x - i.end.x) < 17 && Math.abs(pt.y - i.end.y + 6) < 19,
  )

export function plot(
  c: C,
  lines: (Itinerary & { step: number })[],
  tracked: number | null,
  project: (x: number, y: number) => XY,
  width: number,
  height: number,
  obstacles: Rect[],
  routes = true,
) {
  const occupied = [
    ...obstacles,
    { x: 0, y: 0, w: Math.min(300, width - 40), h: 90 },
    { x: 0, y: height - 61, w: 157, h: 61 },
  ]
  const pins: Pin[] = []
  c.save()
  const linesInOrder = lines
    .slice()
    .sort((a, b) => Number(b.trip.id === tracked) - Number(a.trip.id === tracked))
  for (const { trip, points, step } of linesInOrder) {
    const active = tracked === trip.id,
      hue = tripColor(trip)
    const screen = routes ? points.map((p) => project(p.x, p.y)) : []
    const q = atStep(points, step),
      site = project(q.x, q.y)
    const end = screen.at(-1) ?? site
    const { x, y } = site
    c.globalAlpha = tracked === null || active ? 1 : 0.55
    function path(last: number, thin: boolean) {
      c.beginPath()
      for (let j = 0; j <= last; j++) c.lineTo(screen[j].x, screen[j].y)
      if (!thin) c.lineTo(x, y)
      c.lineJoin = 'round'
      c.lineCap = 'round'
      c.setLineDash([])
      c.lineWidth = active ? 8 : 6
      c.strokeStyle = thin ? '#192c42b9' : '#12213afa'
      c.stroke()
      c.setLineDash(thin ? [5, 6] : [])
      c.lineWidth = active ? 3.6 : 2.6
      c.strokeStyle = hue
      c.stroke()
    }
    if (routes) path(screen.length - 1, true)
    if (routes && step > 0) path(Math.floor(step), false)
    c.setLineDash([])
    if (routes && trip.to < 0) {
      const { o, r, p } = pen(c, end.x, end.y)
      o('#16283b', 0, 0, 17, 8)
      o(hue, 0, 0, 15, 6)
      o('#3c4450', 0, 0, 12, 4)
      r('#17283b', -2, -26, 4, 26)
      r('#fff1ca', -1, -26, 2, 26)
      p('#17283b', 1, -26, 21, -21, 1, -13)
      p(hue, 1, -24, 16, -21, 1, -16)
      r('#fffcdf', 4, -22, 3, 3)
      occupied.push({ x: end.x - 18, y: end.y - 27, w: 38, h: 36 })
    }
    if (x < -6 || x > width + 6 || y < -6 || y > height + 6) continue
    const w = active ? 77 : 65,
      h = active ? 62 : 49
    const candidates = [
      [x - w / 2, y - h - 10],
      [x - w / 2, y + 12],
      [x + 13, y - h / 2],
      [x - w - 13, y - h / 2],
      [x + 36, y - h - 16],
      [x - w - 36, y - h - 16],
      [x + 36, y + 16],
      [x - w - 36, y + 16],
      [x - w / 2, y + 40],
      [x - w / 2, y - 64 - h],
    ].map(([a, b]) => ({
      x: Math.round(Math.min(width - w - 4, Math.max(4, a))),
      y: Math.round(Math.min(height - h - 4, Math.max(4, b))),
      w,
      h,
    }))
    const cost = (a: Rect) => {
      let total = 0
      for (const b of occupied)
        total +=
          Math.max(0, Math.min(a.x + w, b.x + b.w) - Math.max(a.x, b.x) + 3) *
          Math.max(0, Math.min(a.y + h, b.y + b.h) - Math.max(a.y, b.y) + 3)
      return total
    }
    const box = candidates.reduce((best, p) => (cost(best) <= cost(p) ? best : p))
    occupied.push(box)
    pins.push({ trip, site, end, box, active, moving: step < trip.cursor })
  }
  c.restore()
  return pins
}

let boat: HTMLCanvasElement | undefined
export function emblem(c: C, t: Trip, now: number, walking: boolean) {
  const { r, p } = pen(c),
    f = Math.floor(now * 10)
  if (t.mode === '渡海' || t.mode === '渡河') {
    boat ??= ship()
    r('#37aebc', -21, -3, 42, 2)
    r('#78e7d5', -19, 0, 10, 1)
    r('#65cbe4', 8, -1, 12, 1)
    c.drawImage(boat, -17, -28 + Math.sin(now * 2), 33, 29)
    return
  }
  if (t.mode === '陆行') {
    // Show the actual expedition leader and up to two fellow travellers.
    const leader = t.people.find((v) => v.id === t.lead) ?? t.people[0]
    if (!leader) return
    const sample = [...t.people.filter((v) => v !== leader).slice(0, 2), leader]
    sample.forEach((person, i) => {
      c.save()
      c.translate(12 * (i - (sample.length - 1) / 2) - 2, (i % 2) * 2 - 3)
      if (person.age < 64) c.scale(0.84, 0.84)
      if (person === leader) {
        const s = pen(c)
        s.r('#dfaa63', 5, -19, 1, 20)
        s.p(tripColor(t), 5, -19, 13, -16, 5, -13)
      }
      personSprite(c, person, walking ? 1 + ((i + f) % 2) : 0, false, false)
      c.restore()
    })
    return
  }
  if (t.mode === '扎营') {
    p('#975138', -20, -2, -7, -20, 7, -2)
    p('#ffcc7d', -20, -2, -7, -20, 0, -2)
    p('#48334b', -13, -2, -8, -11, -4, -2)
    r('#db7745', -15, -10, 4, 2)
    r('#ac7246', 5, -2, 13, 2)
    p('#fa753c', 6, -3, 9, -9, 11, -6, 13, -15 + Math.sin(now * 6), 17, -3)
    p('#ffe77a', 9, -3, 12, -9, 14, -3)
  } else {
    for (const [x, y] of [
      [-21, -11],
      [-10, -11],
      [-15, -20],
    ]) {
      r('#95573c', x, y, 10, 9)
      r('#f3c273', x, y, 10, 2)
      r('#cd8350', x + 1, y + 2, 6, 6)
      r('#ffd68f', x + 4, y, 2, 9)
    }
    c.save()
    c.translate(10, -2)
    if (t.people[0]) personSprite(c, t.people[0], 0, false, false)
    c.restore()
  }
}

export function showPins(c: C, pins: Pin[], time: number) {
  for (const { box, site, trip, active, moving } of pins.slice().reverse()) {
    c.save()
    const hue = tripColor(trip),
      { x, y, w, h } = box
    const center = x + w / 2
    c.beginPath()
    c.moveTo(site.x, site.y)
    c.lineTo(center, y + h * 0.52)
    c.lineWidth = 4
    c.strokeStyle = '#1b2843'
    c.stroke()
    c.lineWidth = 2
    c.strokeStyle = hue
    c.stroke()
    const { o } = pen(c, site.x, site.y)
    o('#172438', 0, 0, 7, 7)
    o(hue, 0, 0, 5, 5)
    o('#fffbea', 0, 0, 2, 2)
    c.beginPath()
    c.roundRect(x, y, w, h, 8)
    c.shadowColor = '#10142599'
    c.shadowBlur = 8
    c.shadowOffsetY = 3
    c.fillStyle = '#192f43f7'
    c.fill()
    c.shadowColor = 'transparent'
    c.lineWidth = active ? 2 : 1
    c.strokeStyle = hue
    c.stroke()
    c.font = 'bold 12px "Microsoft YaHei",sans-serif'
    c.fillStyle = hue
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(trip.mode + ' ' + trip.people.length + '人', center, y + h - 11, w - 6)
    c.translate(center, y + h - 19)
    c.scale(active ? 1.54 : 1.06, active ? 1.54 : 1.06)
    emblem(c, trip, time, moving)
    c.restore()
  }
}
