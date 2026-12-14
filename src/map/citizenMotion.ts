import { activeSchool, schoolWorker, type SchoolLeg } from '../core/apprenticeship'
import { lineTravel, type ProductionLine } from '../core/productionLines'
import { sitePoint } from './lineSite'
import { operatorAt } from './lineWork'
import type { Town, World } from '../core/types'
import type { Person } from '../core/people'
import { carrierBusy, narrowEdge, orderTime, type HaulTraffic } from '../core/traffic'
import type { Carrier, CarrierTime, LandUse } from '../core/landUse'
import type { City } from '../core/industry'
import type { HomePlot, HomeWorker } from '../core/housing'
import { houseCost } from '../core/housing'
import { courtyardOffset, siteTime, type BuildingStop, type BuildingRun } from '../core/housingRuns'
import { parcelPos, squared, type Plan } from './cityPlan'
import type { WarSite } from '../core/warSites'
import { localActor, streetPosition } from '../core/streetSiege'
import type { XY } from './travel'
import { intention } from './activity'
import { districtPosts } from './districtPosts'
import { crossingTime, exitTurns, lastDeparture, walkRhythm, outboundArrival, leaveWork, type ExitTurn, type Passage } from '../core/streetExits'
import { alleyMouth } from './alley'
import { doorstep, homeNumber } from './homes'
import { doorIndex, dwelling, stoop } from '../core/address'
import { buildRoute } from './buildRoute'

export { homeAt, homeNumber } from './homes'
export function citizenHome(plan: Plan, p: Person) {
  const room=dwelling(plan.district?.rooms,p.id)
  return room ? stoop(room,p.id) : doorstep(plan.homes, p, plan.apronScale)
}

type Cargo = NonNullable<LandUse['cargo']>
export type CitizenPose = XY & {
  home: XY
  label: string
  moving: boolean
  headingX?: number
  headingY?: number
  travelRadius?: number
  handover?: boolean
  unload?: number
  clearance?: number
  yielding?: boolean
  back: boolean
  left: boolean
  work: boolean
  site: number
  boat: boolean
  task?: LandUse
  cargo?: Cargo
  building?: boolean
  hammer?: boolean
  emergency?: '避难' | '后备'
  material?: string
}
type Assignment = { task: LandUse; slot: number; place: number; cargo: Cargo; member: Carrier; schedule?: CarrierTime; status?: Carrier['status'] }
type Track = { points: XY[]; distance: number[]; length: number }
type Leg = { end: number; path: Track; label: string; work?: boolean; hammer?: boolean; material?: string }
type Day = { home: XY; site: number; legs: Leg[] }

// The Worker can send a new manifest at a milestone. Read it separately
// from the itinerary: stock, cargo & delivery belong to the simulation.
const indexes = new WeakMap<LandUse[], { phase: number; workers: Map<number, Assignment> }>()
function lookup(w: World, id: number) {
  const list = w.landUse
  if (!list) return
  let idx = indexes.get(list)
  const phase = w.flow!.phase
  if (!idx || idx.phase !== phase) {
    idx = { phase, workers: new Map() }
    const places = w.towns.map(() => 0)
    for (const task of list) {
      if (!task.crew || (task.tick !== w.tick && !w.flow?.traffic)) continue
      for (let i = 0; i < task.crew.length; i++) {
        const m = task.crew[i]
        if (task.tick !== w.tick && !carrierBusy(m,orderTime(w,task,phase))) continue
        idx.workers.set(m.person, { slot: i, place: places[task.town]++, task, member:m, cargo: m.cargo, schedule: m.schedule, status: m.status })
      }
    }
    indexes.set(list, idx)
  }
  return idx.workers.get(id)
}

function track(points: XY[]): Track {
  let length = 0
  const distance = [0]
  for (let i = 1; i < points.length; i++) {
    length += Math.sqrt(squared(points[i], points[i - 1]))
    distance.push(length)
  }
  return { points, distance, length }
}

// Walk every intermediate bend instead of cutting from checkpoint to checkpoint.
// Cumulative length keeps turning speed independent of the density of the grid.
function walk(path: Track, fraction: number, pose: CitizenPose) {
  const { points, distance, length } = path
  if (length < 1e-7) {
    pose.x = points[0].x
    pose.y = points[0].y
    return
  }
  const d = Math.max(0, Math.min(1, fraction)) * length
  let lo = 1,
    hi = points.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (distance[mid] < d) lo = mid + 1
    else hi = mid
  }
  const f = (d - distance[lo - 1]) / (distance[lo] - distance[lo - 1] || 1)
  const a = points[lo - 1],
    b = points[lo]
  pose.x = a.x + (b.x - a.x) * f
  pose.y = a.y + (b.y - a.y) * f
  let dx = b.x - a.x,
    dy = b.y - a.y
  // Round short street corners while leaving the actual work and delivery
  // endpoints untouched. This also makes a tracking camera turn gently.
  const j = f < 0.5 ? lo - 1 : lo
  if (j > 0 && j + 1 < points.length) {
    const prev = distance[j] - distance[j - 1],
      next = distance[j + 1] - distance[j]
    const r = Math.min(0.28, prev * 0.48, next * 0.48)
    if (Math.abs(d - distance[j]) < r) {
      const u = (d - distance[j] + r) / (2 * r)
      const a = points[j - 1],
        b = points[j],
        c = points[j + 1]
      const x0 = (b.x - a.x) / prev,
        y0 = (b.y - a.y) / prev
      const x1 = (c.x - b.x) / next,
        y1 = (c.y - b.y) / next
      const before = r * (1 - u) * (1 - u),
        after = r * u * u
      pose.x = b.x - before * x0 + after * x1
      pose.y = b.y - before * y0 + after * y1
      dx = (1 - u) * x0 + u * x1
      dy = (1 - u) * y0 + u * y1
    }
  }
  pose.back = dy < -Math.abs(dx) * 0.42
  pose.left = dx < 0
  pose.moving = true
  const lengthOfHeading = Math.hypot(dx, dy) || 1
  pose.headingX = dx / lengthOfHeading
  pose.headingY = dy / lengthOfHeading
}

