import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { advancePhase, create, intervene, replay, step } from './src/core'
import { defaults, encode } from './src/core/rules'

const directory = resolve('scenarios', '2.9')
mkdirSync(directory, {recursive:true})

function generate(start: number, opening: number, target: number, capture: boolean) {
  const w = create('AURORA-01', {...defaults, start, flow:true, transitions:true})
  while (w.tick < opening) step(w)
  for (const power of ['争端','断交'] as const) intervene(w,{town:0, target, power})
  const c = w.society.cases.at(-1)!
  const saves = new Map<string, ReturnType<typeof encode>>()
  for (let i = 0; i < 1000 && c.stage !== '结束'; i++) {
    const phase = w.flow!.phase
    advancePhase(w, phase === 24 ? 0 : phase+1)
    const f = c.campaign!.field
    if (!f || f.since !== (w.tick-1)*24+w.flow!.phase) continue
    if (capture && f.stage === '整队') saves.set('01-边境整队与出征',encode(w))
    if (capture && f.stage === '城内争夺' && f.site) saves.set('02-城内交接与建筑受损',encode(w))
    if (!capture && f.stage === '野外交锋') saves.set('06-会战与撤军',encode(w))
  }
  if (c.stage!=='结束' || (capture ? c.flag<0 || saves.size!==2 : c.flag>=0 || saves.size!==1))
    throw Error('种子结果变化，请核查战果和场景对应关系')
  for (const [name,data] of saves) {
    if (encode(replay(data)).digest!==data.digest) throw Error(name+' 无法重演')
    writeFileSync(resolve(directory, name+'.json'), JSON.stringify(data,null,2)+'\n','utf8')
    console.log(name,data.tick,data.phase,data.digest)
  }
}
generate(100,12,2,true)
generate(400,20,1,false)
