import type { Town, World } from './core/types'
import { tradeWindow, type Milestone } from './core/macro'
import { current, furnace, metalGoal, rationOf, seamLeft, supplyOf } from './core/provision'
import { duration } from './core/freightProgress'
import type { Shipment } from './core/freight'
import type { MacroChoice } from './macroView'
import { stockAt } from './core/resources'

export type SupplyTopic = '粮情' | '矿源'
export type SupplyPoint = '粮仓' | '田地' | '市集' | '避旱' | '矿点' | '公仓' | '炭炉' | '炉工' | '关仓' | '货队'
export const isSupply = (topic: string): topic is SupplyTopic => topic === '粮情' || topic === '矿源'
export const cargoKind = (topic: SupplyTopic) => topic === '粮情' ? '粮食' : '矿石'
export const supplyStops = {
  粮情: {
    旱期起止: ['长旱来临','旱期结束'],
    配给短缺: ['配给短缺','连季缺粮'],
    邻城济粮: ['邻城发粮','济粮入仓','粮运中断'],
    开仓调粮: ['义仓开仓','联邦调粮'],
    离乡避旱: ['离乡避旱','避旱返抵','避旱安家','避旱折返','避旱中止'],
    恢复供粮: ['恢复足额','粮仓回稳'],
  },
  矿源: {
    矿点采空: ['本地采空','炉旁采空'],
    炭炉待矿: ['炭炉待矿'],
    地面接矿: ['外矿启运','改向求矿','外矿到仓','新源交割','运矿中断','矿存栈房','栈房转仓'],
    星矿转运: ['星矿离港','星矿抵港','星矿转仓'],
    炉工换料: ['鼓风缺能','改用木材'],
    复炉过程: ['重新投料','复炉交货','供矿回稳'],
  },
} as const
export type StopName = keyof typeof supplyStops.粮情 | keyof typeof supplyStops.矿源
export function isStop(e: Milestone,key: StopName) {
  if (!isSupply(e.topic)) return false
  const items: Partial<Record<StopName,readonly string[]>> = supplyStops[e.topic]
  return !!items[key]?.includes(e.stage)
}
export function stopPoint(e: Milestone): SupplyPoint | undefined {
  if (e.topic==='粮情') {
    if (/长旱|旱期|备荒预警/.test(e.stage)) return '田地'
    if (e.stage==='离乡避旱'||e.stage==='避旱折返') return '避旱'
    if (e.stage==='邻城发粮'||e.stage==='购粮启运') return '货队'
    return '粮仓'
  }
  if (e.topic==='矿源') {
    if (e.stage.includes('采空')||e.stage==='薄矿预警') return '矿点'
    if (e.stage==='星矿转仓') return '公仓'
    if (e.stage==='改用木材') return '炉工'
    if (e.stage.startsWith('星矿')) return '关仓'
    if (e.stage==='外矿启运'||e.stage==='改向求矿') return '货队'
    if (/交割|矿到仓|栈房/.test(e.stage)) return '公仓'
    return '炭炉'
  }
}
export const stores = (t: Town) => t.need || t.pop
export function grainTime(t: Town) {
  const demand = stores(t)
  if (!demand) return '无需求'
  if (!t.food) return '空仓'
  if (t.food * 10 < demand) return '不足 0.1 季'
  return (Math.floor(t.food * 10 / demand) / 10).toFixed(1) + ' 季'
}
export function supplyTrip(w: World,t: Town) {
  return w.trips.find(r => r.from === t.id && r.tag === '避旱')
}
export const freightTo = (w: World,t: Town,topic: SupplyTopic) =>
  w.flow?.shipments.find(s=>s.to===t.id && s.good===cargoKind(topic))
