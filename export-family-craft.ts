import { mkdirSync, writeFileSync } from 'node:fs'
import { advancePhase, create, replay } from './src/core'
import { defaults, encode } from './src/core/rules'

const w=create('AURORA-01',{...defaults,flow:true,community:true,transitions:true})
const dir='scenarios/2.10'
mkdirSync(dir,{recursive:true})
const start = new Map<number,ReturnType<typeof encode>>()
const final = new Map<number,ReturnType<typeof encode>>()
let saved=false
function record(name:string,data:ReturnType<typeof encode>) {
  if(encode(replay(data)).digest!==data.digest) throw Error(name+' 未能重演')
  writeFileSync(dir+'/'+name+'.json',JSON.stringify(data,null,2)+'\n')
  console.log(name,'第'+data.tick+'季第'+data.phase+'刻',data.digest)
}
while(w.tick<80 && !saved) {
  advancePhase(w,w.flow!.phase===24?0:w.flow!.phase+1)
  for (const t of w.towns.slice(0,1)) {
    const l=t.eco.lines?.find(l=>l.kind==='梯田'),s=l?.school
    if(!l||!s||s.student===undefined)continue
    if(s.stage==='领样' && w.flow!.phase===0 && !start.has(t.id)) start.set(t.id,encode(w))
    if(!s.firstReceipt && l.person===s.graduate && l.stage==='送仓' && !final.has(t.id)) final.set(t.id,encode(w))
    if(s.firstReceipt && start.has(t.id) && final.has(t.id)) {
      record('03-一家人的试制与学艺',start.get(t.id)!)
      record('04-学徒独立交货与首薪',final.get(t.id)!)
      console.log(t.name,JSON.stringify(s))
      saved=true;break
    }
  }
}
if(!saved)throw Error('在首80季内未找到同一位农艺学徒的试制与首薪')

