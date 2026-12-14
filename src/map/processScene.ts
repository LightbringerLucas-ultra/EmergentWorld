import { units, key, travelClock, type Unit, type ProcessTarget } from './processData'
import type { World } from '../core/types'
import type { XY } from './travel'
import { type C, pen } from './draw'
import { crest, formation, memberSpot } from './unitArt'
import { travelPhase, envoySize } from './travelMotion'
import { crossingAt } from '../core/waterTravel'
import { ferries } from './ferryArt'
import { atStep } from './travel'
import { roundClock, scoreLine, sparks } from './roundArt'
import { fieldPose, type FieldPose } from './fieldPose'
import { fieldActor, fieldScale, fieldStandard } from './fieldArt'
import { fieldClock, fieldCrossing } from '../core/fieldCampaign'
import { parcelPos } from './cityPlan'
import { colors } from './draw'

type Box = XY & { w: number; h: number }
type Project = (x: number, y: number) => XY
type Mark = { u: Unit; box: Box }

function place(
  site: XY,
  gap: number,
  side: number,
  W: number,
  H: number,
  occupied: Box[],
  width: number,
  height: number,
  alongside = false,
) {
  let best: Box | undefined,
    cost = Infinity
  for (const space of [gap, gap + 36, gap + 67]) {
    for (const [dx, dy] of [
      ...(alongside
        ? [
            [side, 0],
            [-side, 0],
            [0, -1],
          ]
        : [
            [0, -1],
            [side, 0],
          ]),
      [side, -1],
      [0, 1],
      [side, 1],
      [-side, 0],
      [-side, -1],
      [-side, 1],
    ]) {
      const x = site.x + dx * (width / 2 + space) - width / 2
      const y = site.y + dy * (height / 2 + space) - height / 2
      const b = {
        x: Math.round(Math.max(2, Math.min(x, W - width - 2))),
        y: Math.round(Math.max(2, Math.min(y, H - height - 2))),
        w: width,
        h: height,
      }
      let v = Math.abs(b.x - x) + Math.abs(b.y - y)
      for (const a of occupied) {
        const w = Math.min(b.x + width, a.x + a.w) - Math.max(b.x, a.x) + 4
        if (w <= 0) continue
        const h = Math.min(b.y + height, a.y + a.h) - Math.max(b.y, a.y) + 4
        if (h > 0) v += w * h
      }
      if (v <= 1) return b
      if (v < cost) {
        cost = v
        best = b
      }
    }
  }
  return best!
}

function drawPath(c: C, u: Unit, project: Project, step: number, site: XY, active: boolean) {
  const route = u.points
  const forward = u.target.kind === 'envoy' ? u.phase !== '返程' : (u.side === 0) !== (u.phase === '返乡')
  const dir = u.campaign ? Math.sign(u.goal-step) || 1 : forward ? 1 : -1
  // Only the remaining return route is known. Never draw a fictitious trail
  // starting at the opposite town when a campaign was cut short.
  const home = forward ? 0 : route.length - 1
  function trace(to: number, planned: boolean) {
    to = Math.max(0, Math.min(route.length - 1, to))
    if (to === step) return
    c.beginPath()
    c.moveTo(site.x, site.y)
    const sign = Math.sign(to - step)
    for (let k = sign > 0 ? Math.ceil(step) : Math.floor(step); sign * k <= sign * to; k += sign) {
      const q = project(route[k].x, route[k].y)
      c.lineTo(q.x, q.y)
    }
    c.setLineDash(planned ? [5, 6] : [])
    c.strokeStyle = '#18243ccd'
    c.lineWidth = active ? 6 : 4
    c.stroke()
    c.lineWidth = active ? 3 : 2
    c.strokeStyle = u.hue
    c.stroke()
  }
  c.save()
  c.lineJoin = c.lineCap = 'round'
  c.globalAlpha = active ? 1 : 0.75
  if (!u.campaign && u.phase !== '返乡' && u.phase !== '返程')
    trace(active ? home : step - dir * Math.min(3, Math.abs(step - home)), false)
  if (u.phase !== '交锋') trace(active ? u.goal : step + dir * Math.min(3, Math.abs(step - u.goal)), true)
  // Arrow on the next full edge, never across a bend or beyond the target.
  if (active && u.phase !== '交锋' && Math.abs(u.goal - step) >= 1) {
    const index = dir > 0 ? Math.ceil(step) : Math.floor(step)
    const a = route[index],
      b = route[index + dir]
    if (a && b) {
      const q = project(a.x, a.y),
        r = project(b.x, b.y)
      const size = Math.min(1.25, Math.hypot(r.x - q.x, r.y - q.y) / 24)
      c.translate(q.x * 0.4 + r.x * 0.6, q.y * 0.4 + r.y * 0.6)
      c.rotate(Math.atan2(r.y - q.y, r.x - q.x))
      c.scale(size, size)
      const { p } = pen(c)
      p('#1b263a', 10, 0, -7, -9, -4, 0, -7, 9)
      p(u.hue, 7, 0, -4, -6, -2, 0, -4, 6)
    }
  }
  c.restore()
}

