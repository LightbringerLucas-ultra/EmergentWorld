// Saves of the same untouched world (the 2.12「百年云汀」history, seed AURORA-01) at
// several ages, replayed by the real simulation core. Used for the trailer's time-lapse.
//   npx tsx trailer/export-eras.ts <outDir>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { replay } from '../src/core'
import { encode } from '../src/core/rules'

const out = resolve(process.argv[2] || 'eras')
mkdirSync(out, { recursive: true })
const century = JSON.parse(readFileSync('scenarios/2.12/05-百年云汀.json', 'utf8'))
const ticks = (process.argv[3] || '0,4,12,24,40,60,80,100,120,140,160,180,200,220,240,260,280,300,320,340,360,380,400')
  .split(',')
  .map(Number)
for (const t of ticks) {
  const w = replay(century, t)
  const data = encode(w)
  if (encode(replay(data)).digest !== data.digest) throw Error('重演不一致 ' + t)
  writeFileSync(resolve(out, `era-${String(t).padStart(3, '0')}.json`), JSON.stringify(data) + '\n', 'utf8')
  console.log(t, w.tick, w.flow?.phase, w.towns[0].people?.length ?? '', data.digest)
}
