import { useState, type CSSProperties } from 'react'
import { ArrowUpRight, ChevronRight, History, Radio, Route } from 'lucide-react'
import { keyFor } from './flows'
import { siteTarget } from './map/lineSite'
import { current, supplyOf, type SupplySeason } from './core/provision'
import type { Town, World } from './core/types'
import type { Milestone } from './core/macro'
import { tradeBook } from './core/macro'
import { mealSequence, furnaceSequence, type Sequence } from './supplyTiming'
import type { MacroChoice } from './macroView'
import type { SupplyMoment } from './macroRecall'
import { grainTime, grainView, grainTrade, oreView, oreSources, dueLabel, freightTo, isSupply, pitsFor, sourceTile,
  supplyFocus, oreOnRoad, recentInterruptions,
  type SupplyPoint } from './provisionView'
import './supply.css'

type Desk = {
  w: World
  t: Town
  choice: MacroChoice
  choose: (c:MacroChoice) => void
  recall: (e:Milestone) => void
  review: (at:SupplyMoment) => void
  pause: () => void
  follow: (s:string) => void
  cargo: (id:number) => void
  busy: boolean
}
function Meter({ name, value, max, label, color }: {
  name:string; value:number; max:number; label:string; color:string
}) {
  return <div className="spMeter">
    <small>{name}</small>
    <div><i style={{ width:Math.min(100,100*value/Math.max(1,max))+'%', background:color }}/></div>
    <strong>{label}</strong>
  </div>
}
const sum = (r:SupplySeason) => r.charity+r.federal+r.relief+r.bought

function Progress({data,p}: {data:Sequence;p:Desk}) {
  const { title,caption,moments } = data
  return <section className="spSequence" aria-label={title}>
    <div className="mxLine"><strong>{title}</strong><small>{caption}</small></div>
    <ol>
      {moments.map(({label,tick,phase,note,tone,amount},i)=>{
        const grain=amount!==undefined
        const date='第 '+tick+' 季'+(phase===undefined?'':' '+phase+' 刻')
        const canRecall=note && (tick<p.w.tick || (phase??24)<p.w.flow!.phase)
        const description=date+' · '+(note?.stage??label)+(grain?' '+amount+' 份':'')
        const content=<>
          <small>{grain?phase+' 刻':tick+' 季'}</small>
          <i aria-hidden="true"/>
          <span>{label}{grain && ' '+(label==='实发'?'':'+')+amount}</span>
        </>
        return <li key={i} data-tone={tone}>
          {canRecall?<button title={'回看'+description} aria-label={'回看'+description} disabled={p.busy}
            onClick={()=>p.recall(note)}>{content}</button>:<div title={description}>{content}</div>}
        </li>
      })}
    </ol>
  </section>
}

