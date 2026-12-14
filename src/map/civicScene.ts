import type { Town, World } from '../core/types'
import {
  civicEvents,
  concerns,
  highlighted,
  inTopic,
  localLabel,
  topicColor,
  type CivicChoice,
  type CivicEvent,
} from '../civicEvents'
import { colors, surface, type C } from './draw'
import {
  boardSize,
  civicLayout,
  civicSpace,
  linkControl,
  localBoards,
  onLink,
  placeCard,
  type CivicBox,
} from './civicLayout'
import { artHeight, artWidth, paintCivic } from './civicArt'
import type { XY } from './travel'

type Project = (x: number, y: number) => XY
type Pick = { box: CivicBox; item: CivicEvent; town: number }
type PublicSite = (t: Town, index: number) => XY
const tau = Math.PI * 2
const clamp = (x: number) => Math.max(0, Math.min(1, x))
const circle = (c: C, q: XY, r: number, color: string) => {
  c.fillStyle = color
  c.beginPath()
  c.arc(q.x, q.y, r, 0, tau)
  c.fill()
}
function pointOnBox(p: XY, b: CivicBox) {
  return { x: Math.max(b.x + 5, Math.min(b.x + b.w - 5, p.x)), y: Math.max(b.y, Math.min(b.y + b.h, p.y)) }
}
function leader(c: C, p: XY, b: CivicBox, ink: string) {
  const at = pointOnBox(p, b)
  c.beginPath()
  c.moveTo(p.x, p.y)
  c.lineTo(at.x, at.y)
  c.lineWidth = 4
  c.strokeStyle = '#162139dc'
  c.stroke()
  c.lineWidth = 1.5
  c.strokeStyle = ink
  c.stroke()
}
function card(c: C, b: CivicBox, col: string, chosen: boolean) {
  c.beginPath()
  c.roundRect(b.x + 0.5, b.y + 0.5, b.w, b.h, 6)
  c.fillStyle = chosen ? '#152c3afc' : '#142536f5'
  c.lineWidth = chosen ? 2 : 1
  c.strokeStyle = chosen ? col : col + 'ac'
  c.shadowColor = '#13223295'
  c.shadowBlur = 4
  c.shadowOffsetY = 2
  c.fill()
  c.shadowColor = 'transparent'
  c.stroke()
}
function arc(c: C, a: XY, b: XY, color: string, progress: number, selected: boolean, proposal: boolean) {
  const x = b.x - a.x,
    y = b.y - a.y,
    dist = Math.hypot(x, y)
  if (dist < 7) return
  const control = linkControl(a, b)
  c.save()
  c.beginPath()
  c.moveTo(a.x, a.y)
  c.quadraticCurveTo(control.x, control.y, b.x, b.y)
  c.lineWidth = selected ? 6 : 4
  c.strokeStyle = '#122239cc'
  c.stroke()
  c.lineWidth = selected ? 3 : 2
  if (proposal) c.setLineDash([5, 4])
  c.strokeStyle = color
  c.stroke()
  if (!proposal) {
    // A directional receipt, not an itinerary. No unit follows this curve.
    for (let j = 0; j < (selected ? 3 : 1); j++) {
      const t = 0.18 + ((0.5 * progress + j * 0.22) % 0.69)
      c.save()
      const at = onLink(a, control, b, t)
      c.translate(at.x, at.y)
      c.rotate(
        Math.atan2(
          (1 - t) * (control.y - a.y) + t * (b.y - control.y),
          (1 - t) * (control.x - a.x) + t * (b.x - control.x),
        ),
      )
      c.beginPath()
      c.moveTo(6, 0)
      c.lineTo(-6, -6)
      c.lineTo(-3, 0)
      c.lineTo(-6, 6)
      c.closePath()
      c.lineWidth = 2.5
      c.strokeStyle = '#142c40'
      c.stroke()
      c.fillStyle = selected ? '#fff3b7' : color
      c.fill()
      c.restore()
    }
  }
  c.restore()
}
const age = (item: CivicEvent, w: World, u: number) => (w.tick - item.tick) * 24 + u - item.phase
function meter(c: C, item: CivicEvent, b: CivicBox, x: number, f: number) {
  const y = b.y + b.h - 6,
    w = b.x + b.w - x - 7
  const ink = topicColor[item.topic]
  const parts: { part: number; color: string }[] = []
  if (item.options && item.counts) {
    const total = item.counts.reduce((a, n) => a + n, 0)
    if (total)
      item.counts.forEach((amount, i) =>
        parts.push({ part: amount / total, color: i === item.winner ? ink : i % 2 ? '#547587' : '#80969e' }),
      )
  } else if (item.kind === '口粮') {
    parts.push(
      { part: (item.counts![0] ?? 0) / Math.max(1, item.total!), color: '#9fe2bd' },
      { part: -(item.delta ?? 0) / Math.max(1, item.total!), color: '#ff947c' },
    )
  } else if (item.voyage) parts.push({ part: item.voyage.progress, color: ink })
  else if (item.kind === '星港' && item.state !== 'active')
    parts.push({ part: (item.delta ?? 0) / 60, color: ink })
  else if (item.steps !== undefined) parts.push({ part: item.steps / 4, color: ink })
  if (!parts.length) return
  c.fillStyle = '#334d60'
  c.fillRect(x, y, w, 3)
  let p = x
  for (const { part, color } of parts) {
    c.fillStyle = color
    const len = part * w
    if (len > 0) c.fillRect(Math.round(p), y, Math.max(1, Math.round(len * f) - (parts.length > 1 ? 1 : 0)), 3)
    p += len
  }
}
export function stageProgress(item: CivicEvent, w: World, u: number, still = false) {
  return item.noReplay || still ? 1 : clamp((age(item, w, u) + 0.25) / 5)
}

