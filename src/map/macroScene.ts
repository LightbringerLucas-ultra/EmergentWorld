import type { Town, World } from '../core/types'
import { maxTowns } from '../core/types'
import { freightCursor } from '../core/freightProgress'
import { recordedPath, tradeBook, tradeWindow, type Receipt } from '../core/macro'
import type { Good } from '../core/economy'
import {
  colors,
  disputeAt,
  disputes,
  expedition,
  important,
  industry,
  macroSpace,
  partners,
  tensions,
  type MacroChoice,
} from '../macroView'
import { type C, pen } from './draw'
import { linkControl, onLink, placeCard, type CivicBox } from './civicLayout'
import { campOffset, departureGate, meetup } from './muster'
import { homeAt } from './homes'
import { fieldCamp, market, mill } from './macroArt'
import type { Plan } from './cityPlan'
import { grainCounters, grainIcon, oreIcon, vacantStore } from './supplyArt'
import { drawSupplyStreet,supplyCaption,supplySpot } from './supplyScene'
import { cargoKind,grainTime,grainTrade,grainView,isSupply,oreView,recentInterruptions,supplyFocus } from '../provisionView'
import { walkingCursor } from './travelMotion'
import type { XY } from './travel'

type Project = (x: number, y: number) => XY
type Site = (t: Town, n: number) => XY
type Box = CivicBox & { town: number }
type Traffic = { receipt: Receipt; recent: number; old: number; count: number; cells: number[] }
const sea = '#70f6e2',
  sand = '#ffd46e',
  fire = '#ff8164',
  smoke = '#9fafba',
  violet = '#c6b0ff'
const base = '#0c2535',
  cream = '#ffe8b6'
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))

// Preserve each historical route. A switch in terrain or supplier should
// leave an old trace, not redirect all earlier deliveries down a new road.
export function routes(w: World, good?: Good) {
  const result = new Map<string, Traffic>()
  for (const r of w.macro?.receipts ?? []) {
    if (good && good !== r.good) continue
    const key = r.from + '/' + r.to + '/' + r.path
    let l = result.get(key)
    if (!l) {
      l = { receipt: r, recent: 0, old: 0, count: 0, cells: recordedPath(w, r) }
      result.set(key, l)
    }
    if (r.tick <= w.tick - tradeWindow) l.old += r.n
    else {
      l.recent += r.n
      l.count++
    }
    l.receipt = r
  }
  return [...result.values()].sort((a, b) => a.recent - b.recent || a.old - b.old)
}

function drawBadge(c: C, box: CivicBox, color: string, active: boolean) {
  c.lineWidth = active ? 2 : 1.25
  c.fillStyle = active ? '#142636' : '#102534f5'
  c.strokeStyle = active ? '#fff3ba' : color
  c.beginPath()
  c.roundRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1, 7)
  c.fill()
  c.stroke()
}

function line(c: C, color: string, width: number, alpha: number, dashed = false) {
  c.globalAlpha = alpha
  c.setLineDash(dashed ? [5, 5] : [])
  c.strokeStyle = '#102539c9'
  c.lineWidth = width + 2.6
  c.stroke()
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
  c.setLineDash([])
  c.globalAlpha = 1
}

function along(w: World, p: number[], i: number) {
  const at = clamp(i, 0, p.length - 1),
    a = p[Math.floor(at)],
    b = p[Math.ceil(at)],
    u = at % 1,
    L = w.map.width
  return { x: (a % L) * (1 - u) + (b % L) * u, y: Math.floor(a / L) * (1 - u) + Math.floor(b / L) * u }
}
function trace(c: C, w: World, point: Project, road: number[]) {
  c.beginPath()
  for (let i = 0; i < road.length; i++) {
    const cell = road[i]
    const a = point(cell % w.map.width, Math.floor(cell / w.map.width))
    if (!i) c.moveTo(a.x, a.y)
    else c.lineTo(a.x, a.y)
  }
}

function marker(c: C, w: World, point: Project, row: Traffic, color: string) {
  const k = Math.floor((row.cells.length - 1) * 0.57)
  const a = along(w, row.cells, k - 3),
    b = along(w, row.cells, k + 3),
    p = along(w, row.cells, k)
  const q = point(p.x, p.y)
  c.save()
  c.translate(q.x, q.y)
  c.rotate(Math.atan2(b.y - a.y, b.x - a.x))
  const { p: poly } = pen(c)
  poly(base, -7, -7, 9, 0, -7, 7, -4, 0)
  poly(color, -4, -4.5, 6, 0, -4, 4.5, -2, 0)
  c.restore()
}
function wagon(c: C, q: XY, water: boolean, color: string, scale: number) {
  c.save()
  c.translate(Math.round(q.x), Math.round(q.y))
  c.scale(scale, scale)
  const { r, o, p } = pen(c)
  o('#0d223662', 0, 2, 10, 3)
  if (water) {
    r(base, -1, -13, 2, 15)
    p(base, 0, -13, 9, -3, 0, -3)
    p('#fffae3', 0, -11, 7, -4, 0, -4)
    p(base, -10, -2, 10, -2, 6, 4, -6, 4)
    r(color, -7, -1, 14, 2)
  } else {
    r(base, -8, -8, 16, 10)
    r('#a96337', -7, -5, 14, 6)
    r('#ffe3a3', -6, -10, 11, 7)
    r(base, -6, -11, 11, 1)
    r(color, -4, -9, 6, 6)
    for (const x of [-5, 5]) {
      o(base, x, 2, 3, 3)
      r('#ffe5a3', x - 1, 1, 2, 2)
    }
  }
  c.restore()
}
type Caption = { a: XY; text: string; color: string; town: number }

