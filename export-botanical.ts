import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { advancePhase, create, intervene, replay, step, type World } from './src/core'
import { defaults, encode } from './src/core/rules'

const dir = resolve(process.argv[2] ?? 'scenarios/2.10')
mkdirSync(dir, { recursive: true })
function upgraded(seed: string, tick: number, town: number) {
  const w = create(seed, { ...defaults, start: 400, flow: true, transitions: true })
  while (w.tick < tick) step(w)
  intervene(w, { town, power: '启用城防与师徒采运' })
  advancePhase(w, 0)
  intervene(w, { town, power: '暂缓收货' })
  return w
}
function save(w: World, file: string, town: number, kind: '采药' | '割麻', line: '灵圃' | '风场') {
  const data = encode(w)
  const twin = replay(data)
  const raw = kind === '采药' ? '草药' : '纤维'
  const job = twin.landUse?.find(a => a.tick === twin.tick && a.town === town && a.kind === kind)
  const classwork = twin.towns[town].eco.lines?.find(l => l.kind === line)?.school
  if (!job?.crew?.length || classwork?.stage !== '领样' || classwork.issued !== undefined ||
    twin.towns[town].eco.stock[raw] || encode(twin).digest !== data.digest)
    throw Error(file + ' 的工人、等料班次、库存或重演值不符')
  // Keep a branch closed through every scheduled pickup, then open it.
  // A different branch restores the original record and may clear it earlier.
  const resume = kind === '采药' ? 10 : 15
  advancePhase(twin, resume)
  if (!job.crew.some(m => m.status === '在途' && m.traffic?.joined !== undefined) ||
    classwork.stage !== '领样' || classwork.issued !== undefined)
    throw Error('未观察到持货等待和下游缺料')
  intervene(twin, { town, power: '恢复收货' })
  while (twin.flow!.phase < 24 && classwork.issued === undefined) advancePhase(twin, twin.flow!.phase + 1)
  if (!job.crew.some(m => m.status === '已交' && m.cargo.some(c => c.good === raw)) ||
    classwork.issued === undefined || classwork.sample[raw] !== 1)
    throw Error('复收后未见本人交货和下游领样')
  writeFileSync(resolve(dir, file + '.json'), JSON.stringify(data, null, 2) + '\n', 'utf8')
  console.log(file, data.tick, data.phase, data.digest, '下游', classwork.student, '在', twin.flow!.phase, '刻领料')
}
const herb = upgraded('长风平原', 25, 1)
advancePhase(herb, 10)
save(herb, '05-望舒采药人与候料灵圃', 1, '采药', '灵圃')
const fiber = upgraded('青蒿渡', 237, 5)
advancePhase(fiber, 24)
advancePhase(fiber, 2)
save(fiber, '06-松风割麻与风场等料', 5, '割麻', '风场')
