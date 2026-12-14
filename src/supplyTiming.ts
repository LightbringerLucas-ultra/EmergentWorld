import type { Town, World } from './core/types'
import type { Milestone } from './core/macro'
import { civicLog } from './core/civic'
import { furnace, supplyOf, type SupplySeason } from './core/provision'

export type Moment = {
  tick: number
  phase?: number
  label: string
  tone: 'store' | 'gap' | 'issue' | 'star' | 'fire'
  note?: Milestone
  amount?: number
}
export type Sequence = { title: string; caption: string; moments: Moment[] }

const meals = new Set(['配给短缺','连季缺粮','恢复足额','粮仓回稳','余粮告紧','旱期结束'])

// Read the actual bell, not today's rotation. A town can be founded after
// everyone has eaten. Even a count of towns at season close can be wrong.
export function mealSequence(w:World,t:Town,r:SupplySeason): Sequence | undefined {
  if (!w.macro || !(r.bought+r.relief+r.federal+r.charity)) return
  const tick = r.tick
  const notes = w.macro.notes.filter(e=>e.town===t.id && e.tick===tick && e.topic==='粮情')
  const bell = notes.find(e=>meals.has(e.stage))
  const log = civicLog(w).filter(e=>e.town===t.id && e.tick===tick)
  const issue = log.find(e=>e.kind==='口粮')?.phase ?? bell?.phase
  if (r.served>=0 && issue===undefined) return
  const moments:Moment[]=[]
  const add = (label:string,amount:number,phase?:number,note?:Milestone) => {
    if (amount && phase!==undefined) moments.push({tick,phase,label,amount,note,tone:'store'})
  }
  for (const a of w.macro.receipts) {
    if (a.good!=='粮食'||a.to!==t.id||a.tick!==tick) continue
    add('购粮',a.n,a.phase,notes.find(e=>e.stage==='购粮到仓' && e.subject===a.order))
  }
  const relief = notes.find(e=>e.stage==='济粮入仓')
  const charity = notes.find(e=>e.stage==='义仓开仓')
  const union = notes.find(e=>e.stage==='联邦调粮')
  add('济粮',r.relief,relief?.phase,relief)
  add('义仓',r.charity,charity?.phase??log.find(e=>e.kind==='义仓'&&e.change<0)?.phase,charity)
  add('联邦',r.federal,union?.phase??log.find(e=>e.kind==='粮援')?.phase,union)
  // A truncated receipt book cannot safely order all deposits. Show the
  // season's totals alone in that case, just as for an old partial ledger.
  if (moments.reduce((n,m)=>n+m.amount!,0)!==r.bought+r.relief+r.federal+r.charity) return
  let caption='已到仓，尚未分粮'
  if (r.served>=0 && issue!==undefined) {
    // Fleets deliver before this town's distribution even on the same beat.
    const later = moments.filter(m=>m.phase!>issue).reduce((s,m)=>s+m.amount!,0)
    const same = moments.some(m=>m.phase===issue)
    caption = later ? (same?'同刻先收后发，':'')+'发完又补 '+later+' 份'
      : same?'同刻先收后发':'分粮前已到仓'
    moments.push({tick,phase:issue,label:'实发',amount:r.served,note:bell,tone:r.served<r.need?'gap':'issue'})
  }
  moments.sort((a,b)=>a.phase!-b.phase!)
  return {title:'入仓与配给',caption,moments}
}

const stages:Partial<Record<string,[string,Moment['tone']]>>={
  炭炉待矿:['待矿','gap'],运矿中断:['退运','gap'],改向求矿:['换源','store'],
  新源交割:['交割','store'],外矿到仓:['到仓','store'],栈房转仓:['转仓','store'],
  星矿抵港:['抵港','star'],星矿转仓:['通关','star'],鼓风缺能:['缺能','gap'],
  改用木材:['换料','fire'],重新投料:['投炉','fire'],复炉交货:['交仓','store'],
  供矿回稳:['回稳','store'],
}
const moment = (note:Milestone):Moment => {
  const [label,tone]=stages[note.stage]!
  return {tick:note.tick,phase:note.phase,label,tone,note}
}

