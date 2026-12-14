import { describe, expect, it } from 'vitest'
import { advancePhase, create, intervene, step, type World } from '../core'
import { defaults, encode } from '../core/rules'
import { homeAt } from '../core/homeGeometry'
import { exitTurns } from '../core/streetExits'
import { parcel } from '../core/streetPlan'
import { cityPlan, water } from './cityPlan'
import { citizenMotion, citizenHome } from './citizenMotion'
import { cartPoint } from './urbanArt'
import { chronology, surveyAt } from './streetHistory'

function at(seed: string, n: number, start = 100) {
  const w = create(seed, { ...defaults, flow: true, urban: true, start, limit: start > 1000 ? 10000 : 1000 })
  while (w.tick < n - 1) step(w)
  advancePhase(w, 1)
  return w
}
function dailyWalks(w: World, id: number) {
  const town = w.towns[id], plan = cityPlan(w, town)
  const entrances = exitTurns(town, w.tick)
  const solid = plan.lots.filter(l => !l.tree && l.kind !== '道路' && l.use !== '装卸' && l.use !== '码头')
  let samples = 0, onStreet = 0
  for (const p of town.people.alive) {
    const home = homeAt(w, town, p)
    expect(citizenHome(plan, p)).toEqual(home)
    if (!entrances.has(p.id)) continue
    for (let time = 0; time <= 16; time += .25) {
      const a = citizenMotion(w, town, plan, p, time)
      if (!Number.isFinite(a.x + a.y)) throw Error('居民坐标无效 #' + p.id)
      if (Math.hypot(a.x - home.x, a.y - home.y) < .26) continue
      if (water(plan.terrain(a.x, a.y)) && !plan.paved(a.x, a.y))
        throw Error('行人在水面 #' + p.id + ' ' + time + ' ' + a.label)
      if (solid.some(l => Math.abs(l.x - a.x) < l.hx - .032 && Math.abs(l.y - a.y) < l.hy - .032))
        throw Error('进入建筑内部 #' + p.id + ' ' + time + ' ' + a.label)
      if (!a.moving) continue
      samples++
      if (plan.lanes![plan.nearest(a)] <= 3) onStreet++
    }
  }
  expect(samples).toBeGreaterThan(100)
  expect(onStreet / samples).toBeGreaterThan(.9)
}
describe('主街上的实际位置', () => {
  it.each([['AURORA-01', 200, 0], ['AURORA-01', 400, 2], ['RIVER-02', 100, 2], ['G007', 16, 3]] as const)(
    '%s 第 %i 季城 %i 的普通居民从实际地址出发，沿巷出门、停留、返回，不穿屋涉水',
    (seed, tick, town) => {
      const w = at(seed, tick), original = encode(w)
      dailyWalks(w, town)
      expect(encode(w)).toEqual(original)
    })
  it('万人起步时保留可用步道，码头朝向水格且避开院落和工坊', () => {
    const w = at('G005', 1, 10000)
    let piers = 0
    for (const t of w.towns) {
      const g = cityPlan(w, t)
      expect(g.open.length).toBeGreaterThan(t.people.alive.length)
      const field = g.field(g.nearest(g.hubs[10]))
      expect(g.open.every(i => field[i] !== 65535)).toBe(true)
      const pier = g.lots.find(l => l.use === '码头')
      if (!pier) continue
      piers++
      const q = g.district!.quay!
      expect(water(w.map.tiles[q.water])).toBe(true)
      expect(water(w.map.tiles[q.dock])).toBe(false)
      expect(g.lots.some(l => l !== pier && !l.tree &&
        Math.abs(l.x - pier.x) < l.hx + pier.hx && Math.abs(l.y - pier.y) < l.hy + pier.hy)).toBe(false)
      expect(g.paths.some(p => p.kind === '码头')).toBe(true)
    }
    expect(piers).toBeGreaterThan(0)
  })
  it('路口等待时车辆静止，错过两个行车刻再修路，画面从上一地块平滑出发', () => {
    const w = at('AURORA-01', 16), c = w.industry.cities[1]
    const from = parcel(23), to = parcel(32)
    expect(cartPoint(c, 5)).toMatchObject(from)
    const target = c.urban!.trunk.at(-1)!
    intervene(w, { town: 1, power: '阻路', target })
    advancePhase(w, 12)
    expect(cartPoint(c, 12)).toMatchObject(from)
    intervene(w, { town: 1, power: '修路', target })
    expect(cartPoint(c, 12)).toMatchObject(from)
    expect(cartPoint(c, 15)?.y).toBeCloseTo((from.y + to.y) / 2)
    advancePhase(w, 18)
    expect(cartPoint(c, 18)).toMatchObject(to)
  })
  it('地契图按竣工日期显示街巷，同一住宅翻修前后仍是同一地块，查阅不改动存档', () => {
    const w = at('AURORA-01', 120)
    const original = encode(w), c = w.industry.cities[0], rows = chronology(c)
    expect(rows.at(-1)!.total).toBe(c.sites.length)
    expect(rows[0].houses).toBe(0)
    expect(rows.every((r, i) => !i || rows[i - 1].tick < r.tick)).toBe(true)
    const rebuild = c.urban!.rebuilt[0]
    const before = surveyAt(c, rebuild.tick - 1), after = surveyAt(c, rebuild.tick)
    expect(after.current.has(rebuild.tile)).toBe(true)
    expect(after.eras.get(rebuild.tile)).toBe(rebuild.era)
    expect(before.eras.get(rebuild.tile)).toBeLessThan(rebuild.era)
    expect(before.all.find(s => s.tile === rebuild.tile)).toBe(after.all.find(s => s.tile === rebuild.tile))
    expect(encode(w)).toEqual(original)
  })
})