function foreign(c: C, w: World, point: Project, choice: MacroChoice, labels: Caption[]) {
  const dot = (id: number) => point(w.towns[id].x, w.towns[id].y)
  const joined = (a: number, b: number, color: string, solid: boolean, caption: string, thick = 2) => {
    const x = dot(a),
      y = dot(b),
      control = linkControl(x, y)
    c.beginPath()
    c.moveTo(x.x, x.y)
    c.quadraticCurveTo(control.x, control.y, y.x, y.y)
    const includes = choice.town === undefined || choice.town === a || choice.town === b
    line(c, color, thick, includes ? 0.97 : 0.36, !solid)
    if (caption && includes) labels.push({ a: onLink(x, control, y, 0.5), text: caption, color, town: a })
  }
  const open = disputes(w)
  for (const p of tensions(w).slice(0, 20)) {
    if (open.some((v) => v.sides.every((s) => s.town === p.a || s.town === p.b))) continue
    const fair = p.fair > w.tick,
      review = p.review > w.tick,
      bond = w.towns[p.a].polity.relations[p.b]
    if (!fair && !review && bond > -35 && p.friction <= p.ties) continue
    const title = fair
      ? '互市 ' + (p.fair - w.tick) + ' 季'
      : review
        ? '商议互市'
        : bond < -50
          ? '禁运'
          : bond <= -35
            ? '紧张'
            : '竞争'
    joined(p.a, p.b, fair ? sea : review ? '#9de2d4' : sand, fair, title, fair ? 3 : 2)
  }
  for (const d of open) {
    const [a, b] = d.sides.map((s) => s.town),
      m = d.mediation
    if (m && d.stage === '交涉' && !d.cut) {
      joined(m.town, a, violet, false, '调停 ' + m.count + '/3')
      joined(m.town, b, violet, false, '')
    }
    const label =
      d.stage === '交涉'
        ? '交涉余 ' + Math.max(0, 4 - w.tick + d.start) + ' 季'
        : d.stage === '重建'
          ? '重建'
          : (d.campaign?.field?.stage ?? d.campaign?.phase ?? d.stage)
    joined(a, b, d.stage === '重建' ? sea : fire, true, label, 4)
  }
}

function live(
  w: World,
  t: Town,
  topic: MacroChoice['topic'],
  book: ReturnType<typeof tradeBook>,
  compact: boolean,
) {
  const m = w.macro!,
    q = industry(w, t),
    x = expedition(w, t),
    row = book.cities[t.id]
  if (!t.pop) return '空城'
  if (topic === '粮情') {
    const v=grainView(w,t)
    return v.shortage&&!compact ? v.short+' · '+grainTime(t) : v.short
  }
  if (topic === '矿源') return oreView(w,t).short
  if (topic === '工业') return q.q?.demand ? q.stage + ' ' + q.ratio + '%' : q.stage
  if (topic === '拓殖' && !x.trip && !x.village && w.towns.length >= maxTowns && !x.yard?.level)
    return t.founded ? '第 ' + t.founded + ' 季建村' : '初始城镇'
  if (topic === '拓殖')
    return x.village
      ? '新村 ' + x.village.count + '人'
      : x.trip
        ? x.stage + ' ' + x.trip.people.length + '人'
        : x.stage + ' ' + x.ratio + '%'
  if (topic === '商路')
    return (t.id === m.hub ? '商埠 ' : m.markets[t.id]?.down ? '转冷 ' : '') + row.amount + ' 份'
  if (topic === '邦交') {
    const d = disputeAt(w, t.id)
    if (d) return d.mediation?.town === t.id ? '调停' : d.stage
    const links = partners(w, t.id)
    const n = links.filter((p) => p.fair > w.tick).length
    return n
      ? '互市 ' + n + ' 处'
      : links[0]?.after < -50
        ? '禁运'
        : links[0]?.after <= -35
          ? '紧张'
          : '往来 ' + links.length + ' 城'
  }
  const crisis = disputeAt(w, t.id)
  if (m.provision) {
    const g=grainView(w,t)
    if(g.shortage || t.drought && g.stock<1) return (m.hub===t.id?'商埠 · ':'')+g.short
    if(!crisis) {
      const ore=oreView(w,t)
      if(ore.wait || ore.row?.powerMiss)return ore.stage
    }
  }
  return crisis
    ? crisis.mediation?.town === t.id
      ? '调停'
      : crisis.stage
    : x.trip?.musterThrough
      ? '集结 ' + x.trip.people.length + ' 人'
      : q.q?.lost
        ? q.stage
        : t.id === m.hub
          ? '商埠'
          : x.trip
            ? x.stage
            : q.q?.demand
              ? '开机 ' + q.ratio + '%'
              : x.yard?.level
                ? x.stage
                : compact
                  ? t.pop + '人'
                  : t.pop + ' 名居民'
}

