import type { Town, World } from './core/types'
import { tradeBook } from './core/macro'
import { settlementPhase } from './core'
import type { MacroChoice } from './macroView'
import { current } from './core/provision'
import { grainView, oreView, oreOnRoad, oreSources, supplyFocus, behindGate, sourceTile,
  type SupplyPoint } from './provisionView'
import { Boxes, Factory, Flame, Footprints, Orbit, Pickaxe, Ship, Star, Store,
  Soup, Route, Warehouse, Wheat, type LucideIcon } from 'lucide-react'

type Stop = {
  label: string
  value: string
  icon: LucideIcon
  point?: SupplyPoint
  hint?: string
  alert?: boolean
  tint?: string
  progress?: number
}
const lilac='#ceb6ff', jade='#8eebcd'
function stops(w:World,t:Town,food:boolean) {
  const result:Stop[]=[]
  const r=current(w,t)!
  const g=food?grainView(w,t):undefined
  const v=!food?oreView(w,t):undefined
  if (g) {
    result.push({label:'本季收获',value:t.harvest+' 份',icon:Wheat,point:'田地',
      progress:g.water/100,hint:'田地水分 '+g.water+'/100'})
  } else if (v && sourceTile(w,t)!==undefined) {
    const n=oreOnRoad(w,t)
    result.push({label:'本城可采',value:v.local+' 份',icon:Pickaxe,point:'矿点',
      progress:v.local/Math.max(1,v.o?.initial??1),hint:'查看矿点和地块储量'})
    if(n) result.push({label:'矿工运回',value:n+' 份',icon:Footprints,point:'矿点',tint:jade})
  }
  const trip=g?.freight??v?.freight
  if (trip) {
    result.push({label:w.towns[trip.from].name+(trip.purpose==='济粮'?'济粮':'发货'),
      value:trip.n+' · '+(behindGate(trip)?'候收':'在途'),icon:trip.sea?Ship:Route,point:'货队',
      tint:jade,progress:trip.cursor/Math.max(1,trip.route.length-1)})
  } else if(g) {
    if (r.relief+r.federal+r.bought+r.charity) {
      result.push({label:'本季补粮',value:'+'+(r.relief+r.federal+r.bought+r.charity)+' 份',icon:Boxes,
        point:'粮仓',hint:'本季购粮、义仓、联邦与邻城援粮合计',tint:jade})
    } else {
      const q=tradeBook(w).cities[t.id]
      if(q.orders) result.push({label:t.id===w.macro!.hub?'商埠成交':'市集成交',value:q.orders+' 单',icon:Store,
        point:'市集',hint:'近 32 季各类货物实际成交量 '+q.amount+' 份'})
    }
  } else if(v) {
    const src=oreSources(w,t), first=src.list[0]
    if(first) result.push({label:'主供 · '+w.towns[first.id].name,value:'交 '+first.amount+' 份',icon:Boxes,tint:jade,
      hint:'回全境查看商路。第 '+src.start+' 至 '+w.tick+' 季，按实际交割量排名'})
  }
  if(g) {
    const n=g.ration
    result.push({label:'现在存粮',value:t.food+' 份',icon:Warehouse,point:'粮仓',progress:g.stock/4})
    result.push({label:g.served?'本季配给':n?.need?'上季配给':'待配给',
      value:n?.need?n.served+' / '+n.need:'第 '+settlementPhase(w,t.id)+' 刻',icon:Soup,point:'粮仓',
      alert:!!g.shortage,progress:n?.need?n.served/n.need:0})
    if(g.trip) result.push({label:g.trip.returning?'避旱返乡':'离乡避旱',value:g.trip.people.length+' 人',icon:Footprints,point:'避旱',tint:jade})
  }
  if(v) {
    if(v.star || v.customs || r.customs) result.push({label:v.star?'曙港来矿':v.customs?'关仓待转':'本季通关',
      value:(v.star?.cargo.矿石||v.customs||r.customs)+' 份',icon:v.star?Orbit:Star,point:'关仓',tint:lilac,
      progress:v.star?v.flight:1})
    result.push({label:'公仓可用',value:v.warehouse+' 份',icon:Warehouse,point:'公仓',
      progress:v.warehouse/4,hint:'四份仓矿可投一炉'})
    if(v.line) {
      const line=v.line
      const value=v.wait?'缺 '+v.missing+' 份':v.feed?line.operation:v.metal?'送仓 '+v.metal+' 份':
        v.reserved?'运料 '+v.reserved+' 份':r.ingots?'已交 '+r.ingots+' 份':v.stage
      result.push({label:v.carrier?'炉工 · '+v.carrier.name:'炭炉',value,icon:v.feed?Flame:v.carrier?Footprints:Factory,
        point:v.carrier?'炉工':'炭炉',alert:v.wait||r.powerMiss,tint:v.feed?'#ffc173':undefined,
        progress:v.feed?(line.work+1)/Math.max(1,line.need):v.metal||r.ingots?1:0})
    }
  }
  return result
}

// These simultaneous readings deliberately have no arrows connecting
// sources to a particular batch. The public stockpile is a mixed store.
export function SupplyChain({w,t,choice,choose}:{
  w:World;t:Town;choice:MacroChoice;choose:(c:MacroChoice)=>void
}) {
  if(!t.pop || !current(w,t)) return null
  const now=supplyFocus(w,t,choice)
  const cells=stops(w,t,choice.topic==='粮情')
  return <div className="spChain" role="group" aria-label={t.name+' · '+choice.topic+'各处实况'}>
    {cells.map(({icon:I,point,value,label,hint,alert,tint,progress},i)=><button
      key={label+i}
      aria-label={label+' '+value+'，查看'+(point??'全境')}
      title={hint??('查看'+(point??'全境'))}
      data-active={now===point}
      style={{color:alert?'#ff997e':tint??'var(--mx)'}}
      onClick={()=>choose({...choice,town:t.id,mine:undefined,point,close:!!point,tracking:false})}>
      <I/><span><small>{label}</small><strong>{value}</strong></span>
      {progress!==undefined && <b style={{width:Math.min(100,Math.max(0,progress*100))+'%'}}/>}
    </button>)}
  </div>
}
