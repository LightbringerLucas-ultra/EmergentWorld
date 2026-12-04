import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { cpus } from 'node:os'
import { create, advancePhase, replay, step, type World } from './src/core'
import { defaults, encode, maxTick } from './src/core/rules'
import { sumGold, sumMoney, issuance } from './src/core/household'
import { tileResources } from './src/core/resources'
import { checkEco } from './src/core/economy'
const [size = '10000', n = '4000'] = process.argv.slice(2)
const start = Number(size),
  seasons = Number(n)
assert(start === 100 || start === 10000)
assert(Number.isInteger(seasons) && seasons >= 16 && seasons <= maxTick)
const w = create('AURORA-01', {
  ...defaults,
  flow: true,
  individual: process.argv.includes('--individual'),
  start,
  limit: start === 100 ? 1000 : 10000,
})
function checksum(w: World) {
  return createHash('sha256').update(JSON.stringify(w)).digest('hex')
}
function money(w: World) {
  assert.equal(sumMoney(w), start * issuance)
  assert.equal(sumGold(w), 960)
}
const round = (x: number) => Number(x.toFixed(3))
function summary(a: number[]) {
  const sorted = [...a].sort((a, b) => a - b)
  return {
    n: a.length,
    totalMs: round(a.reduce((s, n) => s + n, 0)),
    medianMs: round(sorted[Math.floor(a.length / 2)]),
    p95Ms: round(sorted[Math.ceil(a.length * 0.95) - 1]),
    maxMs: round(sorted.at(-1)!),
  }
}
console.log(
  JSON.stringify({ start, seasons, cpu: cpus()[0].model, node: process.version, platform: process.platform }),
)
const fast: number[] = []
let births = 0,
  deaths = 0,
  pop = start,
  maxRSS = 0,
  peakShipments = 0
let late: World | undefined
for (let i = 0; i < seasons; i++) {
  if (i === seasons - 8) late = structuredClone(w)
  const clock = performance.now()
  step(w)
  fast.push(performance.now() - clock)
  assert.equal(w.flow!.phase, 24)
  money(w)
  for (const s of w.life!.totals) {
    births += s.births
    deaths += s.deaths
  }
  const towns = w.orbit.colony ? w.towns.concat(w.orbit.colony) : w.towns
  const teams = [...w.trips, ...w.orbit.flights]
  pop = towns.reduce((n, t) => n + t.pop, 0) + teams.reduce((n, g) => n + g.people.length, 0)
  assert(pop <= w.setup.limit)
  assert.equal(pop, start + births - deaths)
  for (const a of w.landUse ?? []) {
    if (a.phase) assert.equal(a.phase, '入库')
    for (const v of tileResources(w, a.tile)) {
      assert(v.after >= 0 && v.after <= v.max)
      assert.equal(v.before + v.grew - v.taken, v.after)
    }
  }
  peakShipments = Math.max(peakShipments, w.flow!.shipments.length)
  if ((i + 1) % 32 === 0 || i + 1 === seasons) {
    for (const t of w.towns) checkEco(w, t)
    maxRSS = Math.max(maxRSS, process.memoryUsage().rss / 1024 ** 2)
  }
}
const sha256 = checksum(w)
console.log(
  JSON.stringify({
    fast: summary(fast),
    pop,
    births,
    deaths,
    peakShipments,
    resourceCells: Object.keys(w.flow!.resources).length,
    maxSampledMiB: round(maxRSS),
    sha256,
  }),
)

// Distinguish the season-opening forecast from actual clock transitions.
// Only time advancePhase; comparisons, hashing and assertions are excluded.
function walk(s: World) {
  const open: number[] = [],
    clocks: number[] = [],
    all: number[] = []
  for (let i = 0; i < 8; i++) {
    const begin = performance.now()
    advancePhase(s, 0)
    let duration = performance.now() - begin
    open.push(duration)
    const plan = s.flow!.plan!
    for (let j = 1; j <= 24; j++) {
      const clock = performance.now()
      advancePhase(s, j)
      const ms = performance.now() - clock
      duration += ms
      clocks.push(ms)
      money(s)
    }
    all.push(duration)
    assert.deepEqual(s.life, plan)
  }
  console.log(
    JSON.stringify({
      throughSeason: s.tick,
      opening: summary(open),
      eachTick: summary(clocks),
      wholeSeason: summary(all),
    }),
  )
}
const early = create(w.seed, w.setup)
walk(early)
assert.equal(checksum(early), checksum(replay(encode(early))))
walk(late!)
assert.equal(checksum(late!), sha256)
const file = encode(w),
  clock = performance.now()
const restored = replay(file)
const ms = performance.now() - clock
assert.equal(checksum(restored), sha256)
console.log(
  JSON.stringify({
    replayMs: round(ms),
    recordBytes: Buffer.byteLength(JSON.stringify(file)),
    processPeakMiB: round(process.resourceUsage().maxRSS / 1024),
    verified: true,
  }),
)