function lanes(plan: Plan) {
  const fields = new Map<number, Uint16Array>()
  const spots = new Map<number, number[]>()
  const days = new Map<number, Day>()
  const trafficDays = new Map<number, {day:Day; order:string; gate:number; out:number; back:number; depart:number; site:number; home:number; moved?:number; start?:number; rank?:number; empty?:boolean}>()
  const homes = plan.homes.map((pt) => plan.nearest({ x: pt.x, y: pt.y + (plan.district?.55:.48) }))
  for (const room of plan.district?.rooms??[]) {
    const a=parcelPos(room.tile)
    homes.push(plan.nearest({x:room.gate.x+(room.gate.x-a.x)*.45,y:room.gate.y+(room.gate.y-a.y)*.45}))
  }
  // A shared distance field for each doorway. Walk backwards when leaving
  // home, so 2,500 residents don't need 2,500 searches.
  function path(from: number, to: number, salt: number): XY[] {
    let distances = fields.get(to)
    if (!distances) {
      if (fields.size > 64) fields.clear()
      distances = plan.field(to)
      fields.set(to, distances)
    }
    let k = from
    const pts = [plan.pts[k]]
    while (k !== to) {
      let best = k,
        cost = Infinity
      for (const step of plan.dirs) {
        const j = k + step
        if (distances[j] >= distances[k] || !plan.allowed[j]) continue
        const score = (plan.lanes ? distances[j] * 1024 : 0) + squared(plan.pts[j], plan.pts[to]) + (((j ^ salt) & 15) - 8) * plan.d * 0.095
        if (score < cost) {
          cost = score
          best = j
        }
      }
      if (best === k) break
      pts.push(plan.pts[best])
      k = best
    }
    return pts
  }
  function seat(site: number, id: number, sequential = false) {
    let options = spots.get(site)
    if (!options) {
      const target = plan.district?.doors[site] ?? plan.hubs[site]
      const radius = site === 10 ? 1.02 : Math.max(1.14, Math.min(2.1, plan.R - 4.8))
      options = plan.open.filter((k) => squared(plan.pts[k], target) < radius * radius)
      if (plan.lanes) {
        const {doors,quay}=plan.district!
        const centres=site===5?[target,doors[3],doors[2],doors[14]]:[target]
        if (site===3 || site===0) {
          for(const l of plan.lots) {
            if (!l.entry || l.pending || (site===3 ? l.kind!=='铺面' : !l.field)) continue
            centres.push(l.entry)
          }
          if(site===3 && quay) centres.push(quay)
        }
        const street = (centres.length>1?plan.open:options).filter(k=>plan.lanes![k] <= 3 &&
          centres.some(point=>squared(plan.pts[k],point)<(site===5?.76:site===3?.36:site===0?.22:.4)))
        if (street.length) options = street
      }
      if (site === 10) options.sort((a, b) => squared(plan.pts[a], target) - squared(plan.pts[b], target))
      if (!options.length) options = [plan.nearest(target)]
      spots.set(site, options)
    }
    return options[(sequential ? id : Math.imul(id, 2654435769) >>> 8) % options.length]
  }
  let yardMarks: XY[] | undefined
  function queueSeat(rank:number) {
    if (!yardMarks) {
      const shelf=seat(10,0,true)
      const far=plan.district ? plan.nearest(plan.district.yard) : plan.open.reduce((best,k)=>squared(plan.pts[k],plan.pts[shelf])>squared(plan.pts[best],plan.pts[shelf]) ? k : best,shelf)
      const lane=path(shelf,far,0)
      if (plan.district) {
        const end=plan.open.reduce((best,k)=>squared(plan.pts[k],plan.pts[far])>squared(plan.pts[best],plan.pts[far]) ? k : best,far)
        lane.push(...path(far,end,0).slice(1))
      }
      const length=track(lane).length
      // The town issues at most 24 new unloading orders per season.
      // Cache all positions along the walkable approach, including its bends.
      yardMarks=Array.from({length:33},(_,i)=>splitWalk(lane,Math.min(length,0.22*i))[0].at(-1)!)
    }
    return yardMarks[Math.min(rank,yardMarks.length-1)]
  }
  return { homes, path, seat, queueSeat, days, trafficDays, posts: undefined as ReturnType<typeof districtPosts> | undefined, exits: undefined as Map<number, ExitTurn> | undefined, tick: -1, actions: -1 }
}
type Lanes = ReturnType<typeof lanes>
const streets = new WeakMap<Plan, Lanes>()
const stay = (end: number, a: XY, label: string, work = false): Leg => ({
  end,
  label,
  work,
  path: track([a]),
})
const go = (end: number, points: XY[], label: string): Leg => ({ end, label, path: track(points) })
const jitter = (id: number) => (Math.imul(id, 1597334677) >>> 0) / 4294967296

