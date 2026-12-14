import { walkingCursor, tripOffset, travelPhase, cartOffset } from './travelMotion'
import { kitCart } from './macroArt'
import { crossingAt } from '../core/waterTravel'
import { ferries, ferryPose } from './ferryArt'
import type { World } from '../core/types'
import { location, tripColor, type Trip, type XY } from './travel'
import { type C, pen } from './draw'
import { personSprite, pigment } from './resident'

type Project = (x: number, y: number) => XY
type Choice = { trip: number; person: number }
type Mark = XY & Choice & { rx: number; ry: number; individual: boolean }
type Motion = { from: number; cursor: number; tile: number; tick: number; at: number }
const tile = (t: Trip) => t.route[t.cursor]
const stopped = (t: Trip) => t.blocked || t.mode === '补给' || t.mode === '扎营'
const sailing = (w: World, t: Trip) => t.mode === '渡海' || (t.sea && w.map.tiles[tile(t)] < 2)
const navy = '#223445'
const cream = '#ffe6a0'

// The units below are hundredths of one terrain cell. Reserve a separate berth
// for each party resting in the same cell. No sampling or simulated locations
// are written back to the world. Children get their own hit targets.
function berth(w: World, t: Trip) {
  if (w.flow?.individual) {
    // Stable lanes by origin (at most one trip per origin). Another party
    // passing through the same tile should never relocate the first one.
    const lane = t.from ?? t.id
    if (w.flow.seasons)
      return { x: (((lane * 7) % 17) - 8) * 0.003, y: (((lane * 13) % 17) - 8) * 0.004, unit: 0.01 }
    return { x: (((lane * 7) % 17) - 8) * 0.01513, y: (((lane * 13) % 17) - 8) * 0.01661, unit: 0.01 }
  }
  const here = tile(t)
  let count = 0,
    rank = 0
  for (const r of w.trips)
    if (tile(r) === here) {
      count++
      if (r.id < t.id) rank++
    }
  const n = Math.ceil(Math.sqrt(count))
  const rows = Math.ceil(count / n)
  return { x: ((rank % n) - (n - 1) / 2) / n, y: (Math.floor(rank / n) - (rows - 1) / 2) / n, unit: 0.01 / n }
}
function crossing(t: Trip, w: World, time: number) {
  if (!w.flow?.seasons) return
  const v = crossingAt(w, t, travelPhase(w, time))
  if (!v) return
  const base = at(w, t, v.cursor)
  function offset(step: number) {
    const p = at(w, t, step)
    return { x: (p.x - base.x) * 100, y: (p.y - base.y) * 100 }
  }
  return { v, bank: offset(v.bank ?? v.cursor), ship: offset(v.ship) }
}
function seats(t: Trip, w: World, time: number, ferry = crossing(t, w, time)) {
  const b = berth(w, t)
  const n = t.seats?.length ?? t.people.length
  const cols = Math.ceil(Math.sqrt(1.5 * n)),
    rows = Math.ceil(n / cols)
  const dx = Math.min(15, 64 / cols),
    dy = Math.min(16, 43 / rows)
  const leader = Math.max(
    0,
    t.people.findIndex((p) => p.id === t.lead),
  )
  return (i: number) => {
    const j = t.seats ? t.seats.indexOf(t.people[i].id) : i === leader ? 0 : i === 0 ? leader : i
    const row = Math.floor(j / cols),
      width = Math.min(cols, n - row * cols)
    const x = ((j % cols) - (width - 1) / 2) * dx
    const y = (row - (rows - 1) / 2) * dy + 5
    const size = Math.min(dx / 12, dy / 17) * (t.people[i].age < 64 ? 0.79 : 1)
    if (ferry) {
      const q = ferryPose(ferry.v, ferry.bank, ferry.ship, { x, y, size }, j, n)
      return { ...q, lead: i === leader }
    }
    const seat = { x: x / 100 + b.x, y: y / 100 + b.y, size }
    const p = w.flow?.individual ? tripOffset(w, t, t.people[i], seat, travelPhase(w, time)) : seat
    return {
      x: p === seat ? x : (p.x - b.x) * 100,
      y: p === seat ? y : (p.y - b.y) * 100,
      approaching: p !== seat && !('waiting' in p && p.waiting),
      size: p.size,
      lead: i === leader,
    }
  }
}
function position(w: World, id: number, getAt?: (t: Trip) => XY, time = 0): XY | undefined {
  // In-flight and Dawn colony rosters are deliberately excluded. Landed
  // travellers leave the roster and must be looked up in their new town.
  for (const t of w.trips) {
    const k = t.people.findIndex((p) => p.id === id)
    if (k < 0) continue
    const p = seats(t, w, time)(k),
      u = berth(w, t),
      cell = getAt ? getAt(t) : w.flow?.seasons
        ? at(w, t, walkingCursor(w, t, travelPhase(w, time))) : location(tile(t), w.map.width)
    return { x: cell.x + u.x + p.x * u.unit, y: cell.y + u.y + p.y * u.unit }
  }
}
function at(w: World, t: Trip, k: number) {
  const i = Math.floor(k),
    f = k - i
  const a = location(t.route[i], w.map.width)
  if (!f) return a
  const b = location(t.route[i + 1], w.map.width)
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
}
function line(c: C, w: World, t: Trip, k: number, point: Project, px: number, time: number, active: boolean) {
  c.save()
  c.lineJoin = c.lineCap = 'round'
  const width = Math.max(1.6, Math.min(5, px / 30))
  function dot(j: number) {
    const p = at(w, t, j)
    return point(p.x, p.y)
  }
  function trace(start: number, end: number, planned: boolean) {
    const q = dot(start)
    c.beginPath()
    c.moveTo(q.x, q.y)
    for (let i = Math.floor(start) + 1; i < end; i++) {
      const p = dot(i)
      c.lineTo(p.x, p.y)
    }
    const dst = dot(end)
    c.lineTo(dst.x, dst.y)
    c.setLineDash(planned ? [width * 3, width * 4] : [])
    c.lineDashOffset = planned && !stopped(t) ? -(time % 2) * width * 7 : 0
    c.lineWidth = width + 2
    c.strokeStyle = active ? '#182746c8' : '#1024316a'
    c.stroke()
    c.strokeStyle = tripColor(t)
    c.lineWidth = width
    c.stroke()
  }
  if (!active) c.globalAlpha = 0.68
  if (k > 0) trace(active ? 0 : Math.max(0, k - 2), k, false)
  if (k < t.route.length - 1)
    trace(k, active ? t.route.length - 1 : Math.min(t.route.length - 1, k + 3), true)
  c.restore()
}

