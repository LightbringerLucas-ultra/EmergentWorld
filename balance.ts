import { create, step, type Setup, type World } from './src/core'
import { defaults } from './src/core/rules'
import { sumMoney } from './src/core/household'

// Run sequentially. One JSON record per 4,000-season window, no world files.
const length = 4000
const seeds = ['AURORA-01', 'RIVER-02']
function check(ok: boolean, reason: string) {
  if (!ok) throw Error(reason)
}
function institutions(w: World) {
  const count = (field: 'borrowed' | 'defaults') => w.towns.reduce((s, t) => s + t.eco[field], 0)
  return { loans: count('borrowed'), defaults: count('defaults') }
}
function run(seed: string, options: Setup, windows = 1) {
  const w = create(seed, options)
  const first: [number | null, number | null, number | null, number | null] = [null, null, null, null]
  const copper = sumMoney(w)
  for (let period = 1; period <= windows; period++) {
    const start = institutions(w),
      hist = w.history.length,
      polls = w.polls.length
    let demand = 0,
      short = 0,
      waste = 0,
      crops = 0,
      starved = 0,
      roads = 0,
      born = 0,
      dead = 0,
      deals = 0,
      cloth = 0
    let pSum = 0,
      pMin = Infinity,
      pMax = 0,
      future = 0,
      mach = 0,
      active = 0,
      topTwo = 0,
      idleCash = 0,
      cityYears = 0,
      states = 0,
      largest = 0,
      united = 0
    const before = w.towns.map((t) => ({ births: t.people.births, losses: t.people.losses }))
    for (let i = 0; i < length; i++) {
      const cities = w.towns.length
      step(w)
      let receipts = 0
      // Read the ledger before spring relief/relocation can obscure a shortfall.
      for (let j = w.events.length - 1; j >= 0 && w.events[j].tick === w.tick; j--) {
        const e = w.events[j]
        if (e.kind === '收支') {
          receipts++
          const match = /缺粮 (\d+)/.exec(e.text)
          if (match) short += Number(match[1])
          const spills = /溢仓 (\d+)/.exec(e.cause)
          if (!spills) throw Error('changed grain ledger format')
          waste += Number(spills[1])
        }
        if (e.kind === '贸易') {
          deals++
          if (e.text.includes('合织帆材')) cloth++
        }
      }
      check(receipts === cities, 'seasonal ledgers lost')
      let cash = 0,
        pop = 0
      for (const r of w.trips) {
        cash += r.cash
        pop += r.people.length
      }
      for (const t of w.towns) {
        cash += t.eco.cash
        pop += t.pop
        demand += t.need
        crops += t.harvest
        for (let e = 0; e < t.era; e++) first[e] ??= w.tick
        const d = t.people.dead
        for (let j = d.length - 1; j >= 0 && d[j].tick === w.tick; j--) {
          if (d[j].cause === '饥饿') starved++
          if (d[j].cause.startsWith('旅途')) roads++
        }
      }
      check(cash === 960 && pop <= options.limit, 'cash or population cap')
      if (w.tick % 40 === 0) check(sumMoney(w) === copper, 'copper not conserved')
      if (w.tick % 4) continue
      const group = new Map<number, number>()
      for (const t of w.towns)
        if (t.pop) group.set(t.polity.nation, (group.get(t.polity.nation) ?? 0) + t.pop)
      if (group.size === 1) united++
      // Last 100 spring snapshots of each 1,000-year window.
      if (i < length - 400) continue
      states += group.size
      largest += Math.max(0, ...group.values()) / Math.max(1, pop)
      pSum += pop
      pMin = Math.min(pMin, pop)
      pMax = Math.max(pMax, pop)
      for (const t of w.towns) {
        if (t.era === 4) future += t.pop
        mach += t.machines
        active += t.eco.active
        if (t.pop) {
          cityYears++
          if (!t.eco.cash) idleCash++
        }
      }
      const coins = w.towns.map((t) => t.eco.cash).sort((a, b) => b - a)
      topTwo += coins[0] + coins[1]
    }
    for (const t of w.towns) {
      born += t.people.births - (before[t.id]?.births ?? 0)
      dead += t.people.losses - (before[t.id]?.losses ?? 0)
    }
    const events = w.history.slice(hist)
    const count = (kind: string) => events.filter((e) => e.kind === kind).length
    const end = institutions(w)
    const pct = (a: number, b: number) => (b ? Number(((100 * a) / b).toFixed(3)) : null)
    console.log(
      JSON.stringify({
        run: windows > 1 ? 'long' : 'matrix',
        seed,
        pace: options.pace ?? 1,
        climate: options.climate,
        magic: options.magic,
        tick: w.tick,
        first,
        cities: w.towns.length,
        pMean: pSum / 100,
        pMin,
        pMax,
        futurePct: pct(future, pSum),
        machines: mach / 100,
        activePct: pct(active, mach),
        foodShortPct: pct(short, demand),
        wastePct: pct(waste, crops),
        short,
        demand,
        waste,
        crops,
        born,
        dead,
        starved,
        roads,
        topTwoPct: pct(topTwo, 96000),
        noCashPct: pct(idleCash, cityYears),
        deals,
        cloth,
        loans: end.loans - start.loans,
        defaults: end.defaults - start.defaults,
        countries: states / 100,
        largestPct: pct(largest, 100),
        unitedYears: united,
        annex: events.filter((e) => ['建国', '扩张'].includes(e.kind) && e.text.includes('归附')).length,
        splits: count('分裂'),
        capitals: count('迁都'),
        polls: w.polls.length - polls,
        votesWon: w.polls.slice(polls).filter((p) => p.passed).length,
        departures: count('出发'),
        sea: count('渡海'),
        back: count('返程'),
        check: [w.rng, w.nextId],
      }),
    )
  }
}
const only = process.argv[2]
if (!only || only === '--matrix') {
  for (const seed of seeds)
    for (const pace of [1, 20, 80] as const)
      for (const climate of ['温和', '严酷'] as const)
        for (const magic of [true, false]) run(seed, { ...defaults, pace, climate, magic })
}
if (!only || only === '--long') run(seeds[0], defaults, 10)
if (!only || only === '--epic') {
  for (const magic of [true, false]) {
    const w = create(seeds[0], { ...defaults, pace: 80, magic })
    while (w.tick < 12000 && w.towns.every((t) => t.era < 4)) step(w)
    const pioneer = w.towns.find((t) => t.era === 4)
    console.log(
      JSON.stringify({ run: 'epic', seed: w.seed, magic, tick: w.tick, pioneer: pioneer?.name ?? null }),
    )
  }
}
if (only && !['--matrix', '--long', '--epic'].includes(only)) throw Error('未知参数')
