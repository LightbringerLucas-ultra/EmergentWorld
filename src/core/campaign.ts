// Shared read-only selectors. Importing these in the map does not load the simulation.
import type { Town, World } from './types'
import type { Person } from './people'

type Notes = { tick: number; text: string }[]
export type Army = {
  cursor: number; enlisted?: number[]; ids: number[]; morale: number; supplies: number
  boat?: import('./waterTravel').Vessel
}
export type Campaign = {
  field?: import('./fieldCampaign').FieldCampaign
  phase: '交涉' | '集结' | '行军' | '交锋' | '重建' | '结束'
  route: number[]
  sea: boolean
  sides: [Army, Army]
  round: number
  concord: number
  last: number
  notes: Notes
}
export type Mission = {
  boat?: import('./waterTravel').Vessel
  waitingForBoat?: number
  gathering?: boolean
  leaving?: number
  leg?: import('./travelLeg').TravelLeg
  id: number
  from: number
  to: number
  nations: [number, number]
  envoy: number
  goal: '结盟' | '解盟'
  phase: '出访' | '磋商' | '返程' | '结束'
  start: number
  since: number
  end: number
  log: number
  route: number[]
  cursor: number
  sea: boolean
  accepted: boolean
  cancelled: string
  outcome: string
  notes: Notes
}
export type Alliance = { nations: [number, number]; id: number; since: number }
export function deployed(w: World, town?: number) {
  const set = new Set<number>()
  if (w.progressive && w.society) {
    for (const c of w.society.cases)
      if (c.stage !== '结束' && c.campaign)
        c.sides.forEach((s, i) => {
          if (town === undefined || s.town === town) for (const id of c.campaign!.sides[i].ids) set.add(id)
        })
    if(w.flow?.community) for(const d of w.society.cases) {
      const s=d.campaign?.field?.street
      if(!s || d.stage==='结束' || (town!==undefined && s.town!==town))continue
      for(const a of s.actors) if(a.role==='后备'||a.role==='避难') {
        if(s.closed===undefined || (w.tick-1)*24+(w.flow?.phase??0)<Math.ceil((a.end+2)/24)*24-2) set.add(a.id)
      }
    }
    for (const m of w.society.missions ?? [])
      if (m.phase !== '结束' && (town === undefined || m.from === town)) set.add(m.envoy)
  }
  if (w.flow?.transitions) for (const [id,city] of (w.industry?.cities ?? []).entries()) {
    if (town !== undefined && town !== id) continue
    for (const site of city.warSites ?? []) if (site.repair) set.add(site.repair.person)
  }
  return set
}
export function paired(x: { nations: [number, number] }, a: Town, b: Town) {
  return (
    a.polity.nation !== b.polity.nation &&
    x.nations.includes(a.polity.nation) &&
    x.nations.includes(b.polity.nation)
  )
}
export function opposed(w: World, a: Town, b: Town) {
  return w.society.cases.some(
    (c) =>
      (c.stage === '战事' || c.stage === '交涉') &&
      c.sides.some((s) => s.nation === a.polity.nation) &&
      c.sides.some((s) => s.nation === b.polity.nation),
  )
}
export function allied(w: World, a: Town, b: Town) {
  if (!a.pop || !b.pop || a.polity.nation === b.polity.nation || opposed(w, a, b)) return false
  return w.society.allies?.some((x) => paired(x, a, b)) ?? a.polity.relations[b.id] >= 60
}
export function representative(w: World, a: Town): Person | undefined {
  const busy = deployed(w, a.id)
  let best: Person | undefined,
    score = -1
  for (const p of a.people.alive)
    if (p.age >= 64 && !busy.has(p.id)) {
      const n = p.traits[3] + p.health + (p.job === '贸易' ? 40 : 0) + Math.min(24, p.life - p.age)
      if (n > score) {
        best = p
        score = n
      }
    }
  return best
}
export function checkMission(w: World, a: Town, b: Town, goal: Mission['goal']) {
  if (!w.progressive) return '请先启用逐季进程'
  const n = a.polity.nation,
    q = b.polity.nation
  if (!a.pop || !b.pop || n === q || a.id === 16 || b.id === 16)
    return '请选择不同国家的两个有人居住的地面城址'
  if (opposed(w, a, b)) return '两国须先结束争端'
  if (w.society.missions?.some((m) => m.phase !== '结束' && (m.nations.includes(n) || m.nations.includes(q))))
    return '其中一国尚有使团在途'
  if (goal === '结盟' && allied(w, a, b)) return '两国已有盟约'
  if (goal === '解盟' && !allied(w, a, b)) return '两国尚未结盟'
  if (goal === '结盟' && a.polity.relations[b.id] < -50) return '两城正在禁运'
  if (!representative(w, a)) return '出发城暂无可出访的成年人'
  return ''
}
