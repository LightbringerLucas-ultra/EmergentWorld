import { expect, it } from 'vitest'
import { create, step, advancePhase } from './core'
import { defaults, encode } from './core/rules'
import { freightCursor, nextCursor } from './core/freightProgress'
import { exitTurns } from './core/streetExits'
import { intention } from './core/intention'
import { cityPlan } from './map/cityPlan'
import { districtPosts } from './map/districtPosts'
import { citizenMotion } from './map/citizenMotion'
import { macroScene } from './map/macroScene'
import { campOffset, campTrail, campPath, departureGate } from './map/muster'
import { along } from './map/lanes'
import { homeAt } from './core/homeGeometry'
import { cartOffset } from './map/travelMotion'
import { cartLoad } from './map/macroArt'
import { expedition, macroSpace } from './macroView'

it('海陆货单按当刻真实路段移动，跨季不提前到货，已结订单停在终点', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, macro: true })
  while (w.tick < 3) step(w)
  advancePhase(w, 12)
  const s = w.flow!.shipments[0]
  const id = s.id
  const seen = new Set<number>()
  while (w.tick <= 8 && s.status === '在途') {
    const beat = w.flow!.phase
    const at = s.cursor
    const next = nextCursor(s)
    expect(freightCursor(s, beat, beat)).toBe(at)
    expect(freightCursor(s, beat, beat + 0.5)).toBe(beat === 24 ? at : (next + at) / 2)
    expect(s.cursor).toBe(at)
    const expected = beat === 24 ? at : next
    const last = freightCursor(s, beat, beat + 1)
    expect(Math.abs(last - expected)).toBeLessThan(0.0001)
    seen.add(expected - at)
    advancePhase(w, beat === 24 ? 0 : beat + 1)
    expect(s.cursor).toBe(expected)
    if (s.status === '在途') expect(w.macro!.receipts.some((r) => r.order === id)).toBe(false)
  }
  expect(seen.has(4) && seen.has(1) && seen.has(0)).toBe(true)
  expect(s.cursor).toBe(s.route.length - 1)
  expect(freightCursor(s, 4, 4.8)).toBe(s.cursor)
  expect(w.macro!.receipts.filter((r) => r.order === id)).toHaveLength(1)
})

it('纵向和横向窄屏的全境镜头避开详情与导航，仍包括所有在住城市', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, macro: true })
  // Deliberately stretch the settlement footprint to all four corners.
  w.towns.forEach((t, i) => {
    t.x = i % 2 ? 234 : 21
    t.y = i < 2 ? 28 : 220
  })
  const scene = macroScene((t) => t)
  for (const [width, height] of [
    [306, 440],
    [376, 688],
    [802, 306],
    [860, 585],
    [1330, 580],
  ]) {
    for (const folded of [true, false]) {
      const a = macroSpace(width, height, folded)
      const { p, px, safeX, safeY } = scene.camera(w, { topic: '工业', folded }, width, height, 0)
      for (const t of w.towns) {
        const x = safeX + (t.x - p.x) * px
        const y = safeY + (t.y - p.y) * px
        expect(x).toBeGreaterThan(a.x + 12)
        expect(x).toBeLessThan(a.x + a.width - 12)
        expect(y).toBeGreaterThan(a.y + 12)
        expect(y).toBeLessThan(a.y + a.height - 12)
      }
    }
  }
})

it('市集和工业区只使用真实出勤者，同一张街网早出晚归，停摆后不派驻制造岗位', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, macro: true })
  const workers: number[] = []
  for (const tick of [1, 105, 319, 324, 329]) {
    while (w.tick < tick - 1) step(w)
    advancePhase(w, 0)
    const t = w.towns[1],
      plan = cityPlan(w, t),
      turns = exitTurns(t, tick)
    const before = encode(w)
    const posts = districtPosts(w, t, plan, turns)
    if (tick === 1) expect(posts.size).toBe(0)
    const market: number[] = [],
      mill: number[] = []
    for (const [id, { site, station }] of posts) {
      expect(turns.get(id)?.inbound).toBeDefined()
      expect(plan.open).toContain(station)
      const p = t.people.alive.find((v) => v.id === id)!
      const work = citizenMotion(w, t, plan, p, 8)
      const h = plan.hubs[site]
      expect(work.site).toBe(site)
      expect(work.label).toBe((site === 3 ? '市集 · ' : '工业区 · ') + intention(p, t).label)
      expect(p.job).toBe(site === 3 ? '贸易' : '生产')
      expect(Math.hypot(work.x - h.x, work.y - h.y)).toBeLessThan(1)
      expect(citizenMotion(w, t, plan, p, 0).site).toBe(6)
      expect(citizenMotion(w, t, plan, p, 22).site).toBe(6)
      ;(site === 3 ? market : mill).push(id)
    }
    if (tick === 105) expect(market.length).toBe(3)
    if (tick >= 319) workers.push(mill.length)
    expect(encode(w)).toEqual(before)
    step(w)
  }
  expect(workers[0]).toBeGreaterThan(workers[2])
  expect(workers[1]).toBe(0)
  expect(workers[2]).toBeGreaterThan(0)
}, 60000)

