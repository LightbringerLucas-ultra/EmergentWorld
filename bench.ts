import { sumMoney, issuance } from './src/core/people'
import { cpus } from 'node:os'
import * as current from './src/core'
import * as previous from './src/v13'
import { encode as encodeV13 } from './src/v13/rules'
import { sumGold } from './src/core/household'
import { encode as encodeCurrent, defaults } from './src/core/rules'
import { checkEco } from './src/core/economy'
import { strict as assert } from 'node:assert'
const old = process.env.V13 === '1'
const { create, step, replay, intervene } = old ? (previous as unknown as typeof current) : current
const encode = old ? (encodeV13 as unknown as typeof encodeCurrent) : encodeCurrent
const ms = (n: number) => +n.toFixed(2)
console.log(process.version, process.platform, cpus()[0].model)
for (const limit of [1000, 10000] as const) {
  const start = limit === 1000 ? 100 : 10000
  const begin = performance.now()
  const w = create('AURORA-01', { ...defaults, limit, start })
  const gen = performance.now()
  if (process.env.WAR === '1') {
    intervene(w, { town: 0, power: '争端', target: 1 })
    intervene(w, { town: 0, power: '断交', target: 1 })
  }
  const years = Number(process.env.YEARS || 3000)
  const costs: number[] = []
  let max = 0
  let peakRunMiB = 0,
    peakHeapMiB = 0
  const stages = [0, 0, 0, 0, 0]
  for (let i = 0; i < years * 4; i++) {
    const tick = performance.now()
    step(w)
    costs.push(performance.now() - tick)
    const flights = w.orbit?.flights ?? []
    const travelers =
      w.trips.reduce((n, r) => n + r.people.length, 0) + flights.reduce((s, f) => s + f.people.length, 0)
    const towns = w.orbit?.colony ? [...w.towns, w.orbit.colony] : w.towns
    for (const f of flights) {
      assert(f.due > w.tick)
      assert.equal(f.food, f.people.length * (f.due - w.tick + 2))
    }
    for (const r of w.trips) assert.equal(r.stored + r.supply - r.ate, r.food)
    max = Math.max(
      max,
      towns.reduce((n, t) => n + t.pop, travelers),
    )
    for (const t of towns) {
      if (t.era && !stages[t.era]) stages[t.era] = w.tick
      assert.equal(t.pop, t.people.alive.length)
    }
    assert(max <= limit)
    assert.equal(sumMoney(w), start * issuance)
    assert.equal(sumGold(w), 960)
    assert.equal(
      towns.reduce((s, t) => s + t.arrivals - t.departures + t.roadDeaths, travelers),
      0,
    )
    for (const t of towns) {
      assert.equal(
        t.pop,
        (t.origin < 0 ? t.settlers : 0) +
          t.arrivals -
          t.departures +
          t.people.births -
          t.people.losses +
          t.roadDeaths,
      )
      if (t.pop && t !== w.orbit?.colony) {
        const seat = w.towns[t.polity.nation]
        assert(seat.pop && seat.polity.nation === seat.id)
      }
    }
    if (i % 100 === 0 || i + 1 === years * 4) {
      for (const t of w.towns) checkEco(w, t)
      const ids = new Set<number>()
      for (const roster of [
        ...towns.map((t) => t.people.alive),
        ...w.trips.map((r) => r.people),
        ...flights.map((f) => f.people),
      ])
        for (const p of roster) {
          assert(!ids.has(p.id))
          ids.add(p.id)
        }
      const mem = process.memoryUsage()
      peakRunMiB = Math.max(peakRunMiB, mem.rss / 1024 ** 2)
      peakHeapMiB = Math.max(peakHeapMiB, mem.heapUsed / 1024 ** 2)
    }
  }
  const end = performance.now()
  const file = encode(w)
  const saved = performance.now()
  const rebuilt = replay(JSON.parse(JSON.stringify(file)))
  const loaded = performance.now()
  assert.deepEqual(rebuilt, w)
  const ids = new Set([...w.history, ...Object.values(w.sources)].map((e) => e.id))
  for (const e of [...w.history, ...Object.values(w.sources)])
    for (const id of e.parents) assert(ids.has(id) && id < e.id)
  costs.sort((a, b) => a - b)
  const totals = (key: 'pop' | 'machines' | 'food') => w.towns.reduce((s, t) => s + t[key], 0)
  const count: Record<string, number> = {}
  for (const e of w.history) count[e.kind] = (count[e.kind] || 0) + 1
  console.log(
    JSON.stringify({
      limit,
      start,
      max,
      years,
      firstTickByEra: stages,
      towns: w.towns.length,
      nations: new Set(w.towns.filter((t) => t.pop).map((t) => t.polity.nation)).size,
      travelers: w.trips.reduce((s, r) => s + r.people.length, 0),
      losses: w.towns.reduce((s, t) => s + t.roadDeaths, 0),
      polls: w.polls.length,
      rejected: w.polls.filter((p) => !p.passed).length,
      copper: sumMoney(w),
      gold: sumGold(w),
      colony: w.orbit?.colony?.pop ?? 0,
      flightPeople: w.orbit?.flights.reduce((s, f) => s + f.people.length, 0) ?? 0,
      wars: w.history.filter((e) => e.kind === '战事').length,
      peakRunMiB: ms(peakRunMiB),
      peakHeapMiB: ms(peakHeapMiB),
      peakProcessMiB: ms(process.resourceUsage().maxRSS / 1024),
      firstSettlement: w.history.find((e) => e.kind === '拓殖')?.tick,
      firstSplit: w.history.find((e) => e.kind === '分裂')?.tick,
      migrants: w.towns.reduce((s, t) => s + t.arrivals, 0),
      generationMs: ms(gen - begin),
      runMs: ms(end - gen),
      medianSeasonMs: ms(costs[Math.floor(costs.length * 0.5)]),
      p95SeasonMs: ms(costs[Math.floor(costs.length * 0.95)]),
      encodeMs: ms(saved - end),
      replayMs: ms(loaded - saved),
      snapshotsBytes: Buffer.byteLength(JSON.stringify(w)),
      recordBytes: Buffer.byteLength(JSON.stringify(file)),
      digest: file.digest,
      pop:
        totals('pop') +
        (w.orbit?.colony?.pop ?? 0) +
        (w.orbit?.flights.reduce((s, f) => s + f.people.length, 0) ?? 0) +
        w.trips.reduce((s, r) => s + r.people.length, 0),
      machines: totals('machines'),
      food: totals('food'),
      milestones: count,
    }),
  )
}
