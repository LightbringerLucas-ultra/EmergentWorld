// npm run bench:macro [-- --survey | --long | --large]
// No rendering or browser timing. These runs perform no player actions.
import { strict as assert } from 'node:assert'
import { cpus, platform, release } from 'node:os'
import { create, step, replay, type World } from './src/core'
import { defaults, encode } from './src/core/rules'
import { sumMoney, sumGold } from './src/core/household'
import { checkEco, unitLimit } from './src/core/economy'
import { recordedPath, tradeBook } from './src/core/macro'

const seeds = [
  'AURORA-01',
  'RIVER-01',
  'NORTH-7',
  'LUCAS',
  'LOTUS',
  'JADE',
  'COAST-06',
  'XIANG',
  'TIDE-89',
  'SEA-33',
  'DAWN',
  'HARBOR',
  'SAND',
  'WOOD',
  'SKY',
  'DELTA',
  ...Array.from({ length: 8 }, (_, i) => 'LUCAS-' + (i + 16)),
]
const startWorld = (seed: string, macro: boolean, large = false) =>
  create(seed, {
    ...defaults,
    flow: true,
    urban: true,
    ...(macro ? { macro: true } : {}),
    ...(large ? { start: 10000, limit: 10000 as const } : {}),
  })
const cash = (w: World) => [sumMoney(w), sumGold(w)]
const bytes = (x: unknown) => Buffer.byteLength(JSON.stringify(x))
const at = (w: World) => w.seed + ' @ ' + w.tick

function audit(w: World, money: number[]) {
  assert.deepEqual(cash(w), money, '双币 ' + at(w))
  assert.equal(w.actions.length, 0)
  const ids = new Set<number>()
  function occupant(p: { id: number }) {
    assert(!ids.has(p.id), '居民重复 ' + at(w))
    ids.add(p.id)
  }
  for (const t of w.towns) {
    assert.equal(t.people.alive.length, t.pop)
    t.people.alive.forEach(occupant)
    checkEco(w, t)
    const b = t.people.budget
    if (b.tick === w.tick) {
      assert.equal(b.before + b.dues + b.bought + b.grant - b.paid - b.relief, b.after, '公账 ' + at(w))
    }
    const g = w.macro?.grids[t.id]
    if (!g) continue
    assert(g.active >= 0 && g.active <= g.demand && g.demand <= unitLimit)
    assert.equal(g.steps.at(-1), g.active * 100 + g.demand)
    assert(g.steps.length <= 16 && g.generated.length === g.steps.length)
    const paid = g.wages?.tick === w.tick ? g.wages.amount : 0
    const buffer = g.retained?.tick === w.tick ? g.retained.amount : 0
    if (paid || buffer) {
      assert.equal(b.tick, w.tick)
      assert(paid <= Math.min(12, Math.floor(b.dues / 50)))
      assert(buffer + paid <= Math.min(48, Math.floor(b.dues / 25)))
    }
  }
  for (const r of w.trips) r.people.forEach(occupant)
  w.orbit.colony?.people.alive.forEach(occupant)
  for (const r of w.orbit.flights) r.people.forEach(occupant)
  assert(ids.size <= w.setup.limit, '人口上限 ' + at(w))
  const m = w.macro
  if (m) {
    assert(m.notes.length <= 72)
    assert(new Set(m.receipts.map((r) => r.order)).size === m.receipts.length)
    for (const r of m.receipts) {
      assert(r.tick > w.tick - 64 && r.tick <= w.tick && r.n > 0 && r.gold > 0)
      if (r.tick !== w.tick) continue
      const to = w.towns[r.to]
      const cells = recordedPath(w, r)
      assert.equal(cells.at(-1), to.y * w.map.width + to.x, '货路终点 ' + at(w))
    }
    if (w.tick % 4 === 0) {
      const b = tradeBook(w)
      const imports = b.cities.reduce((n, c) => n + c.imports, 0)
      assert.equal(
        imports,
        b.cities.reduce((n, c) => n + c.exports, 0),
      )
      assert.equal(
        imports,
        m.receipts.reduce((n, r) => n + (r.tick > w.tick - 32 ? r.n : 0), 0),
      )
    }
  }
  return ids.size
}