it('同城两次集结均走当时的街巷和营地小路，沿河居民只踏陆地或栈道', () => {
  for (const [seed, frames] of [
    ['AURORA-01', [168, 384]],
    ['RIVER-01', [128, 304, 344]],
    ['XIANG', [440]],
  ] as const) {
    const w = create(seed, { ...defaults, flow: true, macro: true })
    for (const tick of frames) {
      while (w.tick < tick) step(w)
      const trip = w.trips.find((r) => r.musterThrough === tick + 1)!
      const t = w.towns[trip.from],
        plan = cityPlan(w, t),
        before = encode(w)
      const post = campOffset(w, t),
        length = plan.paths.length
      const trail = campTrail(plan, post)
      expect(trail.length).toBeGreaterThan(0)
      expect(trail[0].a).toEqual(post)
      const entry = trail.at(-1)!.b
      let connected = false
      for (const segment of plan.paths)
        along(segment, 0.1, (x, y) => {
          if (Math.hypot(x - entry.x, y - entry.y) < 0.001) connected = true
        })
      expect(connected).toBe(true)
      let unpaved = 0
      for (const p of trip.people) {
        const home = homeAt(w, t, p),
          path = campPath(w, t, home)
        expect(path[0]).toEqual(home)
        expect(path).toContainEqual(entry)
        expect(path.at(-1)).toEqual(post)
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1],
            b = path[i]
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.43)
          for (let j = 1; j <= 8; j++) {
            const x = a.x + ((b.x - a.x) * j) / 8,
              y = a.y + ((b.y - a.y) * j) / 8
            if ([0, 1, 8].includes(plan.terrain(x, y)) && !plan.paved(x, y)) unpaved++
          }
        }
      }
      expect(unpaved).toBe(0)
      expect(plan.paths).toHaveLength(length)
      expect(encode(w)).toEqual(before)
    }
  }
}, 60000)

it('集结镜头从街区到营地再跟队离开，建村后保留原队伍而非显示新一轮筹备', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, macro: true })
  while (w.tick < 119) step(w)
  advancePhase(w, 22)
  const scene = macroScene((t) => t)
  const choice = { topic: '拓殖', town: 1, close: true } as const
  const t = w.towns[1]
  const camp = campOffset(w, t)
  const dist = (a: { x: number; y: number }) => Math.hypot(a.x - t.x - camp.x, a.y - t.y - camp.y)
  const view = (u: number) => scene.camera(w, choice, 1200, 680, u)
  const approach = view(22)
  expect(approach.trip).toBe(true)
  expect(dist(approach.p)).toBeGreaterThan(1)
  step(w)
  advancePhase(w, 16)
  const ready = view(16)
  expect(dist(ready.p)).toBeLessThan(0.05)
  expect(ready.px).toBeGreaterThan(approach.px)
  expect(expedition(w, t).muster).toBe(18)
  const assembled = expedition(w, t).trip!
  for (const age of [0, 9, 10, 12, 14, 18, 19]) {
    const pieces = cartLoad(assembled.kit!.wood, assembled.kit!.stone, 4, age)
    expect(pieces.crates + pieces.loose).toBe(assembled.kit!.wood)
    expect(pieces.rocks + pieces.pile).toBe(assembled.kit!.stone)
    if (age >= 14) expect(pieces.loose).toEqual(0)
  }
  expect(cartOffset(w, assembled, 17)).toBeUndefined()
  const firstStep = cartOffset(w, assembled, 17.00001)!
  expect(firstStep.x).toBeCloseTo(camp.x + 0.49, 4)
  expect(firstStep.y).toBeCloseTo(camp.y, 4)
  advancePhase(w, 24)
  const group = expedition(w, t).trip!
  const gate = departureGate(w, group)!
  expect(gate).toEqual({ point: { x: 5, y: 0 }, start: 5, end: 8 })
  expect(
    group.route.slice(0, gate.end + 1).every((cell) => w.map.tiles[cell] >= 2 && w.map.tiles[cell] !== 8),
  ).toBe(true)
  // A river or a sea inlet before the gate is an actual boarding point,
  // including cases where it is the very first step out of town.
  for (const kind of [0, 1, 8]) {
    const tiles = w.map.tiles.slice()
    const coast = { ...w, map: { ...w.map, tiles } }
    tiles[group.route[5]] = kind
    const short = departureGate(coast, group)!
    expect(short.end).toBe(4)
    expect(short.start).toBeLessThan(short.end)
    tiles[group.route[1]] = kind
    expect(departureGate(coast, group)).toBeUndefined()
  }
  expect(departureGate(w, { ...group, returning: true })).toBeUndefined()
  expect(departureGate(w, { ...group, departed: 0 })).toBeUndefined()
  // They used to backtrack through the central square before heading east.
  for (let u = 18; u <= 24; u += 0.125) expect(view(u).p.x - t.x).toBeGreaterThan(4.5)
  expect(view(24).p.y - t.y).toBeLessThan(0.6)
  advancePhase(w, 0)
  const late = view(1.99999)
  const atExit = cartOffset(w, group, 1.99999)!
  expect(atExit.x).toBeCloseTo(gate.point.x + 0.49, 4)
  expect(atExit.y).toBeCloseTo(gate.point.y, 4)
  advancePhase(w, 2)
  expect(view(2).trip).toBe(true)
  expect(view(2).p.x).toBeCloseTo(late.p.x, 4)
  expect(view(2).p.y).toBeCloseTo(late.p.y, 4)
  expect(view(2).p.x - t.x).toBe(5)
  expect(group.cursor).toBe(0)
  expect(cartOffset(w, group, 2)).toEqual({ x: 0.49, y: 0 })
  advancePhase(w, 18)
  expect(view(18).p.x - t.x).toBe(group.cursor)
  expect(group.cursor).toBe(10)
  while (w.tick < 129) step(w)
  expect(expedition(w, w.towns[4]).village).toMatchObject({ to: 4, from: 1, count: 8 })
  while (w.tick < 134) step(w)
  expect(expedition(w, w.towns[4]).village).toBeUndefined()
}, 60000)