export const behindGate = (s?: Shipment) => !!s && s.cursor===s.route.length-1
export function dueLabel(w: World,s: Shipment) {
  if (behindGate(s)) return '抵城候收'
  const remaining = duration(s) - ((w.tick - 1)*24 + (w.flow?.phase ?? 24) - s.start)
  return remaining>0 ? '约剩 ' + remaining + ' 刻' : '即将抵达'
}
export const reserveSeasons = (t: Town) => t.food / Math.max(1,stores(t))
// Use the same rolling window as the market, including the current beat.
// Relief has its own receipts and must never enlarge either of these totals.
export function grainTrade(w: World,t: Town) {
  const orders = (w.macro?.receipts ?? []).filter(r=>r.tick>w.tick-tradeWindow &&
    r.good==='粮食' && (r.from===t.id || r.to===t.id))
  let bought=0,sold=0
  for(const r of orders) {
    if(r.to===t.id) bought+=r.n
    else sold+=r.n
  }
  return {bought,sold,orders}
}
export function recentInterruptions(w:World,topic:SupplyTopic) {
  const clock=(w.tick-1)*24+w.flow!.phase
  return w.flow!.receipts.filter(s=>s.status==='退还' && s.good===cargoKind(topic) && s.end!==undefined &&
    clock>=s.end && clock-s.end<72)
}
export function grainView(w: World, t: Town) {
  const q = supplyOf(w,t), g=q?.grain, row=current(w,t), ration=rationOf(w,t)
  const shortage = ration ? Math.max(0, ration.need-ration.served) : 0
  const served = !!row && row.served >= 0
  const stock = reserveSeasons(t)
  const dry = !!t.drought, water=t.eco.nature.water
  const pressure = !!t.pop && (dry || !!shortage || !!g?.deficit || stock < 1)
  const freight = freightTo(w,t,'粮情')
  const trip = supplyTrip(w,t)
  const recent = g?.recovered && w.tick-g.recovered<3
  const safe = g?.safe && w.tick-g.safe<4
  const stage = !t.pop ? '空城' : shortage ? (g && g.streak>=3?'连季缺粮':'配给短缺')
    : recent && g?.deficit ? '恢复足额' : safe && !dry ? '粮仓回稳'
    : dry && stock < 1 ? '旱中告紧' : dry && stock <= 2 ? '动用储备'
    : dry ? '长旱蓄粮' : stock < 1 ? '余粮告紧' : g?.deficit ? '补充储备' : '粮仓充足'
  const short = shortage ? (served?'缺 ':'上季缺 ')+shortage : (dry?'旱 · ':'')+grainTime(t)
  const score = !t.pop ? -1 : (shortage ? 700+Math.min(180,shortage) : trip ? 650 : freight?.purpose==='济粮' ? 600 :
    dry && stock<2 ? 560 : recent ? 520 : dry ? 420 : freight ? 320 : safe ? 210 : 0) + Math.max(0,100-Math.floor(stock*25))
  return { q,g,row,ration,shortage,served,stock,dry,water,pressure,freight,trip,stage,short,score }
}
export const starFreight = (w: World,t: Town) => w.orbit.flights.find(f=>f.to===t.id && !!f.cargo.矿石)
export function oreView(w: World,t: Town) {
  const q=supplyOf(w,t), o=q?.ore, row=current(w,t), line=furnace(t)
  const freight=freightTo(w,t,'矿源'), star=starFreight(w,t)
  // Launch and docking both settle at beat 22. In particular the start
  // of the due season is still in flight.
  const flight=star?Math.max(0,Math.min(1,((w.tick-star.departed)*24+(w.flow?.phase??24)-22)/
    Math.max(1,(star.due-star.departed)*24))):0
  const local=t.eco.ore, warehouse=t.eco.stock.矿石, customs=w.orbit.customs[t.id]??0
  const depot=w.flow?.depot.find(d=>d.town===t.id&&d.good==='矿石')?.quantity??0
  const seam=seamLeft(w,t,line)
  const mine = local && seam ? Math.min(4,local,seam) : 0
  const paused = line?.stage==='加工' && !!line.reason
  const feed = line?.stage==='加工' && !!line.built && !paused
  const metal = line?.cargo.金属 ?? 0
  const reserved = line?.cargo.矿石 ?? 0
  const carrier = line?.built && line.person!==undefined && (reserved||metal)
    ? t.people.alive.find(p=>p.id===line.person) : undefined
  const missing = !mine && line?.built ? Math.max(0,4-warehouse-reserved) : 0
  const idle = line?.stage==='待工'
  const hold = idle && line?.reason === '金属够用，留矿待需'
  const wait = !!(t.pop && idle && missing && o?.wait && !hold && line?.reason?.includes('矿'))
  const active = !!(o?.resume && w.tick-o.resume<3)
  const ready = !!line?.built && !!(mine||warehouse>=4||reserved>=4)
  const stage = !t.pop ? '空城' : paused ? '在制待修' : hold ? '留矿待需'
    : row?.powerMiss ? (t.eco.stock.能量?'错过领料':'鼓风缺能') : row?.woodShift && line?.stage==='去公仓' ? '改领木材'
    : metal ? '成品送仓' : feed ? (o?.charge ? '重新投料' : line.operation)
    : reserved ? '运料进炉' : wait ? '炭炉待矿' : active ? '复炉交货'
    : behindGate(freight) ? '抵城候收' : idle && o?.wait && ready ? '到料待工'
    : idle && line?.reason ? (line.reason.includes('储备充足')?'储备充足':'等待开工')
    : !line?.built ? (!local ? '本地采空' : line ? '建炉筹备' : '本地开采')
    : mine ? '炉旁取矿' : !local ? '转用仓矿' : '矿点接力'
  const short = row?.powerMiss ? stage : wait ? '待矿 · 缺 '+missing : customs ? '关仓 '+customs : star ? '星矿在途' : hold ? stage :
    feed ? line.operation : metal ? stage : reserved ? '运料 '+reserved :
    freight ? '来矿 '+freight.n : !local ? '采空 · 仓 '+warehouse : '地下 '+local
  const score = !t.pop ? -1 : customs ? 900 : star ? 850 : row?.powerMiss||row?.woodPicked ? 810 : wait ? 780 : o?.charge ? 760 : active ? 720 :
    freight ? 640 : o?.dry && w.tick-o.dry<=3 ? 610 : local && local<12 ? 580 : feed ? 420 : line?.built ? 300 : (!local ? 160 : 0)
  return { q,o,row,line,freight,star,flight,local,warehouse,customs,depot,seam,mine,feed,metal,reserved,missing,idle,hold,carrier,
    wait,active,ready,stage,short,score,goal:metalGoal(w,t,line) }
}
export function oreSources(w: World,t: Town) {
  const rows = supplyOf(w,t)?.rows??[]
  const start = rows[0]?.tick ?? w.tick
  const sources = new Map<number,{id:number;amount:number;tick:number;count:number}>()
  for (const r of w.macro?.receipts ?? []) if (r.good==='矿石' && r.to===t.id && r.tick>=start) {
    const entry=sources.get(r.from)??{id:r.from,amount:0,tick:0,count:0}
    entry.amount+=r.n
    entry.tick=r.tick
    entry.count++
    sources.set(r.from,entry)
  }
  const local=rows.reduce((n,r)=>n+r.mined,0)
  const sky=rows.reduce((n,r)=>n+r.customs,0)
  const list=[...sources.values()].sort((a,b)=>b.amount-a.amount || b.tick-a.tick || a.id-b.id)
  return { start,local,sky,list, total:local+sky+list.reduce((n,x)=>n+x.amount,0) }
}

