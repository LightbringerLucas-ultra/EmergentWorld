// npm exec tsx scenario.ts [optional existing directory for replay files]
import { create, step, intervene, replay } from './src/core'
import { encode, recipe } from './src/core/rules'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'
const out = process.argv[2]
for (const seed of ['AURORA-01', 'RIVER-02', 'HILL-03']) {
  const w = create(seed)
  let first = 0,
    split = 0
  while (w.tick < 1200) {
    step(w)
    const founded = !first && w.towns.length > 4
    const fracture = !split && w.events.find((e) => e.kind === '分裂')
    if (founded || fracture) {
      if (founded) first = w.tick
      if (fracture) split = w.tick
      if (seed === 'AURORA-01') {
        const before = replay(recipe(w), w.tick - 1)
        const backup = JSON.stringify(encode(before))
        const play = replay(JSON.parse(backup))
        step(play)
        assert.deepEqual(encode(play), encode(w))
        if (out) writeFileSync(join(out, (founded ? '开拓前夜' : '分裂前夜') + '-1.2.json'), backup)
        console.log(
          'DEFAULT',
          w.tick,
          w.towns.length,
          fracture ? fracture.cause + ' ' + fracture.text : w.moves.at(-1)!.reason,
        )
      }
    }
  }
  console.log(seed, {
    first,
    split,
    towns: w.towns.length,
    nations: new Set(w.towns.filter((t) => t.pop).map((t) => t.polity.nation)).size,
    moves: w.towns.reduce((s, v) => s + v.arrivals, 0),
  })
  if (seed === 'AURORA-01') {
    assert(first && split)
    for (const shock of [false, true]) {
      const branch = create(seed)
      if (shock) intervene(branch, { town: 0, power: '干旱' })
      for (let i = 0; i < 400; i++) {
        step(branch)
        if (branch.tick === 8) {
          const t = branch.towns[0]
          console.log(
            shock ? 'drought' : 'control',
            'water / stocks / adults vote',
            t.eco.nature.water,
            t.food,
            t.polity.council.policy,
          )
        }
      }
      console.log(
        'year101:',
        branch.history.find((e) => e.kind === '拓殖')?.tick,
        branch.towns.length,
        branch.towns.reduce((s, v) => s + v.arrivals, 0),
      )
    }
  }
}