export function macroScene(site: Site, plan?:(t:Town)=>Plan) {
  let marks: Box[] = []
  // The local market needs volumes, but no route geometry. Defer decoding
  // the paths until a wide map actually needs them.
  let state:
    | {
        w: World
        tick: number
        phase: number
        good?: Good
        trade: ReturnType<typeof tradeBook>
        roads?: Traffic[]
      }
    | undefined
  function cache(w: World, good?: Good) {
    if (
      !state ||
      state.w !== w ||
      state.good !== good ||
      state.tick !== w.tick ||
      state.phase !== w.flow?.phase
    )
      state = { w, tick: w.tick, phase: w.flow!.phase, good, trade: tradeBook(w, good) }
    return state
  }
  function roadsFor(w: World, good?: Good) {
    return (cache(w, good).roads ??= routes(w, good))
  }
  let chips: Caption[] = []
  function spot(w: World, t: Town, choice: MacroChoice, phase: number) {
    if (isSupply(choice.topic)) return supplySpot(w,t,choice,phase,site,along,plan)
    if (choice.topic === '拓殖') {
      const { trip, yard } = expedition(w, t)
      if (trip?.musterThrough) {
        // Follow the actual walk as the households converge on the camp.
        // Widen until everyone fits, then ease back to the travelling party.
        const age = clamp((w.tick - trip.departed) * 24 + phase - 22, 0, 28)
        const gate = departureGate(w, trip)?.point
        const post = campOffset(w, t)
        const crowd = trip.people.map((p) =>
          meetup(w, t, homeAt(w, t, p), { x: 0, y: 0 }, age, (p.id % 9) * 0.09, gate),
        )
        if (age < 19 || !crowd.length) crowd.push({ ...post, y: post.y + 0.13 })
        const xx = crowd.map((p) => p.x),
          yy = crowd.map((p) => p.y)
        const a = Math.min(...xx),
          b = Math.max(...xx),
          d = Math.min(...yy),
          e = Math.max(...yy)
        const span = Math.max((b - a) * 0.76, (e - d) * 0.87)
        const scale = (0.7 - 0.3 * clamp((age - 19) / 9, 0, 1)) / (1 + 0.67 * span)
        const dy = age <= 19 ? 0.13 : (0.13 * (28 - age)) / 9
        return { x: t.x + (a + b) / 2, y: t.y + (d + e) / 2 - dy, scale, hint: 'trip/' + trip.id }
      }
      if (trip && !trip.musterThrough) {
        const pos = along(w, trip.route, walkingCursor(w, trip, phase))
        return { ...pos, scale: 0.4, hint: 'trip/' + trip.id }
      }
      if (!trip && !yard?.level) return { ...t, scale: 0.12, hint: 'site' }
      const p = campOffset(w, t)
      return { x: t.x + p.x, y: t.y + p.y, scale: 0.7, hint: 'yard' }
    }
    const pub = choice.topic === '商路'
    if (!pub && !t.eco.units.length) return { ...site(t, 1), scale: 0.4, hint: 'shop' }
    const p = site(t, pub ? 3 : 8)
    return { x: p.x, y: p.y + 0.04, scale: pub ? 0.78 : 0.83, hint: 'work' }
  }
  function camera(w: World, choice: MacroChoice, width: number, height: number, phase: number) {
    const area = macroSpace(width, height, choice.folded)
    const safeX = area.x + area.width / 2,
      safeY = area.y + area.height / 2
    if (choice.close) {
      const t = w.towns[choice.town ?? important(w, choice.topic)] ?? w.towns[0]
      const p = spot(w, t, choice, phase)
      const px = clamp(Math.min(area.width * 0.76, area.height * 0.87) * p.scale, 46, 570)
      return { p, px, safeX, safeY, key: t.id + '/' + p.hint, trip: p.hint.startsWith('trip/') }
    }
    const towns = w.towns.filter((t) => t.pop || t.id === choice.town)
    const region = (towns.length ? towns : w.towns).map((t) => ({ x: t.x, y: t.y }))
    if (choice.topic === '拓殖') {
      for (const r of w.trips)
        if (r.tag === '开拓') {
          for (let j = 0; j < r.route.length; j += 4) region.push(along(w, r.route, j))
          region.push(along(w, r.route, r.route.length - 1))
        }
      for (const r of w.moves)
        if (r.found && r.tick >= w.tick - 4 && r.route)
          for (let j = 0; j < r.route.length; j += 4) region.push(along(w, r.route, j))
    }
    if (choice.topic === '粮情') for (const r of w.trips) {
      if (r.tag==='避旱') for (let j=0;j<r.route.length;j+=4) region.push(along(w,r.route,j))
    }
    if (choice.topic === '商路' || choice.topic === '工业' || isSupply(choice.topic)) {
      const good = isSupply(choice.topic) ? cargoKind(choice.topic) : choice.topic === '工业' ? '能量' : choice.good
      // Keep the relevant detours on screen, including the supply ship
      // rounding a headland far from the line joining the two cities.
      const traces = roadsFor(w, good)
        .filter(
          (r) =>
            (r.recent || r.old) &&
            (choice.town === undefined || r.receipt.to === choice.town || r.receipt.from === choice.town),
        )
        .slice(-14)
        .map((r) => r.cells)
      const moving = w.flow!.shipments.filter(
        (s) =>
          (choice.topic !== '商路' || s.purpose !== '济粮') &&
          (!good || s.good === good) &&
          (choice.town === undefined || s.from === choice.town || s.to === choice.town),
      )
      const interrupted = isSupply(choice.topic) ? recentInterruptions(w,choice.topic)
        .filter(s=>choice.town===undefined || s.from===choice.town || s.to===choice.town) : []
      for (const cells of [...traces, ...moving.map((s) => s.route), ...interrupted.map(s=>s.route)]) {
        for (let j = 0; j < cells.length; j += 5) region.push(along(w, cells, j))
      }
    }
    const xs = region.map((p) => p.x),
      ys = region.map((p) => p.y)
    const left = Math.min(...xs),
      right = Math.max(...xs),
      top = Math.min(...ys),
      bottom = Math.max(...ys)
    const p = { x: (left + right) / 2, y: (top + bottom) / 2 }
    // On short screens reserve space for one line per label. Fitting to
    // the full canvas would put coastal towns underneath the inspector.
    const dense = area.height < 300 || area.width < 440
    const px = Math.min(
      13,
      (area.width - Math.min(dense ? 44 : 140, area.width * 0.24)) / (right - left + 9),
      (area.height - Math.min(dense ? 47 : 126, area.height * 0.38)) / (bottom - top + 9),
    )
    return { p, px, safeX, safeY, key: [left, right, top, bottom].join('/'), trip: false }
  }

  function paths(
    c: C,
    w: World,
    point: Project,
    px: number,
    width: number,
    height: number,
    choice?: MacroChoice,
    phase = w.flow?.phase ?? 24,
  ) {
    chips = []
    marks = []
    if (!w.macro || px > 30) return
    c.save()
    c.lineJoin = c.lineCap = 'round'
    if (choice) {
      c.fillStyle = choice.topic === '总览' ? '#041a2838' : '#04192357'
      c.fillRect(0, 0, width, height)
    }
    const detailed = choice?.topic === '商路',
      grid = choice?.topic === '工业'
    if (!choice || choice.topic === '总览' || detailed || grid) {
      const roads = roadsFor(w, grid ? '能量' : choice?.good)
      const selected = (id: number) => choice?.town === undefined || choice.town === id
      // Continuous playback crosses the end-of-season review in one
      // pulse. Keep the selected rerouting visible through the next year.
      const decision =
        detailed && choice.good
          ? w.macro.notes.find(
              (n) =>
                n.id === choice.key &&
                n.stage === '货源转移' &&
                n.good === choice.good &&
                w.tick - n.tick < 4 &&
                w.macro!.source[n.town + '/' + n.good]?.from === n.other,
            )
          : undefined
      const compare = (r: Receipt) =>
        !decision || r.to !== decision.town
          ? 0
          : r.from === decision.other
            ? 2
            : r.from === decision.prior
              ? 1
              : 0
      const draw = roads
        .slice()
        .sort(
          (a, b) =>
            compare(a.receipt) - compare(b.receipt) ||
            +(selected(a.receipt.from) || selected(a.receipt.to)) -
              +(selected(b.receipt.from) || selected(b.receipt.to)),
        )
        .slice(detailed || grid ? -40 : -9)
      const labeled = new Set<number>()
      for (const route of draw) {
        const { recent, old, receipt: r } = route
        if (!detailed && !grid && recent < 9) continue
        if (grid && !recent) continue
        const transfer = compare(r)
        const involved = decision ? !!transfer : selected(r.to) || selected(r.from)
        const strength = clamp(Math.sqrt(recent || old) * 0.84, 1.7, 7) + (transfer ? 1.6 : 0)
        const bright = grid || transfer === 1 ? sand : sea
        trace(c, w, point, route.cells)
        if (detailed && old > recent * 1.25 && recent)
          line(c, smoke, clamp(Math.sqrt(old) * 0.82, 2.2, 9), involved ? 0.78 : 0.3, true)
        const fade = recent ? 1 : clamp(1 - (w.tick - r.tick - tradeWindow) / 45, 0.32, 1)
        line(
          c,
          recent ? bright : smoke,
          choice ? strength : strength * 0.51,
          fade * (!choice ? 0.32 : involved ? (recent ? (detailed || grid ? 0.98 : 0.56) : 0.84) : 0.23),
          !recent,
        )
        if (transfer && !labeled.has(transfer)) {
          const lane = cache(w, choice?.good).trade.lanes.find((l) => l.from === r.from && l.to === r.to)
          const at = along(w, route.cells, (route.cells.length - 1) * 0.41)
          if (lane)
            chips.push({
              a: point(at.x, at.y),
              text:
                (transfer === 2 ? '新主供 ' : '原主供 ') + w.towns[r.from].name + ' ' + lane.amount + ' 份',
              color: transfer === 2 ? sea : sand,
              town: r.from,
            })
          labeled.add(transfer)
        }
        if ((detailed || grid) && involved && recent && px > 1.5) marker(c, w, point, route, bright)
      }
      if (detailed || grid)
        for (const s of w.flow!.shipments) {
          if (s.purpose === '济粮' || (choice.good && choice.good !== s.good) || (grid && s.good !== '能量')) continue
          trace(c, w, point, s.route)
          line(
            c,
            grid ? sand : '#dafaff',
            1.7,
            decision?.town !== undefined && s.to !== decision.town ? 0.32 : 0.87,
            true,
          )
          const cursor = freightCursor(s, w.flow!.phase, phase)
          const p = along(w, s.route, cursor)
          wagon(
            c,
            point(p.x, p.y),
            w.map.tiles[s.route[Math.round(cursor)]] < 2,
            grid ? sand : sea,
            px < 2 ? 0.8 : 1.1,
          )
        }
    }
    if (w.macro.provision && (!choice || isSupply(choice.topic) || choice.topic==='总览')) {
      const topic=choice?.topic??'总览'
      const grain=topic==='粮情', supply=isSupply(topic)
      const town=choice?.town
      const selected = (a:number,b:number) => town===undefined || town===a || town===b
      const color = grain?'#ffcf65':'#85dcff'
      // Only signed deliveries leave historic traces. A paused caravan
      // stays dashed and a federation's direct transfer creates no road.
      if (supply) {
        for (const lot of roadsFor(w,cargoKind(topic)).slice(-24)) {
          const r=lot.receipt
          const relevant = selected(r.from,r.to)
          if (!relevant && (!lot.recent || town!==undefined)) continue
          if (grain && w.tick-r.tick>16) continue
          const dark = !lot.recent || w.tick-r.tick>12
          trace(c,w,point,lot.cells)
          line(c,dark?smoke:color,clamp(Math.sqrt(lot.recent)*.59,1.3,5.5),dark?.34:town===undefined?.56:.87,dark)
          if(!dark && px>1.4)marker(c,w,point,lot,color)
          if (relevant && !dark && town===r.to && lot.recent && width>=660) {
            const pos=along(w,lot.cells,lot.cells.length*.55)
            chips.push({a:point(pos.x,pos.y),text:'近 32 季 · '+w.towns[r.from].name+'供'+(grain?'粮 ':'矿 ')+lot.recent,color,town:r.from})
          }
        }
      }
      if(supply) for(const s of recentInterruptions(w,topic)) {
        if(!selected(s.from,s.to)) continue
        const age=(w.tick-1)*24+w.flow!.phase-s.end!
        const a=point(s.route[s.cursor]%w.map.width,Math.floor(s.route[s.cursor]/w.map.width))
        trace(c,w,point,s.route)
        line(c,fire,2.7,.9-age/140,true)
        for (const tint of [base,fire]) {
          c.beginPath()
          for (const i of [-1,1]) {
            c.moveTo(a.x-6,a.y+i*6)
            c.lineTo(a.x+6,a.y-i*6)
          }
          line(c,tint,tint===base?6:3,1)
        }
        chips.push({a,text:(s.reason?.includes('禁运')?'禁运':'中断')+' · 退回 '+s.n+' 份',town:s.to,color:fire})
      }
      const receipts = w.flow!.receipts.filter(s=>s.purpose==='济粮' && s.status==='交货' &&
        s.end!==undefined && (w.tick-1)*24+w.flow!.phase-s.end<96)
      if(grain) for(const s of receipts) {
        if(!selected(s.to,s.from)) continue
        trace(c,w,point,s.route)
        line(c,sand,3,.78)
        const pos=along(w,s.route,s.route.length*.61)
        chips.push({a:point(pos.x,pos.y),text:'济粮已到 '+s.n+' 份',town:s.to,color:sand})
      }
      for (const s of w.flow!.shipments) {
        if (supply ? s.good!==cargoKind(topic) : s.purpose!=='济粮' && s.purpose!=='备荒')continue
        if(!selected(s.from,s.to)) continue
        const tint=s.good==='粮食'?sand:'#91dfff'
        const cursor=freightCursor(s,w.flow!.phase,phase)
        const pos=along(w,s.route,cursor), a=point(pos.x,pos.y)
        trace(c,w,point,s.route)
        line(c,tint,supply?2.2:1.6,supply?.88:.55,true)
        if(supply && cursor>0){
          trace(c,w,point,s.route.slice(0,Math.floor(cursor)+1))
          c.lineTo(a.x,a.y)
          line(c,tint,3.1,.97)
        }
        wagon(c,a,w.map.tiles[s.route[Math.round(cursor)]]<2,tint,px<2?.95:1.32)
        if(supply) chips.push({a,text:(s.purpose??s.good)+' '+s.n+(s.cursor===s.route.length-1?' · 候收':''),town:s.to,color:tint})
      }
      if(grain) for(const r of w.trips) {
        if(r.tag!=='避旱'||!selected(r.from,r.to))continue
        trace(c,w,point,r.route)
        line(c,sea,2.8,.9,true)
        const cursor=walkingCursor(w,r,phase)
        const pos=along(w,r.route,cursor), a=point(pos.x,pos.y)
        if(cursor>0) {
          trace(c,w,point,r.route.slice(0,Math.floor(cursor)+1))
          c.lineTo(a.x,a.y)
          line(c,sea,3.2,1)
        }
        c.beginPath()
        c.arc(a.x,a.y,9,0,2*Math.PI)
        line(c,sea,2,1)
        chips.push({a,text:(r.returning?'返乡':'避旱')+' '+r.people.length+' 人',town:r.from,color:sea})
      }
    }
    if (choice?.topic === '拓殖') {
      for (const v of w.moves) {
        if (!v.found || !v.route || v.tick < w.tick - 4) continue
        trace(c, w, point, v.route)
        line(c, sand, 2.8, 0.96 - 0.13 * (w.tick - v.tick))
        const mid = along(w, v.route, (v.route.length - 1) * 0.49)
        chips.push({
          a: point(mid.x, mid.y),
          text: w.towns[v.from].name + ' → ' + w.towns[v.to].name + ' · ' + v.count + ' 人',
          color: sand,
          town: v.to,
        })
      }
      for (const r of w.trips) {
        if (r.tag !== '开拓') continue
        trace(c, w, point, r.route)
        line(c, sand, 2.3, 0.92, true)
        const cursor = walkingCursor(w, r, phase)
        const position = along(w, r.route, cursor)
        const q = point(position.x, position.y)
        if (cursor > 0) {
          trace(c, w, point, r.route.slice(0, Math.floor(cursor) + 1))
          c.lineTo(q.x, q.y)
          line(c, sand, 3.25, 1)
        }
        const dest = along(w, r.route, r.route.length - 1),
          a = point(dest.x, dest.y)
        c.beginPath()
        c.arc(a.x, a.y, 8, 0, 2 * Math.PI)
        line(c, sand, 2.5, 1)
        chips.push({ a, text: r.returning ? '归途' : '新址', color: sand, town: r.from })
        if (!r.musterThrough && cursor > 0) {
          c.beginPath()
          c.arc(q.x, q.y, 10, 0, Math.PI * 2)
          line(c, '#fff6bc', 2.5, 1)
          chips.push({
            a: q,
            text: w.towns[r.from].name + ' · ' + r.people.length + ' 人' + r.mode,
            color: sand,
            town: r.from,
          })
        }
      }
    }
    if (choice?.topic === '邦交') foreign(c, w, point, choice, chips)
    c.restore()
  }
  function street(
    c: C,
    w: World,
    point: Project,
    px: number,
    width: number,
    height: number,
    time: number,
    phase = w.flow?.phase ?? 24,
    choice?: MacroChoice,
  ) {
    if (!w.macro || px < 18) return
    const m = w.macro
    const targeted = choice?.close && isSupply(choice.topic) ? choice.town??important(w,choice.topic) : undefined
    let detailedMine: number | undefined
    const visible = (p: XY, extent: number) =>
      p.x > -extent && p.y > -extent && p.x < width + extent && p.y < height + extent
    function baseAt(a: XY, scale: number, draw: () => void) {
      c.save()
      c.translate(Math.round(a.x), Math.round(a.y))
      c.scale(scale, scale)
      draw()
      c.restore()
    }
    for (const t of w.towns) {
      if (!t.pop) {
        if (targeted===t.id && px>30 && m.provision &&
          !w.industry.cities[t.id]?.warSites?.some(s=>s.kind==='仓库'&&s.ruined)) {
          const gate=site(t,10),a=point(gate.x,gate.y)
          if (visible(a,px)) baseAt(a,px*.00555,()=>vacantStore(c,t,time))
        }
        continue
      }
      if (m.provision && plan && (targeted===t.id || visible(point(t.x,t.y),px*9))) {
        const focus=choice && targeted===t.id ? supplySpot(w,t,choice,phase,site,along,plan) : undefined
        const tile = drawSupplyStreet(c,w,t,plan(t),point,site,px,time,width,height,focus,choice)
        if (tile!==undefined) detailedMine=tile
      }
      if (!visible(point(t.x, t.y), px * 9)) continue
      const f = expedition(w, t),
        yard = f.yard,
        r = f.trip
      if (yard?.level || r?.musterThrough) {
        const offset = campOffset(w, t),
          a = point(t.x + offset.x, t.y + offset.y)
        if (visible(a, px * 2.5)) {
          const gathering = !!r?.musterThrough
          baseAt(a, px * 0.01, () =>
            fieldCamp(
              c,
              gathering ? 4 : (yard?.level ?? 0),
              gathering ? (r?.kit?.wood ?? 0) : (yard?.wood ?? 0),
              gathering ? (r?.kit?.stone ?? 0) : (yard?.stone ?? 0),
              gathering,
              time,
              false,
              gathering && r ? (w.tick - r.departed) * 24 + phase - 22 : 0,
            ),
          )
        }
      }
      if (t.eco.units.length && !(targeted===t.id&&choice&&supplyFocus(w,t,choice)==='关仓')) {
        const shop = site(t, 8),
          a = point(shop.x, shop.y)
        const q = m.grids[t.id]
        if (visible(a, px))
          baseAt(a, px * 0.0082, () => mill(c, t, q?.demand ? q.active / q.demand : 0, time))
      }
      const town = site(t, 3),
        a = point(town.x, town.y)
      if (visible(a, px)) {
        const book = cache(w).trade.cities[t.id]
        if (book.amount || book.prior || t.id === m.hub || m.markets[t.id]?.down)
          baseAt(a, px * 0.0098, () => {
            market(
              c,
              book.amount,
              book.prior,
              book.peers.size,
              t.id === m.hub,
              time,
              false,
              !!m.markets[t.id]?.down,
            )
            if (targeted===t.id && choice?.topic==='粮情' && supplyFocus(w,t,choice)==='市集')
              grainCounters(c,t.id,grainTrade(w,t),grainView(w,t),px)
          })
      }
    }
    return detailedMine
  }
  function fronts(
    c: C,
    w: World,
    point: Project,
    px: number,
    width: number,
    height: number,
    time: number,
    choice?: MacroChoice,
    phase=w.flow?.phase??24,
  ) {
    if (!w.macro) return
    const m = w.macro
    const r = macroSpace(width, height, choice?.folded)
    if (px>30) {
      if (!choice?.close || !isSupply(choice.topic) || !m.provision) return
      const t = w.towns[choice.town??important(w,choice.topic)]
      if (!t) return
      const focus=supplySpot(w,t,choice,phase,site,along,plan)
      const a=point(focus.x,focus.y)
      if (Math.abs(a.x-r.x-r.width/2)>r.width*.38 || Math.abs(a.y-r.y-r.height/2)>r.height*.38) return
      const message=t.name+' · '+focus.key+'　'+supplyCaption(w,t,choice,focus)
      c.save()
      if(focus.key==='炉工' || focus.key==='避旱' || focus.key==='货队') {
        const x=Math.round(a.x),y=Math.round(a.y-clamp(px*(focus.key==='炉工'?.18:.25),34,98))
        const {p}=pen(c,x,y+Math.round(2*Math.sin(time*3)))
        p('#143043',-10,-7,10,-7,0,4)
        p(colors[choice.topic],-7,-6,7,-6,0,1)
      }
      c.font='bold '+(r.width<470?12:14)+'px "Microsoft YaHei",sans-serif'
      c.textBaseline='middle'
      c.textAlign='center'
      const span=Math.min(r.width-6,Math.ceil(c.measureText(message).width)+30)
      const box={x:r.x+(r.width-span)/2,y:r.y+5,w:span,h:27}
      drawBadge(c,box,colors[choice.topic],false)
      c.fillStyle='#fff6d6'
      c.fillText(message,box.x+span/2,box.y+14,span-12)
      c.restore()
      return
    }
    const area = { x: r.x, y: r.y, w: r.width, h: r.height }
    const theme = choice?.topic ?? '总览'
    const book = cache(w, choice?.topic === '工业' ? '能量' : choice?.good).trade
    const small = r.width < 570 || r.height < 330
    const noted =
      choice?.key === undefined ? undefined : m.notes.find((e) => e.id === choice.key && w.tick - e.tick <= 1)
    const featured = choice?.town ?? (choice ? important(w, theme) : undefined)
    const focus = (id: number) =>
      id === featured
        ? 5
        : id === noted?.town
          ? 4
          : id === noted?.other || id === noted?.prior
            ? 3
            : id === m.hub && (theme === '总览' || theme === '商路' || theme==='粮情')
              ? 2
              : 0
    const towns = w.towns
      .filter((t) => t.pop || choice?.town === t.id)
      .map((t) => ({ t, a: point(t.x, t.y), chosen: t.id === choice?.town }))
      .sort((a, b) => focus(b.t.id) - focus(a.t.id))
    const crowded = small && towns.length > 5 && r.width * r.height < towns.length * 14000
    const density = crowded ? 0.77 : 1
    const used: CivicBox[] = []
    c.save()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const size = crowded ? 10 : small ? 13 : 18
    for (const { a, t, chosen } of towns) {
      const town = t.id
      const x = expedition(w, t),
        q = industry(w, t),
        row = book.cities[town],
        hub = town === m.hub
      const isIndustrial = theme === '工业' || (theme === '总览' && !hub && !x.trip && !!q.q?.demand)
      const isCamp =
        theme === '拓殖' || (theme === '总览' && (!hub || !!x.trip?.musterThrough) && !isIndustrial)
      const isMarket = theme === '商路' || (theme === '总览' && hub && !isCamp)
      if (!choice) {
        if(m.provision && t.pop) {
          const v=grainView(w,t)
          const ore=oreView(w,t)
          if(v.shortage || v.dry && v.stock<2 || ore.wait || ore.row?.powerMiss) {
            c.save()
            c.translate(a.x+Math.min(30,Math.max(13,px*3)),a.y-12)
            c.scale(.56,.56)
            if(v.shortage||v.dry&&v.stock<2) grainIcon(c,v,time,true)
            else oreIcon(c,ore,time)
            c.restore()
          }
        }
        if (hub) {
          const marker = pen(c, Math.round(a.x), Math.round(a.y))
          marker.r(base, -2, -20, 4, 17)
          marker.r(sand, -1, -19, 2, 17)
          marker.r(base, 0, -20, 15, 11)
          marker.r(sea, 0, -18, 13, 7)
          marker.r('#fef8b6', 3, -17, 3, 5)
        }
        continue
      }
      if (a.x < area.x - 10 || a.x > area.x + area.w + 10 || a.y < area.y - 10 || a.y > area.y + area.h + 10)
        continue
      const marker = { x: a.x - size, y: a.y - size, w: size * 2, h: size * 2 }
      used.push(marker)
      marks.push({ ...marker, town })
      c.save()
      c.translate(Math.round(a.x), Math.round(a.y) + 3)
      const visible = !!t.pop
      const outlined = chosen || (isMarket && hub)
      if (outlined) {
        c.beginPath()
        c.ellipse(0, 0, size + 6, size * 0.82, 0, 0, Math.PI * 2)
        c.strokeStyle = '#1e303f'
        c.lineWidth = 4
        c.stroke()
        c.lineWidth = 2
        c.strokeStyle = chosen ? '#fff4c2' : sand
        c.stroke()
      }
      if (visible && (theme==='粮情'||theme==='矿源')) {
        const z=(small?.72:1)*density
        c.scale(z,z)
        if(theme==='粮情') {
          grainIcon(c,grainView(w,t),time)
          if(hub) {
            const p=pen(c)
            p.r(base,16,-28,3,20)
            p.r(base,16,-28,17,11)
            p.r(sea,18,-26,13,7)
            p.r(sand,21,-26,4,6)
          }
        }
        else oreIcon(c,oreView(w,t),time)
      } else if (isIndustrial && visible && t.eco.units.length) {
        const z = (small ? 0.34 : 0.49) * density
        c.scale(z, z)
        mill(c, t, q.ratio / 100, time, true)
      } else if (isCamp && visible && (x.yard?.level || x.trip?.musterThrough)) {
        const z = (small ? 0.245 : 0.35) * density
        c.scale(z, z)
        fieldCamp(
          c,
          x.trip?.musterThrough ? 4 : (x.yard?.level ?? 0),
          0,
          0,
          !!x.trip?.musterThrough,
          time,
          true,
        )
      } else if (isMarket && visible && (row.amount || hub || row.prior || m.markets[t.id]?.down)) {
        const z = (small ? 0.3 : 0.46) * density * (hub ? 1.3 : 1)
        c.scale(z, z)
        market(c, row.amount, row.prior, row.peers.size, hub, time, true, !!m.markets[t.id]?.down)
      } else {
        const { r, p } = pen(c)
        r(base, -6, -5, 13, 11)
        r(cream, -5, -4, 11, 9)
        r(base, -1, -1, 3, 6)
        p(base, -10, -4, 0, -13, 10, -4)
        p(chosen ? sand : colors[theme], -7, -5, 0, -11, 7, -5)
        if (isCamp && x.village) {
          r(base, 5, -25, 2, 20)
          r(sand, 6, -24, 13, 8)
          r(cream, 8, -23, 4, 4)
        }
      }
      c.restore()
    }
    if (!choice) {
      c.restore()
      return
    }
    const font = (n: number) => 'bold ' + n + 'px "Microsoft YaHei",sans-serif'
    const label = (
      a: XY,
      box: CivicBox,
      main: string,
      kind: string,
      town: number,
      tint: string,
      chosen = false,
    ) => {
      used.push(box)
      marks.push({ ...box, town })
      const center = box.x + box.w / 2
      c.beginPath()
      c.moveTo(a.x, a.y)
      c.lineTo(clamp(a.x, box.x + 3, box.x + box.w - 3), clamp(a.y, box.y + 2, box.y + box.h - 2))
      c.lineWidth = 2.7
      c.strokeStyle = '#0d2937'
      c.stroke()
      c.lineWidth = 1.2
      c.strokeStyle = tint
      c.stroke()
      drawBadge(c, box, tint, chosen)
      c.fillStyle = chosen ? '#ffebac' : '#fffdf3'
      c.font = font(small ? 12 : 14)
      c.fillText(main, center, box.y + (kind ? 12 : box.h / 2) + 0.5)
      if (kind) {
        c.font = font(small ? 11 : 12)
        c.fillStyle = tint
        c.fillText(kind, center, box.y + box.h - 11)
      }
    }
    for (const { a, t, chosen } of towns) {
      if (a.x < area.x - 10 || a.x > area.x + area.w + 10 || a.y < area.y - 10 || a.y > area.y + area.h + 10)
        continue
      let kind = live(w, t, theme, book, small)
      c.font = font(small ? 11 : 12)
      const length = Math.ceil(c.measureText(kind).width)
      const tint =
        (kind.includes('停') && theme === '工业') || kind.includes('禁运') || kind.includes('缺 ') || kind.includes('待矿')
          ? fire
          : t.id === m.hub && (theme === '总览' || theme === '商路')
            ? sand
            : colors[theme]
      const priority = focus(t.id) > 0
      if (crowded && !priority) {
        // Prefer a short local label to a long leader crossing another
        // town. Unlabelled markers remain live hit targets.
        const status =
          theme === '工业' && m.grids[t.id]
            ? ' ' + industry(w, t).ratio + '%'
            : isSupply(theme) ? (kind.includes('缺')?' 缺':kind.includes('旱')?' 旱':kind.includes('待矿')?' 待矿':'')
            : theme === '商路'
              ? ' ' + book.cities[t.id].amount
              : ''
        c.font = font(12)
        for (const title of status ? [t.name + status, t.name] : [t.name]) {
          const b = placeCard(a, Math.ceil(c.measureText(title).width + 13), 22, size + 5, area, used)
          if (!b || Math.hypot(a.x - clamp(a.x, b.x, b.x + b.w), a.y - clamp(a.y, b.y, b.y + b.h)) > 49)
            continue
          label(a, b, title, '', t.id, tint)
          break
        }
        continue
      }
      const gap = crowded ? size + 6 : t.id === m.hub && theme === '商路' ? size + 17 : size + 9
      const city=theme==='粮情' && t.id===m.hub ? t.name+' · 商埠':t.name
      c.font = font(small ? 12 : 14)
      let b = placeCard(a, Math.max(61, length + 20,Math.ceil(c.measureText(city).width)+16), small ? 39 : 44, gap, area, used)
      if (!b) {
        kind = ''
        b = placeCard(a, 48, 24, size + 3, area, used)
      }
      if (b) label(a, b, kind?city:t.name, kind, t.id, tint, chosen)
    }
    for (const h of chips.slice().reverse()) {
      c.font = font(small ? 12 : 14)
      const b = placeCard(h.a, Math.ceil(c.measureText(h.text).width + 18), 25, 9, area, used)
      if (b) label(h.a, b, h.text, '', h.town, h.color)
    }
    c.restore()
  }
  function hit(x: number, y: number) {
    return marks.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)?.town
  }
  function clear() {
    state = undefined
    marks = []
    chips = []
  }
  return { camera, paths, street, fronts, hit, clear }
}