function survey(seed: string, macro: boolean, n: number, checkReplay = false, large = false) {
  const w = startWorld(seed, macro, large),
    money = cash(w)
  const stages: Record<string, number> = {}
  const groups: { tick: number; from: number; people: number; origin: number; food: number }[] = []
  let slots = 0,
    used = 0,
    simultaneous = 0
  let producing = 0,
    equipped = 0,
    people = 0,
    peakReceipts = 0,
    deliveries = 0,
    disputes = 0,
    starts = 0,
    landed = 0
  for (let j = 0; j < n; j++) {
    step(w)
    people = audit(w, money)
    for (const t of w.towns) {
      if (t.machines) equipped++
      if (t.eco.active) producing++
    }
    const m = w.macro
    if (m) {
      const grids = w.towns.filter((t) => t.pop).map((t) => m.grids[t.id])
      let full = false,
        dark = false
      for (const g of grids) {
        if (!g?.demand) continue
        used += g.active
        slots += g.demand
        if (g.active === g.demand) full = true
        if (g.lost >= 2) dark = true
      }
      if (full && dark) simultaneous++
      for (const trip of w.trips) {
        if (trip.musterThrough !== w.tick + 1 || trip.returning) continue
        const t = w.towns[trip.from]
        groups.push({
          tick: w.tick,
          from: trip.from,
          people: trip.people.length,
          origin: t.pop + trip.people.length,
          food: trip.food,
        })
      }
      peakReceipts = Math.max(peakReceipts, m.receipts.length)
      for (const e of m.notes) {
        if (e.tick === w.tick) stages[e.stage] = (stages[e.stage] ?? 0) + 1
      }
      for (const r of m.receipts) if (r.tick === w.tick) deliveries++
    }
    for (const e of w.events) {
      if (e.tick !== w.tick) continue
      if (e.kind === '外交' && e.text.includes('发生边境争端')) disputes++
      if (e.kind === '战事' && e.text.includes('开始动员')) starts++
    }
    for (const m of w.moves) if (m.tick === w.tick && m.found) landed++
  }
  const file = encode(w)
  if (checkReplay) assert.deepEqual(encode(replay(file)), file)
  const row = {
    seed,
    macro,
    n,
    population: w.setup.start,
    people,
    towns: w.towns.length,
    producing,
    equipped,
    ...(macro ? { used, slots, simultaneous, groups } : {}),
    landed,
    disputes,
    starts,
    peakReceipts,
    deliveries,
    stages,
    extraBytes: w.macro ? bytes(w.macro) : 0,
    fileBytes: bytes(file),
    digest: file.digest,
  }
  console.log('row', JSON.stringify(row))
  return row
}

function measure(seed: string, macro: boolean, n: number, large: boolean) {
  const w = startWorld(seed, macro, large),
    money = cash(w)
  const start = performance.now()
  for (let j = 0; j < n; j++) step(w)
  const ms = performance.now() - start
  const people = audit(w, money)
  return {
    seed,
    macro,
    seasons: n,
    population: w.setup.start,
    people,
    ms: Math.round(ms),
    fileBytes: bytes(encode(w)),
    extraBytes: w.macro ? bytes(w.macro) : 0,
  }
}
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
console.log(process.version, platform(), release(), cpus()[0].model)
if (process.argv.includes('--survey')) {
  const n = 480
  for (const seed of seeds) {
    survey(seed, false, n)
    survey(seed, true, n)
  }
} else if (process.argv.includes('--long')) {
  for (const seed of ['AURORA-01', 'XIANG', 'LUCAS']) survey(seed, true, 3000, true)
} else if (process.argv.includes('--large')) {
  for (const seed of ['AURORA-01', 'LUCAS']) survey(seed, true, 480, true, true)
} else {
  for (const flag of [false, true]) measure(seeds[0], flag, 360, false)
  for (const large of [false, true]) {
    const rows: ReturnType<typeof measure>[] = []
    for (let i = 0; i < 5; i++) {
      for (const flag of [i % 2 === 1, i % 2 === 0]) {
        const row = measure(seeds[0], flag, large ? 24 : 480, large)
        console.log('timing', JSON.stringify(row))
        rows.push(row)
      }
    }
    console.log(
      'median',
      JSON.stringify(
        [false, true].map((macro) => {
          const group = rows.filter((r) => r.macro === macro)
          return { ...group[0], ms: median(group.map((r) => r.ms)) }
        }),
      ),
    )
  }
}