function flag(c: C, x: number, y: number, hue: string, time: number) {
  const { p, r } = pen(c, x, y),
    wave = Math.round(Math.sin(time * 3))
  r(navy, 0, -13, 2, 15)
  r(cream, 0, -15, 2, 2)
  p(navy, 2, -13, 15, -11 + wave, 11, -8, 14, -5 + wave, 2, -5)
  p(hue, 2, -12, 12, -10 + wave, 9, -8, 11, -6, 2, -6)
  r('#fff6e0', 3, -11, 3, 3)
}
function cargo(c: C, t: Trip, x: number, y: number) {
  const { r } = pen(c, x, y)
  const count = Math.min(4, Math.ceil(t.food / t.people.length))
  for (let i = 0; i < count; i++) {
    const off = i * 6
    r('#4c3d37', off, 1, 6, 7)
    r('#d18a47', off + 1, 0, 4, 7)
    r('#ffe1a3', off + 1, 0, 4, 2)
    r('#784836', off + 1, 4, 4, 1)
  }
}
// The side-on hull has an open deck so no passenger is hidden behind a sail.
function vessel(c: C, t: Trip, time: number, west: boolean) {
  c.save()
  if (west) c.scale(-1, 1)
  const { r, p, o } = pen(c)
  const foam = Math.round(Math.sin(time * 2) * 3)
  o('#17456a73', 0, 11, 48, 28)
  r('#a1e5d8', -40 + foam, 33, 25, 1)
  r('#85d7d4', 10 - foam, 36, 21, 1)
  p(navy, -44, -18, 31, -18, 47, 0, 37, 29, 26, 34, -32, 34, -44, 26)
  p('#8a4934', -42, -15, 31, -15, 45, 1, 34, 28, 23, 32, -32, 32, -42, 24)
  p('#ecc27b', -42, -20, 30, -20, 44, -1, 33, 26, -36, 26, -42, 19)
  p('#b5774d', -40, -18, 29, -18, 41, -1, 31, 24, -34, 24, -40, 18)
  for (let j = 0; j < 7; j++) {
    r('#92583d', -35, j * 6 - 15, 65, 1)
    r('#ca915d', -25 + (j % 3) * 11, j * 6 - 14, 20, 1)
  }
  for (let x = -24; x <= 22; x += 13) {
    r(navy, x, 28, 4, 2)
    r('#fcb664', x, 28, 2, 1)
  }
  r(navy, -6, -39, 3, 24)
  r('#ffe19a', -5, -40, 1, 23)
  p('#313946', -5, -43, 25, -24, -5, -19)
  p('#fff7df', -4, -41, 21, -24, -4, -21)
  p('#eb995a', -4, -37, 15, -24, 7, -24, -4, -32)
  p('#abd7d5', -7, -40, -7, -21, -21, -25)
  flag(c, -36, -23, tripColor(t), time)
  cargo(c, t, -35, -22)
  c.restore()
}
function station(c: C, t: Trip, time: number) {
  const { r, p, o } = pen(c)
  o('#1b2f375e', -4, -21, 32, 4)
  p(navy, -27, -19, -16, -39, 0, -39, 9, -19)
  p('#f6c469', -25, -20, -16, -37, -6, -20)
  p('#c06e43', -15, -37, -1, -37, 7, -20, -6, -20)
  p('#433640', -21, -20, -16, -29, -12, -20)
  flag(c, -3, -32, tripColor(t), time)
  r('#4c3731', 10, -18, 24, 2)
  cargo(c, t, 10, -25)
  if (t.short || t.blocked) {
    r('#ad3b36', -36, -32, 7, 12)
    r('#fff5cd', -33, -30, 2, 5)
    r('#fff5cd', -33, -23, 2, 2)
  }
}
function shipIcon(c: C, x: number, y: number, s: number, hue: string) {
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  const { p, r } = pen(c)
  p(navy, -8, 0, 8, 0, 4, 5, -5, 5)
  r(hue, -5, 1, 10, 2)
  p('#eafdfb', 0, -9, 0, -1, -6, -1)
  p(hue, 1, -8, 6, -1, 1, -1)
  c.restore()
}

