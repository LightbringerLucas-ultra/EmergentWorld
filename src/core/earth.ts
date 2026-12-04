import type {World,Emit} from './types'
import {siteAt} from './continent'
import {rezone} from './wild'
export type Earth={
 id:number;power:'造陆'|'造山'|'开垦'|'植林'|'水域';town:number;x:number;y:number
 start:number; step:number; duration:number;target:number;done:number;skipped:number
 area:[number,number][];recent:[number,number][]
}
export const shifting=(w:World)=>!!w.earth&&w.earth.step<w.earth.duration
export function terraform(w:World,emit:Emit){
 const p=w.earth
 if(!p||!shifting(w))return
 const end=Math.ceil(p.area.length*(++p.step)/p.duration)
 // A new map invalidates terrain and route caches. Only this ring affects
 // production and travel this season. History stores the former tile values.
 w.map={...w.map,tiles:w.map.tiles.slice()}
 const {width,tiles}=w.map
 p.recent=[]
 for(;p.done<end;p.done++){
  const [k,old]=p.area[p.done]
  if(tiles[k]!==old || (p.power!=='开垦'&&p.power!=='植林'&&w.towns.some(t=>t.x+t.y*width===k))){
   p.skipped++
   continue
  }
  p.recent.push([k,old])
  tiles[k]=p.target
 }
 for(const t of w.towns)Object.assign(t,siteAt(w.map,t.id,t.x,t.y))
 rezone(w)
 emit(w.towns[p.town],'地形',p.power+' · '+p.step+'/'+p.duration+' 季',
  '本季改变 '+p.recent.length+' 格，累计 '+(p.done-p.skipped)+' 格，跳过 '+p.skipped+' 格。',true,[p.id])
 w.history.at(-1)!.altered=p.recent
}