// A short interruption can be folded into the previous alert. Never use
// that alert's starting date for a newer stop. A date without a retained
// milestone is a season-level observation only, and has no replay button.
export function furnaceSequence(w:World,t:Town): Sequence | undefined {
  const q=supplyOf(w,t), line=furnace(t)
  if(!w.macro || !q || !line?.built) return
  const o=q.ore
  const notes=w.macro.notes.filter(e=>e.town===t.id && e.topic==='矿源' && stages[e.stage])
  const resume=o.wait===undefined?o.resume:undefined
  if(resume!==undefined && w.tick-resume>5 && (!o.stable||o.stable<resume||w.tick-o.stable>2)) return
  const end=resume!==undefined ? notes.find(e=>e.stage==='复炉交货'&&e.tick===resume):undefined
  const start=o.wait??(end?o.noted:undefined)
  if(start===undefined && resume===undefined) return
  const moments:Moment[]=[]
  if(start!==undefined){
    const wait=notes.find(e=>e.tick===start&&e.stage==='炭炉待矿')
    moments.push(wait?moment(wait):{tick:start,label:'待矿',tone:'gap'})
  }
  const rows=q.rows.slice().reverse()
  const wood = rows.find(r=>r.woodPicked && r.tick>=(start??resume!) && r.tick<=(resume??w.tick))
  // After a quiet restart the true start may no longer be known. In that
  // case describe the recorded wood shift without guessing the waiting time.
  if(start===undefined && !wood) return
  const charge = o.charge ?? (resume!==undefined?rows.find(r=>r.tick<=resume&&r.fed>0)?.tick:undefined)
  const lower=start??wood!.tick-1
  const before=notes.filter(e=>e.tick>=lower && e.tick<=(resume??w.tick)).reverse()
  const feed=before.find(e=>e.stage==='重新投料'&&(charge===undefined||charge===e.tick))
  const events=before.filter(e=>feed?e.id<feed.id:!charge||e.tick<charge||
    (e.tick===charge && ['改用木材','鼓风缺能'].includes(e.stage)))
  const last=(...names:string[])=>events.find(e=>names.includes(e.stage))
  const shift=last('改用木材')
  const miss=last('鼓风缺能')
  const delivery=last('外矿到仓','新源交割','星矿转仓','栈房转仓')
  const port=last('星矿抵港')
  const change=last('改向求矿')
  const cancelled=last('运矿中断')
  if(shift && (!miss || shift.id>miss.id)){
    if(miss) moments.push(moment(miss))
    moments.push(moment(shift))
  }else{
    if(delivery && !miss){
      if(delivery.stage==='星矿转仓'&&port&&port.id<delivery.id) moments.push(moment(port))
      else if(change && change.id<delivery.id && change.other===delivery.other) moments.push(moment(change))
      moments.push(moment(delivery))
    }else{
      const event=[delivery,port,change,cancelled].filter((e):e is Milestone=>!!e)
        .sort((a,b)=>b.id-a.id)[0]
      if(event && (!miss||event.id<miss.id)) moments.push(moment(event))
      if(miss) moments.push(moment(miss))
    }
  }
  if(feed) moments.push(moment(feed))
  else if(charge!==undefined && charge>=lower) moments.push({tick:charge,label:'投炉',tone:'fire'})
  if(end) moments.push(moment(end))
  else if(resume!==undefined) moments.push({tick:resume,label:'交仓',tone:'store'})
  if(resume!==undefined&&o.stable&&o.stable>=resume){
    const stable=notes.find(e=>e.tick===o.stable&&e.stage==='供矿回稳')
    if(stable) moments.push(moment(stable))
  }
  if(moments.length<2) return
  if(moments.length>5) moments.splice(1,moments.length-5)
  const age=(resume??w.tick)-(start??lower)
  const caption=start===undefined?'改用木材后交仓':resume!==undefined?
    (age?'待矿到交仓相隔 '+age+' 季':'本季已交仓'):(age?'距待矿已过 '+age+' 季':'本季开始待矿')
  return {title:'复炉经过',caption,moments}
}
