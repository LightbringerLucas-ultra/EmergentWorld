import type { Town, World } from '../core/types'
import type { Person } from '../core/people'
import type { Body } from './cityPeople'
import { actor } from './cityArt'
import { citizenMotion, homeNumber } from './citizenMotion'
import type { Plan } from './cityPlan'
import { units } from './processData'
import { pigment } from './resident'
import { fish, stone, timber, box } from './natureGoods'
import { type C, pen } from './draw'
import type { XY } from './travel'

type Pose = ReturnType<typeof citizenMotion>
type Seen = XY & { size: number; p: Person; a: Pose }
export function describe(a: Pose) {
  const load = a.cargo?.map((g) => g.good + ' ×' + g.amount).join('、') || a.material
  return a.label + (load ? ' · ' + load : '')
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
  if (a.cargo?.length || a.material) {
    c.save()
    c.translate(5, 4)
    c.scale(0.6, 0.6)
    const cargo = a.cargo?.[0]?.good ?? a.material?.slice(0, 2)
    if (cargo === '木材') {
      timber(c, 0, 1)
      timber(c, 2, -4)
    } else if (cargo === '煤炭' || cargo === '矿石' || cargo === '石料') stone(c, 0, 0)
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
      if (a.task?.kind === '采矿') p('#d7edf4', -4, -7, -1, -10, 2, -10, 6, -6, 1, -8)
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
  if (s >= 0.6 && (a.task || a.building)) {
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
  let roster: World['towns'] | undefined, batch: World | undefined
  const lookup = new Map<number, { t: Town; p: Person }>(),
    remote = new Set<number>(),
    notes = new Map<number, string>()
  let marks: Seen[] = []
  function sync(w: World) {
    if (roster !== w.towns) {
      roster = w.towns
      lookup.clear()
      for (const t of roster) for (const p of t.people.alive) lookup.set(p.id, { t, p })
    }
    if (batch === w) return
    batch = w
    remote.clear()
    notes.clear()
    for (const u of units(w)) for (const p of u.members) remote.add(p.id)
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
  function at(w: World, id: number, u: number) {
    sync(w)
    const found = lookup.get(id)
    if (!found || remote.has(id)) return
    const { t, p } = found,
      a = citizenMotion(w, t, plan(t), p, u)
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
              const row = lookup.get(l.person)
              return row ? [row.p] : []
            }),
          )
      }
      if (!list.length) continue
      const pl = plan(t)
      for (const p of list) {
        if (p.id === driver || hidden.has(p.id) || remote.has(p.id)) continue
        const a = citizenMotion(w, t, pl, p, u)
        const x = o.x + px * a.x,
          y = o.y + px * a.y
        if (!inside(x, y, pad)) continue
        const k = Math.min(0.018, pl.d * 0.055) * (p.age < 64 ? 0.78 : 1)
        marks.push({ x, y, size: k * px, p, a })
      }
    }
    if (px > 28) marks.sort((a, b) => (a.p.id === pinned ? 1 : b.p.id === pinned ? -1 : a.y - b.y))
    for (const v of marks) drawResident(c, v, time, notes.get(v.p.id))
    const watched = marks.find((v) => v.p.id === pinned)
    if (watched && px >= 52) {
      const { p, a } = watched,
        row = lookup.get(p.id)!,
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
      sign(pl.homes[homeNumber(p)], '家 · ' + (homeNumber(p) + 1) + ' 号院', '#ffd89d')
      if (a.task && u >= 7.8 && u < 14.8) {
        const delivered = a.task.crew?.find((m) => m.person === p.id)?.cargo
        const suffix =
          u >= 12 && delivered?.length ? ' · ' + delivered.map((g) => g.good + ' +' + g.amount).join(' ') : ''
        sign(pl.hubs[10], '仓库' + suffix, '#89f0cd')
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
