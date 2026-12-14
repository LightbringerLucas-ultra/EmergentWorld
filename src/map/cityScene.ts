import type { Town, World } from '../core/types'
import type { C } from './draw'
import type { Focus } from './street'
import type { XY } from './travel'
import { cityPlan, cityRadius, cityZoom, squared, parcelPos, type Plan } from './cityPlan'
import { crowd, type Crowd, type Body } from './cityPeople'
import { actor, animateTown, townArt, dots, campStage, pitchCamp } from './cityArt'
import { showFreight } from './urbanArt'
import { homesteads } from './homesteads'
import { campOffset, drawCampTrail } from './muster'
import { drawAlleys } from './alley'
import { nextStop } from './nextStop'
import { units } from './processData'
import { cover, releaseSeason, seasonArt, type SeasonArt, type SeasonFrame } from './seasonArt'

export { cityRadius, cityZoom }
type Match = { town: number; focus: NonNullable<Focus>; parcel?: number }
type CityState = {
  plan: Plan
  people: Crowd
  layout: string
  paint: string
  warStamp?: string
  art?: HTMLCanvasElement
  leaves?: SeasonArt
  camp?: boolean
  unpaved?: boolean
  exchange?: boolean
  high: boolean
  points?: HTMLCanvasElement
  level: number
  driver?: number
  rev: number
  roster: Town['people']['alive']
  absent: Set<number>
}
type Visible = { hidden?: Set<number>; city: CityState; t: Town; origin: XY; px: number }
type Target = NonNullable<Focus>
function locate({ people, plan }: CityState, focus: Target) {
  return 'person' in focus ? people.members.get(focus.person) : focus.court === undefined ? plan.hubs[focus.site] : plan.homes[focus.court]
}
const unit = (d: number, urban=false) => urban ? Math.min(.013,d*.115) : Math.min(0.018, d * 0.055)
function ring(c: C, a: XY, rad: number, px: number, driver: boolean) {
  const width = Math.min(4, Math.max(1.5, px * 0.012)) / px
  c.beginPath()
  c.arc(a.x, a.y, Math.max(rad, 7 / px), 0, 2 * Math.PI)
  c.lineWidth = width * 2.2
  c.strokeStyle = '#182235'
  c.stroke()
  c.lineWidth = width
  c.strokeStyle = driver ? '#6ff4cd' : '#ffe48b'
  c.stroke()
}
function pick(v: Visible, p: XY, lotsOnly = false): Match | undefined {
  const { plan, people } = v.city,
    town = v.t.id
  const limit = Math.max(unit(plan.d,!!plan.district) * 10, 6 / v.px)
  let index: Body | undefined,
    nearest = limit ** 2
  // Full distance testing on distant views is unnecessary. At walking scale a
  // single grid reservation covers either end of a step.
  const side = (plan.cols - 1) / 2
  const x = Math.round(p.x / plan.d) + side,
    y = Math.round(p.y / plan.d) + side
  const radius = Math.min(plan.cols, Math.ceil(limit / plan.d) + 1)
  for (let i = Math.max(0, x - radius); !lotsOnly && i <= Math.min(x + radius, plan.cols - 1); i++)
    for (let j = Math.max(0, y - radius); j <= Math.min(y + radius, plan.cols - 1); j++) {
      const id = people.occupied[i + j * plan.cols]
      if (id < 0 || v.hidden?.has(id)) continue
      const body = people.members.get(id)!
      const n = ((p.x - body.x) * 1.3) ** 2 + (p.y - body.y) ** 2
      if (n < nearest) {
        index = body
        nearest = n
      }
    }
  if (index) return { town, focus: { person: index.person.id } }
  for (const r of plan.lots) {
    if (r.use === '生产') continue
    if (Math.abs(r.x - p.x) > r.hx || Math.abs(r.y - p.y) > r.hy) continue
    if (v.city.driver !== undefined && r.kind === '道路') return
    if (r.use==='院落' && !v.t.housing) {
      const court=plan.homes.findIndex(a=>a.x===r.x && a.y===r.y)
      return {town,focus:{site:6,court}}
    }
    if (v.t.housing && r.site === 6 && !r.kind) {
      const court = plan.homes.findIndex((a) => a.x === r.x && a.y === r.y)
      if (!v.t.housing.lots.some((l) => l.plot === court)) continue
      return { town, focus: { site: 6, court } }
    }
    return { town, focus: { site: r.site }, parcel: r.parcel }
  }
}

