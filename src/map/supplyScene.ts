import type { World, Town } from '../core/types'
import type { MacroChoice } from '../macroView'
import type { Plan } from './cityPlan'
import type { XY } from './travel'
import { location } from './travel'
import { stockAt } from '../core/resources'
import { current, furnace } from '../core/provision'
import { tradeBook } from '../core/macro'
import { freightCursor } from '../core/freightProgress'
import { freightTo, grainView, grainTime, isSupply, oreView, supplyTrip, sourceTile, supplyFocus,
  type SupplyPoint } from '../provisionView'
import { sitePoint } from './lineSite'
import { walkingCursor } from './travelMotion'
import { citizenMotion } from './citizenMotion'
import { granary, irrigate, mineshaft, oreYard } from './supplyArt'
import { pen, type C } from './draw'

type Site = (t:Town,i:number)=>XY
type Project = (x:number,y:number)=>XY
type Position = XY & {scale:number;hint:string;key:SupplyPoint}
type Along = (w:World, route:number[], u:number)=>XY
export function supplySpot(w: World,t: Town,choice: MacroChoice,phase: number,site:Site,along:Along,plan?:(t:Town)=>Plan): Position {
  const food=choice.topic==='粮情', line=furnace(t)
  const point=supplyFocus(w,t,choice)
  const at=(xy:XY,scale:number,key:SupplyPoint,hint:string=key,dy=0):Position=>
    ({ x:xy.x,y:xy.y+dy,scale,hint:hint+'/'+xy.x+'/'+xy.y,key })
  if (!t.pop) return at(site(t,10),1.26,food?'粮仓':'公仓','空城',-.018)
  if(point==='货队'&&isSupply(choice.topic)) {
    const s=freightTo(w,t,choice.topic)
    if(s) return { ...along(w,s.route,freightCursor(s,w.flow!.phase,phase)),scale:.51,key:point,hint:'trip/shipment/'+s.id }
  }
  if(food) {
    if(point==='市集') return at(site(t,3),.74,point,'市集',-.03)
    if(point==='田地') return at(site(t,0),1.02,point)
    if(point==='避旱'){
      const trip=supplyTrip(w,t)
      if(trip) return { ...along(w,trip.route,walkingCursor(w,trip,phase)),scale:.43,key:point,hint:'trip/'+trip.id }
    }
    return at(site(t,10),1.26,'粮仓','粮仓',-.018)
  }
  if(point==='矿点'){
    const k=sourceTile(w,t,choice)
    if(k!==undefined) return at(location(k,w.map.width),.96,point)
  }
  if(point==='关仓')
    return at(site(t,8),1.05,point,'关仓',-.06)
  if(point==='炉工' && plan) {
    const operator=oreView(w,t).carrier
    if(operator) {
      const pose=citizenMotion(w,t,plan(t),operator,phase)
      return { x:t.x+pose.x,y:t.y+pose.y-.045,key:point,scale:.79,hint:'trip/forge/'+operator.id }
    }
  }
  if ((point==='炭炉'||point==='矿点') && line)
    return at(sitePoint(line,w.map.width),1.29,'炭炉','炭炉',-.068)
  return at(site(t,10),1.26,'公仓','公仓',-.018)
}

