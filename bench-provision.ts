// npm run bench:provision [-- --survey | --long | --large | --timing | --climate]
// All worlds here run from seed, with no player actions, rendering or disk cache.
import { strict as assert } from 'node:assert'
import { cpus, platform, release } from 'node:os'
import { create, step, replay, type World } from './src/core'
import { defaults, encode } from './src/core/rules'
import { current, seasonWindow, supplyOf } from './src/core/provision'
import { checkEco } from './src/core/economy'
import { sumMoney,sumGold } from './src/core/household'
import { grainTrade, oreSources } from './src/provisionView'
import { tradeBook } from './src/core/macro'
import { mealOf } from './src/core/civic'
import { furnaceSequence, mealSequence } from './src/supplyTiming'

const seeds=['AURORA-01','RIVER-01','NORTH-7','LUCAS','LOTUS','JADE','COAST-06','XIANG',
  'TIDE-89','SEA-33','DAWN','HARBOR','SAND','WOOD','SKY','DELTA',
  ...Array.from({length:8},(_,i)=>'LUCAS-'+(i+16))]
const world=(seed:string,flag=true,large=false,climate=defaults.climate)=>create(seed,{
  ...defaults,climate,flow:true,macro:true,...(flag?{provision:true}:{}),
  ...(large?{limit:10000 as const,start:10000}:{})
})
const bytes=(v:unknown)=>Buffer.byteLength(JSON.stringify(v))
const funds=(w:World)=>[sumGold(w),sumMoney(w)]
type Counts=Record<string,number>
const add=(c:Counts,k:string,n=1)=>{c[k]=(c[k]??0)+n}
const series=():{totals:Counts;worlds:Counts}=>({totals:{},worlds:{}})
const results=series()
function audit(w:World,cash:number[]) {
  const tag=w.seed+' / '+w.tick
  const m=w.macro!
  assert.deepEqual(funds(w),cash,tag)
  assert.equal(w.actions.length,0)
  assert(m.notes.length<=216,tag)
  assert(m.notes.filter(n=>n.topic==='粮情').length<=72)
  assert(m.notes.filter(n=>n.topic==='矿源').length<=72)
  const ids=new Set<number>()
  const food=tradeBook(w,'粮食').cities
  function person(p:{id:number}) {
    assert(!ids.has(p.id),'居民重复 '+tag)
    ids.add(p.id)
  }
  for(const t of w.towns) {
    checkEco(w,t)
    assert.equal(t.pop,t.people.alive.length,tag)
    t.people.alive.forEach(person)
    const r=current(w,t),q=supplyOf(w,t)
    if (!r||!q) {
      assert.equal(t.founded,w.tick,tag)
      continue
    }
    assert(q.rows.length<=seasonWindow && q.ore.mines.length<=12,tag)
    assert(r.served>=0 && r.served<=r.need && r.after>=0,tag)
    assert.equal(r.closing,t.food,tag)
    assert.equal(r.stock,t.eco.stock.矿石,tag)
    assert.equal(r.reserve,t.eco.ore,tag)
    assert.equal((r.pits??[]).reduce((n,p)=>n+p.n,0),r.mined,tag)
    assert(r.imports>=0 && r.customs>=0 && r.ingots>=0 && r.fed>=0 && r.local>=0,tag)
    const src=oreSources(w,t)
    assert.equal(src.local+src.sky+src.list.reduce((n,p)=>n+p.amount,0),src.total,tag)
    const market=grainTrade(w,t)
    assert.equal(market.bought,food[t.id].imports,tag)
    assert.equal(market.sold,food[t.id].exports,tag)
    const b=t.people.budget
    if (b.tick===w.tick) assert.equal(b.before+b.dues+b.bought+b.grant-b.paid-b.relief,b.after,tag)
  }
  for(const r of w.trips) r.people.forEach(person)
  for(const f of w.orbit.flights) f.people.forEach(person)
  w.orbit.colony?.people.alive.forEach(person)
  assert(ids.size<=w.setup.limit,tag)
  const orders=new Set(m.receipts.map(r=>r.order))
  assert.equal(orders.size,m.receipts.length)
  for (const r of m.receipts) assert(r.tick>w.tick-64 && r.tick<=w.tick && r.n>0 && r.gold>0,tag)
  for(const f of [...w.flow!.shipments,...w.flow!.receipts]) {
    if(f.purpose==='济粮') assert(!f.price && !f.escrow && f.good==='粮食' && !orders.has(f.id),tag)
    if(f.status==='在途' || f.status==='退还') assert(!orders.has(f.id),tag)
    if(f.status==='在途') assert.equal(f.escrow,f.price*f.n)
  }
  return ids.size
}
function survey(seed:string,n:number,large=false,verify=false,climate=defaults.climate,batch=results) {
  const w=world(seed,true,large,climate)
  const cash=funds(w)
  let last=-1,population=0,peakRows=0
  const counts:Counts={},droughts=new Map<number,{start:number;hungry:boolean;relief:boolean}>()
  // Count cities once, even when resource regeneration leads to multiple
  // depletions. Compare later seasons only. No attempt to identify a batch
  // inside pooled warehouse stock.
  const dry=new Set<number>(), ground=new Set<number>(), star=new Set<number>(), restart=new Set<number>()
  const waiting=new Set<number>(), fedAfterTrade=new Set<number>()
  for (let tick=1;tick<=n;tick++) {
    step(w)
    const m=w.macro!
    population=audit(w,cash)
    peakRows=Math.max(peakRows,m.notes.length)
    for (const t of w.towns) {
      const q=supplyOf(w,t),r=current(w,t)
      if(!q||!r) continue
      if(dry.has(t.id)) {
        if(ground.has(t.id) && r.fed>0) fedAfterTrade.add(t.id)
        if(r.imports>0) ground.add(t.id)
        if(r.customs>0) star.add(t.id)
      }
      const d=droughts.get(t.id)
      if (r.need>r.served) {
        add(counts,'缺粮城季')
        add(counts,'短缺份数',r.need-r.served)
        if (t.id===m.hub) add(counts,'商埠缺粮城季')
        if (r.dry && d) d.hungry=true
      }
      if (r.relief) {
        add(counts,'济粮实收',r.relief)
        if (r.dry && d) d.relief=true
      }
      if (r.market?.矿石?.includes('无现款')) add(counts,'无钱购矿城季')
      if (r.market?.矿石?.includes('运力已用尽')) add(counts,'运力不足城季')
      if (r.market?.矿石?.includes('没有可出售')) add(counts,'缺少矿源城季')
      if (r.customs>0) add(counts,'放行星矿',r.customs)
      if (r.woodShift) add(counts,'木材派工')
      if (r.woodPicked && r.fed) add(counts,'改用木材当季投炉')
      if (r.powerMiss) assert(!r.woodPicked,seed)
      if (r.imports>0) add(counts,'城际矿直接入仓',r.imports)
      if (q.ore.wait===tick) add(counts,'实际进入待矿')
    }
    for (const e of m.notes) {
      if (e.id<=last) continue
      last=e.id
      if (e.topic==='粮情'||e.topic==='矿源') add(counts,e.stage)
      if (e.stage==='本地采空') dry.add(e.town)
      if (e.stage==='炭炉待矿' && dry.has(e.town)) waiting.add(e.town)
      if (e.stage==='复炉交货' && waiting.has(e.town)) restart.add(e.town)
      if (e.stage==='长旱来临') droughts.set(e.town,{start:tick,hungry:false,relief:false})
      if (e.stage==='旱期结束') {
        const d=droughts.get(e.town)
        if (d && d.start<tick) {
          add(counts,'完整长旱')
          add(counts,d.hungry?'旱中短缺':'旱中始终足额')
          if(d.relief) add(counts,'旱期收到济粮')
        }
        droughts.delete(e.town)
      }
    }
  }
  add(counts,'采空城市',dry.size)
  add(counts,'采空后城际入仓城市',ground.size)
  add(counts,'采空后星矿转仓城市',star.size)
  add(counts,'采空后收到外矿再投炉城市',fedAfterTrade.size)
  add(counts,'采空后待矿城市',waiting.size)
  add(counts,'采空后待矿再交货城市',restart.size)
  const file=encode(w)
  if(verify) assert.deepEqual(encode(replay(file)),file,seed)
  for(const [k,n] of Object.entries(counts)) {
    add(batch.totals,k,n)
    if(n) add(batch.worlds,k)
  }
  console.log('world',JSON.stringify({seed,n,population,towns:w.towns.length,peakRows,digest:file.digest,
    save:bytes(file),ledger:bytes(w.macro!.provision),verify,counts}))
}
// Follow only waits already open at the cut-off. New interruptions after
// that point must not change either the sample or the completed durations.
function timing() {
  const arrivals:Counts={},amounts:Counts={},durations:number[]=[],after:number[]=[]
  const horizon=480
  for(const seed of seeds) {
    const w=world(seed)
    const waiting=new Map<number,number>()
    const shipments=new Set<number>()
    let last=-1,grains=0,ores=0
    for(let i=1;i<=horizon;i++) {
      step(w)
      const tag=seed+' / '+i
      for(const t of w.towns){
        const r=current(w,t)
        if(!r)continue
        const meal=mealSequence(w,t,r),cycle=furnaceSequence(w,t)
        if(meal)grains++
        if(cycle)ores++
        for(const display of [meal,cycle]){
          if(!display)continue
          const rows=display.moments
          for(const [j,m] of rows.entries()){
            if(m.note)assert(w.macro!.notes.includes(m.note) && m.note.town===t.id,tag)
            if(!j)continue
            const prev=rows[j-1]
            assert(prev.tick<m.tick || prev.tick===m.tick &&
              (prev.phase??0)<=(m.phase??24),tag+' '+t.name+' '+JSON.stringify(rows))
          }
        }
        if(!r.relief)continue
        const note=w.macro!.notes.find(e=>e.tick===i&&e.town===t.id&&e.stage==='济粮入仓')!
        const issue=mealOf(w,t.id)!
        const key=note.phase<issue.phase?'早到':note.phase===issue.phase?'同刻':'晚到'
        assert(meal,tag)
        const bell=meal.moments.findIndex(m=>m.label==='实发')
        const delivered=meal.moments.findIndex(m=>m.label==='济粮')
        assert(bell>=0 && delivered>=0 && (delivered<bell)===(note.phase<=issue.phase),tag)
        assert.equal(meal.moments[delivered].amount,r.relief,tag)
        add(arrivals,key)
        add(amounts,key,r.relief)
      }
      for(const e of w.macro!.notes) {
        if(e.id<=last)continue
        last=e.id
        if(e.stage==='邻城发粮')shipments.add(e.subject!)
        if(e.stage==='济粮入仓')assert(shipments.delete(e.subject!),tag)
        if(e.stage==='粮运中断' && shipments.delete(e.subject!))add(arrivals,'退运')
        if(e.stage==='炭炉待矿'){
          assert(!waiting.has(e.town),tag)
          waiting.set(e.town,i)
        }
        if(e.stage==='复炉交货'){
          assert(waiting.has(e.town),tag)
          durations.push(i-waiting.get(e.town)!)
          waiting.delete(e.town)
        }
      }
    }
    add(arrivals,'在途',shipments.size)
    assert.deepEqual([...shipments].sort(),w.flow!.shipments.filter(s=>s.purpose==='济粮').map(s=>s.id).sort())
    console.log('timeline',seed,encode(w).digest,grains,ores,'open',waiting.size)
    while(waiting.size && w.tick<1200){
      step(w)
      for(const [id,start] of waiting){
        const t=w.towns[id],o=supplyOf(w,t)!.ore
        if(o.wait===start)continue
        assert.equal(o.resume,w.tick)
        assert(current(w,t)!.ingots>0)
        after.push(w.tick-start)
        console.log('resolved',seed,t.name,start,w.tick,w.tick-start)
        waiting.delete(id)
      }
    }
    if(waiting.size)console.log('unresolved',seed,[...waiting])
    assert.equal(w.actions.length,0)
  }
  durations.sort((a,b)=>a-b)
  console.log('timing',JSON.stringify({arrivals,amounts,completed:durations.length,
    median:durations[Math.floor((durations.length-1)/2)],max:durations.at(-1),
    later:after.length,laterMax:Math.max(0,...after)}))
}

