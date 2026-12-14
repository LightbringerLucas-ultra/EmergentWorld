import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { advancePhase, create, replay, step } from './src/core'
import { defaults, encode } from './src/core/rules'
import { sampleView } from './src/macroSamples'
import { supplyCases } from './src/supplySamples'

const path = resolve('scenarios/2.15')
mkdirSync(path,{recursive:true})
for (const seed of new Set(supplyCases.map(s=>s.seed!))) {
  const climate=supplyCases.find(s=>s.seed===seed)?.climate??defaults.climate
  const w=create(seed,{...defaults,climate,flow:true,macro:true,provision:true})
  for (const [i,s] of [...supplyCases.entries()].filter(([,s])=>s.seed===seed)
    .sort(([,a],[,b])=>a.tick-b.tick || a.phase-b.phase)) {
    if (w.flow!.phase<24 && w.tick<s.tick) step(w)
    while(w.tick<s.tick-1) step(w)
    if(w.tick!==s.tick || w.flow!.phase!==s.phase) advancePhase(w,s.phase)
    const file=encode(w)
    const camera=sampleView(s,w)
    const key=w.macro!.notes.find(e=>e.id===camera.key)
    if (file.actions.length || w.setup.climate!==(s.climate??defaults.climate) ||
      (s.stage && (!key||key.tick!==s.tick)) || !w.macro!.provision ||
      (!process.argv.includes('--quick') && encode(replay(file)).digest!==file.digest)) throw Error('实景校验失败 · '+s.title)
    const title=String(i+1).padStart(2,'0')+'-'+s.title
    writeFileSync(resolve(path,title+'.json'),JSON.stringify(file,null,2)+'\n','utf8')
    console.log(title,seed,s.tick,s.phase,file.digest)
  }
}
