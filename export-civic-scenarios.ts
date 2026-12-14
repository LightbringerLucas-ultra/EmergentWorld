import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { advancePhase, create, intervene, replay, step } from './src/core'
import { defaults, encode } from './src/core/rules'
import { civicCases, civicView } from './src/civicSamples'

const dir = resolve('scenarios/2.13')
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
}
const standard = create('AURORA-01', options)
const large = create('AURORA-01', { ...options, start: 10000, limit: 10000 })
for (const [i, s] of [...civicCases.entries()].sort(
  (a, b) => a[1].tick - b[1].tick || (a[1].phase ?? 22) - (b[1].phase ?? 22),
)) {
  const phase = s.phase ?? 22
  const w = s.large ? large : standard
  if (w.flow!.phase < 24 && w.tick < s.tick) step(w)
  const at = s.kind === '迁入' ? 120 : s.tick - 1
  while (w.tick < at) step(w)
  // This branch alone contains an intervention. Keep it off the seed timeline.
  const sample = s.kind === '迁入' ? replay(encode(w)) : w
  if (s.kind === '迁入') {
    intervene(sample, { town: s.town, power: '迁入' })
    step(sample)
  }
  if (sample.tick !== s.tick || sample.flow!.phase !== phase) advancePhase(sample, phase)
  const data = encode(sample)
  const restored = replay(data)
  if (
    restored.tick !== s.tick ||
    restored.flow?.phase !== phase ||
    encode(restored).digest !== data.digest ||
    !civicView(s.title, restored)
  )
    throw Error(s.title + ' 的日期、校验值或现场不吻合')
  const name = String(i + 1).padStart(2, '0') + '-' + s.title
  writeFileSync(resolve(dir, name + '.json'), JSON.stringify(data, null, 2) + '\n', 'utf8')
  console.log(name, s.tick, phase, data.digest)
}