function alleyDay(t: Town, plan: Plan, p: Person, home: XY, turn: ExitTurn, back: XY[], job: ReturnType<typeof intention>, tick: number): Day {
  const gate = alleyMouth(plan, turn.lane, t.streetExits!.length / (8+(plan.district?.rooms.length??0)))
  const room=dwelling(plan.district?.rooms,p.id)
  const base=room?parcelPos(room.tile):undefined
  const vertical=!base||base.x===gate.x
  const rhythm = walkRhythm(p.id, tick)
  const { arrival, enter } = turn
  const outside = base
    ? {x:gate.x+(gate.x-base.x)*.45,y:gate.y+(gate.y-base.y)*.45}
    : { x: gate.x, y: gate.y - 0.13 }
  const legs = [stay(arrival - 0.55, home, '准备出门')]
  function pass(passage: Passage, direction: number, approach: XY[], label: string) {
    const { arrival, enter, ahead } = passage
    const steps = Math.min(5, ahead, Math.ceil((enter - arrival) / crossingTime))
    const slot = (i: number) => {
      if (!plan.district) return {x:gate.x,y:gate.y+direction*i*.115}
      if (i<=0) return gate
      if (base) {
        const d=Math.min(3,i)*.058*direction
        return {x:gate.x+(vertical?d:0), y:gate.y+(vertical?0:d)}
      }
      // Keep queues inside the apron, including at a riverfront courtyard.
      const dx=i>2 ? ((i%2)*2-1)*.062 : 0
      return {x:gate.x+dx, y:gate.y+direction*Math.min(i,3)*.054}
    }
    const tail = !plan.district && steps === 5 && ahead > 5
      ? { x: gate.x + (rhythm - 0.5) * 0.46, y: slot(5).y + direction * (0.1 + rhythm * 0.24) }
      : slot(steps)
    legs.push(go(arrival, [...approach, tail], label))
    if (direction > 0 && enter > lastDeparture) {
      legs.push(stay(lastDeparture, tail, '窄巷拥挤 · 候行'), go(lastDeparture + 0.7, [tail, home], '等候太久，折返'))
      return
    }
    let at = tail, time = arrival
    for (let i = steps; i > 0; i--) {
      const moveEnd = Math.max(time, enter - (i - 1) * crossingTime)
      const moveStart = Math.max(time, moveEnd - 0.12)
      if (moveStart > time) legs.push(stay(moveStart, at, direction > 0 ? '巷口排队 · 等候前人' : '返家排队 · 等候前人'))
      const next = slot(i - 1)
      if (moveEnd > time) legs.push(go(moveEnd, [at, next], '队伍前移'))
      time = moveEnd
      at = next
    }
    legs.push(go(enter + crossingTime, [at, direction > 0 ? outside : slot(-1)], '穿过窄巷'))
  }
  pass(turn, 1, [home], '走向巷口')
  if (!turn.inbound) return { home, site: 6, legs }
  legs.push(go(outboundArrival(enter, rhythm), [outside, ...back.slice(0, -1).reverse()], '出门 · ' + job.label))
  legs.push(stay(leaveWork(enter, rhythm), back[0], job.label, job.work))
  pass(turn.inbound, -1, back.slice(0, -1), '回家')
  legs.push(go(turn.inbound.enter + crossingTime + 0.55, [plan.district ? gate : { x: gate.x, y: gate.y + 0.115 }, home], '回家'))
  return { home, site: job.site, legs }
}

function ordinary(w: World, t: Town, plan: Plan, g: Lanes, p: Person, home: XY, tick: number): Day {
  const job = intention(p, t)
  if (p.age < 16 || job.site === 6)
    return { home, site: 6, legs: [stay(16, home, p.age < 16 ? '在家成长' : job.label)] }
  let turn: ExitTurn | undefined
  if (t.streetExits) {
    g.exits ??= exitTurns(t, tick)
    turn = g.exits.get(p.id)
    // Someone still hauling at opening missed the morning departure.
    // After returning home, only a new assignment can send them out again.
    if (!turn) return { home, site: 6, legs: [] }
  }
  const post = w.macro && turn && g.exits && (p.job==='贸易' || p.job==='生产')
    ? (g.posts ??= districtPosts(w,t,plan,g.exits)).get(p.id) : undefined
  if (post) {
    job.site=post.site
    job.label=(post.site===3?'市集 · ':'工业区 · ')+job.label
  }
  const station = post?.station ?? g.seat(job.site, p.id),
    spread = jitter(p.id)
  const at = plan.pts[station]
  // Residents at a large shared facility use different places, even if
  // their nearest walkable grid cell is the same.
  const end = { x: at.x + (spread - 0.5) * plan.d * 0.6, y: at.y + (jitter(p.id * 7) - 0.5) * plan.d * 0.56 }
  // Spread a crowd within its reserved lane, never beyond the edge of a
  // riverbank. A cell centre can lie exactly on the dry side of the bank.
  if (plan.district) {
    const k=plan.terrain(end.x,end.y)
    if ((k<2 || k===8) && !plan.paved(end.x,end.y)) {
      end.x=at.x
      end.y=at.y
    }
  }
  const back = [end, ...g.path(station, g.homes[doorIndex(plan.district?.rooms,p)], p.id), home]
  if (turn) return alleyDay(t, plan, p, home, turn, back, job, tick)
  return {
    home,
    site: job.site,
    legs: [
      stay(0.15 + spread * 1.6, home, '准备出门'),
      go(4.3 + spread * 2, back.slice().reverse(), '出门 · ' + job.label),
      stay(9.45 + spread * 1.7, end, job.label, job.work),
      go(14.5 + spread * 1.25, back, '回家'),
    ],
  }
}

function splitWalk(points: XY[], distance: number): [XY[], XY[]] {
  const route = track(points)
  const at = Math.min(route.length, Math.max(0, distance))
  let i = 1
  while (i < points.length && route.distance[i] < at) i++
  if (i === points.length) return [points, [points.at(-1)!]]
  const a = points[i-1], b = points[i]
  const f = (at-route.distance[i-1]) / (route.distance[i]-route.distance[i-1] || 1)
  const mark = { x:a.x+(b.x-a.x)*f, y:a.y+(b.y-a.y)*f }
  return [[...points.slice(0,i), mark], [mark,...points.slice(i)]]
}

function receivingEntrance(plan: Plan, g: Lanes) {
  const approach = g.queueSeat(4), next = g.queueSeat(5)
  const length = Math.hypot(next.x-approach.x, next.y-approach.y) || 1
  return plan.nearest({
    x: approach.x-(next.y-approach.y)*0.31/length,
    y: approach.y+(next.x-approach.x)*0.31/length,
  })
}

