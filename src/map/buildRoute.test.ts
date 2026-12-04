import { expect, it } from 'vitest'
import { advancePhase, create, intervene, replay, step } from '../core'
import { defaults, encode } from '../core/rules'
import { sumMoney } from '../core/household'
import { reserve } from '../core/economy'
import { buildRoute, builtFraction } from './buildRoute'
import { cityPlan } from './cityPlan'
import { citizenMotion } from './citizenMotion'

const start = () => create('AURORA-01', { ...defaults, flow: true, individual: true })

it('木石分人搬运，仓库领走两刻后工地才收到，装载后可存档', () => {
  const w = start()
  advancePhase(w, 0)
  const c = w.industry.cities[0],
    p = c.project!,
    shift = c.shift!
  expect(shift.people).toHaveLength(2)
  for (const id of shift.people)
    expect(w.landUse!.some((x) => x.crew?.some((m) => m.person === id))).toBe(false)
  const routes = () => shift.people.map((person) => buildRoute(c, person))
  const points = () => routes().map((list) => list.map(({ x, y }) => [x, y]))
  const before = points()
  expect(before[0]).not.toEqual(before[1])
  advancePhase(w, 11)
  expect(shift.supply).toMatchObject({ wood: 0, stone: 0, unloaded: false })
  advancePhase(w, 12)
  expect(shift.supply).toMatchObject({ wood: 2, stone: 2, unloaded: false })
  expect([p.wood, p.stone]).toEqual([0, 0])
  expect(routes().map((list) => list.find((s) => s.phase === 12)!.cargo)).toEqual(['木材×2', '石料×2'])
  advancePhase(w, 13)
  const saved = replay(encode(w))
  expect(JSON.stringify(saved) === JSON.stringify(w)).toBe(true)
  advancePhase(w, 14)
  advancePhase(saved, 14)
  expect(JSON.stringify(saved) === JSON.stringify(w)).toBe(true)
  expect([p.wood, p.stone, shift.supply!.unloaded]).toEqual([2, 2, true])
  expect(points()).toEqual(before)
})

it('施工分刻、按地块实付，竣工后仍可沿原路回家，快进和逐刻推进相同', () => {
  const w = start(),
    fast = start()
  const t = w.towns[0],
    c = w.industry.cities[0],
    p = c.project!
  const road = cityPlan(w, t).paths.slice(0, 8)
  let checked = 0
  for (let i = 0; i < 45 && c.project === p; i++) {
    advancePhase(w, 0)
    const shift = c.shift
    if (shift && !shift.supply) {
      for (const id of shift.people) {
        expect(shift.jobs.some((j) => j.person === id)).toBe(true)
        expect(w.landUse!.some((x) => x.crew?.some((m) => m.person === id))).toBe(false)
      }
      const routes = shift.people.map((id) => buildRoute(c, id))
      for (const at of new Set(shift.jobs.map((j) => j.phase))) {
        advancePhase(w, at - 1)
        const s = p.sites[0],
          prev = p.done,
          paid = p.paid
        const jobs = shift.jobs.filter((j) => j.phase === at)
        expect(jobs.every((j) => j.tile === s.tile)).toBe(true)
        const begin = routes[0][routes[0].findIndex((pt) => pt.phase === at) - 1].phase
        expect(builtFraction(c, s, (at + begin) / 2)).toBeCloseTo((s.work + jobs.length / 2) / s.need)
        expect(builtFraction(c, s, at - 1e-8)).toBeCloseTo((s.work + jobs.length) / s.need)
        advancePhase(w, at)
        expect(p.done).toBe(prev + jobs.length)
        const due = s.work === s.need ? s.cost : 0
        expect(p.paid - paid).toBe(due)
        if (due) {
          expect(w.life!.payments).toContainEqual(
            expect.objectContaining({
              at,
              amount: due,
              to: expect.objectContaining({ id: p.builder }),
            }),
          )
          checked++
        }
        expect(sumMoney(w)).toBe(64000)
        expect(shift.people.map((id) => buildRoute(c, id))).toEqual(routes)
      }
    }
    advancePhase(w, 24)
    step(fast)
    expect(JSON.stringify(fast) === JSON.stringify(w)).toBe(true)
  }
  expect(checked).toBe(c.sites.length)
  expect(p.stage).toBe('启用')
  expect(p.done).toBe(p.total)
  expect(p.paid).toBe(p.cost)
  expect(cityPlan(w, t).paths.slice(0, 8)).toEqual(road)
})

it('阻路停工不追付，修好后次季再排班，季中干预可重演', () => {
  const w = start(),
    c = w.industry.cities[0]
  for (let i = 0; i < 25 && !c.road.length; i++) step(w)
  advancePhase(w, 5)
  const before = c.project!.done
  const target = c.road[0]
  intervene(w, { town: 0, power: '阻路', target })
  advancePhase(w, 15)
  expect(c.shift!.stopped).toBe(true)
  expect(c.project!.done).toBe(before)
  intervene(w, { town: 0, power: '修路', target })
  advancePhase(w, 24)
  advancePhase(w, 15)
  expect(c.project!.done).toBeGreaterThan(before)
  expect(JSON.stringify(replay(encode(w))) === JSON.stringify(w)).toBe(true)
})

it('铺好第一格道路、换季重排班时，沿同一名工人跟看的坐标连续', () => {
  const w = start(),
    t = w.towns[0],
    c = w.industry.cities[0]
  for (let i = 0; i < 3; i++) step(w)
  advancePhase(w, 5)
  const lead = t.people.alive.find((r) => r.id === c.project!.builder)!
  const see = (phase: number) => citizenMotion(w, t, cityPlan(w, t), lead, phase)
  const strike = see(6 - 1e-6)
  expect(strike.hammer).toBe(true)
  advancePhase(w, 6)
  expect(c.road.length).toBe(1)
  expect(see(6)).toMatchObject({ x: strike.x, y: strike.y })
  advancePhase(w, 24)
  const rest = see(24)
  advancePhase(w, 0)
  expect(see(0)).toMatchObject({ x: rest.x, y: rest.y })
})

it('工地中途停工且仓库满时退料暂存，材料不丢失、不超仓', () => {
  const w = start()
  advancePhase(w, 12)
  const c = w.industry.cities[0],
    n = c.shift!.supply!.wood
  expect(n).toBeGreaterThan(0)
  c.block = 29
  w.towns[0].eco.stock.木材 = reserve
  advancePhase(w, 14)
  expect(w.towns[0].eco.stock.木材).toBe(reserve)
  expect(w.flow!.depot.find((x) => x.town === 0 && x.good === '木材')?.quantity).toBe(n)
})
