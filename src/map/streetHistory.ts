import type { Town } from '../core/types'
import type { City, Site } from '../core/industry'
import { adjacent, front, parcel, streetName } from '../core/streetPlan'
import { rng, type C } from './draw'
import { streetBuilding } from './urbanArt'

/** Only recorded deeds and completed renovations appear on the survey.
 * No inference about past residents, terrain or production is needed. */
export function chronology(c: City) {
  const u = c.urban!
  const dates = new Set(c.sites.map(s => s.tick))
  for (const r of u.rebuilt) dates.add(r.tick)
  const rows = Array.from(dates).sort((a, b) => a - b)
  return rows.map(tick => {
    const built = c.sites.filter(s => s.tick === tick)
    const renewed = u.rebuilt.filter(r => r.tick === tick)
    const all = c.sites.filter(s => s.tick <= tick)
    const roads = all.filter(s => s.type === '道路').length
    const houses = all.filter(s => s.type === '住宅').length
    const changes = [
      ...built.map(s => (s.type === '道路' ? streetName(c, s.tile) : s.type) + ' #' + s.tile),
      ...renewed.map(s => '翻修 #' + s.tile),
    ]
    return { tick, changes, roads, houses, total: all.length }
  })
}

export function surveyAt(c: City, tick: number) {
  const all = c.sites.filter(s => s.tick <= tick)
  const current = new Set(all.filter(s => s.tick === tick).map(s => s.tile))
  const eras = new Map(all.map(s => [s.tile, s.era]))
  for (const r of c.urban!.rebuilt) {
    if (r.tick > tick) break
    if (r.tick === tick) current.add(r.tile)
    eras.set(r.tile, r.era)
  }
  return { all, current, eras }
}

export function drawSurvey(ctx: C, town: Town, city: City, tick: number) {
  const { all, current, eras } = surveyAt(city, tick)
  const u = city.urban!
  const roads = new Set(all.filter(s => s.type === '道路').map(s => s.tile))
  const first = all.find(s => s.type === '住宅')
  ctx.save()
  ctx.setTransform(1.96, 0, 0, 1.96, 460, 360)
  ctx.fillStyle = '#122b36'
  ctx.fillRect(-236, -184, 472, 368)
  ctx.lineJoin = ctx.lineCap = 'round'
  function outline(tile: number, size: number) {
    const a = parcel(tile)
    ctx.beginPath()
    ctx.roundRect(a.x * 100 - size, a.y * 100 - size, size * 2, size * 2, 4)
  }
  function road(i: number, j: number, width: number, colour: string) {
    const a = parcel(i), b = parcel(j)
    ctx.strokeStyle = colour
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.moveTo(a.x * 100, a.y * 100)
    ctx.lineTo(b.x * 100, b.y * 100)
    ctx.stroke()
  }
  for (let i = 0; i < 63; i++) {
    outline(i, 24.3)
    ctx.fillStyle = current.has(i) ? '#645839' : (i % 2 ? '#193641' : '#17323d')
    ctx.fill()
    const a = parcel(i)
    ctx.fillStyle = '#577576'
    ctx.fillRect(a.x * 100 - 1, a.y * 100 - 1, 2, 2)
  }
  const houses: Site[] = []
  for (const s of all) {
    if (s.type === '道路') continue
    houses.push(s)
    const door = front(city, s.tile)
    if (door !== undefined && roads.has(door)) road(s.tile, door, 5, '#987f5d')
  }
  for (const i of roads) {
    const main = u.trunk.includes(i)
    const a = parcel(i)
    ctx.beginPath()
    ctx.arc(a.x * 100, a.y * 100, main ? 7 : 5, 0, Math.PI * 2)
    ctx.fillStyle = main ? '#83dbc3' : '#7ca7ae'
    ctx.fill()
    for (const j of adjacent(i)) {
      if (!roads.has(j) || j < i) continue
      const trunk = main && u.trunk.includes(j)
      road(i, j, trunk ? 14 : 10, trunk ? '#83dbc3' : '#7ca7ae')
    }
  }
  for (const s of houses.sort((a, b) => a.tile - b.tile)) {
    const a = parcel(s.tile), gate = front(city, s.tile)
    ctx.save()
    ctx.translate(a.x * 100, a.y * 100)
    streetBuilding(ctx, {
      ...a, site: 0, hx: .19, hy: .19, kind: s.type, parcel: s.tile, builtEra: eras.get(s.tile) ?? 0,
      entry: gate === undefined ? undefined : parcel(gate),
      pioneer: s === first || s.type === '工坊' || s.type === '仓库',
    }, town, rng(town.name + '/' + s.tile))
    ctx.restore()
  }
  for (const i of current) {
    outline(i, 23)
    ctx.strokeStyle = '#ffcd6f'
    ctx.lineWidth = 2.2
    ctx.stroke()
    if (roads.has(i)) {
      const a = parcel(i)
      ctx.beginPath()
      ctx.arc(a.x * 100, a.y * 100, 5.5, 0, Math.PI * 2)
      ctx.fillStyle = '#ffce78'
      ctx.fill()
      ctx.strokeStyle = '#694934'
      ctx.lineWidth = 1
      ctx.stroke()
    }
  }
  ctx.restore()
}