function haulDay(p:Person, plan:Plan, g:Lanes, home:XY, door:number, shelf:number, gate:number,
  street:XY[], outside:XY[], index:number, f:HaulTraffic, s:CarrierTime, task:LandUse):Day {
  const site=outside.at(-1)!, far=Math.min(outside.length-1,index+1)
  const legs:Leg[] = []
  const append = (leg:Leg) => {
    if(leg.end > (legs.at(-1)?.end ?? 0)) legs.push(leg)
  }
  function crossing(prefix:XY[], edgeEnd:XY, pass:HaulTraffic['out'], label:string) {
    const [ready,enter,leave]=pass
    // Followers leave a physical gap on the approach to the single-file edge.
    const len=track(prefix).length, gap=Math.min(len*0.46, (enter-ready)*0.27)
    const [approach, tail]=splitWalk(prefix,len-gap)
    append(go(ready,approach,label))
    append(stay(enter,approach.at(-1)!,'窄路让行'))
    append(go(leave,[...tail,edgeEnd],'通过窄路'))
  }
  append(stay(s.depart,home,'准备'+task.kind))
  crossing([...street,...outside.slice(0,index+1)],outside[far],f.out,'前往'+task.kind+'地')
  append(go(s.site,outside.slice(far),'前往'+task.kind+'地'))
  append(stay(s.pickup,site,task.kind,true))
  crossing(outside.slice(far).reverse(),outside[index],f.back,'运往仓库')
  const seat=g.queueSeat
  const entrance=receivingEntrance(plan,g)
  const entry=plan.pts[entrance]
  append(go(f.gate,[...outside.slice(0,index+1).reverse(), ...g.path(entrance,gate,p.id).reverse(),entry],'运往仓门'))
  if(f.empty) {
    append(go(s.home,[entry,...g.path(entrance,door,p.id),home],'空手回家'))
    return {home,site:task.kind==='采矿'?1:0,legs}
  }
  append(stay(f.joined ?? Infinity,entry,'抵达仓门'))
  if(f.joined!==undefined){
    const moved=f.moved!, rank=f.rank!, previous=f.prev===undefined ? entry : seat(f.prev)
    append(stay(moved,previous,'仓门排队'))
    const target=seat(rank)
    append(go(moved+0.45,[previous,target], rank ? '队列向前' : f.start === undefined ? '移至门前' : '进仓卸货'))
    if(rank===0 && f.start!==undefined){
      append(stay(f.start+1,target,'卸货',true))
      append(go(s.home,[target,...g.path(shelf,door,p.id),home],'交货后回家'))
    } else append(stay(Infinity,target,'仓门排队 · 前有 '+rank+' 人'))
  }
  return {home,site:task.kind==='采矿'?1:0,legs}
}

function outing(w: World, t: Town, plan: Plan, g: Lanes, p: Person, home: XY, a: Assignment): Day {
  const task = a.task,
    route = task.route,
    width = w.map.width,
    spread = jitter(p.id)
  const door = g.homes[doorIndex(plan.district?.rooms,p)],
    shelf = g.seat(10, a.member.traffic ? 0 : a.place, true)
  const pt = (k: number): XY => ({ x: (k % width) - t.x, y: Math.floor(k / width) - t.y })
  // The town's connected street grid leads to the last interior tile of
  // the surveyed extraction route. Never shortcut a coast or water leg.
  let i = 0
  while (i + 1 < route.length && (!a.member.traffic || i < narrowEdge(task))) {
    const next = pt(route[i + 1])
    if (Math.hypot(next.x, next.y) > plan.R - 0.46 || w.map.tiles[route[i + 1]] < 2) break
    i++
  }
  const gate = plan.nearest(pt(route[i]))
  // Staggered start, side of path and work position all belong to this
  // named carrier. Endpoints stay within the actual resource tile.
  const ox = ((a.slot * 0.754877666 + 0.17) % 1) - 0.5
  const oy = ((a.slot * 0.569840291 + 0.76) % 1) - 0.5
  const outside = route.slice(i).map((k, j, list) => {
    const pos = pt(k),
      span = j === list.length - 1 ? 0.85 : 0.45
    return { x: pos.x + ox * span, y: pos.y + oy * span }
  })
  const site = outside[outside.length - 1]
  const street = [home, ...g.path(gate, door, p.id).reverse()]
  const out = [...street, ...outside]
  if (a.member.traffic && a.schedule) {
    const edge = narrowEdge(task) - i
    return haulDay(p,plan,g,home,door,shelf,gate,street,outside,edge,a.member.traffic,a.schedule,task)
  }
  const end = {
    x: plan.pts[shelf].x + (spread - 0.5) * plan.d * 0.3,
    y: plan.pts[shelf].y + (jitter(p.id * 7) - 0.5) * plan.d * 0.3,
  }
  const carry = [...outside.slice().reverse(), ...g.path(shelf, gate, p.id).reverse(), end]
  return {
    home,
    site: task.kind === '采矿' ? 1 : 0,
    legs: [
      stay(a.schedule?.depart ?? 0.05 + 0.68 * spread, home, '准备' + task.kind),
      go(a.schedule?.site ?? 4.9 + spread, out, '前往' + task.kind + '地'),
      stay(a.schedule?.pickup ?? 8, site, task.kind, true),
      go(a.schedule?.arrive ?? 11.35 + spread * 0.57, carry, '运往仓库'),
      ...(a.schedule ? [] : [stay(12, end, '抵达仓库')]),
      stay(a.schedule ? a.schedule.arrive + 0.55 : 12.35, end, '交货'),
      go(a.schedule?.home ?? 15.6 + spread * 0.35, [end, ...g.path(shelf, door, p.id), home], '回家'),
    ],
  }
}

const constructionPaths = new WeakMap<Plan, WeakMap<BuildingRun, Track>>()

