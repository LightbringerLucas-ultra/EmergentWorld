import type { City, Planned, Shift } from '../core/industry'
import { parcelPos } from './cityPlan'

export type BuildPoint = {
  phase: number
  x: number
  y: number
  label: string
  cargo?: string
  hammer?: boolean
}
const places = [
  [-0.14, 0.26],
  [0.12, 0.26],
  [0.26, 0.07],
  [-0.26, 0.06],
]

function onSite(s: Shift, phase: number, tile: number) {
  let start = 4
  for (const j of s.jobs) {
    if (j.phase >= phase) break
    // Leave time to walk to the next plot, then work until the due beat.
    start = j.phase + (j.tile === tile ? 0.35 : Math.min(2, (phase - j.phase) / 2))
  }
  return start
}

// The coordinates depend on the roster and parcel IDs, never on whether the
// project has finished. Thus workers can continue the same walk after payment.
export function buildRoute(c: City, person: number): BuildPoint[] {
  const s = c.shift
  const i = s?.people.indexOf(person) ?? -1
  if (!s || i < 0) return []
  const stand = (tile: number) => {
    const q = parcelPos(tile)
    return { x: q.x + places[i][0], y: q.y + places[i][1] }
  }
  const cart = s.supply
  if (cart) {
    const source = stand(cart.depot)
    const site = stand(s.jobs[1].tile)
    const cargo = [
      cart.wood && i === 0 ? '木材×' + cart.wood : '',
      cart.stone && i === s.people.length - 1 ? '石料×' + cart.stone : '',
    ]
      .filter(Boolean)
      .join('、')
    return [
      { phase: 4, ...site, label: '清点工地材料' },
      { phase: 7, ...site, label: '去公仓备料' },
      { phase: 10, ...source, label: '工地备料' },
      { phase: 12, ...source, label: cargo ? '运料去工地' : '返回工地', cargo: cargo || undefined },
      { phase: 14, ...site, label: cargo ? '卸下建材' : '查看工地' },
      { phase: 15, ...site, label: '收工回家' },
    ]
  }
  const out: BuildPoint[] = []
  const paused = s.stopped || c.block >= 0
  for (const phase of new Set(s.jobs.map((j) => j.phase))) {
    const jobs = s.jobs.filter((j) => j.phase === phase)
    const tile = jobs[0].tile
    const type = (c.project?.sites.find((v) => v.tile === tile) ?? c.sites.find((v) => v.tile === tile))?.type
    const hammer = !paused && jobs.some((j) => j.person === person)
    const label = paused ? '停工巡场' : hammer ? (type === '道路' ? '铺路施工' : type + '施工') : '协助施工'
    out.push({ phase: onSite(s, phase, tile), ...stand(tile), label, hammer })
    const next = s.jobs.find((j) => j.phase > phase)
    out.push({
      phase,
      ...stand(tile),
      label: paused ? '停工巡场' : next ? (next.tile === tile ? '检查施工' : '去下一处工地') : '收拾工具',
    })
  }
  const end = out.at(-1)!
  out.push({ ...end, phase: 15, label: '收工回家' })
  return out
}

// Between clock beats, only draw the layer being installed by workers
// currently on site. Credit the labor and transfer money on the beat itself.
export function builtFraction(c: City, site: Planned, phase: number) {
  const s = c.shift
  let extra = 0
  if (s && !s.supply && !s.stopped && c.block < 0 && !c.project?.pause) {
    const next = s.jobs.find((j) => j.phase > phase)
    if (next?.tile === site.tile) {
      const start = onSite(s, next.phase, next.tile)
      const count = s.jobs.filter((j) => j.phase === next.phase).length
      extra = (count * Math.max(0, phase - start)) / (next.phase - start)
    }
  }
  return Math.min(1, (site.work + extra) / site.need)
}
