import { travelPhase, walkingCursor, envoyPosition } from './travelMotion'
import { crossingAt } from '../core/waterTravel'
import type { World } from '../core/types'
import type { Person } from '../core/people'
import type { Campaign } from '../core/campaign'
import { fieldClock, fieldStep } from '../core/fieldCampaign'
import { fieldPose } from './fieldPose'
import { parcelPos } from './cityPlan'
import { colors } from './draw'
import { location, atStep, type XY } from './travel'

export type ProcessTarget = { kind: 'army' | 'envoy' | 'construction' | 'production'; id: number; town: number }
export type Unit = {
  target: ProcessTarget
  campaign?: Campaign
  hue: string
  title: string
  info: string
  phase: string
  members: Person[]
  points: XY[]
  step: number
  side: number
  fraction: number
  goal: number
  battle?: { round: number; score: number; hurt: Set<number>; face: XY; field: boolean; attack: boolean }
}
export const key = (a: ProcessTarget) => a.kind + '/' + a.town + '/' + a.id
const unitsByWorld = new WeakMap<World, { tick: number; beat?: number; actions: number; units: Unit[] }>()
// Rebuild only on snapshot changes; both the crowd and the atlas use this roster.
export function units(w: World): Unit[] {
  if (!w.progressive) return empty
  const cache = unitsByWorld.get(w)
  if (cache && cache.beat === w.flow?.phase && cache.tick === w.tick && cache.actions === w.actions.length)
    return cache.units
  const rows: Unit[] = []
  const project = (id: number) => location(id, w.map.width)
  for (const dispute of w.society.cases) {
    const a = dispute.campaign
    if (!a || ['交涉', '结束'].includes(a.phase) || !a.route.length) continue
    const points = a.route.map(project)
    for (const side of [0, 1]) {
      const t = w.towns[dispute.sides[side].town]
      const army = a.sides[side],
        roster = new Set(army.ids)
      if (!roster.size) continue
      const members = t.people.alive.filter((p) => roster.has(p.id))
      if (!members.length) continue
      const field = a.field
      const phase = field?.stage ?? (a.phase === '重建' ? '返乡' : a.phase)
      const home = side ? points.length - 1 : 0
      let goal = a.phase === '重建' ? home : Math.floor((points.length - 2) / 2) + side
      if (field) {
        if (['撤回', '解散', '已归', '整队'].includes(phase)) goal = home
        else if (field.lead >= 0 && (phase === '向城行进' || phase === '城内争夺')) goal = field.lead === 0 ? points.length-1 : 0
        else goal = field.battle
      }
      rows.push({
        target: { kind: 'army', id: dispute.id, town: t.id },
        campaign: field ? a : undefined,
        hue: colors[dispute.sides[side].nation] ?? colors[t.id],
        battle: {
          round: a.round,
          score: dispute.sides[side].score,
          hurt: new Set(dispute.sides[side].hurt),
          field:
            a.phase === '交锋' ||
            (a.phase === '重建' && a.round > 0 && a.sides[1].cursor - a.sides[0].cursor === 1),
          face: {
            x: atStep(points,a.sides[1 - side].cursor).x - atStep(points,army.cursor).x,
            y: atStep(points,a.sides[1 - side].cursor).y - atStep(points,army.cursor).y,
          },
          attack: (a.round - 1) % 2 === side,
        },
        title: t.name + '军 · ' + (field && field.lead >= 0 && (phase === '向城行进' || phase === '城内争夺')
          ? w.towns[dispute.sides[1-field.lead].town].name + ' · ' : '') + (field?.street && phase==='城内争夺' ? (side===field.lead?'来军':'守军')+' · '+field.street.stage + (field.site?' · '+field.site.kind+' #'+field.site.tile:'') : phase),
        info:
          members.length +
          ' 人 · 士气 ' +
          army.morale +
          (phase === '交锋' ? ' · 已战 ' + a.round + ' 轮' : ''),
        phase,
        members,
        points,
        side,
        step: army.cursor,
        goal,
        fraction: 0,
      })
    }
  }
  for (const m of w.society.missions ?? []) {
    if (m.gathering || m.phase === '结束' || !m.route.length) continue
    const t = w.towns[m.from],
      p = t.people.alive.find((v) => v.id === m.envoy)
    if (!p) continue
    const crossing = crossingAt(w, m)
    rows.push({
      target: { kind: 'envoy', id: m.id, town: t.id },
      hue: '#83ecca',
      title: t.name + '使团 · ' + (crossing ? crossing.kind + ' · ' + crossing.stage : m.phase),
      info: p.name + ' · ' + w.towns[m.to].name + ' · ' + m.goal,
      members: [p],
      phase: m.phase,
      points: m.route.map(project),
      step: m.cursor,
      side: 0,
      fraction: 0,
      goal: m.phase === '返程' ? 0 : m.route.length - 1,
    })
  }
  for (const t of w.towns) {
    const p = w.industry.cities[t.id]?.project
    if (!p) continue
    const phase = p.pause ? '停工' : p.stage
    for (const s of p.sites) {
      const q = parcelPos(s.tile)
      rows.push({
        target: { kind: 'construction', id: s.tile, town: t.id },
        hue: p.pause ? '#ffab82' : '#ffd87b',
        title: t.name + ' · ' + s.type + ' #' + s.tile,
        info: phase + ' · 工量 ' + s.work + '/' + s.need + (p.pause ? ' · ' + p.pause : ''),
        members: [],
        phase,
        points: [{ x: t.x + q.x, y: t.y + q.y }],
        step: 0,
        goal: 0,
        side: 0,
        fraction: s.work / Math.max(1, s.need),
      })
    }
  }
  unitsByWorld.set(w, { beat: w.flow?.phase, tick: w.tick, actions: w.actions.length, units: rows })
  return rows
}

