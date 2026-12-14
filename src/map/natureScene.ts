import type { World } from '../core/types'
import type { XY } from './travel'
import { type C, pen } from './draw'
import { active, motion, type Activity, type ActionFrame } from './natureTrace'
import { badge, cargo } from './natureGoods'
import { site } from './natureLand'
import { dock, net, shoal, skiff } from './natureSea'
import { worker } from './natureCrew'
import { loadArt } from './natureFreight'
import { warehouseReport } from '../warehouseReport'

export type NatureTarget = string
type Box = XY & { w: number; h: number }
type Hit = { target: NatureTarget; title: string; info: string; hue: string; shipment?: number }
type Project = (x: number, y: number) => XY
type Lock = number | Set<number>
const ranked = { 伐木: 1, 采矿: 2, 捕鱼: 3, 狩猎: 0, 海贸: 4, 陆运: 4, 采药: 2, 割麻: 2, 补给: 0, 采集: 0 }
const touches = (a: Box, b: Box) =>
  a.x <= b.x + b.w && a.y <= b.y + b.h && a.x + a.w >= b.x && a.y + a.h >= b.y
const covers = (box: Box, x: number, y: number) =>
  x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h
const at = (q: XY, r: number) => ({ x: q.x - r, y: q.y - r, w: 2 * r, h: 2 * r })
function route(c: C, a: Activity, project: Project, stage: ActionFrame) {
  const n = a.points.length
  if (n < 2) return
  c.save()
  c.lineCap = c.lineJoin = 'round'
  const end =
    a.shipment?.status === '退还'
      ? stage.step
      : (stage.loaded || stage.phase === '空返') && !a.shipment && a.log.kind !== '海贸'
        ? 0
        : n - 1
  function path(to: number, planned: boolean) {
    const from = stage.step,
      sign = to >= from ? 1 : -1
    if (to === from) return
    c.beginPath()
    const p = project(stage.q.x, stage.q.y)
    c.moveTo(p.x, p.y)
    for (let i = sign > 0 ? Math.ceil(from) : Math.floor(from); i * sign <= to * sign; i += sign) {
      const q = a.points[i],
        pt = project(q.x, q.y)
      c.lineTo(pt.x, pt.y)
    }
    c.setLineDash(planned ? [3, 6] : [])
    c.lineWidth = 4.5
    c.strokeStyle = '#172a40ad'
    c.stroke()
    c.lineWidth = 2
    c.strokeStyle = a.hue
    c.stroke()
  }
  path(a.shipment ? 0 : n - 1 - end, false)
  path(end, true)
  c.restore()
}
function label(a: Activity, f: ActionFrame): Hit {
  const { id, kind, amount, unit, trip, person } = a.log
  const rep =
    trip != null
      ? '旅团 #' + trip
      : person == null
        ? ''
        : a.log.crew
          ? a.log.crew.length + ' 位居民'
          : '代表 ' + (a.representative?.name ?? '#' + person)
  return {
    shipment: a.shipment?.id,
    target: id,
    title: a.origin + ' · ' + kind + (a.log.phase === '出发' ? ' · 计划 ' : ' ') + amount + ' ' + unit,
    hue: a.hue,
    info: a.shipment ? a.log.detail : (rep ? rep + ' · ' : '') + f.phase + ' · 点击追踪',
  }
}