function siteMotion(plan: Plan, g: Lanes, p: Person, pose: CitizenPose, lot: HomePlot, worker: HomeWorker,
  time: number, until?: number): CitizenPose {
  const runs = worker.runs!
  const store = g.seat(10, p.id)
  const yard = plan.homes[lot.plot]
  const bench = { x: yard.x + (Math.floor(p.id / 32) % 2 ? -0.19 : 0.19), y: yard.y + 0.16 }
  const cells = { 家: g.homes[doorIndex(plan.district?.rooms,p)], 公仓: store, 工地: g.homes[lot.plot] }
  const ends = { 家: pose.home, 公仓: plan.pts[store], 工地: bench }
  const address = (lot.plot + 1) + ' 号院'
  let paths = constructionPaths.get(plan)
  if (!paths) constructionPaths.set(plan, paths = new WeakMap())
  function route(move: BuildingRun) {
    let path = paths!.get(move)
    if (!path) {
      const origin = ends[move.from], offset = move.originOffset
      const start = offset ? { x: origin.x + offset.x, y: origin.y + offset.y } : origin
      path = track([start, ...g.path(cells[move.from], cells[move.to], p.id), ends[move.to]])
      paths!.set(move, path)
    }
    return path
  }
  if (until !== undefined) {
    pose.travelRadius = 0
    for (const m of runs) {
      const span = Math.min(until, m.end) - Math.max(time, m.start)
      if (span > 0) pose.travelRadius += route(m).length * span / (m.end - m.start)
    }
  }
  let here: BuildingStop = '家'
  for (const m of runs) {
    if (time < m.start) break
    if (time >= m.end) { here = m.to; continue }
    walk(route(m), (time - m.start) / (m.end - m.start), pose)
    pose.building = true
    pose.site = m.to === '公仓' ? 10 : 6
    if (m.to === '工地') {
      pose.material = [m.wood ? '木材 ×' + m.wood : '', m.stone ? '石料 ×' + m.stone : ''].filter(Boolean).join('、')
      pose.label = (pose.material ? '送建材到' : '步行去') + address
    } else pose.label = m.to === '家' ? '收工回家' : m.request ? m.from === '家' ? '从家去公仓补领建材' : '返回公仓补领建材' : '到仓库领建材'
    return pose
  }
  Object.assign(pose, ends[here])
  if (here === '家') return pose
  pose.building = true
  pose.site = here === '公仓' ? 10 : 6
  if (here === '公仓') pose.label = '在公仓等料'
  else if (lot.finished !== undefined && lot.finished <= time) pose.label = '完工收工'
  else if (worker.started !== undefined && worker.started <= time) {
    pose.label = '搭建' + address
    pose.hammer = pose.work = true
  } else {
    const missing = [lot.wood < houseCost.wood ? '木材' : '', lot.stone < houseCost.stone ? '石料' : ''].filter(Boolean).join('、')
    pose.label = missing ? '工地等待' + missing : '准备施工'
  }
  return pose
}

function houseDay(plan: Plan, g: Lanes, p: Person, home: XY, lot: HomePlot, worker: HomeWorker): Day {
  const door = g.homes[doorIndex(plan.district?.rooms,p)]
  const depot = g.seat(10, p.id)
  const shelf = plan.pts[depot]
  const yard = plan.homes[lot.plot]
  const side = (Math.floor(p.id / 32) % 2 ? 1 : -1) * 0.19
  const bench = { x: yard.x + side, y: yard.y + 0.16 }
  const entrance = g.homes[lot.plot]
  const homeward = (cell: number, pt: XY) => [pt, ...g.path(cell, door, p.id), home]
  const legs = [go(worker.ready, homeward(depot, shelf).reverse(), '到仓库领建材')]
  const waiting = worker.depart ?? 14
  if (waiting > worker.ready) legs.push(stay(waiting, shelf, '在仓库等建材'))
  if (worker.depart === undefined) {
    legs.push(go(21.8, homeward(depot, shelf), '缺料，收工回家'))
    return { legs, home, site: 10 }
  }
  const material = [worker.wood ? '木材 ×' + worker.wood : '', worker.stone ? '石料 ×' + worker.stone : ''].filter(Boolean).join('、')
  const label = material ? '送建材到' : '步行去'
  const address = (lot.plot + 1) + ' 号院'
  legs.push({ ...go(worker.arrive!, [shelf, ...g.path(depot, entrance, p.id), bench], label + address), material })
  const start = worker.started ?? 19.1
  const missing = [lot.wood < houseCost.wood ? '木材' : '', lot.stone < houseCost.stone ? '石料' : ''].filter(Boolean).join('、')
  legs.push(stay(start, bench, missing ? '工地等待' + missing : '备工，架设施工工具'))
  if (worker.started !== undefined) {
    const end = lot.finished === undefined ? 19.2 : Math.min(19.2, ((lot.finished - 1) % 24) + 1)
    if (end > start) legs.push({ ...stay(end, bench, '搭建' + address, true), hammer: true })
    if (end < 19.2) legs.push(stay(19.2, bench, '新居完工，收拾工具'))
  }
  legs.push(go(21.8, homeward(entrance, bench), '收工回家'))
  return { legs, home, site: 6 }
}

