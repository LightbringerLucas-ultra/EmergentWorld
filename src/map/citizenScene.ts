import type { Town, World } from '../core/types'
import type { Person } from '../core/people'
import type { Body } from './cityPeople'
import { actor } from './cityArt'
import { citizenMotion, homeNumber } from './citizenMotion'
import { pedestrianTraffic } from './pedestrians'
import type { Plan } from './cityPlan'
import { units } from './processData'
import { pigment } from './resident'
import { fish, stone, timber, box, plantBundle } from './natureGoods'
import { type C, pen } from './draw'
import type { XY } from './travel'

type Pose = ReturnType<typeof citizenMotion>
type Seen = XY & { size: number; p: Person; a: Pose }
export function describe(a: Pose) {
  const load = a.cargo?.map((g) => g.good + ' ×' + g.amount).join('、') || a.material
  return a.label + (load ? ' · ' + load : '') + (a.yielding ? ' · 让行' : '')
}
const looks = new WeakMap<Person, string>()
function appearance(p: Person) {
  let s = looks.get(p)
  if (!s) {
    s = [p.species, p.id % 5, Math.floor(p.id / 32) % 4, p.sex, p.job, p.age < 64, p.age > 240].join('/')
    looks.set(p, s)
  }
  return s
}
// Coordinates below use the same small pixel grid as the resident sprite.
function props(c: C, a: Pose, id: number, t: number) {
  const { r, p } = pen(c),
    beat = (t * 1.9 + id * 0.13) % 1
  if (a.emergency==='后备') {
    p('#363944',-8,-3,-2,-4,0,-2,-1,4,-5,7,-8,3)
    p('#a87747',-7,-2,-3,-3,-1,-1,-2,3,-5,5,-7,2)
    r('#eed194',-5,-1,2,4)
  } else if (a.emergency==='避难') {
    p('#553c53',-8,0,-7,-4,-3,-5,0,-2,-1,3,-6,4)
    r('#eab16d',-7,-3,5,5)
    r('#8c5f4d',-5,-4,1,6)
  } else if (a.cargo?.length || a.material) {
    c.save()
    const down = a.unload ?? 0
    const ease = down * down * (3 - 2 * down)
    if (a.unload !== undefined) {
      r('#69472c', 9, 10, 8, 2)
      r('#c49a63', 9, 9, 8, 1)
    }
    c.translate(5 + Math.round(ease * 7), 4 + Math.round(ease * 4) - Math.round(2 * Math.sin(Math.PI * down)))
    c.scale(0.6, 0.6)
    const cargo = a.cargo?.[0]?.good ?? a.material?.slice(0, 2)
    if (cargo === '木材') {
      timber(c, 0, 1)
      timber(c, 2, -4)
    } else if (cargo === '待验') {
      r('#304452',-5,-7,9,11); r('#9cbbba',-4,-6,7,6); r('#baf0ce',-2,-5,3,2)
      r('#bb935a',-5,2,3,3); r('#bb935a',1,2,3,3)
    } else if (cargo === '煤炭' || cargo === '矿石' || cargo === '石料') stone(c, 0, 0)
    else if (cargo === '草药' || cargo === '纤维') plantBundle(c, 0, 1, cargo === '草药')
    else if (a.task?.kind === '捕鱼') fish(c, 0, 0)
    else box(c, 0, 0, '#79e4bd')
    c.restore()
  } else if (a.hammer || (a.work && a.task && !a.moving)) {
    if (a.boat) {
      const y = 4 + Math.floor(3 * Math.sin(beat * 6.28))
      r('#663c27', 4, -4, 1, 8)
      r('#d6eff7', 5, -4, 7, 1)
      r('#d6eff7', 11, -4, 1, y + 5)
      r('#ef8661', 10, y, 3, 2)
    } else {
      c.save()
      c.translate(4, 3)
      c.rotate(beat < 0.55 ? -0.44 + beat * 0.45 : beat < 0.8 ? 1.36 : 0.3)
      r('#473441', -1, -9, 3, 11)
      r('#bd7e42', 0, -8, 1, 10)
      if (a.task?.kind === '割麻' || a.task?.kind === '采药') {
        p('#d7dee2', -1,-8,5,-10,6,-13,6,-7,1,-5)
      } else if (a.task?.kind === '采矿') p('#d7edf4', -4, -7, -1, -10, 2, -10, 6, -6, 1, -8)
      else {
        r('#485066', -2, -10, 6, 4)
        r('#bedede', -2, -10, 5, 2)
        r('#fff0cf', 3, -10, 1, 4)
      }
      c.restore()
      if (beat >= 0.55 && beat < 0.8) {
        r('#ffe491', 12, 0, 2, 2)
        r('#fffcdf', 14, -3, 1, 1)
      }
    }
  }
}
function drawResident(c: C, v: Seen, time: number, note: string | undefined) {
  const { size: s, a, p, x, y } = v
  if (s < 0.4) {
    const k = Math.max(1, Math.round(8 * s))
    c.fillStyle = p.age < 64 ? '#ffa596' : pigment[p.job]
    c.fillRect(Math.round(x - k / 2), Math.round(y), k, k)
    c.fillStyle = '#fff4bf'
    c.fillRect(Math.round(x - k / 2), Math.round(y) - 1, k, 1)
    return
  }
  if (a.boat) {
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    const { o, r } = pen(c)
    o('#274456', 0, 7, 12, 4)
    o('#a65938', 0, 6, 11, 4)
    r('#f9ce85', -9, 7, 18, 1)
    r('#a0ebed', -10, 11, 14, 1)
    c.restore()
  }
  const b: Body = {
    person: p,
    frameKey: appearance(p),
    old: 0,
    cell: a.moving ? 1 : 0,
    back: a.back,
    site: a.site,
    work: a.work,
    start: 0,
    end: 0,
    sequence: 0,
    x,
    y,
  }
  actor(c, b, time, s, a.work && !a.task && !a.building, 1)
  if (s >= 0.6 && (a.task || a.building || a.emergency)) {
    c.save()
    c.translate(x, y)
    c.scale(s, s)
    props(c, a, p.id, time)
    c.restore()
  }
  if (note && s >= 1.1) {
    c.save()
    c.translate(x, y - s * 11)
    c.scale(Math.min(2, s), Math.min(2, s))
    const { r, o } = pen(c)
    if (note === 'born') {
      r('#ff8c96', -3, -4, 6, 3)
      r('#ff8c96', -1, -1, 2, 2)
      r('#ffe1ce', -2, -4, 1, 1)
    } else if (note === 'farewell') {
      r('#f4eddb', -2, -1, 4, 4)
      o('#ffb563', 0, -3, 2, 2)
    } else {
      o('#76442f', 0, -1, 4, 4)
      o('#f6c65e', 0, -2, 3, 3)
      r('#fff2ab', -1, -4, 1, 4)
    }
    c.restore()
  }
}

