import { sumMoney, issuance } from './src/core/people'
import { cpus } from 'node:os'
import { create, step, replay } from './src/core'
import { encode, defaults } from './src/core/rules'
import { checkEco } from './src/core/economy'
import { strict as assert } from 'node:assert'
const ms = (n: number) => +n.toFixed(2)
console.log(process.version, process.platform, cpus()[0].model)
for (const limit of [1000, 10000] as const) {
  const start = limit === 1000 ? 100 : 10000
  const begin = performance.now()
  const w = create('AURORA-01', { ...defaults, limit, start })
  const gen = performance.now()
  const years = Number(process.env.YEARS || 3000)
  const costs: number[] = []
  let max = 0
  const stages = [0, 0, 0, 0, 0]
  for (let i = 0; i < years * 4; i++) {
    const tick = performance.now()
    step(w)
    costs.push(performance.now() - tick)
    const travelers = w.trips.reduce((n, r) => n + r.people.length, 0)
    for (const r of w.trips) assert.equal(r.stored + r.supply - r.ate, r.food)
    max = Math.max(
      max,
      w.towns.reduce((n, t) => n + t.pop, travelers),
    )
    for (const t of w.towns) {
      if (t.era && !stages[t.era]) stages[t.era] = w.tick
      assert.equal(t.pop, t.people.alive.length)
    }
    assert(max <= limit)
    assert.equal(sumMoney(w), start * issuance)
    assert.equal(
      w.towns.reduce(
        (s, t) => s + t.eco.cash,
        w.trips.reduce((s, r) => s + r.cash, 0),
      ),
      960,
    )
    assert.equal(
      w.towns.reduce((s, t) => s + t.arrivals - t.departures + t.roadDeaths, travelers),
      0,
    )
    for (const t of w.towns) {
      assert.equal(
        t.pop,
        (t.origin < 0 ? t.settlers : 0) +
          t.arrivals -
          t.departures +
          t.people.births -
          t.people.losses +
          t.roadDeaths,
      )
      if (t.pop) {
        const seat = w.towns[t.polity.nation]
        assert(seat.pop && seat.polity.nation === seat.id)
      }
    }
    if (i % 100 === 0) for (const t of w.towns) checkEco(w, t)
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
      pop: totals('pop'),
      machines: totals('machines'),
      food: totals('food'),
      milestones: count,
    }),
  )
}