export function sourceTile(w:World,t:Town,choice?:MacroChoice) {
  const q=supplyOf(w,t)
  const list=q?.ore.mines??[]
  if (choice?.mine!==undefined && (furnace(t)?.tile===choice.mine || list.some(m=>m.tile===choice.mine)))
    return choice.mine
  const event=choice?.key!==undefined?w.macro?.notes.find(e=>e.id===choice.key):undefined
  if (!choice?.tracking && event?.topic==='矿源' && event.town===t.id && event.subject!==undefined &&
    ['薄矿预警','本地采空','炉旁采空'].includes(event.stage)) return event.subject
  const mine=(w.landUse??[]).find(r=>r.town===t.id && r.kind==='采矿' &&
    r.cargo?.some(c=>c.good==='矿石'&&c.amount))
  if (mine) return mine.tile
  if (list.length) return list.reduce((a,b)=>a.tick>b.tick||a.tick===b.tick&&a.amount>b.amount?a:b).tile
  return furnace(t)?.tile
}
export function pitsFor(w:World,t:Town) {
  const q=supplyOf(w,t)
  const pits=new Map<number,{tile:number;tick:number;n:number;left:number;furnace:boolean}>()
  const here=furnace(t)?.tile
  function insert(tile:number,tick:number) {
    if (!pits.has(tile)) pits.set(tile,{tile,tick,n:0,left:stockAt(w,tile,'矿石')?.after??0,furnace:tile===here})
    return pits.get(tile)!
  }
  if (here!==undefined) insert(here,0)
  for(const m of q?.ore.mines??[]) insert(m.tile,m.tick).tick=m.tick
  for(const r of q?.rows??[]) for(const p of r.pits??[]) insert(p.tile,r.tick).n+=p.n
  return [...pits.values()].sort((a,b)=>Number(b.furnace)-Number(a.furnace)||b.tick-a.tick||b.n-a.n)
}
export function oreOnRoad(w:World,t:Town,tile?:number) {
  let n=0
  for(const r of w.landUse??[]) if (r.town===t.id && r.kind==='采矿' && (tile===undefined||r.tile===tile))
    for (const p of r.crew??[]) if(p.status==='在途') n+=p.cargo.find(c=>c.good==='矿石')?.amount??0
  return n
}
// A manual location stays pinned. Tracking follows the live flow and never
// steps the simulation, substitutes a different town or uses a future event.
export function supplyFocus(w:World,t:Town,c:MacroChoice):SupplyPoint {
  const food=c.topic==='粮情'
  const shipment=freightTo(w,t,food?'粮情':'矿源')
  if (!c.tracking) {
    if (c.point==='货队') return shipment ? '货队' : food?'粮仓':'公仓'
    if (food) return c.point==='市集'||c.point==='田地'?c.point:c.point==='避旱'&&supplyTrip(w,t)?'避旱':'粮仓'
    if (c.point==='矿点' && sourceTile(w,t,c)!==undefined) return '矿点'
    if (c.point==='关仓' && (t.id===w.orbit.port || w.orbit.customs[t.id] || starFreight(w,t))) return '关仓'
    if (c.point==='炉工' && oreView(w,t).carrier) return '炉工'
    if (c.point==='公仓' || !furnace(t)) return '公仓'
    return '炭炉'
  }
  const phase=w.flow!.phase
  if (food) {
    const v=grainView(w,t)
    if (v.served || v.row?.relief || v.row?.bought) return '粮仓'
    if (shipment && (shipment.purpose==='济粮' || v.shortage)) return '货队'
    if (v.trip) return '避旱'
    if (shipment && v.dry) return '货队'
    return phase<=14?'田地':'粮仓'
  }
  const v=oreView(w,t)
  if (v.carrier) return '炉工'
  if (v.feed || v.reserved || v.metal || v.row?.ingots) return '炭炉'
  if (v.customs || (v.star && !v.ready)) return '关仓'
  if (v.row?.customs || v.row?.imports || v.row?.released) return '公仓'
  if (shipment && !v.ready) return '货队'
  if ((v.row?.mined && !v.local && phase<15 || v.local && !v.line?.built && !v.row?.local) &&
      sourceTile(w,t,c)!==undefined) return '矿点'
  if (v.row?.local && !v.line?.built) return '公仓'
  if (shipment && v.idle) return '货队'
  return v.line ? '炭炉' : '公仓'
}