export function citizenScene(plan: (t: Town) => Plan) {
  const traffic = pedestrianTraffic()
  let roster: World['towns'] | undefined, batch: World | undefined
  const lookup = new Map<number, { town: number; p: Person }>(), notes = new Map<number, string>()
  let remote = new Set<number>()
  let marks: Seen[] = []
  function sync(w: World) {
    if (batch === w) return
    if (roster !== w.towns) {
      // Most transport beats reuse *all* living rows. Update only rosters
      // whose membership or residents changed. Remove departures first.
      for (const t of roster ?? [])
        if (t.people.alive !== w.towns[t.id]?.people.alive)
          for (const p of t.people.alive) lookup.delete(p.id)
      for (const t of w.towns)
        if (t.people.alive !== roster?.[t.id]?.people.alive)
          for (const p of t.people.alive) lookup.set(p.id, { town: t.id, p })
      roster = w.towns
    }
    batch = w
    const outside = new Set<number>()
    for (const u of units(w)) for (const p of u.members) outside.add(p.id)
    if(outside.size !== remote.size || [...outside].some(id => !remote.has(id))) remote = outside
    notes.clear()
    const life = w.flow?.plan ?? w.life,
      phase = w.flow!.phase
    if (!life) return
    for (const e of life.payments) if (e.at === phase && e.to.kind === '居民') notes.set(e.to.id, 'coin')
    for (const e of life.births)
      if (Math.abs((e.at ?? 24) - phase) < 3) {
        notes.set(e.child.id, 'born')
        notes.set(e.mother.id, 'born')
      }
    for (const e of life.deaths)
      if (Math.abs((e.at ?? 24) - phase) < 3) {
        notes.set(e.person.id, 'farewell')
        for (const k of e.kin) notes.set(k.id, 'farewell')
      }
  }
  function resident(w: World,id: number) {
    const row = lookup.get(id)
    return row && { t: w.towns[row.town], p: row.p }
  }
  function at(w: World, id: number, u: number) {
    sync(w)
    const found = resident(w, id)
    if (!found || remote.has(id)) return
    const { t, p } = found, pl=plan(t)
    const a = traffic.correct(w,t,pl,p,u,citizenMotion(w,t,pl,p,u),remote)
    return { x: t.x + a.x, y: t.y + a.y, town: t.id, p, label: describe(a) }
  }
  function draw(
    c: C,
    w: World,
    point: (x: number, y: number) => XY,
    px: number,
    W: number,
    H: number,
    time: number,
    u: number,
    hidden: Set<number>,
    driver?: number,
    pinned?: number,
  ) {
    marks = []
    if (!w.flow?.individual) return
    sync(w)
    const pad = Math.max(10, 0.4 * px)
    const inside = (x: number, y: number, r: number) => x >= -r && y >= -r && x <= W + r && y <= H + r
    for (const t of w.towns) {
      const o = point(t.x, t.y)
      // Workers outside town remain visible and clickable even while their home is off screen.
      let list = t.people.alive
      if (!inside(o.x, o.y, 12 * px)) {
        list = (w.landUse ?? [])
          .filter((a) => a.town === t.id)
          .flatMap((a) =>
            (a.crew ?? []).flatMap((l) => {
              const row = resident(w, l.person)
              if (a.tick < w.tick && (!l.traffic || l.status === '取消' || (l.status === '已交' && u+24*(w.tick-a.tick) >= l.schedule!.home))) return []
              return row?.t.id === t.id ? [row.p] : []
            }),
          )
        for (const line of t.eco.lines ?? []) {
          const hand = line.person !== undefined && resident(w,line.person)
          if (hand && !list.includes(hand.p)) list.push(hand.p)
          if (line.school && line.school.stage !== '已归' && line.school.stage !== '待人')
            for (const id of [line.school.student,line.school.teacher]) {
              const actor=id===undefined ? undefined : resident(w,id)
              if(actor && !list.includes(actor.p))list.push(actor.p)
            }
        }
      }
      if (!list.length) continue
      const pl = plan(t)
      if (t.eco.receivingPaused && px >= 32) {
        const door = pl.hubs[10]
        const q = point(t.x + door.x, t.y + door.y + 0.17)
        if (inside(q.x,q.y,px*0.25)) {
          c.save()
          c.translate(Math.round(q.x), Math.round(q.y))
          const scale = Math.max(0.5,px/85)
          c.scale(scale,scale)
          const {r} = pen(c)
          r('#563e38',-13,-6,3,10); r('#563e38',10,-6,3,10)
          r('#713c37',-14,-7,28,4); r('#be6844',-14,-7,28,2)
          for (const x of [-11,-3,5]) r('#f4d48a',x,-7,3,3)
          c.restore()
        }
      }
      const close = !!w.flow.personal && t.people.alive.length > 500 && (W/px < 2*pl.R || H/px < 2*pl.R)
      if(close && list===t.people.alive && u>0 && u<22){
        const margin = pad/px + .32
        list=traffic.visible(w,t,pl,remote,u,-o.x/px-margin,-o.y/px-margin,(W-o.x)/px+margin,(H-o.y)/px+margin)
      }
      for (const p of list) {
        if (p.id === driver || hidden.has(p.id) || remote.has(p.id)) continue
        const a = citizenMotion(w, t, pl, p, u)
        if (!inside(o.x+px*a.x, o.y+px*a.y, pad+.32*px)) continue
        traffic.correct(w,t,pl,p,u,a,remote,!close)
        const x = o.x + px * a.x, y = o.y + px * a.y
        const k = Math.min(0.018, pl.d * 0.055) * (p.age < 64 ? 0.78 : 1)
        marks.push({ x, y, size: k * px, p, a })
      }
    }
    if (px > 28) marks.sort((a, b) => (a.p.id === pinned ? 1 : b.p.id === pinned ? -1 : a.y - b.y))
    for (const v of marks) drawResident(c, v, time, notes.get(v.p.id))
    const watched = marks.find((v) => v.p.id === pinned)
    if (watched && px >= 52) {
      const { p, a } = watched,
        row = resident(w, p.id)!,
        pl = plan(row.t)
      function sign(place: XY, title: string, fill: string) {
        const loc = point(row.t.x + place.x, row.t.y + place.y - 0.42)
        if (!inside(loc.x, loc.y, 0)) return
        c.save()
        c.font = 'bold 12px "Microsoft YaHei",sans-serif'
        const x = Math.round(loc.x),
          y = Math.round(loc.y),
          r = Math.ceil(c.measureText(title).width / 2) + 8
        c.fillStyle = '#142537ed'
        c.beginPath()
        c.roundRect(x - r, y - 24, 2 * r, 20, 5)
        c.fill()
        c.beginPath()
        c.moveTo(x - 5, y - 4)
        c.lineTo(x + 5, y - 4)
        c.lineTo(x, y)
        c.fill()
        c.textBaseline = 'middle'
        c.textAlign = 'center'
        c.fillStyle = fill
        c.fillText(title, x, y - 14)
        c.restore()
      }
      const home = homeNumber(p), housing = row.t.housing
      const camping = !!housing && housing.lots.find((l) => l.plot === home)?.finished === undefined
      sign(pl.homes[home], (camping ? '营帐' : '家') + ' · ' + (home + 1) + ' 号院', '#ffd89d')
      const job = housing?.shift
      if (job && job.plot !== home && job.workers.some((worker) => worker.person === p.id))
        sign(pl.homes[job.plot], (job.plot + 1) + ' 号院工地', '#eed097')
      const carrier = a.task?.crew?.find((m) => m.person === p.id)
      const arrive = carrier?.schedule?.arrive ?? 12
      const orderBeat = a.task ? u + 24 * (w.tick-a.task.tick) : u
      if (a.task && orderBeat >= (carrier?.schedule?.pickup ?? 8) - 0.2 && orderBeat < arrive + 2.8) {
        const delivered = carrier?.cargo
        const handedOver = carrier?.schedule ? carrier.status === '已交' : u >= arrive
        const suffix =
          handedOver && delivered?.length ? ' · ' + delivered.map((g) => g.good + ' +' + g.amount).join(' ') : ''
        sign(pl.hubs[10], row.t.eco.receivingPaused ? '仓库 · 暂缓收货' : '仓库' + suffix, row.t.eco.receivingPaused ? '#f0c28a' : '#89f0cd')
      }
    }
    return watched
  }
  function near(x: number, y: number, limit = 1) {
    const found: { v: Seen; d: number }[] = []
    for (const v of marks) {
      const dx = (x - v.x) / Math.max(5, 6 * v.size),
        dy = (y - v.y) / Math.max(6, 9 * v.size)
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) continue
      found.push({ v, d: dx * dx + dy * dy })
    }
    return found
      .sort((a, b) => a.d - b.d)
      .slice(0, limit)
      .map((f) => f.v)
  }
  return { draw, at, near }
}