function HistoryBars(p: Desk) {
  const {w,t,choice,recall,busy}=p
  const [pin,setPin] = useState<number>()
  const food = choice.topic==='粮情'
  const rows = supplyOf(w,t)?.rows.filter(r=>r.closing>=0) ?? []
  if (rows.length < 2) return null
  const picked = rows.find(r=>r.tick===pin)
  const times = food && picked && mealSequence(w,t,picked)
  const note = picked && w.macro!.notes.find(e=>e.topic===choice.topic&&e.town===t.id&&e.tick===picked.tick)
  const maximum = Math.max(1,...rows.map(r=>food?Math.max(r.need,r.closing):r.stock))
  const desc = (r:SupplySeason) => food ? '季末粮 '+r.closing+' · 实发 '+r.served+'/'+r.need+' · 水分 '+r.water :
    '季末矿 '+r.stock+' · 投炉 '+r.fed+' · 交仓金属 '+r.ingots
  return <section className="spHistory">
    <div className="mxLine"><strong>近 {rows.length} 季{food?'余粮':'仓矿'}</strong>
      <small>{food ? '红点缺粮 · 蓝线需求' : '金点投炉 · 蓝线一炉'}</small>
    </div>
    <div className="spBars" role="group" aria-label="逐季查看库存">
      {rows.map(r=>{
        const value = food?r.closing:r.stock
        const level = food?r.need:4
        const active = food?r.served<r.need:r.fed>0
        const label = '第 '+r.tick+' 季 · '+desc(r)
        return <button key={r.tick} title={label} aria-label={label} aria-pressed={picked===r}
          style={{'--h': Math.max(value?3:0,100*value/Math.max(maximum,level))+'%',
            '--q':100*level/Math.max(maximum,level)+'%','--flag':food?'#ff886d':'#ffda74'} as CSSProperties}
          onClick={()=>setPin(pin===r.tick?undefined:r.tick)}>
          <i/><b/>{active&&<span/>}
        </button>
      })}
    </div>
    {picked ? <div className="spPeek">
      <div className="mxLine"><b>第 {picked.tick} 季 · 季末</b><button onClick={()=>setPin(undefined)}><Radio/>回实时</button></div>
      <small>{desc(picked)}</small>
      {times && <Progress p={p} data={times}/>}
      <p>{food ? '配给前收获 '+picked.crop+'，全季购入与受援 '+sum(picked)+'，配给缺 '+(picked.need-picked.served)+'。' :
        '本地实采 '+picked.mined+'，城际直接入库 '+picked.imports+'，星矿转仓 '+picked.customs+
        (picked.released?'，栈房取回 '+picked.released:'')+'。'+
        (picked.powerMiss?'领料时缺能，鼓风箱未能开动。':picked.woodPicked?'本班改领两份木材。':'')}</p>
      <div className="spReplayButtons">
        <button disabled={busy} onClick={()=>p.review({town:t.id,tick:picked.tick,phase:0})}><History/>从季初跟拍</button>
        {note&&<button disabled={busy} onClick={()=>recall(note)}>回看 · {note.stage}</button>}
      </div>
    </div>:<div className="mxLine"><small>{rows[0].tick} 季</small><small>点柱查看当季收支</small><small>{rows.at(-1)!.tick} 季</small></div>}
  </section>
}

function Lenses({p,points}:{p:Desk;points:SupplyPoint[]}) {
  const { t,choice:c,choose }=p
  const now=supplyFocus(p.w,t,c)
  return <div className="spViews" role="group" aria-label="现场位置">
    <button aria-pressed={!!c.close&&!!c.tracking} title="跟随本城实际进程切换现场，选定地点可固定镜头"
      onClick={()=>choose({...c,mine:undefined,point:now,town:t.id,close:true,tracking:!c.close||!c.tracking})}>跟拍</button>
    {points.map(k=><button key={k} aria-pressed={!!c.close && now===k} data-pinned={!c.tracking}
      onClick={()=>choose({...c,mine:undefined,point:k,town:t.id,close:true,tracking:false})}>{k}</button>)}
  </div>
}
function Shipping({ w,t,choice,cargo }:Pick<Desk,'w'|'t'|'choice'|'cargo'>) {
  if (!isSupply(choice.topic)) return null
  const s=freightTo(w,t,choice.topic)
  const back=recentInterruptions(w,choice.topic).filter(r=>r.to===t.id).at(-1)
  if (back && !s) return <div className="spAlert">
    <b>{w.towns[back.from].name} → {t.name} · 已退还 {back.n} 份{back.good}</b>
    <small>{back.reason}</small>
  </div>
  if (!s) return null
  return <button className="spDelivery" onClick={()=>cargo(s.id)}>
    <Route/><span><b>{w.towns[s.from].name} → {t.name}　{s.purpose==='济粮'?'济粮':s.good} {s.n}</b>
    <small>{s.sea?'海运':'陆运'} · {dueLabel(w,s)} · {s.purpose==='济粮'?'捐赠':s.escrow+' 金托管'}</small></span>
    <ArrowUpRight/>
  </button>
}

function MarketGrain({w,t,market}:{w:World;t:Town;market:ReturnType<typeof tradeBook>['cities'][number]}) {
  const { bought,sold,orders }=grainTrade(w,t)
  const total=Math.max(1,market.amount)
  return <div className="spDeposit spMarket" aria-label="市集粮食往来">
    <div>近 32 季与 {market.peers.size} 城交易 {market.orders} 单，共 {market.amount} 份</div>
    <div className="spTradeBar" aria-hidden="true">
      <i style={{width:100*bought/total+'%'}}/><i style={{width:100*sold/total+'%'}}/>
    </div>
    <div className="spTradeKey">
      <span>买粮 {bought}</span><span>卖粮 {sold}</span><span>其他货物 {market.amount-bought-sold}</span>
    </div>
    {orders.length>0&&<details key={t.id}>
      <summary>粮食交割 · {orders.length} 单</summary>
      {orders.slice().reverse().map(r=><div className="spReceipt" key={r.id}>
        <span>{r.tick} 季 {r.phase} 刻</span><span>{w.towns[r.from].name} → {w.towns[r.to].name}</span><b>{r.n} 份</b>
      </div>)}
    </details>}
    <small>无偿救济不计入成交量。桌上的碗显示最近一次配给。</small>
  </div>
}