// Measured values sit below the relevant ballot box or warehouse. Revealing
// them does not debit a store again or interpolate fictitious vote counts.
function receipts(c: C, area: CivicBox, q: XY, e: CivicEvent, size: number) {
  const accent = topicColor[e.topic]
  let labels: string[],
    width: number,
    gap = 5
  if (e.stores) {
    labels = e.stores.map((b) => b.name + ' ' + b.before + (b.before === b.after ? '' : '→' + b.after))
    gap = Math.max(6, Math.round(size * 0.57 - 130))
    width = Math.min(155, Math.max(109, Math.round(size * 0.57) - gap))
  } else if (e.options && e.counts) {
    const options = e.kind === '议政' ? ['山林', '互济', '公学', '拓建'] : e.options
    labels = options.map((v, i) => v + ' ' + e.counts![i])
    width = Math.min(90, Math.max(56, Math.round(size * (e.kind === '机器议会' ? 0.25 : 0.2)) - gap))
  } else if (e.kind === '社员变动' && e.counts) {
    labels = ['入社', '退社', '转社'].map((name, i) => name + ' ' + e.counts![i])
    width = 69
  } else if (e.kind === '口粮' && e.counts) {
    labels = ['已领 ' + e.counts[0] + ' 人', '缺粮 ' + e.counts[1] + ' 人']
    width = 106
  } else {
    labels = [e.value.trim()]
    width = Math.min(265, Math.max(94, labels[0].length * 13 + 24))
  }
  const h = 29
  width = Math.min(width, Math.floor((area.w - 4 - gap * (labels.length - 1)) / labels.length))
  const total = labels.length * width + (labels.length - 1) * gap
  const x = Math.round(q.x - total / 2),
    y = Math.round(q.y + size * 0.124 + 6)
  if (x < area.x || y < area.y || x + total > area.x + area.w || y + h > area.y + area.h) return
  for (const [j, line] of labels.entries()) {
    const left = x + j * (width + gap)
    const tint =
      e.kind === '口粮' && j === 1 && e.delta
        ? '#ffac89'
        : e.winner !== undefined && e.winner !== j
          ? '#c0d3d8'
          : accent
    card(c, { x: left, y, w: width, h }, tint, e.winner === j)
    c.textAlign = 'center'
    c.font = 'bold ' + (width < 67 ? 12 : 13) + 'px "Microsoft YaHei",sans-serif'
    c.fillStyle = tint
    c.fillText(line, left + width / 2, y + h / 2 + 0.5, width - 9)
  }
  return { x, y, w: total, h }
}