// Only the bound clock changes a pose. Seeking backwards reconstructs that
// frame from the receipt without touching the simulation or generating events.
export function natureScene() {
  const marks: { box: Box; hit: Hit }[] = []
  let last: World | undefined,
    tick = -1,
    actions = -1,
    logs: World['landUse'],
    beat: number | undefined
  let data: Activity[] = [],
    ids = new Set<number>()
  function rows(w: World) {
    if (
      w !== last ||
      w.tick !== tick ||
      actions !== w.actions.length ||
      w.landUse !== logs ||
      w.flow?.phase !== beat
    ) {
      beat = w.flow?.phase
      tick = w.tick
      last = w
      actions = w.actions.length
      logs = w.landUse
      data = active(w).sort((a, b) => ranked[b.log.kind] - ranked[a.log.kind])
      ids = new Set(
        data.flatMap((a) => (a.representative && a.log.phase !== '入库' ? [a.representative.id] : [])),
      )
    }
    return data
  }
  function away(w: World, p: number, lock?: Lock) {
    rows(w)
    const available = new Set<number>()
    if (w.flow ? w.flow.phase < 12 : p > 0 && p < 0.96)
      for (const id of ids) if (lock instanceof Set ? !lock.has(id) : lock !== id) available.add(id)
    return available
  }
  function center(w: World, id: NatureTarget, p: number) {
    const a = rows(w).find((a) => a.log.id === id)
    return a ? motion(a, p).q : undefined
  }
  function hit(x: number, y: number) {
    for (let i = marks.length - 1; i >= 0; i--) if (covers(marks[i].box, x, y)) return marks[i].hit
  }
  function draw(
    c: C,
    w: World,
    project: Project,
    px: number,
    W: number,
    H: number,
    progress: number,
    focus?: NatureTarget | null,
    obstacles: Box[] = [],
    lock?: Lock,
    detailedMine?: number,
  ) {
    marks.length = 0
    const list = rows(w)
    if (!list.length) return
    const actors = w.flow?.individual ? new Set<number>() : away(w, progress, lock)
    const frame = { x: 0, y: 0, w: W, h: H }
    const view = list
      .filter((a) => !a.shipment || a.shipment.status === '在途' || a.log.id === focus)
      .map((a) => {
        const f = motion(a, progress)
        return {
          a,
          f,
          point: project(f.q.x, f.q.y),
          spot: project(a.site.x, a.site.y),
          current: a.log.id === focus,
          info: label(a, f),
        }
      })
    const selected = view.find((v) => v.current)
    // A translucent track on the played woodland route puts the carrier
    // on the ground plane. It is a viewing aid, not a constructed road.
    if (selected && px >= 70 && selected.a.log.trip == null) {
      const { a, f } = selected
      c.save()
      if (f.harvesting) c.globalAlpha *= 1 - 0.85 * Math.sin(f.work * Math.PI)
      c.lineCap = 'round'
      c.lineJoin = 'round'
      c.beginPath()
      for (
        let i = Math.max(1, Math.floor(f.step) - 6);
        i < Math.min(a.points.length, Math.ceil(f.step) + 7);
        i++
      ) {
        if (w.map.tiles[a.log.route[i]] !== 4) continue
        const q = a.points[i],
          town = w.towns[a.log.town]
        if (Math.hypot(q.x - town.x, q.y - town.y) < 5.3) continue
        const edge = (j: number) => {
          const v = a.points[j] ?? q,
            d = a.river[j] ? 0.36 : 0.5
          return project(q.x + d * (v.x - q.x), q.y + d * (v.y - q.y))
        }
        const x = edge(i - 1),
          y = project(q.x, q.y),
          z = edge(i + 1)
        c.moveTo(x.x, x.y)
        c.lineTo(y.x, y.y)
        c.lineTo(z.x, z.y)
      }
      c.strokeStyle = '#92a05555'
      c.lineWidth = px * 0.48
      c.stroke()
      c.strokeStyle = '#a3945db5'
      c.lineWidth = px * 0.32
      c.stroke()
      c.strokeStyle = '#cbae72cb'
      c.lineWidth = px * 0.24
      c.stroke()
      c.lineCap = 'butt'
      c.setLineDash([px * 0.025, px * 0.048, px * 0.055, px * 0.04])
      c.strokeStyle = '#dbc28955'
      c.lineWidth = px * 0.21
      c.stroke()
      c.restore()
    }
    if (selected && !(w.flow?.individual && selected.a.log.crew)) route(c, selected.a, project, selected.f)
    if (px < 44) {
      // Keep the continent legible: at most one glyph per town at the
      // smallest scales, never displace a resource onto a different tile.
      const reserved = obstacles.slice(),
        counts = new Map<number, number>()
      for (const v of selected ? [selected, ...view.filter((v) => !v.current)] : view) {
        const { a, current, f, point, spot, info } = v
        const q = a.shipment || a.log.kind === '海贸' ? point : spot
        const limit = px < 5 ? 1 : px < 10 ? 2 : 3
        const size = current ? 16 : px < 6 ? 10 : 12
        const box = at(q, size)
        if (!touches(box, frame)) continue
        if (!current) {
          if ((counts.get(a.log.town) ?? 0) >= limit || reserved.some((b) => touches(b, at(q, size + 2))))
            continue
        }
        counts.set(a.log.town, (counts.get(a.log.town) ?? 0) + 1)
        reserved.push(box)
        badge(c, q.x, q.y, a.shipment && !f.sailing ? '陆运' : a.log.kind, a.hue, size / 16)
        marks.push({ box, hit: info })
        if (
          current &&
          !a.log.crew?.[0]?.schedule &&
          f.moving &&
          Math.hypot(q.x - point.x, q.y - point.y) > size + 5
        ) {
          const { o } = pen(c, point.x, point.y)
          o('#172335', 0, 0, 6, 6)
          o(a.hue, 0, 0, 4, 4)
          o('#fffdeb', 0, 0, 2, 2)
          marks.push({ box: at(point, 8), hit: info })
        }
      }
      // Each displaced worker remains a visible citizen even when a glyph
      // loses collision priority. No phantom dot for a departed worker.
      for (const { a, point, info } of view) {
        if (!a.representative || !actors.has(a.representative.id) || !touches(at(point, 4), frame)) continue
        const { r } = pen(c, point.x, point.y)
        r('#26354a', -2, -2, 4, 5)
        r(a.hue, -1, 0, 2, 2)
        r('#fff6e2', -1, -1, 2, 1)
        marks.push({ box: at(point, 3), hit: info })
      }
      return
    }
    const order = selected ? [...view.filter((v) => !v.current), selected] : view
    function sprite(q: XY, size: number, info: Hit, draw: () => void, mark = true) {
      const box = at(q, px * size)
      if (!touches(at(q, px * 0.85), frame)) return
      c.save()
      c.imageSmoothingEnabled = false
      c.translate(q.x, q.y)
      c.scale(px * 0.01, px * 0.01)
      draw()
      c.restore()
      if (mark) marks.push({ box, hit: info })
    }
    const docks = new Set<string>()
    for (const { a, f, spot, info, current } of order) {
      const trade = !!a.shipment || a.log.kind === '海贸'
      if (a.dockIndex >= 0) {
        const src = a.dockIndex,
          dst = trade ? a.water.lastIndexOf(true) + 1 : -1
        for (const [i, sea] of [
          [src, src + 1],
          [dst, dst - 1],
        ]) {
          const land = a.points[i],
            wet = a.points[sea]
          if (!land || !wet) continue
          const id = land.x + '/' + land.y
          if (!current && docks.has(id)) continue
          docks.add(id)
          sprite(project(land.x, land.y), 0.25, info, () =>
            dock(c, wet.x - land.x, wet.y - land.y, a.hue, f.p),
          )
          if (
            !w.flow?.individual &&
            !a.shipment &&
            !f.sailing &&
            (i === src ? f.step < src + 0.5 : f.step >= dst - 0.5)
          ) {
            sprite(project(wet.x, wet.y), 0.41, info, () => skiff(c, a, f, true))
          }
        }
      }
      if (a.log.trip != null) {
        // Draw beside the actual party, never duplicate its boat or roster.
        const q = { x: spot.x + 0.42 * px, y: spot.y + 0.35 * px }
        sprite(q, 0.19, info, () => {
          if (a.log.kind === '捕鱼' && f.harvesting) {
            c.translate(-37, -25)
            net(c, f.work)
          } else cargo(c, a.log.kind, a.hue, a.log.amount)
        })
      } else if (a.log.kind==='采矿' && a.log.tile===detailedMine) {
        // The ore lens has already drawn this site. Keep workers and loads.
        continue
      } else if (
        !trade &&
        w.flow &&
        ((f.loaded && !f.harvesting && a.log.kind !== '狩猎') || !a.log.amount)
      ) {
        // Leave the changed habitat exposed. A small receipt tab above it
        // keeps the completed action accessible without covering its stock.
        const q = { x: spot.x + 0.38 * px, y: spot.y - 0.36 * px }
        if (touches(at(q, 14), frame)) {
          badge(c, q.x, q.y, a.log.kind, a.hue, 0.72)
          marks.push({ box: at(q, 13), hit: info })
        }
      } else if (!trade) {
        const town=w.towns[a.log.town]
        const local=!!w.flow?.urban && Math.hypot(town.x-a.site.x,town.y-a.site.y)<5.4
        sprite(spot, local ? .175 : w.flow ? 0.31 : 0.43, info, () => {
          if(local) c.scale(.51,.51)
          if (a.log.kind === '捕鱼') {
            if (!w.flow) shoal(c, f.p)
          } else site(c, a, f.work)
        })
      }
    }
    for (const { a, f, point, info, current } of order) {
      if (a.log.trip != null || (w.flow?.individual && !a.shipment && a.log.kind !== '海贸')) continue
      const person = a.representative && actors.has(a.representative.id)
      if (f.delivered || (!w.flow && !f.p)) {
        if (current && f.loaded)
          sprite(point, 0.18, info, () => {
            c.scale(1.4, 1.4)
            loadArt(c, a)
          })
      } else if (person || f.loaded || f.sailing) {
        sprite(point, f.sailing || f.loaded ? (w.flow && f.harvesting ? 0.31 : 0.39) : 0.2, info, () =>
          worker(c, a, f, px, !!person),
        )
      }
    }
    if (selected && !selected.a.log.crew?.[0]?.schedule) {
      const { point, a, info } = selected
      if (touches(frame, at(point, px))) {
        const top = Math.max(16, point.y - 0.51 * px - 16)
        badge(c, point.x, top, a.log.kind, a.hue, 0.94)
        marks.push({ box: at({ x: point.x, y: top }, 16), hit: info })
      }
    }
  }
  function phase(w: World, id: NatureTarget, p: number) {
    const a = rows(w).find((a) => a.log.id === id)
    if (!a) return ''
    if (a.log.crew?.[0]?.schedule) {
      const report = warehouseReport(a.log)
      if (report) return report.label
      const n = a.log.crew.filter((m) => m.status === '已交').length
      if (n) return `到仓 ${n}/${a.log.crew.length} 人`
    }
    const f = motion(a, p)
    if (f.phase === '捕鱼') return f.work > 0.59 ? '收网' : '撒网'
    return f.phase
  }
  return { draw, away, hit, center, phase }
}
