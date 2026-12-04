import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpus } from 'node:os'
import { create, intervene, replay, step } from './src/core'
import { defaults, encode, maxTick } from './src/core/rules'
import { checkEco } from './src/core/economy'
import { issuance, sumGold, sumMoney } from './src/core/household'
import { paymentLimits } from './src/core/lifeEvents'

const [population = '100', duration, mode = 'living'] = process.argv.slice(2)
const start = Number(population)
const seasons = Number(duration ?? (start === 100 ? 40000 : 4000))
assert(start === 100 || start === 10000)
assert(Number.isInteger(seasons) && seasons > 0 && seasons <= maxTick)
assert(mode === 'living' || mode === 'progressive')
const living = mode === 'living',
  limit = start === 100 ? 1000 : 10000
const r = (n: number) => Number(n.toFixed(2))
const env = {
  node: process.version,
  platform: process.platform,
  cpu: cpus()[0].model,
  mode,
  start,
  limit,
  seasons,
}
console.log(JSON.stringify(env))
const initial = performance.now()
const w = create('AURORA-01', { ...defaults, start, limit, progressive: true, living })
const created = performance.now()
intervene(w, { town: 0, power: '争端', target: 2 })
intervene(w, { town: 0, power: '断交', target: 2 })
intervene(w, { town: 0, power: '造山', x: 54, y: 110 })
let pop = start,
  peak = pop,
  births = 0,
  deaths = 0,
  payments = 0,
  work = 0
let maxWork = 0,
  maxPayments = 0,
  peakMiB = 0
const timings: number[] = []
const begin = performance.now()
for (let i = 1; i <= seasons; i++) {
  const a = performance.now()
  step(w)
  timings.push(performance.now() - a)
  const towns = w.orbit.colony ? [...w.towns, w.orbit.colony] : w.towns
  const away = [...w.trips, ...w.orbit.flights].map((x) => x.people)
  const rosters = [...towns.map((t) => t.people.alive), ...away]
  pop = rosters.reduce((s, a) => s + a.length, 0)
  peak = Math.max(peak, pop)
  assert(pop <= limit)
  for (const t of towns) {
    assert(t.pop === t.people.alive.length)
    assert(
      t.pop ===
        (t.origin < 0 ? t.settlers : 0) +
          t.arrivals -
          t.departures +
          t.people.births -
          t.people.losses +
          t.roadDeaths,
    )
    if (t.eco.fish) assert(t.eco.fish.stock >= 0 && t.eco.fish.stock <= t.eco.fish.max)
  }
  for (const trip of w.trips) assert(trip.stored + trip.supply - trip.ate === trip.food)
  assert.equal(sumMoney(w), start * issuance)
  assert.equal(sumGold(w), 960)
  if (living) {
    const life = w.life!
    assert.equal(life.tick, i)
    let kept = 0
    for (const t of life.totals) {
      births += t.births
      deaths += t.deaths
      payments += t.payments
      t.kept.forEach((n, j) => {
        assert(n <= paymentLimits[j])
        kept += n
      })
    }
    assert.equal(kept, life.payments.length)
    assert.equal(start + births - deaths, pop)
    maxPayments = Math.max(maxPayments, kept)
    maxWork = Math.max(maxWork, w.landUse!.length)
    const used = new Set<number>()
    for (const x of w.landUse!) {
      assert(x.tick === i && x.amount > 0 && x.route.includes(x.tile))
      if (x.person !== undefined) {
        assert(!used.has(x.person))
        used.add(x.person)
      }
      work++
    }
  }
  if (i % 32 === 0 || i === seasons) {
    peakMiB = Math.max(peakMiB, process.memoryUsage().rss / 1024 ** 2)
    for (const t of w.towns) checkEco(w, t)
    const all = new Set<number>()
    for (const pool of rosters) for (const p of pool) all.add(p.id)
    assert.equal(all.size, pop)
  }
}
const end = performance.now()
const hist = [...w.history, ...Object.values(w.sources)]
const ids = new Set(hist.map((e) => e.id))
for (const e of hist) for (const id of e.parents) assert(ids.has(id) && id < e.id)
const describe = (dur: number[]) => {
  const d = [...dur].sort((a, b) => a - b)
  return {
    sumMs: r(d.reduce((a, b) => a + b, 0)),
    medianMs: r(d[Math.floor(d.length / 2)]),
    p95Ms: r(d[Math.floor(d.length * 0.95)]),
    maxMs: r(d.at(-1)!),
  }
}
console.log(
  JSON.stringify({
    creationMs: r(created - initial),
    runWithChecksMs: r(end - begin),
    first3Ms: timings.slice(0, 3).map(r),
    first400: describe(timings.slice(0, 400)),
    all: describe(timings),
    peakSampledMiB: r(peakMiB),
    pop,
    peak,
    towns: w.towns.length,
    colony: w.orbit.colony?.pop ?? 0,
    gold: sumGold(w),
    copper: sumMoney(w),
    ...(living ? { births, deaths, payments, maxPayments, work, maxWork } : {}),
    history: w.history.length,
    turns: w.history.filter((e) => e.kind === '交锋').length,
  }),
)
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const file = JSON.stringify(encode(w))
const sha = digest(JSON.stringify(w))
const read = performance.now()
const restored = replay(JSON.parse(file))
const replayMs = r(performance.now() - read)
assert.equal(digest(JSON.stringify(restored)), sha)
console.log(
  JSON.stringify({
    replayMs,
    recordBytes: Buffer.byteLength(file),
    snapshotBytes: Buffer.byteLength(JSON.stringify(w)),
    sha256: sha,
    processPeakMiB: r(process.resourceUsage().maxRSS / 1024),
  }),
)