function repairMotion(w: World, plan: Plan, g: Lanes, p: Person, pose: CitizenPose, site: WarSite, phase: number, until?: number) {
  const task = site.repair!, time = (w.tick-1)*24 + phase
  const home = pose.home, shelf = task.from < 0 ? plan.hubs[10] : parcelPos(task.from)
  const parcel = parcelPos(site.tile), bench = {x:parcel.x+0.15, y:parcel.y+0.17}
  const stop = (a: XY, b: XY) => track([a,...g.path(plan.nearest(a),plan.nearest(b),p.id),b])
  const canceled = task.arrive === task.load && !task.delivered
  const moves = [
    {from:home,to:shelf,start:task.start,end:task.load,label:'前往公仓领取修缮材料'},
    {from:shelf,to:bench,start:task.load,end:task.arrive,label:'运送修缮材料到'+site.kind+' #'+site.tile},
    {from:canceled?shelf:bench,to:home,start:task.finish,end:task.home,label:canceled?'仓库缺料，空手返家':'修缮收工回家'},
  ]
  pose.site = 1
  pose.building = true
  if (until !== undefined) {
    const end = (w.tick-1)*24+until
    pose.travelRadius = 0
    for (const m of moves) {
      const span = Math.min(end,m.end)-Math.max(time,m.start)
      if (span > 0) pose.travelRadius += stop(m.from,m.to).length * span/(m.end-m.start)
    }
  }
  const move = moves.find(m => m.start <= time && time < m.end)
  if (move) {
    walk(stop(move.from,move.to),(time-move.start)/(move.end-move.start),pose)
    pose.label=move.label
    if(task.carried) pose.material = (site.kind === '道路' ? '石料' : '木材') + ' ×1'
  } else if (task.delivered && time >= task.arrive && time < task.finish) {
    Object.assign(pose, bench)
    pose.label = '修缮'+site.kind+' #'+site.tile
    pose.hammer = pose.work = true
  }
  return pose
}

function builder(city: City, plan: Plan, g: Lanes, p: Person, home: XY): Day | undefined {
  const points = buildRoute(city, p.id)
  if (!points.length) return
  const door = g.homes[doorIndex(plan.district?.rooms,p)]
  const entry = (pt: XY) => [pt, ...g.path(plan.nearest(pt), door, p.id), home]
  const legs = [go(points[0].phase, entry(points[0]).reverse(), '前往工地')]
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i],
      b = points[i + 1]
    const walk = plan.district && squared(a,b)>.1
      ? [a,...g.path(plan.nearest(a),plan.nearest(b),p.id),b] : [a,b]
    legs.push({ ...go(b.phase, walk, a.label), hammer: a.hammer, work: a.hammer, material: a.cargo })
  }
  legs.push(go(20.5, entry(points[points.length - 1]), '收工回家'))
  return { home, site: 1, legs }
}

/** Phase is the displayed fractional beat of the acknowledged world clock.
 *  Drawing, selecting or zooming never changes this itinerary. */
function pupilMotion(w: World, t: Town, plan: Plan, g: Lanes, p: Person, pose: CitizenPose,
  line: ProductionLine, phase: number, until?:number) {
  const school=line.school!, mentor=school.teacher===p.id
  const trip=(mentor ? school.teacherLeg : school.studentLeg) as SchoolLeg
  const now=(w.tick-1)*24+phase
  const progress=Math.max(0,Math.min(1,(now-trip.start)/Math.max(1,trip.end-trip.start)))
  const site=sitePoint(line,w.map.width)
  const desk={x:site.x-t.x+(mentor?-.13:.13),y:site.y-t.y+.15}
  const door=g.homes[doorIndex(plan.district?.rooms,p)],store=g.seat(10,0,true)
  const ends={家:pose.home,公仓:plan.pts[store],现场:desk}
  const carrying=!mentor && school.stage==='运样'
  pose.label=(mentor?'师傅':'学徒')+' · '+(school.stage==='返家'?'试制收班回家':school.stage==='领样'&&mentor?'布置试验台':school.stage)
  pose.building=true;pose.site=1
  pose.work=trip.to==='现场' && (progress===1 || (!!w.flow?.seasons && trip.from===trip.to)) &&
    ['对照试制','师傅示范','独立复做'].includes(school.stage)
  pose.hammer=pose.work && (mentor ? school.stage==='师傅示范' : school.stage!=='师傅示范')
  if(carrying) pose.material=Object.entries(school.sample).sort().map(([good,n])=>good+' ×'+n).join('、')
  if(trip.from===trip.to || progress===1) {
    Object.assign(pose,ends[trip.to]);pose.clearance=0
    if(w.flow?.seasons && pose.work) {
      const step=Math.sin(Math.PI*(now-school.since)) ** 2
      const reach=pose.hammer ? .066 : .021
      pose.x += (mentor?1:-1)*reach*step
      pose.y -= .022*step
      pose.left = !mentor
      if(until!==undefined)pose.travelRadius=Math.min(reach, .22*(until-phase))
    }
    return pose
  }
  const street={家:door,公仓:store}
  let pts:XY[]
  if(trip.from!=='现场' && trip.to!=='现场') {
    pts=[ends[trip.from],...g.path(street[trip.from],street[trip.to],p.id),ends[trip.to]]
  } else {
    const origin=trip.from==='现场'?trip.to:trip.from
    if(origin==='现场')return pose
    const road=line.route.map(k=>({x:k%w.map.width-t.x,y:Math.floor(k/w.map.width)-t.y}))
    let i=0
    while(i+1<road.length && Math.hypot(road[i+1].x,road[i+1].y)<plan.R-.46)i++
    pts=plan.district && Math.hypot(desk.x,desk.y)<plan.R-.23
      ? [ends[origin],...g.path(street[origin],plan.nearest(desk),p.id),desk]
      : [ends[origin],...g.path(street[origin],plan.nearest(road[i]),p.id),...road.slice(i),desk]
    if(trip.from==='现场')pts.reverse()
  }
  const path=track(pts)
  walk(path,progress,pose)
  pose.clearance=Math.max(0,Math.min(1,(now-trip.start)*5,(trip.end-now)*5))
  if(until!==undefined)pose.travelRadius=path.length*Math.min(1-progress,(until-phase)/Math.max(1,trip.end-trip.start))
  return pose
}