function Grain(p:Desk) {
  const { w,t }=p
  const v=grainView(w,t)
  const { row,ration,g,shortage,served,water,trip,freight }=v
  const points:SupplyPoint[]=['粮仓','田地']
  const market=tradeBook(w).cities[t.id]
  if(market.orders || w.macro?.hub===t.id || p.choice.point==='市集') points.push('市集')
  if (freight) points.push('货队')
  if (trip) points.push('避旱')
  const stock = t.food
  const cap = Math.max(1,t.need||t.pop) * 4
  const last = ration && ration.served>=0 && ration.need>0
  const deposits = row && [
    row.charity?'义仓 +'+row.charity:'',
    row.federal?'联邦 +'+row.federal:'',
    row.relief?'济粮 +'+row.relief:'',
    row.bought?'购粮 +'+row.bought:'',
  ].filter(Boolean)
  const timing=row && mealSequence(w,t,row)
  return <>
    <div className="mxHead"><b className={shortage?'spRed':''}>{v.stage}</b>
      <small>{t.drought?'长旱还剩 '+t.drought+' 季':t.weather}{w.macro?.hub===t.id?' · 商埠':''}</small></div>
    <Lenses p={p} points={points}/>
    {p.choice.close && p.choice.point==='市集' && !p.choice.tracking &&
      <MarketGrain w={w} t={t} market={market}/>}
    <div className="spStatus">
      <Meter name="水分" value={water} max={100} label={water+' / 100'} color={water<28?'#ef9b5c':'#71d8ef'}/>
      <Meter name="公仓" value={stock} max={cap} label={stock+' 份 · '+grainTime(t)} color="#ffd16b"/>
      {last?<Meter name={served?'实发':'上季发'} value={ration.served} max={ration.need}
        label={ration.served+' / '+ration.need} color={shortage?'#ff886d':'#76e1b7'}/>:<small>尚未配给 · 本季需求 {t.need} 份</small>}
    </div>
    {shortage>0 && <div className="spAlert">
      <b>第 {ration!.tick} 季缺 {shortage} 份{g && g.streak>1?' · 连续 '+g.streak+' 季':''}</b>
      <small>{served?'配给已结束，后来入仓的粮食留待下次分发。':'这次配给尚未开始，空碗保留上次缺口。'}</small>
    </div>}
    {timing?<Progress p={p} data={timing}/>:deposits?.length ? <div className="spDeposit">本季入粮　{deposits.join(' · ')}</div> : null}
    <Shipping {...p}/>
    {trip && <button className="spDelivery" onClick={()=>p.follow('m'+trip.id)}>
      <Route/><span><b>{trip.people.length} 人{trip.returning?'返乡':'避旱前往'+(w.towns[trip.to]?.name??'新址')}</b>
        <small>{trip.people[0]?.name}{trip.people.length>1?'等':''} · 带粮 {trip.food} · {trip.mode}</small></span><ArrowUpRight/></button>}
    <div className="mxLine"><small>{served?'配给前已收 '+row?.crop+' 份':'本季已收 '+t.harvest+' 份'}</small>
      <small>{served?'发完余 '+row?.after+' 份':'需求 '+t.need+' 份'}</small></div>
    {ration?.losses ? <p className="spRed">第 {ration.tick} 季有 {ration.losses} 人因饥饿离世。现有 {t.pop} 人在城。</p>:null}
    {(g?.reason || row?.market?.粮食) && <p>第 12 刻开市时，{[g?.reason,row?.market?.粮食].filter(Boolean).join('。')}。</p>}
    <HistoryBars {...p}/>
    <details className="spFine"><summary>粮从哪里来</summary>
      <p>公仓按本季需求折算可食季数。每季只结算一次配给。收获不足时，城镇会保留余粮、提前采购。有往来的富余邻城可出动自己的运力，无偿济粮。</p>
      <p>义仓和联邦直接调拨。跨城运输要到仓才可用。旱期、土壤水分和配给缺口各自变化。</p>
      <p>粮囤与公仓进度条满格代表至少四季。五只碗按最近配给的满足程度装饭。</p>
    </details>
  </>
}

