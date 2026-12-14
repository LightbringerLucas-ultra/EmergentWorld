import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { advancePhase, create, replay, step } from './src/core'
import { defaults, encode } from './src/core/rules'
import { macroCases, sampleView } from './src/macroSamples'

const dir = resolve('scenarios/2.14')
mkdirSync(dir, { recursive: true })
const options = {
  ...defaults,
  progressive: true,
  living: true,
  flow: true,
  individual: true,
  personal: true,
  traffic: true,
  transitions: true,
  community: true,
  seasons: true,
  urban: true,
  macro: true,
}
for (const seed of new Set(macroCases.map((c) => c.seed ?? 'AURORA-01'))) {
  const w = create(seed, options)
  for (const [i, s] of [...macroCases.entries()]
    .filter(([, s]) => (s.seed ?? 'AURORA-01') === seed)
    .sort((a, b) => a[1].tick - b[1].tick || a[1].phase - b[1].phase)) {
    if (w.flow!.phase < 24 && w.tick < s.tick) step(w)
    while (w.tick < s.tick - 1) step(w)
    if (w.tick !== s.tick || w.flow!.phase !== s.phase) advancePhase(w, s.phase)
    const data = encode(w)
    const restored = replay(data),
      view = sampleView(s, restored)
    if (
      restored.tick !== s.tick ||
      restored.flow?.phase !== s.phase ||
      encode(restored).digest !== data.digest ||
      !restored.macro ||
      (s.stage && view.key === undefined)
    )
      throw Error(s.title + ' 的日期、校验值或现场不吻合')
    const name = String(i + 1).padStart(2, '0') + '-' + s.title
    writeFileSync(resolve(dir, name + '.json'), JSON.stringify(data, null, 2) + '\n', 'utf8')
    console.log(name, seed, s.tick, s.phase, data.digest)
  }
}
