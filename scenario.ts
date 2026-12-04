import { create, step, intervene, replay, type World } from './src/core'
import { encode, recipe, defaults } from './src/core/rules'
import { writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { join } from 'node:path'
const out = process.argv[2]
const backup = (w: World, name: string) => {
  const file = JSON.stringify(encode(w))
  assert.deepEqual(replay(JSON.parse(file)), w)
  if (out) writeFileSync(join(out, name + '-1.3.json'), file)
}
const w = create()
let left = false,
  sailing = false,
  approved = false,
  denied = false,
  bought = false
for (let i = 0; i < 4000; i++) {
  step(w)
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
      backup(replay(recipe(w), w.tick - 1), label + '公投前夕')
    }
  }
  if (approved && denied && sailing && bought) break
}
assert(left && sailing && approved && denied && bought)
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
          w.trips.reduce((n, r) => n + r.people.length, 0),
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