function MineList({w,t,choice,choose}:Desk) {
  const mines=pitsFor(w,t)
  if (!mines.length) return null
  const here=supplyFocus(w,t,choice)==='矿点' && choice.close
  const tile=sourceTile(w,t,choice)
  const start=supplyOf(w,t)!.rows[0].tick
  return <section className="spPits" aria-label="本地矿点">
    <div className="mxLine"><strong>本地矿点</strong><small>第 {start}–{w.tick} 季实采</small></div>
    {mines.map(m=><button key={m.tile} aria-pressed={!!here&&tile===m.tile}
      onClick={()=>choose({...choice,town:t.id,close:true,point:'矿点',mine:m.tile,tracking:false,key:undefined})}>
      <span>{m.furnace?'炉旁':'矿点'} {m.tile%w.map.width}, {Math.floor(m.tile/w.map.width)}</span>
      <small>地块余 {m.left}</small><b>采 {m.n}</b><ChevronRight/>
    </button>)}
    <small>实际可采量取地块余量和本城可采量中较小的一项。公仓矿每炉用 4 份。</small>
  </section>
}
function Ore(p:Desk) {
  const { w,t,choice,choose }=p
  const v=oreView(w,t)
  const { line,o,local,seam,warehouse,customs,depot,freight,star }=v
  const points:SupplyPoint[]=line?['炭炉','公仓']:['公仓']
  if(v.carrier) points.push('炉工')
  if (o?.mines.length || line) points.push('矿点')
  if (freight) points.push('货队')
  if (w.orbit.port===t.id || customs || star) points.push('关仓')
  const sources=oreSources(w,t)
  const rows = [
    ...(sources.local ? [{id:-1,name:'本地实采',n:sources.local}]:[]),
    ...sources.list.map(x=>({id:x.id,name:w.towns[x.id].name,n:x.amount})),
    ...(sources.sky ? [{id:-2,name:'星矿转仓',n:sources.sky}]:[]),
  ]
  const work = v.feed || v.metal || v.reserved
  const carried=oreOnRoad(w,t)
  const timing=furnaceSequence(w,t)
  const mine=choice.close && supplyFocus(w,t,choice)==='矿点'
  return <>
    <div className="mxHead"><b className={v.wait||v.row?.powerMiss?'spRed':''}>{v.stage}</b>
      <small>{line?.built?'累计交仓 '+line.delivered+' 批':line?'炭炉筹建中':'炭炉未建'}</small></div>
    <Lenses p={p} points={points}/>
    <div className="spStats">
      <div><small>本城可采</small><b>{local}</b></div>
      <div><small>公仓可用</small><b>{warehouse}</b></div>
      <div><small>运往本城</small><b>{(freight?.n??0)+(star?.cargo.矿石??0)}</b></div>
    </div>
    {line && <div className="mxLine">
      <small>炉旁可采 {Math.min(seam??0,local)}</small>
      <small>{v.mine?'现场可取 '+v.mine+' 份':'仓矿可供 '+Math.floor(warehouse/4)+' 炉'}</small>
    </div>}
    {!!carried && <div className="spDeposit">矿工运回途中　{carried} 份 · 尚未入仓</div>}
    {mine && <MineList {...p}/>}
    {v.row?.powerMiss ? <div className="spAlert spFuel">
      <b>鼓风箱缺能 · 本班空手返回</b>
      <small>领料时少 1 份能量，矿石和木材都留在仓里。现有能量 {t.eco.stock.能量} 份，等待重新派工。</small>
    </div> : v.row?.woodPicked || v.row?.woodShift ? <div className="spDeposit spFuel">
      <b>上一班缺能 · 改用木材</b>
      <div>{v.row.woodPicked?'已领 2 份木材，本炉不用能量。':'计划领 2 份木材，尚未取到。'}鼓风箱仍保留。</div>
    </div> : line?.built && line.drive==='鼓风箱' && (v.feed||v.reserved||line.stage==='去公仓') ?
      <div className="spDeposit spFuel">鼓风焙烧 · {v.feed?'已投':v.reserved?'已领':'拟领'}木材 1 份、能量 1 份。公仓能量 {t.eco.stock.能量} 份。</div> : null}
    {v.wait && <div className="spAlert">
      <b>第 {o!.wait} 季起待矿 · 缺 {v.missing} 份</b>
      <small>{freight || star || customs || depot ? '未进入公仓的矿石还不能投料。':
        v.row?.market?.矿石 ? '开市时，'+v.row.market.矿石+'。' :
        '公仓现存 '+warehouse+' 份。'+(w.flow!.phase<12?'第 12 刻开市。':'国库现有 '+t.eco.cash+' 金。')}</small>
    </div>}
    {timing&&!mine&&<Progress p={p} data={timing}/>}
    {(star||customs>0||depot>0||w.orbit.port===t.id)&&<div className="spCustoms">
      {star && <>
        <div><b>曙港 → {t.name}　矿石 {star.cargo.矿石}</b><small>第 {star.due} 季抵港</small></div>
        <Meter name="航程" value={v.flight} max={1}
          label={star.departed+' → '+star.due+' 季'} color="#c6b0ff"/>
      </>}
      <div><small>关仓 {customs}　栈房 {depot}</small><small>{t.eco.receivingPaused?'暂缓收货':'分开保管'}</small></div>
      {!!customs && <small>星矿已抵港。等下一次通关且公仓有空位后才可用。</small>}
      {!!v.row?.customs && <small>本季已放行 {v.row.customs} 份星矿，转入公仓。</small>}
    </div>}
    <Shipping {...p}/>
    {line && <button className="spDelivery" onClick={()=>p.follow(keyFor(w,siteTarget(t.id,line)))}>
      <span><b>跟看炭炉 · {line.stage}</b><small>{v.row?.powerMiss?'本班错过领料':work ? line.operation :
        (line.reason && !(line.reason.includes('等待送来矿石') && v.ready)) ? line.reason :
        (v.ready?'原料已备，等待下一班':line.operation)}</small></span><ArrowUpRight/>
    </button>}
    <div className="mxLine"><small>金属存量 {t.eco.stock.金属}</small><small>目标 {v.goal} 份</small></div>
    {o?.reason && <p>第 12 刻开市时，{[o.reason,
      !v.wait||freight||star||customs||depot?v.row?.market?.矿石:undefined].filter(Boolean).join('。')}。</p>}
    {!!rows.length && <div className="spSources">
      <div className="mxLine"><strong>矿从哪里来</strong><small>第 {sources.start}–{w.tick} 季</small></div>
      {rows.map((r,i)=><button key={r.id} title={r.id<0?'定位本城设施':'查看供矿城'} onClick={()=>
        choose({...choice,key:undefined,mine:undefined,tracking:false,town:r.id<0?t.id:r.id,close:r.id<0,point:r.id===-1?'矿点':r.id===-2?'关仓':undefined})}>
        <span>{r.name}</span><i><b style={{width:r.n*100/sources.total+'%',background:r.id===-2?'#c3abff':r.id===-1?'#ffce74':i%2?'#7de2dc':'#8bdafa'}}/></i>
        <small>{r.n} 份</small><ChevronRight/>
      </button>)}
      <small>按实采、城际交割和星矿转仓统计。公仓混储，单炉不溯源。</small>
    </div>}
    {!mine && <MineList {...p}/>}
    <HistoryBars {...p}/>
  </>
}
// An empty town may have lost its last resident many seasons ago, outside
// the rolling ledger. Use the permanent record, never infer a cause from
// today's food stock or from the last grave, which can belong to a traveller.
function SeasonReview({w,t,choice,pause,review,busy,cargo}:Desk) {
  const q = supplyOf(w,t)!
  const {grain:g,ore:o} = q
  const start = o.since
  const vacant = !t.pop && t.polity.vacant
    ? w.history.find(e=>e.id===t.polity.union && e.borders?.[t.id]?.[1]===0 &&
        ((e.kind==='废城' && e.town===t.id) || e.kind==='迁都'))
    : undefined
  const [value,change] = useState<string>()
  const [phase,setPhase] = useState(0)
  const links: [string,number|undefined][] = choice.topic==='粮情'
    ? [['旱期开始',g.since],['开始短缺',g.deficit],['发足口粮',g.recovered],['粮仓回稳',g.safe]]
    : [['本地采空',o.dry],['城际交矿',o.supplyTick],['开始待矿',o.wait],['复炉交货',o.resume]]
  const recent=links.filter((v):v is [string,number]=>v[1]!==undefined && v[1]>=start)
    .sort((a,b)=>a[1]-b[1])
  const last = w.flow!.phase
  const meal = !t.pop ? q.rows.slice().reverse().find(r=>r.need>0 && r.served>=0) : undefined
  const fallback = Math.max(start,Math.min(w.tick, vacant?.tick ?? meal?.tick ?? recent.at(-1)?.[1] ?? w.tick - 1))
  const tick = value===undefined ? fallback : Number(value)
  const valid = Number.isInteger(tick) && tick>=start && tick<=w.tick
  const past = valid && (tick<w.tick || phase<last)
  const hasPast = w.tick>start || last>0
  const earlier = (tick:number,phase=0)=>review({town:t.id,tick,phase})
  const history = !t.pop && vacant ? w.series.filter(s=>s.tick>=start && s.tick<vacant.tick && s.pop[t.id]>0).slice(-3) : []
  const controls = <>
    <form onFocus={pause} onSubmit={e=>{e.preventDefault(); if(past&&!busy)earlier(tick,phase)}}>
      <label><input aria-label="回看季数" type="number" inputMode="numeric" min={start} max={w.tick}
        value={value??fallback} onChange={e=>change(e.target.value)} required/>季</label>
      <select aria-label="回看刻数" value={phase} onChange={e=>setPhase(Number(e.target.value))}>
        {Array.from({length:25},(_,i)=><option key={i} value={i}>{i===0?'季初 0 刻':i===24?'季末 24 刻':i+' 刻'}</option>)}
      </select>
      <button disabled={busy||!past}>回看现场</button>
    </form>
    <small>{!valid?'请输入 '+start+' 至 '+w.tick+' 之间的整季数。':
      !past?'请选择当前时刻之前的时间。':'点「播放」继续跟拍。原世界仅在本页保留。'}</small>
    {past && !!w.actions.length && <small>保留到所选刻为止的操作。此后的指令不会自动重做。</small>}
    {!!recent.length && <div className="spReplayButtons" aria-label="从事件所在季的季初跟拍">
      <small>从以下事件所在季的季初跟拍</small>
      {recent.map(([name,n])=><button key={name} disabled={busy||(n===w.tick&&!last)}
        title={'回到第 '+n+' 季初，跟拍本季变化'} onClick={()=>earlier(n)}>{name} · {n} 季</button>)}
    </div>}
  </>
  if(!t.pop) return <section className="spReview spVacant">
    <div className="mxHead"><b>{t.name} · 空城</b>{vacant&&<small>第 {vacant.tick} 季记为空城</small>}</div>
    <p>本城已无人居住。{vacant?.kind==='废城'?'旧址、公库和技术仍保留。':vacant?.text}</p>
    {meal && choice.topic==='粮情' && <div className="spAlert">
      <b>第 {meal.tick} 季 · 实发 {meal.served} / {meal.need}</b>
      <small>当季收获 {meal.crop} 份，配给后余 {meal.after} 份。{meal.losses>0&&meal.losses+' 人因饥饿离世。'}</small>
    </div>}
    <Shipping w={w} t={t} choice={choice} cargo={cargo}/>
    {!!history.length && <div className="spCensus">
      <small>空城前的记录 · 每 20 季取样，点行回看季末</small>
      {history.map(s=><button key={s.tick} disabled={busy} onClick={()=>earlier(s.tick,24)}>
        <span>第 {s.tick} 季</span><b>{s.pop[t.id]} 人</b><span>存粮 {s.food[t.id]} 份</span><ChevronRight/>
      </button>)}
    </div>}
    {hasPast && <><strong>按季回看 · 第 {start}–{w.tick} 季</strong>{controls}</>}
  </section>
  if(!hasPast) return null
  return <details className="spReview">
    <summary onClick={e=>{if(!e.currentTarget.parentElement?.hasAttribute('open')) pause()}}>
      按季回看 <small>第 {start}–{w.tick} 季</small>
    </summary>
    {controls}
  </details>
}

export function SupplyDesk(p:Desk) {
  if (!current(p.w,p.t)) return <p>本城刚刚建立，下一季开始记录粮矿收支。</p>
  return <div className="spDesk">
    {!!p.t.pop && (p.choice.topic==='粮情'?<Grain {...p}/>:<Ore {...p}/>)}
    <SeasonReview {...p}/>
  </div>
}