function measure(large:boolean,flag:boolean) {
  const w=world(seeds[0],flag,large)
  const n=large?24:480
  const start=performance.now()
  for(let i=0;i<n;i++)step(w)
  return {large,flag,n,ms:Math.round(performance.now()-start),save:bytes(encode(w)),
    ledger:flag?bytes(w.macro!.provision):0}
}
console.log('env',process.version,platform(),release(),cpus()[0].model)
if(process.argv.includes('--timing')) {
  timing()
} else if(process.argv.includes('--climate')) {
  // Eight additional seeds, separate counts for the two climate settings.
  for (const climate of ['温和','严酷'] as const) {
    const batch=series()
    console.log('START',climate)
    for(let i=1;i<=8;i++)survey('DELIVERY-'+String(i).padStart(2,'0'),480,false,true,climate,batch)
    console.log('RESULT',climate,JSON.stringify(batch.totals))
    console.log('SEEN',climate,JSON.stringify(batch.worlds))
  }
} else if(process.argv.includes('--survey')) {
  for(const seed of seeds)survey(seed,480)
} else if(process.argv.includes('--long')) {
  for(const seed of ['AURORA-01','XIANG','LUCAS'])survey(seed,3000,false,true)
} else if(process.argv.includes('--large')) {
  for(const seed of ['AURORA-01','LUCAS'])survey(seed,480,true,true)
} else {
  for (const flag of [false,true]) measure(false,flag)
  for (const large of [false,true]) {
    const rows:ReturnType<typeof measure>[]=[]
    for(let i=0;i<5;i++)for(const flag of [i%2===1,i%2===0]) rows.push(measure(large,flag))
    for(const flag of [false,true]) {
      const group=rows.filter(r=>r.flag===flag).sort((a,b)=>a.ms-b.ms)
      console.log('median',JSON.stringify(group[2]),'ms',group.map(r=>r.ms).join(','))
    }
  }
}
if(Object.keys(results.totals).length) {
  console.log('totals',JSON.stringify(results.totals))
  console.log('worlds',JSON.stringify(results.worlds))
}
