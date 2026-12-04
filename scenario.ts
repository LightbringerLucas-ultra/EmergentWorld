import { create, step, intervene, replay, type World } from './src/core'
import { encode, recipe, defaults } from './src/core/rules'
import { writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { join } from 'node:path'
const out = process.argv[2]
const index: Record<string, unknown> = {}
const backup = (w: World, name: string) => {
  const file = JSON.stringify(encode(w))
  assert.deepEqual(replay(JSON.parse(file)), w)
  index[name] = JSON.parse(file)
  console.log(name, w.tick, JSON.parse(file).digest)
  if (out) writeFileSync(join(out, name + '-2.0.json'), file)
}
const w = create()
let left = false,
  sailing = false,
  approved = false,
  denied = false,
  bought = false
for (let i = 0; i < 4000; i++) {
  step(w)
  if (w.orbit.flights[0]?.people.length && !index['星际移民']) backup(w, '星际移民')
  if (w.orbit.poll?.tick === w.tick && !index['晨星公投']) backup(w, '晨星公投')
  if (w.industry.cities[0].orders.length && !index['主街订单']) {
    backup(w, '主街订单')
    const fork = replay(encode(w))
    intervene(fork, { town: 0, power: '阻路', target: fork.industry.cities[0].road[2] })
    backup(fork, '货运受阻')
  }
  const r = w.trips[0]
  if (!left && r) {
    left = true
    console.log('FIRST TRIP', r.departed, r.reason)
    backup(w, '旅团出发')
  }
  if (!sailing && r?.mode === '渡海') {
    sailing = true
    console.log('SEA', w.tick, r.leaderName, r.note, r.seaSteps, r.people.length)
    backup(w, '渡海途中')
    const pair = [structuredClone(w), structuredClone(w)]
    intervene(pair[1], { town: r.from, power: '援粮', target: r.id })
    for (const branch of pair) {
      while (branch.trips.some((q) => q.id === r.id) && branch.tick < w.tick + 80) step(branch)
      const m = branch.moves.find((q) => q.departure === r.id)
      console.log('ARRIVAL', branch.actions.length, branch.tick, m?.reason)
      assert(m)
    }
  }
  if (!bought && r?.mode === '补给') {
    bought = true
    console.log('FIRST CAMP', w.tick, r.note)
    backup(w, '沿途补给')
  }
  for (const p of w.polls.filter((q) => q.tick === w.tick)) {
    if ((p.passed && !approved) || (!p.passed && !denied)) {
      const label = p.passed ? '独立' : '留国'
      if (p.passed) approved = true
      else denied = true
      const dissent = p.votes?.find((v) =>
        p.votes?.some((u) => v.household === u.household && v.score > 0 !== u.score > 0),
      )
      console.log(
        label,
        w.tick,
        w.towns[p.town].name,
        w.towns[p.seat].name,
        w.towns[p.head].name,
        p.yes,
        p.no,
        p.families,
        p.common,
        '分歧户号',
        dissent?.household,
      )
      if (p.passed) backup(replay(recipe(w), w.tick - 1), '独立公投前夕')
      else backup(w, '逐户选票')
    }
  }
  if (approved && denied && sailing && bought && index['晨星公投']) break
}
assert(left && sailing && approved && denied && bought)
const x = create()
for (const power of ['隔离', '断源'] as const) intervene(x, { town: 0, power, target: 70 })
for (let j = 0; j < 100; j++) step(x)
backup(x, '草蛾分化')
const y = create()
for (let j = 0; j < 2; j++) intervene(y, { town: 0, power: '迁入' })
intervene(y, { town: 0, power: '争端', target: 1 })
backup(y, '边境危机')
intervene(y, { town: 0, power: '断交', target: 1 })
for (let j = 0; j < 20; j++) step(y)
backup(y, '停战重建')
const arc = create('AURORA-01', { ...defaults, drive: '灵航' })
while (!arc.orbit.flights.length && arc.tick < 400) step(arc)
assert.equal(arc.orbit.mode, '灵航')
backup(arc, '灵航移民')
const rival = create('AURORA-01', { ...defaults, rivalry: true })
for (let j = 0; j < 52; j++) step(rival)
backup(rival, '资源争夺')
const collapse = create('RIVER-02', { ...defaults, pace: 80, magic: false, climate: '严酷', rivalry: true })
for (const [name, tick, pop] of [
  ['饥荒前夕', 232, 387],
  ['饥荒谷底', 266, 42],
  ['人口复苏', 594, 390],
] as const) {
  while (collapse.tick < tick) step(collapse)
  assert.equal(
    collapse.towns.reduce((a, t) => a + t.pop, 0) + collapse.trips.reduce((a, r) => a + r.people.length, 0),
    pop,
  )
  backup(collapse, name)
}
if (process.argv.includes('--index')) writeFileSync('src/samples.json', JSON.stringify(index))
if (process.argv.includes('--survey'))
  for (const seed of ['AURORA-01', 'RIVER-02', 'HILL-03', 'COAST-04', 'BASIN-05', 'ASH-06']) {
    for (const climate of ['温和', '严酷'] as const) {
      const w = create(seed, { ...defaults, climate })
      for (let i = 0; i < 1200; i++) step(w)
      console.log(
        seed,
        climate,
        JSON.stringify({
          towns: w.towns.filter((t) => t.pop).length,
          sites: w.towns.length,
          pop: w.towns.reduce(
            (n, t) => n + t.pop,
            w.trips.reduce((n, r) => n + r.people.length, 0) +
              (w.orbit.colony?.pop ?? 0) +
              w.orbit.flights.reduce((n, r) => n + r.people.length, 0),
          ),
          sea: w.history.filter((e) => e.kind === '渡海').length,
          departed: w.towns.reduce((n, t) => n + t.departures, 0),
          lost: w.towns.reduce((n, t) => n + t.roadDeaths, 0),
          votes: w.polls.length,
          yes: w.polls.filter((p) => p.passed).length,
          highestEra: Math.max(...w.towns.map((t) => t.era)),
        }),
      )
    }
  }