export function cityScene() {
  const cities = new Map<number, CityState>()
  let world: World | undefined,
    revision = 0,
    at = -1,
    actions = -1
  let visible: Visible[] = []
  let away = new Set<number>()
  function clear() {
    for (const s of cities.values()) releaseSeason(s.leaves)
    cities.clear()
    visible = []
    world = undefined
    at = -1
    actions = -1
  }
  function sync(w: World) {
    if (world && (world.seed !== w.seed || at > w.tick || actions > w.actions.length)) clear()
    if (w.flow && w.towns === world?.towns && w.map === world.map) {
      world = w
      return
    }
    if (w !== world || at !== w.tick || actions !== w.actions.length) {
      world = w
      const nextAway = new Set(units(w).flatMap((v) => v.members.map((p) => p.id)))
      if (nextAway.size !== away.size || [...nextAway].some(id => !away.has(id))) away = nextAway
      at = w.tick
      actions = w.actions.length
      revision++
      for (const id of cities.keys()) if (!w.towns[id]) cities.delete(id)
    }
  }
  function get(t: Town) {
    const w = world!
    let s = cities.get(t.id)
    if (s?.rev === revision) return s
    const b = w.industry?.cities[t.id]
    let signature = 0
    for (let y = t.y - 9; y <= t.y + 9; y++)
      for (let x = t.x - 9; x <= t.x + 9; x++)
        signature = (Math.imul(31, signature) + (w.map.tiles[y * w.map.width + x] ?? 0)) | 0
    const layout = [
      t.x,
      t.y,
      signature,
      cityRadius(t),
      t.pop > 100,
      t.pop > 2900,
      t.pop > 5000,
      b?.block,
      b?.urban?.trunk.join('.'),
      b?.urban?.rebuilt.length,
      b?.urban?.rooms.length,
      b?.urban && t.eco.lines?.map(l=>l.kind+':'+l.worklot?.x+','+l.worklot?.y).join('/'),
      b?.urban && t.housing?.lots.length,
      b?.sites.map((s) => s.tile + s.type).join(':'),
      b?.project?.sites.map((s) => s.tile + s.type).join(':'),
      w.progressive,
      w.flow?.individual,
      w.flow?.personal,
      !!t.housing,
    ].join('/')
    const paint = [
      t.era,
      t.polity.nation,
      t.eco.nature.water < 28,
      !!t.machines,
      t.eco.tech.灵术 != null,
    ].join('/')
    if (!s || s.layout !== layout || s.plan.open.length < t.people.alive.length) {
      const plan = cityPlan(w, t)
      const people = crowd(plan)
      people.refresh(t, s?.people.members, s?.driver, away)
      s = { layout, paint, plan, people, level: 0, high: false, driver: s?.driver, rev: revision, roster: t.people.alive, absent: away }
      cities.set(t.id, s)
    } else {
      if (b?.urban && s.plan.district) s.plan.district.rooms=b.urban.rooms
      if (s.paint !== paint) {
        s.art = undefined
        s.paint = paint
      }
      if (!w.flow?.personal || s.driver !== undefined || s.roster !== t.people.alive || s.absent !== away) {
        s.people.refresh(t, undefined, undefined, away)
        s.roster = t.people.alive
        s.absent = away
      }
      s.rev = revision
      s.level = 0
    }
    return s
  }
  function draw(
    c: C,
    w: World,
    point: (x: number, y: number) => XY,
    px: number,
    width: number,
    height: number,
    time: number,
    selectedTown: number | null,
    focus: Focus,
    driver: number | undefined,
    parcel?: number,
    hidden?: Set<number>,
    unpaved = false,
    phase = w.flow?.phase ?? 0,
    season?: SeasonFrame,
    route = false,
  ) {
    sync(w)
    visible = []
    const now = w.flow ? time : performance.now() * 0.001
    for (const t of w.towns) {
      const origin = point(t.x, t.y),
        R = cityRadius(t),
        staging = !!(w.macro && t.pop && !unpaved && px >= 18 &&
          (w.macro.camps[t.id]?.level || w.trips.some(r => r.from === t.id && r.musterThrough))),
        extent = (staging ? Math.max(R + 0.1, 7.6) : R + 0.1) * px,
        controlled = t.id === selectedTown ? driver : undefined
      if (
        origin.x + extent < 0 ||
        origin.x - extent > width ||
        origin.y + extent < 0 ||
        origin.y - extent > height
      ) {
        const previous = cities.get(t.id)
        if (previous) {
          previous.driver = undefined
          if (previous.high) {
            previous.art = undefined
            releaseSeason(previous.leaves)
            previous.leaves = undefined
          }
        }
        continue
      }
      if (!t.pop && !w.industry?.cities[t.id]?.sites.length) continue
      const city = get(t),
        { plan, people } = city
      visible.push({ city, t, origin, px, hidden })
      city.driver = controlled
      const high = px > 42,
        far = px < 25
      const own = !!w.flow?.individual && controlled === undefined
      const changed = !own && people.update(now, controlled, time === 0, !far)
      const stage = w.flow?.individual && !t.housing ? campStage(t.founded, w.tick, phase) : 1
      const camp = stage < 1
      const damaged = w.industry?.cities[t.id]?.warSites
      const warStamp = damaged?.map(s => s.tile + '/' + s.damage + '/' + !!s.ruined).join(',')
      const ledger=w.macro
      const exchange=!!(ledger && t.pop && !unpaved && px>=18 &&
        (ledger.hub===t.id || ledger.markets[t.id]?.down || ledger.receipts.some(r=>r.to===t.id||r.from===t.id)))
      if (!city.art || city.high !== high || city.unpaved !== unpaved || city.camp !== camp || city.exchange!==exchange || city.warStamp !== warStamp) {
        city.exchange=exchange
        city.warStamp = warStamp
        city.camp = camp
        city.unpaved = unpaved
        city.high = high
        city.art = townArt(t, plan, high, unpaved, camp, damaged, exchange)
        releaseSeason(city.leaves)
        city.leaves = undefined
      }
      c.save()
      c.translate(origin.x, origin.y)
      c.scale(px, px)
      c.imageSmoothingEnabled = px < (high ? 62 : 22)
      c.save()
      c.globalAlpha *= Math.min(1, stage * 2.8)
      c.drawImage(city.art, -R, -R, 2 * R, 2 * R)
      if (season) {
        city.leaves ??= seasonArt(city.art)
        const site = season.at(t.x, t.y, t)
        cover(c, city.leaves, site, -R, -R, 2 * R, 2 * R)
      }
      c.imageSmoothingEnabled = false
      if (staging) drawCampTrail(c, plan, campOffset(w, t))
      if (camp) pitchCamp(c, t, plan, stage)
      if (route && t.id===selectedTown && plan.district) showFreight(c,w.industry.cities[t.id])
      if (t.housing) homesteads(c, t, plan)
      if (!far && t.streetExits) drawAlleys(c, plan, t)
      if (!far)
        animateTown(
          c,
          t,
          plan,
          w.industry?.cities[t.id],
          time,
          season ? -1 : w.tick % 4,
          w.flow?.individual ? phase : undefined,
          !!w.macro,
        )
      c.restore()
      if (own) {
        // Individually routed residents are drawn across town boundaries in citizenScene.
      } else if (far) {
        const level = Math.max(2, Math.round(px))
        if (!city.points || city.level !== level || changed) {
          city.points = dots(level, R, people.members, city.points)
          city.level = level
        }
        c.imageSmoothingEnabled = false
        c.drawImage(city.points, -R, -R, R * 2, R * 2)
      } else {
        const l = -origin.x / px - 0.23,
          r = (width - origin.x) / px + 0.23
        const top = -origin.y / px - 0.23,
          b = (height - origin.y) / px + 0.23
        const k = unit(plan.d,!!plan.district)
        city.level = 0
        for (const p of people.members.values()) {
          if (hidden?.has(p.person.id) || (w.flow?.individual && p.person.id !== driver)) continue
          if (p.x < l || p.x > r || p.y < top || p.y > b) continue
          actor(
            c,
            p,
            time,
            p.person.age < 64 ? k * 0.82 : k,
            p.work && p.old === p.cell && squared(p, plan.hubs[p.site]) < 3,
            px,
          )
        }
      }
      if (t.id === selectedTown) {
        if (focus && (!w.flow?.individual || !('person' in focus))) {
          const a = parcel !== undefined ? parcelPos(parcel) : locate(city, focus)
          if (a)
            ring(c, a, parcel !== undefined ? 0.29 : 'site' in focus ? 0.53 : unit(plan.d,!!plan.district) * 10, px, false)
        }
        const b = driver === undefined ? undefined : people.members.get(driver)
        if (b) ring(c, b, unit(plan.d,!!plan.district) * 10, px, true)
      }
      c.restore()
      if (
        !own &&
        t.id === selectedTown &&
        driver === undefined &&
        parcel === undefined &&
        focus &&
        'person' in focus
      ) {
        const resident = people.members.get(focus.person)
        if (resident && resident.person.age >= 64) {
          const project = (a: XY) => ({ x: origin.x + px * a.x, y: origin.y + px * a.y })
          nextStop(
            c,
            project(resident),
            project(plan.hubs[resident.site]),
            Math.max(7, unit(plan.d,!!plan.district) * 10 * px),
            width,
            height,
          )
        }
      }
    }
  }
  function hit(x: number, y: number): Match | undefined {
    for (const v of visible) {
      const a = { x: (x - v.origin.x) / v.px, y: (y - v.origin.y) / v.px }
      if (a.x * a.x + a.y * a.y > v.city.plan.R ** 2) continue
      const target = pick(v, a, !!world?.flow?.individual)
      if (target) return target
    }
  }
  function position(t: Town, focus: Target, parcel?: number): XY | undefined {
    if (!world) return
    const p = parcel === undefined ? locate(get(t), focus) : parcelPos(parcel)
    if (p) return { x: t.x + p.x, y: t.y + p.y }
  }
  function key(k: string, down: boolean) {
    for (const city of cities.values())
      if (city.driver !== undefined || !down) city.people.key(k.toLowerCase(), down)
  }
  function walk(t: Town, x: number, y: number) {
    get(t).people.target({ x: x - t.x, y: y - t.y })
  }
  function interact(t: Town, personPos?: (id: number) => XY | undefined): Target | undefined {
    const s = get(t)
    const me = s.driver === undefined ? undefined : s.people.members.get(s.driver)
    if (!me) return
    let best = 0.49 ** 2,
      found: Target | undefined
    for (const r of s.plan.lots) {
      if (r.kind === '道路' || r.tree) continue
      const score =
        Math.max(0, Math.abs(me.x - r.x) - r.hx) ** 2 + Math.max(0, Math.abs(me.y - r.y) - r.hy) ** 2
      if (score < best) {
        best = score
        found = { site: r.site }
      }
    }
    for (const b of s.people.members.values()) {
      if (b === me) continue
      const pos = personPos?.(b.person.id)
      const score = personPos
        ? pos
          ? squared({ x: pos.x - t.x, y: pos.y - t.y }, me)
          : Infinity
        : squared(b, me)
      if (score < best) {
        best = score
        found = { person: b.person.id }
      }
    }
    return found
  }
  return { sync, draw, hit, position, key, walk, interact, clear, plan: (t: Town) => get(t).plan }
}