export function civicScene(site: PublicSite) {
  let source: World | undefined,
    rows: CivicEvent[] = []
  let picks: Pick[] = []
  const textures = new Map<number, { signature: string; ctx: C }>()
  function events(w: World) {
    if (source !== w) {
      rows = civicEvents(w)
      source = w
    }
    return rows
  }
  function hit(x: number, y: number) {
    return picks.find(({ box: b }) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
  }
  function draw(
    c: C,
    w: World,
    point: Project,
    px: number,
    width: number,
    height: number,
    u: number,
    still: boolean,
    choice: CivicChoice | undefined,
    sample: number | undefined,
    reserved: CivicBox[],
    quiet: boolean,
  ) {
    picks = []
    if (!w.flow || (!choice && quiet)) return
    const list = events(w)
    const pool = choice ? inTopic(list, choice.topic) : list
    const focus = choice ? highlighted(pool, choice) : undefined
    const at = (t: Town) => point(t.x, t.y)
    const col = (t: Town) => colors[t.polity.nation] ?? colors[t.id] ?? '#eec878'
    const progress = (e: CivicEvent) =>
      sample !== undefined && e.key === focus?.key ? sample : stageProgress(e, w, u, still)
    const sprite = (e: CivicEvent, t: Town, x: number, y: number, width: number) => {
      const n = t.id * 16 + e.site
      let entry = textures.get(n)
      if (!entry) {
        entry = { signature: '', ctx: surface(artWidth, artHeight) }
        textures.set(n, entry)
      }
      const ink = col(w.towns[e.town]),
        peer = e.other === undefined ? ink : col(w.towns[e.other])
      const frame = Math.round(progress(e) * 48)
      const signature = [
        e.key,
        e.state,
        e.steps,
        e.title,
        e.winner,
        e.value,
        e.counts?.join('.'),
        e.stores?.map((a) => a.before + '>' + a.after).join('.'),
        e.chargeFrom,
        e.kind,
        frame,
        ink,
        peer,
      ].join('/')
      if (entry.signature !== signature) {
        const temp = entry.ctx
        temp.clearRect(0, 0, artWidth, artHeight)
        paintCivic(temp, e, frame / 48, ink, peer, e.town !== t.id)
        if (e.remote) {
          circle(temp, { x: 11, y: 11 }, 10, '#233451')
          circle(temp, { x: 11, y: 11 }, 7, '#e99262')
          temp.fillStyle = '#ffe2a4'
          temp.fillRect(7, 7, 7, 2)
          temp.fillStyle = '#bc6244'
          temp.fillRect(10, 13, 6, 2)
        }
        entry.signature = signature
      }
      const h = Math.round((width * artHeight) / artWidth)
      c.drawImage(entry.ctx.canvas, Math.round(x - width / 2), Math.round(y - (h * 60) / 72), Math.round(width), h)
    }
    c.save()
    c.textBaseline = 'middle'
    c.imageSmoothingEnabled = false
    const area = civicSpace(width, height)
    if (px < 32) {
      const atlas = !!choice
      if (atlas) {
        c.fillStyle = '#081e3142'
        c.fillRect(0, 0, width, height)
      }
      const links = pool.filter(
        (e) =>
          e.other !== undefined &&
          e.state !== 'withdrawn' &&
          (atlas || (e.kind === '粮援' && age(e, w, u) < 18 && !quiet)),
      )
      for (const e of links) {
        const a = at(w.towns[e.other!]),
          b = at(w.towns[e.town])
        arc(c, a, b, topicColor[e.topic], progress(e), focus?.key === e.key, e.kind !== '粮援')
      }
      if (atlas) {
        const marks = civicLayout(w.towns, pool, focus, at, width, height, px)
        for (const t of w.towns)
          if (t.pop && !marks.some((m) => m.town === t.id)) {
            const p = at(t)
            circle(c, p, 5, '#112638dc')
            circle(c, p, 3, col(t))
          }
        for (const m of marks) if (m.box) leader(c, m.anchor, m.box, topicColor[m.item.topic])
        for (const m of marks.slice().reverse()) {
          const t = w.towns[m.town],
            tint =
              (m.item.kind === '口粮' && m.item.delta) || (m.item.kind === '疫病' && m.item.state === 'active')
                ? '#ffad92'
                : topicColor[m.item.topic]
          const b = m.box,
            p = m.anchor
          if (m.linked) {
            c.beginPath()
            c.arc(p.x, p.y, 11, 0, tau)
            c.lineWidth = 2
            c.strokeStyle = tint
            c.stroke()
          }
          circle(c, p, m.linked ? 8 : 6, '#102334')
          circle(c, p, m.linked ? 5 : 3.5, col(t))
          if (!b) {
            picks.push({ box: { x: p.x - 12, y: p.y - 12, w: 24, h: 24 }, item: m.item, town: t.id })
            continue
          }
          card(c, b, tint, m.linked)
          const left = b.x + (m.compact ? 8 : 45)
          c.textAlign = 'left'
          if (!m.compact) sprite(m.item, t, b.x + 23, b.y + 33, 41)
          c.fillStyle = '#f8f4dc'
          c.font = 'bold ' + (m.compact ? 12 : 14) + 'px "Microsoft YaHei",sans-serif'
          const offset = m.compact ? 11 : 13
          const old = m.item.tick < w.tick && m.item.state !== 'active' && !m.item.standing
          const timing = old
            ? w.tick - m.item.tick === 1
              ? '上季'
              : w.tick - m.item.tick + '季前'
            : m.item.standing
              ? '现行'
              : ''
          c.fillText(t.name, left, b.y + offset)
          if (!m.compact || timing) {
            c.font = (m.compact ? 10 : 11) + 'px "Microsoft YaHei",sans-serif'
            c.fillStyle = '#b8ced8'
            const extra = m.compact ? timing : timing || t.pop + ' 人'
            const right = left + (m.compact ? 28 : 34)
            c.fillText(extra, right, b.y + offset, b.x + b.w - right - 5)
          }
          c.fillStyle = tint
          c.font = 'bold ' + (m.compact ? 11 : 13) + 'px "Microsoft YaHei",sans-serif'
          c.fillText(m.label, left, b.y + (m.compact ? 27 : 31), b.w - (left - b.x) - 5)
          meter(c, m.item, b, left, progress(m.item))
          picks.push({ box: b, item: m.item, town: t.id })
          picks.push({ box: { x: p.x - 11, y: p.y - 11, w: 22, h: 22 }, item: m.item, town: t.id })
        }
      }
      c.restore()
      return
    }
    if (choice && focus && choice.level === '城内' && px < 200) {
      const id = choice.town ?? focus.town
      const t = w.towns[id]
      const boards = localBoards(
        pool,
        id,
        focus,
        (slot) => {
          const p = site(t, slot)
          return point(p.x, p.y + 0.18)
        },
        area,
        px,
      )
      c.fillStyle = '#0e203546'
      c.fillRect(0, 0, width, height)
      const school = boards.find((b) => b.site === 2),
        square = boards.find((b) => b.site === 5)
      const opened = school?.events.find((e) => e.kind === '公学')
      if (
        school &&
        square &&
        opened &&
        square.events.some((e) => e.kind === '议政' && e.winner === 2 && e.tick === opened.tick)
      ) {
        arc(c, square.anchor, school.anchor, topicColor.议政, progress(opened), true, false)
      }
      for (const b of boards) if (b.bounds) leader(c, b.anchor, b.bounds, topicColor[b.events[0].topic])
      for (const b of boards.slice().reverse()) {
        const e = b.events[0],
          p = b.anchor,
          chosen = e.key === focus.key
        const hue = topicColor[e.topic]
        const size = boardSize(boards, b, Math.max(34, Math.min(76, px * (chosen ? 0.72 : 0.59))))
        c.beginPath()
        c.ellipse(p.x, p.y, size * 0.54, size * 0.21, 0, 0, tau)
        c.lineWidth = chosen ? 2 : 1
        c.strokeStyle = hue
        c.fillStyle = '#0d233989'
        c.fill()
        c.stroke()
        sprite(e, t, p.x, p.y, size)
        picks.unshift({
          box: { x: p.x - size * 0.5, y: p.y - size * 0.52, w: size, h: size * 0.72 },
          item: e,
          town: id,
        })
      }
      for (const b of boards) {
        if (!b.bounds) continue
        const box = b.bounds
        const lineH = (box.h - 8) / b.events.length
        card(c, box, topicColor[b.events[0].topic], b.events[0].key === focus.key)
        b.events.forEach((e, i) => {
          const row = { x: box.x, y: box.y + 4 + i * lineH, w: box.w, h: lineH }
          const y = row.y + lineH / 2
          c.textAlign = 'left'
          c.font =
            (e.key === focus.key ? 'bold ' : '') + (lineH > 22 ? 13 : 11) + 'px "Microsoft YaHei",sans-serif'
          c.fillStyle = topicColor[e.topic]
          if (e.key === focus.key) c.fillRect(box.x + 5, y - 6, 3, 12)
          c.fillText(b.labels[i], box.x + 12, y, box.w - 17)
          picks.unshift({ box: row, item: e, town: id })
        })
      }
      c.restore()
      return
    }
    const activeClose = !!choice && !!focus
    const used = activeClose ? [] : reserved.slice()
    const safe = choice ? area : { x: 6, y: 70, w: width - 12, h: height - 127 }
    const sites = new Set<number>()
    const order = focus ? [focus, ...pool.filter((e) => e !== focus)] : pool
    const items: { q: XY; t: Town; e: CivicEvent; featured: boolean; size: number }[] = []
    for (const e of order) {
      const featured = e === focus
      if (!featured) {
        if (e.kind === '储备' || (e.kind === '口粮' && !e.delta && e.rank < 40 && age(e, w, u) > 8)) continue
        if (e.state !== 'active' && e.kind !== '星港' && age(e, w, u) > 22) continue
      }
      for (const id of featured
        ? [choice?.town ?? e.town]
        : e.other !== undefined && e.kind === '粮援'
          ? [e.town, e.other]
          : [e.town]) {
        const t = w.towns[id]
        if (!t || sites.has(id * 16 + e.site)) continue
        const middle = at(t)
        if (
          middle.x + px * 10 < 0 ||
          middle.y + px * 10 < 0 ||
          middle.x - px * 10 > width ||
          middle.y - px * 10 > height
        )
          continue
        const spot = site(t, e.site)
        const q = point(spot.x, spot.y)
        const size = featured
          ? Math.min(area.w * 0.8, area.h * 0.87, Math.max(62, px * 0.78))
          : Math.max(23, Math.min(217, px * (e.site === 5 ? 0.43 : 0.5)))
        // Put the board on the apron, leaving the building's roof and
        // adjacent gate in place. Do not alter walkable cells or hit sites.
        q.y += px * (featured ? 0.48 : 0.23)
        if (q.x < -size / 2 || q.y < -size * 0.12 || q.x > width + size / 2 || q.y > height + size * 0.6) continue
        sites.add(id * 16 + e.site)
        items.push({ q, t, e, featured, size })
      }
    }
    if (activeClose && items.some((a) => a.featured)) {
      const target = items.find((a) => a.featured)!
      const g = c.createRadialGradient(
        target.q.x,
        target.q.y - target.size * 0.22,
        target.size * 0.32,
        target.q.x,
        target.q.y - target.size * 0.22,
        Math.max(target.size * 0.63, Math.min(area.w, area.h) * 0.6),
      )
      g.addColorStop(0, '#12263b08')
      g.addColorStop(1, '#08182768')
      c.fillStyle = g
      c.fillRect(0, 0, width, height)
    }
    for (const m of items.slice().reverse()) {
      const { q, t, e, size, featured } = m,
        hue = topicColor[e.topic]
      if (featured) {
        c.save()
        c.beginPath()
        c.ellipse(q.x, q.y, size * 0.5, size * 0.095, 0, 0, tau)
        c.fillStyle = '#0b182c65'
        c.fill()
        c.strokeStyle = hue
        c.lineWidth = 2
        c.stroke()
        c.restore()
      }
      sprite(e, t, q.x, q.y, size)
      if (featured) {
        const stamp = receipts(c, area, q, e, size)
        if (stamp) used.push(stamp)
      }
      if (choice)
        picks.push({
          box: { x: q.x - size * 0.48, y: q.y - size * 0.5, w: size * 0.96, h: size * 0.58 },
          item: e,
          town: t.id,
        })
    }
    for (const { q, t, e, size, featured } of items) {
      if (
        !featured &&
        (quiet || choice || px < 49 || (e.kind === '口粮' && e.rank <= 10) || (e.kind === '星港' && e.rank <= 48))
      )
        continue
      const title = e.title.startsWith(t.name + '·') ? e.title.slice(t.name.length + 1) : e.title
      const label = featured
        ? (e.remote ? '晨星通讯' : t.name) + ' · ' + (t.id === e.town ? title : localLabel(e, t.id))
        : localLabel(e, t.id)
      const hue = topicColor[e.topic]
      c.font = 'bold ' + (featured ? 15 : 12) + 'px "Microsoft YaHei",sans-serif'
      const pos = { x: q.x, y: q.y - size * 0.55 }
      const gap = featured ? 12 : 6
      const bw = Math.ceil(c.measureText(label).width) + 20,
        bh = featured ? 30 : 23
      const b = placeCard(
        pos,
        bw,
        bh,
        gap,
        safe,
        used.concat([{ x: q.x - size * 0.47, y: pos.y + 1, w: size * 0.94, h: size * 0.52 }]),
      )
      if (!b) continue
      used.push(b)
      leader(c, pos, b, hue)
      card(c, b, hue, featured)
      c.textAlign = 'center'
      c.fillStyle = hue
      c.fillText(label, b.x + bw / 2, b.y + bh / 2 + 0.5)
      picks.push({ box: b, item: e, town: t.id })
    }
    c.restore()
  }
  return {
    hit,
    draw,
    events,
    clear() {
      picks = []
      source = undefined
      rows = []
      textures.clear()
    },
  }
}