export function procession() {
  let marks: Mark[] = []
  const clocks = new Map<number, Motion>()
  function clear() {
    marks = []
    clocks.clear()
  }
  function progress(w: World, r: Trip, time: number) {
    if (w.flow?.individual) return walkingCursor(w, r, travelPhase(w, time))
    let m = clocks.get(r.id)
    if (!m || w.tick !== m.tick || m.cursor !== r.cursor || m.tile !== tile(r)) {
      const from =
        m && m.tick === w.tick - 1 && r.route[m.cursor] === m.tile && r.cursor > m.cursor && time > 0
          ? m.cursor
          : r.cursor
      clocks.set(r.id, (m = { cursor: r.cursor, from, tile: tile(r), tick: w.tick, at: time }))
    }
    if (!time || time < m.at) m.from = r.cursor
    return m.from + (m.cursor - m.from) * Math.min(1, Math.max(0, (time - m.at) / 0.3))
  }
  function draw(
    c: C,
    w: World,
    point: Project,
    px: number,
    width: number,
    height: number,
    time: number,
    active: number | null,
    focus?: number,
  ) {
    marks = []
    for (const id of clocks.keys()) if (!w.trips.some((r) => r.id === id)) clocks.delete(id)
    const paths = w.trips.filter((r) => r.people.length).map((t) => ({ t, k: progress(w, t, time) }))
    if (px > 30) for (const { t, k } of paths) if (!t.musterThrough) line(c, w, t, k, point, px, time, t.id === active)
    for (const { t, k } of paths) {
      const base = at(w, t, k),
        b = berth(w, t)
      const anchor = point(base.x + b.x, base.y + b.y)
      const size = px * b.unit,
        extent = Math.max(12, size * 52)
      const { x, y } = anchor
      const ferry = crossing(t, w, time)
      const margin = w.flow?.individual && (k === 0 || k === t.route.length - 1) ? px * 12 : ferry ? px * 1.55 : extent
      if (x + margin < 0 || y + margin < 0 || x - margin > width || y - margin > height) continue
      const member = seats(t, w, time, ferry),
        color = tripColor(t),
        sea = w.flow?.seasons ? !!ferry : w.flow?.individual ? w.map.tiles[t.route[Math.round(k)]] < 2 : sailing(w, t)
      const ahead = location(t.route[Math.min(t.route.length - 1, Math.floor(k) + 1)], w.map.width)
      const tilt = ahead.x < base.x,
        selected = active === t.id
      const lead = t.people.some((p) => p.id === t.lead) ? t.lead : t.people[0].id
      const far = size < 0.23
      c.save()
      c.imageSmoothingEnabled = false
      if (selected) {
        c.strokeStyle = '#ffee9e'
        c.lineWidth = 2
        c.beginPath()
        c.ellipse(x, y, extent, extent * 0.78, 0, 0, Math.PI * 2)
        c.stroke()
      }
      marks.push({
        person: lead,
        trip: t.id,
        x,
        y,
        rx: Math.max(8, 44 * size),
        ry: Math.max(8, 38 * size),
        individual: false,
      })
      if (far && sea) shipIcon(c, x, y, Math.min(1.2, 0.7 + size * 2), color)
      c.translate(x, y)
      c.scale(size, size)
      if (!far && !t.musterThrough) {
        if (ferry) ferries(c, ferry.v, ferry.bank, ferry.ship, time, color, tilt)
        else if (sea) vessel(c, t, time, tilt)
        else if (stopped(t)) station(c, t, time)
        else flag(c, -8, -19, color, time)
      }
      if (!far && !sea && !ferry && w.flow && t.kit) {
        const cart = cartOffset(w, t, travelPhase(w, time))
        if (cart) kitCart(c, (cart.x-b.x)*100, (cart.y-b.y)*100, t.kit.wood, t.kit.stone, time,
          !stopped(t) || !!t.musterThrough)
      }
      for (let i = 0; i < t.people.length; i++) {
        const p = t.people[i],
          m = member(i),
          s = m.size
        const cx = x + m.x * size,
          cy = y + m.y * size,
          zoom = size * s
        if (cx + zoom * 7 < 0 || cy + zoom * 10 < 0 || cx - zoom * 7 > width || cy - zoom * 10 > height)
          continue
        if (zoom < 0.54) {
          const q = Math.max(far && sea ? 0.9 : 1.4, zoom * 9) / size
          c.fillStyle = navy
          c.fillRect(m.x - q * 0.6, m.y - q * 0.6, q * 1.2, q * 1.3)
          c.fillStyle = m.lead ? cream : pigment[p.job]
          c.fillRect(m.x - q * 0.45, m.y - q * 0.48, q * 0.9, q * 0.88)
        } else {
          c.save()
          c.translate(m.x, m.y + 7 * s)
          c.scale(tilt ? -s : s, s)
          pen(c).o('#28233175', 0, 0, 6, 2)
          if (m.lead) pen(c).r(cream, -4, 1, 9, 1)
          const marching = w.flow?.individual ? t.leg?.tick === w.tick && k < t.leg.to : k < t.cursor
          const stride =
            m.approaching || (marching && !sea && !stopped(t)) ? 1 + (Math.floor(time * 10 + i) % 2) : 0
          personSprite(c, p, stride, false, false)
          if ('timber' in m && m.timber) {
            const { r } = pen(c)
            r('#663529', -11, -7, 21, 4)
            r('#dda058', -10, -7, 19, 3)
            r('#ffe7ac', -9, -7, 16, 1)
            r('#ffe3a7', 8, -6, 2, 2)
          }
          c.restore()
        }
        if (p.id === focus && zoom >= 0.54) {
          c.beginPath()
          c.ellipse(m.x, m.y, 7 * s, 10 * s, 0, 0, Math.PI * 2)
          c.strokeStyle = '#362e36'
          c.lineWidth = 4 / size
          c.stroke()
          c.strokeStyle = '#fff19a'
          c.lineWidth = 2 / size
          c.stroke()
        }
        if (!far)
          marks.push({
            person: p.id,
            trip: t.id,
            x: cx,
            y: cy,
            rx: Math.max(4, 6 * zoom),
            ry: Math.max(5, 9 * zoom),
            individual: true,
          })
      }
      c.restore()
    }
  }
  function hit(x: number, y: number): Choice | undefined {
    let best = Infinity,
      result: Choice | undefined
    for (const m of marks) {
      const dx = Math.abs(x - m.x) / m.rx,
        dy = Math.abs(y - m.y) / m.ry
      if (dx > 1 || dy > 1) continue
      const score = dx * dx + dy * dy + (m.individual ? 0 : 3)
      if (score <= best) {
        result = { person: m.person, trip: m.trip }
        best = score
      }
    }
    return result
  }
  return {
    draw,
    hit,
    position,
    clear,
    follow(w: World, id: number, time: number) {
      return position(w, id, (t) => at(w, t, progress(w, t, time)), time)
    },
  }
}