export function drawSupplyStreet(c:C,w:World,t:Town,plan:Plan,point:Project,site:Site,px:number,
  time:number,width:number,height:number,focus?:Position,choice?:MacroChoice) {
  if(!w.macro?.provision || !current(w,t))return
  const scale = (p:XY,s:number,draw:()=>void) => {
    const a=point(p.x,p.y)
    const d=px*s*64
    if(a.x < -d || a.y < -d || a.x>width+d || a.y>height+d)return
    c.save()
    c.translate(Math.round(a.x),Math.round(a.y))
    c.scale(s*px,s*px)
    draw()
    c.restore()
  }
  const bed=site(t,0)
  if (px>39) for (const plot of plan.lots) {
    if(plot.use!=='菜圃'||plot.pending)continue
    const p={x:t.x+plot.x,y:t.y+plot.y}
    const near=focus?.key==='田地'&& Math.hypot(p.x-bed.x,p.y-bed.y)<.01
    scale(p,.01,()=>irrigate(c,t, Math.round(plot.hx*100), Math.round(plot.hy*100),time,near||px>115))
  }
  if(px<33)return
  const gate=site(t,10)
  const damaged=w.industry.cities[t.id]?.warSites?.some(s=>s.kind==='仓库'&&s.ruined)
  const pending=plan.lots.some(l=>l.site===10&&l.pending)
  if (!damaged && !pending) {
    if(focus?.key==='公仓') scale(gate,.00555,()=>oreYard(c,oreView(w,t),false,time))
    else if(focus?.key==='粮仓') scale(gate,.00555,()=>granary(c,t,grainView(w,t),time))
    else {
      const v=grainView(w,t)
      if(v.pressure||v.row?.charity||v.row?.relief||v.row?.federal||v.row?.bought)
        scale(gate,.0046,()=>granary(c,t,v,time))
      else if(px>62) {
        // Stock stacked beside the receiving door, even outside the atlas.
        scale({x:gate.x-.12,y:gate.y+.12},.0045,()=>{
          const {r}=pen(c)
          for(let i=0;i<Math.min(8,Math.ceil(v.stock*2));i++) {
            const x=(i%4)*7, y=-Math.floor(i/4)*7
            r('#4e3535',x,y,8,8);r('#e0a14f',x+1,y+1,6,6);r('#ffdf88',x+2,y+1,4,3)
          }
        })
      }
    }
  }
  if (focus?.key==='关仓') scale(site(t,8),.0078,()=>oreYard(c,oreView(w,t),true,time))
  if (focus?.key==='矿点') {
    const tile=sourceTile(w,t,choice)
    if(tile!==undefined) {
      const layer=stockAt(w,tile,'矿石')?.after ?? 0
      const active=!!w.landUse?.some(r=>r.town===t.id && r.tile===tile && r.kind==='采矿' && r.crew?.some(p=>p.status==='待采'))
      scale(location(tile,w.map.width),.009,()=>mineshaft(c,Math.min(t.eco.ore,layer),active&&!!layer&&!!t.eco.ore,time))
      return tile
    }
  }
}
export function supplyCaption(w:World,t:Town,choice:MacroChoice,focus:Position) {
  const key=focus.key
  if (!t.pop) return '本城无人居住 · '+(key==='粮仓'?'存粮 '+t.food:'仓矿 '+t.eco.stock.矿石)+' 份'
  if(key==='市集') {
    const v=grainView(w,t)
    const city=tradeBook(w).cities[t.id]
    return '近 32 季成交 '+city.amount+' 份　'+(v.shortage?(v.served?'缺 ':'上季缺 ')+v.shortage:'存粮 '+grainTime(t))
  }
  if(key==='田地') return '水分 '+t.eco.nature.water+' / 100　'+(t.eco.pending?'收获进行中':'已收 '+t.harvest+' 份')
  if(key==='粮仓') {
    const v=grainView(w,t)
    return '存 '+t.food+' · '+grainTime(t)+'　'+(v.shortage?(v.served?'缺 ':'上季缺 ')+v.shortage:v.ration?.need?'实发 '+v.ration.served+'/'+v.ration.need:'待配给')
  }
  if(key==='避旱') {
    const trip=supplyTrip(w,t)
    return trip?trip.people.length+' 人 · '+trip.mode+' · 余粮 '+trip.food:'行程结束'
  }
  if(key==='货队'&&isSupply(choice.topic)) {
    const s=freightTo(w,t,choice.topic)
    return s?w.towns[s.from].name+' → '+t.name+'　'+(s.purpose==='济粮'?'济粮':s.good)+' '+s.n:'交割结束'
  }
  const v=oreView(w,t)
  if(key==='炉工')return v.carrier?.name+'　'+(v.metal?'金属 '+v.metal:'矿石 '+v.reserved+
    (v.line!.cargo.木材?' · 木材 '+v.line!.cargo.木材:'')+(v.line!.cargo.能量?' · 能量 '+v.line!.cargo.能量:''))+' · '+v.line!.operation
  if(key==='关仓')return '关仓 '+v.customs+'　公仓 '+v.warehouse+(v.star?'　星矿在途 '+v.star.cargo.矿石:'')
  if(key==='矿点') {
    const k=sourceTile(w,t,choice)
    const left=k===undefined?0:stockAt(w,k,'矿石')?.after??0
    return '地块余 '+left+'　全城可采 '+v.local
  }
  if(key==='炭炉') {
    if(v.row?.powerMiss)return v.stage+'　领料时缺 1 能量'
    if(v.feed) return (v.row?.woodPicked?'柴火 · ':'')+v.line!.operation+'　已投矿 '+(v.line!.natural?.amount??v.line!.lastInput.矿石??0)
    if(v.reserved) return v.stage+'　领料 '+v.reserved+' 份'
    if(v.row?.ingots && !v.metal) return '本季金属交仓 '+v.row.ingots+' 份'
    if(v.hold) return v.stage+'　金属 '+t.eco.stock.金属+' / '+v.goal
    return v.stage+'　'+(v.metal?'金属 '+v.metal+' 份':v.mine?'现场可取 '+v.mine:'公仓 '+v.warehouse+' / 需 4')
  }
  return '仓矿 '+v.warehouse+'　可供 '+Math.floor(v.warehouse/4)+' 炉'
}
