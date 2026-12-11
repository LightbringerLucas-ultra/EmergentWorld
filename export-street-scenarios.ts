import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { advancePhase, intervene, replay } from './src/core'
import { encode } from './src/core/rules'
import type { World } from './src/core/types'

const dir = resolve('scenarios/2.10')
mkdirSync(dir, { recursive: true })
const old = JSON.parse(readFileSync('scenarios/2.9/02-城内交接与建筑受损.json', 'utf8'))
const first = replay(old, 17)
intervene(first, { power: '启用城防与师徒采运', town: 0 })
function next(w: World) {
  const p = w.flow!.phase
  advancePhase(w, p === 24 ? 0 : p + 1)
}
function write(name: string, w: World) {
  const data = encode(w)
  if (encode(replay(data)).digest !== data.digest) throw Error(name + '重演不一致')
  writeFileSync(resolve(dir, name + '.json'), JSON.stringify(data, null, 2) + '\n', 'utf8')
  console.log(name, w.tick, w.flow!.phase, data.digest)
}
let c = first.society.cases.at(-1)!
for (let i = 0; i < 120 && !c.campaign?.field?.street; i++) next(first)
if (!c.campaign?.field?.street) throw Error('未抵城')
write('01-青岚街口迎战', first)
for (const reinforce of [false, true]) {
  const w = replay(encode(first))
  c = w.society.cases.at(-1)!
  const s = c.campaign!.field!.street!
  if (reinforce) intervene(w, { town: s.town, power: '召集城防' })
  let sample = false
  for (let i = 0; i < 280 && !s.closed; i++) {
    next(w)
    if (
      !sample &&
      (reinforce
        ? s.actors.some((a) => a.role === '后备' && a.end <= (w.tick - 1) * 24 + w.flow!.phase)
        : s.strikes.length > 0)
    ) {
      write(reinforce ? '07-街坊支援守城' : '02-街坊撤离与工坊受损', w)
      sample = true
    }
  }
  console.log(
    s.stage,
    '撤离',
    s.actors.filter((a) => a.role === '避难').map((a) => a.id),
    '后备',
    s.actors.filter((a) => a.role === '后备').map((a) => a.id),
    '实损',
    s.strikes,
    '旗帜',
    c.flag,
  )
  if (!sample || s.stage !== (reinforce ? '守住' : '失守')) throw Error('同一抵城世界两种结果未通过')
}