function lineMotion(
  w: World, t: Town, plan: Plan, g: Lanes, p: Person, pose: CitizenPose,
  line: ProductionLine, phase: number, until?: number,
) {
  const time = (w.tick-1)*24 + phase
  const motion = lineTravel(line,time)
  const depot = g.seat(10,0,true), door = g.homes[doorIndex(plan.district?.rooms,p)]
  const location = sitePoint(line,w.map.width)
  const work = {x:location.x-t.x,y:location.y-t.y+0.13}
  const reception = line.stage === '送仓' || line.stage === '候卸' || line.stage === '卸货'
    ? receivingEntrance(plan,g) : depot
  const ends = {家:pose.home,公仓:plan.pts[reception],现场:work}
  pose.label = line.kind+' · '+line.operation
  pose.building = true
  pose.site = 1
  pose.material = line.chassis ? '待验机体 ×1' : Object.entries(line.cargo).filter(([,n])=>n>0).map(([good,n])=>good+' ×'+n).join('、')
  pose.work = !line.reason && ['踏勘','搭建','试作','加工'].includes(line.stage)
  pose.hammer = line.stage === '搭建'
  if(line.stage === '卸货') pose.unload = motion.progress
  if ((line.stage === '候卸' || line.stage === '卸货') && line.rank !== undefined) {
    const previous = line.rankBefore === undefined ? plan.pts[reception] : g.queueSeat(line.rankBefore)
    const target = g.queueSeat(line.rank)
    const moved = line.rankAt ?? line.since
    const progress = Math.min(1, Math.max(0, (time-moved)/0.45))
    if (progress < 1) {
      const path=track([previous,target])
      walk(path,progress,pose)
      if (until!==undefined) pose.travelRadius=path.length * (1-progress)
    } else Object.assign(pose,target)
    pose.clearance=0
    return pose
  }
  if(motion.from === motion.to) {
    Object.assign(pose,ends[motion.from])
    pose.clearance = 0
    if(w.flow?.seasons && motion.to === '现场') {
      const pt = operatorAt(line,time), next = operatorAt(line,time+.01)
      pose.x = location.x - t.x + pt.x/49
      pose.y = location.y - t.y + pt.y/49
      pose.left = next.x < pt.x
      pose.back = next.y < pt.y
      pose.moving = Math.hypot(next.x-pt.x,next.y-pt.y) > .01
      if(until!==undefined && (line.fieldJob || line.fitting || line.stage==='搭建'))
        pose.travelRadius = Math.max(0, until-phase) * .65
    }
    return pose
  }
  const nodes = {家:door,公仓:depot}
  let points: XY[]
  if(motion.from !== '现场' && motion.to !== '现场') {
    points = [ends[motion.from],...g.path(nodes[motion.from],nodes[motion.to],p.id),ends[motion.to]]
  } else {
    const origin = motion.from === '现场' ? motion.to : motion.from
    const inside = origin === '家' ? door : reception
    const road = line.route.map(k=>({x:k%w.map.width-t.x,y:Math.floor(k/w.map.width)-t.y}))
    let i=0
    while(i+1<road.length && Math.hypot(road[i+1].x,road[i+1].y)<plan.R-0.46) i++
    points=plan.district && Math.hypot(work.x,work.y)<plan.R-.23
      ? [ends[origin],...g.path(inside,plan.nearest(work),p.id),work]
      : [ends[origin],...g.path(inside,plan.nearest(road[i]),p.id),...road.slice(i),work]
    if(motion.from==='现场') points.reverse()
  }
  const path=track(points)
  walk(path,motion.progress,pose)
  pose.clearance=Math.max(0, Math.min(1,(time-line.since)*5,(line.until-time)*5))
  if(until!==undefined) pose.travelRadius=path.length*Math.max(0,lineTravel(line,time+until-phase).progress-motion.progress)
  return pose
}