export function processScene() {
  const clock = travelClock(),
    rounds = roundClock()
  let marks: Mark[] = []
  let actors: (XY & { id: number; rx: number; ry: number })[] = []
  function personHit(x: number, y: number) {
    let best = Infinity,
      id: number | undefined
    for (const a of actors) {
      const dx = (x - a.x) / a.rx,
        dy = (y - a.y) / a.ry
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) continue
      const score = dx * dx + dy * dy
      if (score <= best) {
        id = a.id
        best = score
      }
    }
    return id
  }
  function personAt(w: World, id: number, time: number): XY | undefined {
    for (const u of units(w)) {
      const i = u.members.findIndex((p) => p.id === id)
      if (i < 0) continue
      if (u.campaign?.field) {
        const { x, y } = fieldPose(w,u,i,time)
        return { x,y }
      }
      const { q, step } = clock(w, time)(u)
      if (u.target.kind === 'envoy') return q
      const tile = u.points[Math.round(step)]
      const sailing = w.map.tiles[tile.x + tile.y * w.map.width] < 2
      const spot = memberSpot(u, i, sailing, rounds(w, time)(u)?.stride)
      return { x: q.x + spot.x * 0.0086, y: q.y + (spot.y - spot.scale * 7) * 0.0086 }
    }
  }
  function hit(x: number, y: number) {
    for (let i = marks.length - 1; i >= 0; i--) {
      const { box, u } = marks[i]
      if (x >= box.x && y >= box.y && x < box.x + box.w && y < box.y + box.h) return u
    }
  }
  function center(w: World, follow: ProcessTarget, time: number) {
    const data = units(w),
      position = clock(w, time)
    const u =
      data.find((v) => key(v.target) === key(follow)) ??
      (follow.kind === 'construction'
        ? data.find((v) => v.target.kind === 'construction' && v.target.town === follow.town)
        : undefined)
    if (!u) return
    const a = position(u).q
    if (follow.kind === 'army' && (u.campaign?.field?.stage === '野外交锋' || u.battle?.field)) {
      const other = data.find((v) => v.target.kind === 'army' && v.target.id === follow.id && v !== u)
      if (other) {
        const b = position(other).q
        // Ease toward the field while the last march is playing. Keep the
        // tracked side in frame even if the two started many cells apart.
        const f = Math.max(0, Math.min(0.5, 1 - Math.hypot(a.x - b.x, a.y - b.y) / 2))
        return { q: { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }, u }
      }
    }
    return { q: a, u }
  }
  function draw(
    c: C,
    w: World,
    project: Project,
    px: number,
    W: number,
    H: number,
    time: number,
    follow: ProcessTarget | null,
    obstacles: Box[],
    show = true,
  ) {
    marks = []
    actors = []
    const data = units(w)
    const combat = rounds(w, time)
    if (!data.length) return
    const position = clock(w, time)
    const occupants = new Set<number>(),
      badges: { u: Unit; site: XY; extent: number; active: boolean }[] = []
    const occupied = [...obstacles, { x: 0, y: 0, w: W, h: 58 }, { x: 0, y: H - 52, w: W, h: 52 }]
    const view = []
    const fighters: {u:Unit; pose:FieldPose; screen:XY}[] = []
    for (const u of data) {
      const pos = position(u)
      const { q, step, moving } = pos, site = project(q.x, q.y)
      const active = !!follow && key(follow) === key(u.target)
      const bld = u.target.kind === 'construction',
        near = px >= 40
      const linked = follow?.kind === 'army' && u.target.kind === 'army' && u.target.id === follow.id
      const margin = near ? w.flow?.seasons && u.target.kind === 'envoy' ? px * 1.6 : px : 6
      if (!bld && (active || linked || (near && !u.campaign))) drawPath(c, u, project, step, site, active || linked)
      if (pos.people) {
        if (u.campaign?.field?.transport && near) {
          const clock = fieldClock(w, travelPhase(w, time))
          const crossing = fieldCrossing(w, u.campaign, u.side as 0 | 1, clock)
          if (crossing) {
            const ship = atStep(u.points, crossing.ship), anchor = project(ship.x, ship.y)
            const bank = atStep(u.points, crossing.bank ?? crossing.ship)
            c.save()
            c.translate(anchor.x, anchor.y)
            c.scale(px / 100, px / 100)
            ferries(c, crossing, { x: (bank.x - ship.x) * 100, y: (bank.y - ship.y) * 100 },
              { x: 0, y: 0 }, time, u.hue, !!u.side)
            c.restore()
          }
        }
        for (const pose of pos.people) {
          const screen = project(pose.x, pose.y)
          if (screen.x >= -px && screen.x <= W+px && screen.y >= -px && screen.y <= H+px) fighters.push({u,pose,screen})
        }
      }
      if (site.x < -margin || site.y < -margin || site.x > W + margin || site.y > H + margin) continue
      const tile = u.points[Math.round(step)]
      const sailing = !bld && w.map.tiles[tile.x + tile.y * w.map.width] < 2
      view.push({ site, u, bld, near, moving, active, sailing })
    }
    for (const v of view) {
      const { u, near, bld, moving, active } = v
      const site = { ...v.site }
      let extent = 7
      if (u.campaign) {
        extent = Math.max(5, Math.min(48, px*0.19))
      } else if (near && !(bld && w.flow?.individual)) {
        if (bld) extent = px * 0.235
        else {
          const shared = w.flow?.individual
            ? [v]
            : view.filter((j) => !j.bld && Math.hypot(j.site.x - site.x, j.site.y - site.y) < 0.55 * px)
          const m =
            w.flow?.individual && u.target.kind === 'envoy'
              ? w.society.missions?.find((m) => m.id === u.target.id)
              : undefined
          const size = w.flow?.individual
            ? px * (m ? envoySize(w, m, travelPhase(w, time)) : 0.86)
            : Math.max(36, (px * 0.86) / Math.max(1, shared.length))
          if (shared.length > 1) site.x += (shared.indexOf(v) - (shared.length - 1) * 0.5) * size
          extent = size * 0.47
          c.save()
          c.translate(site.x, site.y)
          c.scale(size * 0.01, size * 0.01)
          const stride = combat(u)?.stride
          const talks =
            m?.phase === '磋商'
              ? Math.min(1, (24 * (w.tick - m.since) + travelPhase(w, time) - 22) / 24)
              : undefined
          const crossing = m && crossingAt(w, m, travelPhase(w, time))
          if (crossing) {
            const origin = atStep(u.points, crossing.cursor)
            const relative = (step: number) => {
              const p = atStep(u.points, step)
              return { x: (p.x - origin.x) * 100, y: (p.y - origin.y) * 100 }
            }
            c.save()
            c.scale(px / size, px / size)
            ferries(c, crossing, relative(crossing.bank ?? crossing.cursor), relative(crossing.ship),
              time, u.hue, m?.phase === '返程')
            c.restore()
          }
          const walking = crossing ? crossing.stage === '登船' || crossing.stage === '下船' : moving
          formation(c, u, time, walking, !crossing && v.sailing, stride, talks)
          if (w.flow?.individual)
            u.members.forEach((person, i) => {
              const spot = memberSpot(u, i, v.sailing, stride),
                z = size * 0.01
              actors.push({
                id: person.id,
                x: site.x + z * spot.x,
                y: site.y + z * (spot.y - spot.scale * 7),
                rx: Math.max(4, z * 6 * spot.scale),
                ry: Math.max(5, z * 10 * spot.scale),
              })
            })
          c.restore()
        }
        const box = { x: site.x - extent, y: site.y - extent, w: 2 * extent, h: extent * (bld ? 2 : 1.62) }
        occupied.push(box)
        marks.push({ box, u })
        if (active) {
          c.save()
          c.lineWidth = 2
          c.strokeStyle = u.hue
          c.beginPath()
          c.roundRect(box.x - 1, box.y - 1, box.w + 2, box.h + 2, 6)
          c.stroke()
          c.restore()
        }
      }
      if (!show || site.x < 0 || site.x > W || site.y < 0 || site.y > H) continue
      if (bld) {
        if (follow?.kind === 'construction' && follow.town === u.target.town && !active) continue
        if (occupants.has(u.target.town)) continue
        occupants.add(u.target.town)
      }
      badges.push({ u, active, site, extent })
    }
    for(const u of data) {
      const field=u.campaign?.field
      if(!field || u.side!==0 || field.lead<0 || field.atSiteSince===undefined) continue
      const during=field.stage==='城内争夺', returning=field.stage==='撤回'
      if(!during && !returning) continue
      const clock=(w.tick-1)*24 + travelPhase(w,time), elapsed=clock-field.since
      if((during && (field.street ? field.street.stage!=='议事处交接' : elapsed<12)) || returning && elapsed>3) continue
      const dispute=w.society.cases.find(v=>v.id===u.target.id)!
      const defender=dispute.sides[1-field.lead], town=w.towns[defender.town]
      const changed=!!field.occupied && town.polity.nation!==defender.nation
      const raised = during ? Math.max(0,1-(field.street ? field.street.held/8 : (elapsed-12)/4)) : changed ? Math.min(1,elapsed/3) : 1
      const q=field.street ? {x:-0.29,y:1.79} : field.site ? parcelPos(field.site.tile) : {x:0,y:0}
      const pos=project(town.x+q.x+0.34,town.y+q.y+0.10)
      if(px>=25 && pos.x>=-20 && pos.x<=W+20 && pos.y>=0 && pos.y<=H+70)
        fieldStandard(c,pos.x,pos.y,px,colors[changed?town.polity.nation:defender.nation],raised,clock)
    }
    fighters.sort((a,b) => a.screen.y - b.screen.y || a.pose.member.id - b.pose.member.id)
    for (const { u, pose, screen } of fighters) {
      fieldActor(c, pose, screen.x, screen.y, px, u.hue)
      const s = fieldScale(pose, px)
      const target = { x:screen.x, y:screen.y-7*s, rx:Math.max(3,7*s), ry:Math.max(4,10*s) }
      actors.push({ id:pose.member.id, ...target })
      marks.push({ u, box:{ x:target.x-target.rx, y:target.y-target.ry, w:target.rx*2, h:target.ry*2 } })
    }
    // A battle icon belongs between adjacent troops regardless of orientation.
    for (const v of view) {
      if (v.u.campaign || !v.near || !v.u.battle?.field || v.u.side || v.moving) continue
      const foe = view.find(
        (a) => a.u.target.kind === 'army' && a.u.target.id === v.u.target.id && a.u.side === 1,
      )
      if (!foe || foe.moving) continue
      const x = (v.site.x + foe.site.x) / 2,
        y = (v.site.y + foe.site.y) / 2
      const scale = Math.min(2, px / 220)
      c.save()
      c.translate(x, y)
      c.scale(scale, scale)
      const { o } = pen(c)
      const clash = combat(v.u)
      if (clash && clash.t > 0.28 && clash.t < 1.12) sparks(c, clash.t)
      else if (v.u.phase === '交锋') {
        o('#ffbd563f', 0, 0, 27, 24)
        o('#ffbc62', 0, 0, 18, 18)
        o('#823347', 0, 0, 16, 16)
        crest(c, v.u)
      }
      c.restore()
      const box = { x: x - 18 * scale, y: y - 18 * scale, w: 36 * scale, h: 36 * scale }
      marks.push({ box, u: foe.active ? foe.u : v.u })
      occupied.push(box)
    }
    const chips = badges
      .sort((a, b) => Number(b.active) - Number(a.active))
      .map(({ u, site, extent, active }) => {
        const named = px >= 40 && u.target.kind === 'army'
        const label = named
          ? w.towns[u.target.town].name + ' · ' + u.phase + ' ' + u.members.length + '人'
          : u.phase
        const result = named && !u.campaign ? scoreLine(u) : ''
        const alongside = !!result && !!u.battle?.face.y
        const available = alongside
          ? Math.max(108, Math.floor(Math.max(site.x, W - site.x) - extent - 14))
          : W - 8
        const box = place(
          site,
          extent + 10,
          result ? -1 : u.side ? 1 : -1,
          W,
          H,
          occupied,
          named
            ? Math.min(W - 8, available, Math.max(132, 86 + w.towns[u.target.town].name.length * 13))
            : 60,
          result ? 49 : 31,
          alongside,
        )
        occupied.push(box)
        const x = box.x + box.w / 2,
          y = box.y + box.h / 2
        const k = px >= 40 ? Math.min(1, extent / Math.max(Math.abs(x - site.x), Math.abs(y - site.y), 1)) : 0
        c.beginPath()
        c.moveTo(site.x + k * (x - site.x), site.y + k * (y - site.y))
        c.lineTo(x, y)
        c.lineWidth = 4
        c.strokeStyle = '#1e283a'
        c.stroke()
        c.lineWidth = 2
        c.strokeStyle = u.hue
        c.stroke()
        if (px < 40 && !u.campaign) {
          const { o } = pen(c, site.x, site.y)
          o('#1a273c', 0, 0, 6, 6)
          o(u.hue, 0, 0, 4, 4)
          o('#fff7d1', 0, 0, 1.5, 1.5)
          marks.push({ u, box: { x: site.x - 6, y: site.y - 6, w: 12, h: 12 } })
        }
        return { box, u, label, result, active }
      })
    for (const { box, u, label, result, active } of chips.reverse()) {
      marks.push({ box, u })
      const { x, y, w, h } = box
      c.save()
      c.beginPath()
      c.roundRect(x, y, w, h, 7)
      c.fillStyle = active ? '#152438' : '#13233aee'
      c.fill()
      c.lineWidth = active ? 2.5 : 1
      c.strokeStyle = u.hue
      c.stroke()
      c.font = 'bold 12px "Microsoft YaHei",sans-serif'
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      c.fillStyle = u.hue
      c.fillText(label, x + 30, y + 15, w - 33)
      if (result) {
        c.fillStyle = '#fff3d5'
        c.textAlign = 'center'
        c.fillText(result, x + w / 2, y + 35, w - 10)
      }
      c.translate(x + 15, y + 15)
      crest(c, u)
      c.restore()
    }
  }
  return { draw, hit, center, personAt, personHit }
}