const empty: Unit[] = []
type Leg = { start: number; end: number; at: number; tile: XY; tick: number }
export function travelClock() {
  let legs = new Map<string, Leg>(),
    snapshot: Unit[] | undefined,
    seed = ''
  return (w: World, time: number) => {
    const rows = units(w)
    if (rows !== snapshot) {
      const next = new Map<string, Leg>()
      for (const row of rows) {
        const id = key(row.target),
          prior = seed === w.seed ? legs.get(id) : undefined
        const end = row.step,
          tile = atStep(row.points,end)
        if (
          prior &&
          prior.tick === w.tick &&
          prior.end === end &&
          prior.tile.x === tile.x &&
          prior.tile.y === tile.y
        ) {
          next.set(id, prior)
        } else {
          const valid =
            prior &&
            time &&
            w.tick === prior.tick + 1 &&
            row.points[prior.end]?.x === prior.tile.x &&
            row.points[prior.end]?.y === prior.tile.y
          next.set(id, { start: valid ? prior.end : end, end, tile, at: time, tick: w.tick })
        }
      }
      legs = next
      snapshot = rows
      seed = w.seed
    }
    return (row: Unit) => {
      if (row.campaign?.field) {
        const step = fieldStep(row.campaign,row.side as 0|1,fieldClock(w,travelPhase(w,time)))
        const people = row.members.map((_,i) => fieldPose(w,row,i,time))
        const center = people.reduce((sum,p) => ({x:sum.x+p.x, y:sum.y+p.y}), {x:0,y:0})
        return { step, q: { x:center.x/people.length, y:center.y/people.length }, moving:people.some(p=>p.moving), people }
      }
      if (w.flow?.individual && row.target.kind === 'envoy') {
        const envoy = w.society.missions!.find((m) => m.id === row.target.id)!
        const phase = travelPhase(w, time)
        const step = walkingCursor(w, envoy, phase)
        const base = atStep(row.points, step)
        const q = envoyPosition(w, envoy, row.members[0], base, phase)
        const moving = q !== base || (envoy.leg?.tick === w.tick && step !== envoy.leg.to)
        return { step, q, moving }
      }
      const m = legs.get(key(row.target))!
      const frac = time ? Math.max(0, Math.min(1, (time - m.at) / 0.36)) : 1
      const step = m.start + (m.end - m.start) * frac
      return { step, q: atStep(row.points, step), moving: step !== m.end }
    }
  }
}