export function citizenMotion(w: World, t: Town, plan: Plan, p: Person, phase: number, until?: number): CitizenPose {
  let g = streets.get(plan)
  if (!g) {
    g = lanes(plan)
    streets.set(plan, g)
  }
  if (g.tick !== w.tick || g.actions !== w.actions.length) {
    g.days.clear()
    g.trafficDays.clear()
    g.exits = undefined
    g.posts = undefined
    g.tick = w.tick
    g.actions = w.actions.length
  }
  let day = g.days.get(p.id)
  const home = day?.home ?? citizenHome(plan, p)
  const pose: CitizenPose = {
    ...home,
    home,
    label: t.housing && t.housing.lots.find((l) => l.plot === homeNumber(p))?.finished === undefined ? '在临时营帐' : '在家',
    site: 6,
    moving: false,
    back: false,
    left: false,
    work: false,
    boat: false,
  }
  const duty=localActor(w,t.id,p.id)
  const streetTime=(w.tick-1)*24+phase
  if(duty && (duty.a.role!=='后备' || streetTime>=(duty.s.reserveAlarm??0))) {
    const {a,s}=duty, at=streetPosition(a,streetTime), next=streetPosition(a,streetTime+0.01)
    const moving=streetTime>=a.start && streetTime<a.end
    return {...pose,...at, moving, emergency:a.role==='后备'?'后备':'避难', clearance:0, headingX:next.x-at.x,headingY:next.y-at.y,
      left:next.x<at.x,back:next.y<at.y,travelRadius:until===undefined?undefined:Math.max(0,until-phase)*0.56,
      work:a.role==='后备' && s.closed===undefined && !moving,
      label:s.closed!==undefined?(moving?'街坊从城防现场返家':'已经平安返家'):
        a.role==='后备'?(moving?'后备守军赶赴街口':'后备守军守卫街区'):(moving?'居民撤往避难院落':'在院落避难')}
  }
  const repairing = w.industry.cities[t.id]?.warSites?.find(s => s.repair?.person === p.id)
  if (repairing) return repairMotion(w,plan,g,p,pose,repairing,phase,until)
  const school=w.flow?.community && schoolWorker(t,p.id)
  if(school && activeSchool(school.school))return pupilMotion(w,t,plan,g,p,pose,school,phase,until)
  const line = t.eco.lines?.find(job => job.person === p.id)
  if (line) return lineMotion(w,t,plan,g,p,pose,line,phase,until)
  if (w.flow?.traffic && t.housing?.shift) {
    const shift = t.housing.shift
    const hand = shift.workers.find(a => a.person === p.id && a.runs && !a.stopped)
    if (hand) return siteMotion(plan, g, p, pose, t.housing.lots.find(l => l.plot === shift.plot)!, hand,
      siteTime(w.tick, phase), until === undefined ? undefined : siteTime(w.tick, until))
  }
  const assignment = lookup(w, p.id)
  const a = assignment?.task.town === t.id ? assignment : undefined
  if (phase >= 22 && !a?.member.traffic && !t.streetExits) return pose
  if (a?.member.traffic) {
    phase = orderTime(w,a.task,phase)
    if (until !== undefined) until = orderTime(w,a.task,until)
  }
  const city = w.industry?.cities[t.id]
  const h = t.housing?.shift
  const worker = h?.tick === w.tick ? h.workers.find((worker) => worker.person === p.id && !worker.stopped) : undefined
  const build = !!worker || city?.shift?.people.includes(p.id)
  if (phase >= 16 && !build && !a && t.streetExits) {
    g.exits ??= exitTurns(t, w.tick)
    const homeward = g.exits.get(p.id)?.inbound
    if (!homeward || phase >= homeward.enter + crossingTime + 0.55) return pose
  }
  if (phase >= 16 && !build && !a?.schedule && !t.streetExits) {
    const offset = courtyardOffset(p.id, phase)
    pose.x += offset.x
    pose.y += offset.y
    return pose
  }
  // Spread route construction across the actual departures. A season can
  // open with 10,000 people, most of whom are still in their courtyard.
  if (!build && !a && (until ?? phase) < 0.15 + (w.flow?.traffic ? walkRhythm(p.id, w.tick) : jitter(p.id)) * 1.6) return pose
  if (worker && h) day = houseDay(plan, g, p, home, t.housing!.lots.find((l) => l.plot === h.plot)!, worker)
  else if (build && city) day = builder(city, plan, g, p, home)
  if (a?.member.traffic) {
    const cached = g.trafficDays.get(p.id), f=a.member.traffic, s=a.schedule!
    // Worker snapshots replace objects, but a path changes only when a new
    // order is issued, the carrier advances in line or their return changes.
    if (cached && cached.order===a.task.id && cached.gate===f.gate && cached.out===f.out[1] &&
      cached.back===f.back[1] && cached.depart===s.depart && cached.site===s.site && cached.home===s.home &&
      cached.moved===f.moved && cached.start===f.start && cached.rank===f.rank && cached.empty===f.empty) day = cached.day
    else {
      day = outing(w,t,plan,g,p,home,a)
      g.trafficDays.set(p.id,{day,order:a.task.id,gate:f.gate,out:f.out[1],back:f.back[1],
        depart:s.depart,site:s.site,home:s.home,moved:f.moved,start:f.start,rank:f.rank,empty:f.empty})
    }
  }
  if (!day) {
    day = a ? outing(w, t, plan, g, p, home, a) : ordinary(w, t, plan, g, p, home, w.tick)
    g.days.set(p.id, day)
  }
  let first = 0
  // A person may shuffle through several queue positions on each journey.
  // Spatial indexing and rendering begin at the currently occupied segment.
  if (w.flow?.traffic && day.legs.length > 8) {
    let last = day.legs.length
    while (first < last) {
      const middle = (first + last) >>> 1
      if (day.legs[middle].end <= phase) first = middle + 1
      else last = middle
    }
  }
  const beginAt = first ? day.legs[first - 1].end : 0
  if (until !== undefined) {
    // Arc length bounds every intermediate bend, even if a resident turns
    // around inside the beat. The visibility index cannot skip that resident.
    let radius = 0, begin = beginAt
    for (let i = first; i < day.legs.length; i++) {
      const leg = day.legs[i]
      const overlap = Math.min(until,leg.end) - Math.max(phase,begin)
      if (overlap > 0) radius += leg.path.length * overlap / (leg.end-begin)
      begin = leg.end
      if (begin >= until) break
    }
    pose.travelRadius = radius
  }
  let start = beginAt
  for (let i = first; i < day.legs.length; i++) {
    const leg = day.legs[i]
    if (phase < leg.end) {
      walk(leg.path, (phase - start) / (leg.end - start), pose)
      if (w.flow?.traffic && (a?.member.traffic || (!build && !a && t.streetExits))) {
        pose.clearance = Math.max(0, Math.min(1, (phase - start) * 7, (leg.end - phase) * 7))
        if (leg.path.length === 0) pose.clearance = 0
      }
      pose.label = leg.label
      pose.work = !!leg.work
      if(day.site===3 && leg.label==='市集 · 交接货物')pose.handover=true
      pose.site = day.site
      if (build) {
        pose.building = true
        pose.material = leg.material
        pose.hammer = leg.hammer
      }
      if (a) {
        pose.task = a.task
        const unloadAt = a.member.traffic?.start
        if (a.status === '在途' && unloadAt !== undefined && phase >= unloadAt && phase < unloadAt + 1)
          pose.unload = phase - unloadAt
        if (a.status === '取消' && !a.member.traffic?.empty) {
          pose.label = '取消作业'
          return pose
        }
        if (phase >= (a.schedule?.pickup ?? 8) && phase < (a.member.traffic?.done ?? (a.member.traffic ? Infinity : (a.schedule?.arrive ?? 12)))) {
          if (a.cargo.length && (!a.schedule || a.status === '在途')) pose.cargo = a.cargo
          else if (!a.member.traffic?.empty) pose.label = '空手返回'
        }
        const tile = t.x + Math.round(pose.x) + (t.y + Math.round(pose.y)) * w.map.width
        pose.boat =
          (a.task.kind === '捕鱼' && w.map.tiles[tile] < 2 && a.task.route.includes(tile)) ||
          (w.map.tiles[tile] === 8 && !plan.paved(pose.x, pose.y))
      }
      return pose
    }
    start = leg.end
  }
  return pose
}
