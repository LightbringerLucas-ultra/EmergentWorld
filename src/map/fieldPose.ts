import type { World } from '../core/types'
import { fieldClock, fieldCrossing, fieldStep } from '../core/fieldCampaign'
import { isWater } from '../core/waterTravel'
import { ferryPose } from './ferryArt'
import { homeAt } from './homes'
import { streetPosition } from '../core/streetSiege'
import { parcelPos } from './cityPlan'
import type { Unit } from './processData'
import { atStep, type XY } from './travel'
import { travelPhase } from './travelMotion'

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (n: number) => { const x = clamp(n); return x * x * (3 - 2 * x) }
const mix = (a: XY, b: XY, x: number) => ({ x: a.x + (b.x - a.x) * x, y: a.y + (b.y - a.y) * x })

// The same feet are projected for dots, sprites, pointer picking, camera and saved games.
export function fieldPose(w: World, unit: Unit, i: number, time: number) {
  const campaign = unit.campaign!, field = campaign.field!
  const side = unit.side as 0 | 1, member = unit.members[i]
  const clock = fieldClock(w, travelPhase(w, time)), elapsed = Math.max(0, clock - field.since)
  const step = fieldStep(campaign, side, clock, member.id)
  const base = atStep(unit.points, step)
  const roster = campaign.sides[side].enlisted ?? campaign.sides[side].ids
  const ordinal = Math.max(0, roster.indexOf(member.id))
  const first = unit.points[Math.max(0,field.battle-1)], last = unit.points[Math.min(unit.points.length-1,field.battle+1)]
  const dx = last.x - first.x, dy = last.y - first.y
  const len = Math.hypot(dx,dy) || 1
  const face = { x: dx/len * (side ? -1 : 1), y: dy/len * (side ? -1 : 1) }
  const columns = Math.min(6, Math.ceil(Math.sqrt(roster.length * 1.5)))
  const lateral = (ordinal % columns - (columns - 1) / 2) * 0.24
  const depth = 0.20 + Math.floor(ordinal / columns) * 0.19
  const hurt = !!unit.battle?.hurt.has(member.id)
  const fighting = field.stage === '野外交锋' || (field.stage === '城内争夺' && elapsed >= 3 && elapsed < 12)
  const beat = (elapsed % 3) / 3
  // Both sides take part in the same three-beat exchange resolved by the worker.
  const strike = fighting && !hurt ? Math.sin(Math.PI * beat) ** 2 : 0
  const footwork = Math.sin(Math.PI * (elapsed % 1)) ** 2
  const reach = strike * footwork * (0.10 + (ordinal % 3) * 0.018)
  let at = { x: base.x - face.x * (depth - reach) - face.y * lateral,
             y: base.y - face.y * (depth - reach) + face.x * lateral }
  if (field.transport) {
    // Tighten ranks continuously along a bank. Otherwise a nominally dry
    // formation can put its trailing members into the neighbouring river.
    const compact = (j: number) => {
      const tile = campaign.route[j], width = w.map.width
      return [tile, tile - width, tile + width, tile - 1, tile + 1].some(k => isWater(w.map,k)) ? 0.33 : 1
    }
    const i = Math.floor(step), blend = step - i
    const factor = compact(i) * (1 - blend) + compact(Math.min(campaign.route.length - 1, i + 1)) * blend
    at = mix(base, at, factor)
    const crossing = fieldCrossing(w, campaign, side, clock)
    if (crossing) {
      const bank = atStep(unit.points, crossing.bank ?? crossing.cursor)
      const hull = atStep(unit.points, crossing.ship)
      const ship = { x: (hull.x - bank.x) * 100, y: (hull.y - bank.y) * 100 }
      const pos = ferryPose(crossing, { x: 0, y: 0 }, ship, {
        x: (at.x - base.x) * 100, y: (at.y - base.y) * 100, size: 1.2,
      }, ordinal, roster.length)
      return { x: bank.x + pos.x / 100, y: bank.y + pos.y / 100 + (1.2 - pos.size) * 0.047,
        member, step, face, hurt, strike: 0, moving: pos.approaching,
        sailing: false, clock, ordinal, boatScale: pos.size / 1.2 }
    }
  }
  const street=field.street, combatant=street?.actors.find(a=>a.id===member.id)
  if(street && combatant && (field.stage==='城内争夺' || field.stage==='撤回' && elapsed<7)) {
    const town=w.towns[street.town], local=streetPosition(combatant,street.closed??clock)
    const factor=street.closed===undefined?1:1-ease(elapsed/7)
    const engaged=!combatant.resting && street.closed===undefined && (street.contact?.clock??-10)>=Math.floor(clock)-1 &&
      (street.contact?.attack.includes(member.id)||street.contact?.defend.includes(member.id))
    const direct=streetPosition(combatant,clock+0.01), walking=clock>=combatant.start && clock<combatant.end
    const heading=walking?{x:direct.x-local.x,y:direct.y-local.y}:face
    const mag=Math.hypot(heading.x,heading.y)||1
    return { ...mix(at,{x:town.x+local.x,y:town.y+local.y},factor), member,step,
      face:{x:heading.x/mag,y:heading.y/mag},hurt,strike:engaged?Math.sin(Math.PI*(clock%1))**2:0,
      moving:street.closed===undefined?walking:elapsed<7,sailing:false,clock,ordinal }
  }
  if (!street && field.site && field.atSiteSince !== undefined) {
    const origin = field.atSiteSince
    const offset = parcelPos(field.site.tile)
    const approach = field.stage === '城内争夺' ? ease((clock - origin) / 3)
      : field.stage === '撤回' ? ease((field.since - origin) / 3) * (1 - ease(elapsed / 3)) : 0
    at.x += offset.x * approach
    at.y += (offset.y + 0.18) * approach
  }
  let home = 0
  const delay = (ordinal % 7) * 0.11
  if (field.stage === '整队') home = 1 - ease((elapsed - delay) / (6 - delay))
  if (field.stage === '解散' || field.stage === '已归') home = field.stage === '已归' ? 1 : ease((elapsed - delay) / (6 - delay))
  if (field.assemblyFraction !== undefined && (field.stage === '解散' || field.stage === '撤回')) {
    const assembled = ease((field.assemblyFraction * 6 - delay) / (6 - delay))
    home = 1 - assembled * (1 - home)
  }
  if (home) {
    const town = w.towns[unit.target.town], door = homeAt(w, town, member)
    at = mix(at, { x: town.x + door.x, y: town.y + door.y }, home)
  }
  const alsoMoving = (field.stage === '整队' || field.stage === '解散') && home > 0 && home < 1
    || field.site && field.stage === '城内争夺' && elapsed < 3
    || field.atSiteSince !== undefined && field.stage === '撤回' && elapsed < 3
  const moving = !!alsoMoving || Math.abs(fieldStep(campaign, side, clock + 0.001, member.id) - step) > 1e-8
  const tile = campaign.route[Math.max(0,Math.min(campaign.route.length-1,Math.round(step)))]
  const sailing = home === 0 && w.map.tiles[tile] < 2
  return { ...at, member, step, face, hurt, strike, moving, sailing, clock, ordinal }
}

export type FieldPose = ReturnType<typeof fieldPose>

