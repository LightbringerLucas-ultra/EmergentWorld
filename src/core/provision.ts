import type { Emit, Power, Town, World } from './types'
import type { Shipment } from './freight'
import type { ProductionLine } from './productionLines'
import type { Flight } from './orbit'
import { mirror, record } from './macro'
import { stockAt } from './resources'

// A row is taken at the ration bell and completed AFTER the institutions,
// the carriers and the warehouse have all had their turn. Opening, issue
// and closing balances are deliberately three different observations.
export type SupplySeason = {
  tick: number
  dry: boolean
  opening: number
  water: number
  crop: number
  need: number
  served: number
  waste: number
  after: number
  bought: number
  charity: number
  federal: number
  relief: number
  losses: number
  closing: number
  reserve: number
  stock: number
  mined: number
  pits?: { tile:number; n:number }[]
  local: number
  imports: number
  released?: number
  market?: { 粮食?: string; 矿石?: string }
  customs: number
  fed: number
  ingots: number
  powerMiss?: boolean
  woodShift?: boolean
  woodPicked?: boolean
}

export type SupplyCity = {
  rows: SupplySeason[]
  grain: {
    since?: number
    low?: number
    deficit?: number
    recovered?: number
    safe?: number
    loss: number
    streak: number
    duration: number
    aidTick: number
    warning?: number
    target: number
    reason: string
    ship?: number
    orderTick?: number
    source?: number
    arrivals: number
  }
  ore: {
    initial: number
    dry?: number
    seam?: number
    low?: number
    wait?: number
    charge?: number
    resume?: number
    last?: number
    lastBatch?: number
    orderTick?: number
    ship?: number
    supplier?: number
    supplyTick?: number
    lead?: number
    reporting?: boolean
    noted?: number
    stable?: number
    run: number
    interruptions: number
    target: number
    reason: string
    source?: '现场' | '公仓'
    next?: number
    fed: number
    made: number
    since: number
    mines: { tile: number; tick: number; amount: number }[]
  }
}
export type Provision = { start: number; cities: Record<number, SupplyCity> }
export const newProvision = (start: number): Provision => ({ start, cities: {} })
export const seasonWindow = 20
export const supplyOf = (w: World, t: Town) => w.macro?.provision?.cities[t.id]
export const furnace = (t: Town) => t.eco.lines?.find(l => l.kind === '炭炉')
export function seamLeft(w: World, t: Town, line = furnace(t)) {
  return line ? stockAt(w, line.tile, '矿石')?.after ?? 0 : undefined
}
// A furnace dependent on deliveries stops building a 42-unit metal pile
// when ore is scarce. Keep the 15 metal needed for the largest research
// project plus a cushion for workshops during the observed lead time.
export function metalGoal(w: World, t: Town, line = furnace(t)) {
  const q = supplyOf(w,t)
  if (!q || !line?.built || (t.eco.ore && seamLeft(w,t,line))) return 42
  const work = t.eco.lines?.reduce((n,l) => n + (l.built &&
    (l.kind === '蒸汽工场' || l.kind === '灵能工场' || l.kind === '芯片工坊') ? 1 : 0), 0) ?? 0
  const lead = Math.min(5, q.ore.lead ?? 3)
  return Math.min(42, 16 + Math.min(12, work * lead) + (t.eco.cash >= 60 ? 4 : 0))
}
export function rationOf(w: World, t: Town) {
  const rows = supplyOf(w,t)?.rows
  if (!rows) return
  const row = rows.at(-1)
  return row && row.served >= 0 ? row : rows.at(-2)
}
export function shortfall(w: World, t: Town) {
  const r = rationOf(w,t)
  return r && r.served >= 0 ? r.need - r.served : 0
}
export function current(w: World, t: Town) {
  const row = supplyOf(w,t)?.rows.at(-1)
  return row?.tick === w.tick ? row : undefined
}
export function openProvision(w: World) {
  const p = w.macro!.provision!
  for (const t of w.towns) {
    const city: SupplyCity = p.cities[t.id] ??= {
      rows: [],
      grain: { ...(t.drought ? { since: w.tick } : {}), loss: 0, streak: 0,
        duration: 0, aidTick: -100, reason: '', target: 0, arrivals: 0 },
      ore: { initial: t.eco.ore, since: w.tick, reason: '', target: 0, fed: 0, made: 0, mines: [], run: 0, interruptions: 0 },
    }
    const rows = city.rows
    rows.push({
      tick: w.tick, dry: !!t.drought, opening: t.food, water: t.eco.nature.water,
      crop: 0, need: 0, served: -1, after: 0, waste: 0, bought: 0, charity: 0,
      federal: 0, relief: 0, losses: 0, closing: -1, reserve: t.eco.ore,
      stock: t.eco.stock.矿石, mined: 0, local: 0, imports: 0, customs: 0, fed: 0, ingots: 0,
    })
    if (rows.length > seasonWindow) rows.shift()
    const { grain, ore } = city
    if (t.drought && grain.since === undefined) grain.since = w.tick
    grain.target = ore.target = 0
    grain.reason = ore.reason = ''
  }
}

// A change in warehouse inventory cannot by itself prove a missed meal.
export function settleRations(w: World, t: Town, balance: number, waste: number, emit: Emit) {
  const city = supplyOf(w,t), r = current(w,t)
  if (!city || !r) return
  const g = city.grain, missing = Math.max(0, -balance)
  r.need = t.need
  r.served = t.need - missing
  r.after = t.food
  r.water = t.eco.nature.water
  r.crop = t.harvest
  r.waste = waste
  if (!r.need) {
    g.streak = g.duration = g.loss = 0
    delete g.deficit
    delete g.low
    return
  }
  const detail = '季初存粮 ' + r.opening + '，配给前收获 ' + r.crop + '，实发 ' + r.served +
    ' / ' + r.need + '，发完余 ' + t.food + '。土壤水分 ' + r.water + '。'
  if (missing) {
    const first = !g.streak
    g.streak++
    g.duration = 0
    g.loss += missing
    if (first) {
      g.deficit = w.tick
      delete g.recovered
    }
    if (first || g.streak === 3)
      record(w, emit, t, '粮情', first ? '配给短缺' : '连季缺粮',
        t.name + (first ? '配给缺 ' : '已连续三季缺粮，本季缺 ') + missing + ' 份',
        detail + '配给后收到的粮食留到下次分配。', undefined, [t.polity.crisis])
  } else {
    g.duration++
    if (g.streak) {
      g.recovered = w.tick
      record(w, emit, t, '粮情', '恢复足额', t.name + '重新发足 ' + r.need + ' 份口粮',
        detail + '此前连续 ' + g.streak + ' 季短缺。' + (r.dry ? '旱期仍在持续。' : ''))
    }
    g.streak = 0
    if (g.deficit !== undefined && g.duration >= 3 && t.food >= r.need && !r.dry) {
      g.safe = w.tick
      record(w, emit, t, '粮情', '粮仓回稳', t.name + '连续 ' + g.duration + ' 季吃饱，又存下一季口粮',
        detail + '上轮危机合计短缺 ' + g.loss + ' 份。')
      delete g.deficit
      g.loss = 0
    }
  }
  if ((r.dry || g.deficit !== undefined) && balance < r.need) {
    if (!g.low && !missing)
      record(w, emit, t, '粮情', '余粮告紧', t.name + '配给后余粮不足一季', detail)
    g.low ??= w.tick
  } else if (!r.dry || t.food >= r.need * 2) delete g.low
  if (t.drought === 1) {
    record(w, emit, t, '粮情', '旱期结束', t.name + '度过最后一个旱季',
      detail + '旱期结束后，土壤和粮仓仍需各自恢复。')
    delete g.since
    delete g.warning
  }
}

export function startDrought(w: World, t: Town, id: number) {
  const g = supplyOf(w,t)?.grain
  if (!g) return
  g.since = w.tick
  delete g.warning
  mirror(w, id, '粮情', '长旱来临')
}
export function manualProvision(w: World, t: Town, power: Power, id: number) {
  const q = supplyOf(w,t)
  if (power === '矿脉') {
    if (q) {
      delete q.ore.low
      delete q.ore.dry
    }
    mirror(w,id,'矿源','增补矿脉')
  } else if (power === '干旱') {
    if (q) q.grain.since = w.tick
    mirror(w,id,'粮情','手动干旱')
  } else if (power === '祈雨' || power === '繁荣') {
    if (q) {
      delete q.grain.since
      delete q.grain.warning
    }
    mirror(w,id,'粮情','手动' + power)
  } else if (power === '赐粮') mirror(w,id,'粮情','手动赐粮')
}
export function localAid(w: World, t: Town, id: number, n: number, from?: number) {
  const r = current(w,t)
  if (!r) return
  const first = from === undefined ? !r.charity : !r.federal
  if (from === undefined) r.charity += n
  else r.federal += n
  if (first && (r.dry || t.drought || shortfall(w,t) || supplyOf(w,t)?.grain.deficit))
    mirror(w,id,'粮情',from === undefined ? '义仓开仓' : '联邦调粮',from === undefined ? {} : { other: from })
}
export function starvation(w: World, t: Town, id: number, n: number) {
  const r = current(w,t)
  if (!r) return
  r.losses += n
  mirror(w,id,'粮情','饥饿离世')
}

// The furnace may exhaust its own tile while other shafts in town remain
// productive. A town's extraction budget is never summed over shared tiles.
export function planProvision(w: World, emit: Emit) {
  for (const t of w.towns) {
    const q = supplyOf(w,t)!, ore = q.ore, l = furnace(t)
    if (t.eco.ore && ore.dry) {
      delete ore.dry
      delete ore.low
      record(w,emit,t,'矿源','地下回补',t.name + '地下重新有矿','可采总量 ' + t.eco.ore + '，尚需实际采运。')
    }
    if (!l?.built || !t.pop) continue
    const left = seamLeft(w,t,l)!
    if (left && ore.seam) delete ore.seam
    if (l.reason === '矿层已耗尽，等待送来矿石' && l.stage === '待工') waitForOre(w,t,emit)
  }
}
export function waitForOre(w: World, t: Town, emit: Emit) {
  const q = supplyOf(w,t)
  if (!q || q.ore.wait !== undefined) return
  const o = q.ore
  o.wait = w.tick
  o.run = 0
  o.interruptions++
  // Quick successive stops are part of one supply crisis. Preserve every
  // actual shift in the ledger, without interrupting the player at each one.
  o.reporting = !o.noted || w.tick-o.noted >= 16 || !!(o.stable && o.stable > o.noted) ||
    (!t.eco.stock.矿石 && w.orbit.flights.some(f=>f.to===t.id && !!f.cargo.矿石))
  delete o.charge
  if (!o.reporting) return
  o.noted = w.tick
  record(w, emit,t,'矿源','炭炉待矿', t.name + '炭炉还缺 ' + (4 - t.eco.stock.矿石) + ' 份矿石',
    '炉旁已无可直接取用的矿，公仓 ' + t.eco.stock.矿石 + ' / 4。运途、栈房、关仓的货物均不能投炉。')
}
// Equipment is pinned when the worker leaves. Learn only from a real
// failed pickup, and never change a batch already on the road.
export function switchFurnaceFuel(w: World,t: Town) {
  const q=supplyOf(w,t)
  return !!q?.ore.wait && !!q.rows.at(-2)?.powerMiss && t.eco.stock.木材>=2
}
export function missFurnacePower(w: World,t: Town,emit:Emit) {
  const q=supplyOf(w,t),r=current(w,t)
  if(!r || !q?.ore.wait) return
  r.powerMiss=true
  record(w,emit,t,'矿源','鼓风缺能',t.name+'有矿，领料时缺 1 份能量',
    '鼓风箱未能开动。本班未取走木材和矿石，下一季派工时可考虑用两份木材焙烧。')
}
export function collectFurnaceFuel(w:World,t:Town,l:ProductionLine,emit:Emit) {
  const q=supplyOf(w,t),r=current(w,t)
  if(!r || !q || l.drive || l.fitting || l.cargo.木材!==2 ||
    !q.rows.some(x=>x.tick===l.shiftTick && x.woodShift)) return
  r.woodPicked=true
  record(w,emit,t,'矿源','改用木材',t.name+'炉工改领 2 份木材',
    '上次领料时鼓风箱缺能。此班按原工艺焙烧，无需能量。'+
    (l.cargo.矿石?'已同时领走 '+l.cargo.矿石+' 份仓矿。':'仍要到炉旁实际取矿。'))
}
export function mined(w: World, t: Town, tile: number, n: number, emit?: Emit) {
  const city = supplyOf(w,t), row = current(w,t)
  if (!city || !row || !n) return
  const o = city.ore
  row.mined += n
  const pits = row.pits ??= []
  const here = pits.find(m => m.tile === tile)
  if (here) here.n += n
  else pits.push({tile,n})
  const onSite = o.mines.find(m => m.tile === tile)
  if (onSite) {
    onSite.tick = w.tick
    onSite.amount += n
  } else {
    if (o.mines.length >= 12) o.mines.sort((a,b) => a.tick-b.tick).shift()
    o.mines.push({ tile, tick: w.tick, amount: n })
  }
  if (!emit) return
  const l = furnace(t)
  if (!t.eco.ore && !o.dry) {
    o.dry = w.tick
    record(w,emit,t,'矿源','本地采空',t.name + '地下可采量归零，公仓还剩 ' + t.eco.stock.矿石,
      '本次取矿 ' + n + ' 份。地下总量、公仓存货和矿工背回的矿分别计算。',{subject:tile})
  } else if (t.eco.ore && l && l.tile === tile && !seamLeft(w,t,l) && !o.seam) {
    o.seam = w.tick
    record(w,emit,t,'矿源','炉旁采空',t.name + '炉边矿点采空',
      '全城还有 ' + t.eco.ore + ' 份地下储量，其他矿点需经矿工送仓。',{subject:tile})
  } else if (t.eco.ore && t.eco.ore <= 12 && !o.low && o.initial > 12) {
    o.low = w.tick
    record(w,emit,t,'矿源','薄矿预警',t.name + '本地可采量降至 ' + t.eco.ore,
      '全城地下总量已不足或等于三炉的用量。现存公仓矿石 ' + t.eco.stock.矿石 + '。',{subject:tile})
  }
}
export function furnaceFed(w: World, t: Town, l: ProductionLine, emit: Emit) {
  const o = supplyOf(w,t)?.ore, r = current(w,t)
  if (!o || !r) return
  const n = l.natural?.amount ?? l.lastInput.矿石 ?? 0
  if (!n) return
  const source = l.natural ? '现场' : '公仓'
  const change = source !== o.source
  o.source = source
  r.fed += n
  o.fed += n
  o.last = w.tick
  if (o.wait || change) {
    o.next = l.cycles + 1
    if (o.wait) o.charge = w.tick
    if (o.wait && !o.reporting && !change) return
    record(w,emit,t,'矿源',o.wait ? '重新投料' : source === '现场' ? '就地取矿' : '转用仓矿',
      t.name + '炭炉用' + source + '矿石 ' + n + ' 份开始加工',
      '第 ' + o.next + ' 炉。' + (source === '公仓' ? '使用公仓混储的矿石。' : '从炉旁地块实取。') +
      '投料后还需焙烧、浇铸并送仓。')
  }
}
export function metalLanded(w: World, t: Town, l: ProductionLine, n: number, held: number, emit: Emit) {
  const o = supplyOf(w,t)?.ore, r = current(w,t)
  if (!o || !r || !n) return
  r.ingots += n
  o.made += n
  o.lastBatch = w.tick
  o.run++
  if (o.run === 3 && o.resume && (!o.stable || o.stable < o.resume) && o.noted && o.noted <= o.resume) {
    o.stable = w.tick
    record(w,emit,t,'矿源','供矿回稳',t.name+'复炉后已接连交仓三批金属',
      '从第 '+o.resume+' 季重新交货算起，三批之间没有因缺矿停炉。公仓现有 '+t.eco.stock.矿石+' 份矿石。')
  }
  if (o.next !== l.cycles || o.last === undefined) return
  const resumed = !!o.wait && !!o.charge
  if (!resumed || o.reporting) record(w,emit,t,'矿源',resumed ? '复炉交货' : '首炉交货',
    t.name + (resumed ? '等矿后首批' : '换料后首批') + '金属交仓 ' + n + ' 份',
    '第 ' + l.cycles + ' 炉，第 ' + o.last + ' 季投料。' + (n-held) + ' 份进入公仓。' +
    (held ? held + ' 份存入栈房。' : '') + (resumed ? '从第 ' + o.wait + ' 季开始待矿。' : ''))
  if (resumed) {
    o.resume = w.tick
    delete o.wait
    delete o.charge
    delete o.reporting
  }
  delete o.next
}

export function closeProvision(w: World, emit: Emit) {
  for (const t of w.towns) {
    const r = current(w,t)
    if (!r) continue // A new settlement has no retroactive issue this season.
    r.closing = t.food
    r.reserve = t.eco.ore
    r.stock = t.eco.stock.矿石
    const g = supplyOf(w,t)!.grain
    if (r.dry && t.pop && t.drought && !g.warning && r.crop < r.need && t.food <= 2 * r.need && !g.streak) {
      g.warning = w.tick
      record(w,emit,t,'粮情','备荒预警', t.name + '收不抵需，开始留粮',
        '配给时已收 ' + r.crop + '，需求 ' + r.need + '。季末存粮 ' + t.food +
        '，旱期尚余 ' + t.drought + ' 季。下次开市按当时的缺口决定是否采购。')
    }
  }
}

export function orderWhy(w: World, t: Town, purpose: Shipment['purpose']) {
  const q = supplyOf(w,t)
  if (!purpose || !q || purpose === '济粮') return ''
  return (purpose === '备荒' ? q.grain.reason : q.ore.reason) + '。'
}
export function followOrder(w: World,s: Shipment) {
  const t = w.towns[s.to], q = supplyOf(w,t)
  if (!q || (s.good !== '矿石' && s.good !== '粮食')) return
  const extra = { other:s.from, subject:s.id, good:s.good }
  if (s.good === '粮食') {
    if (s.purpose === '济粮') q.grain.aidTick = w.tick
    if (!s.purpose && !t.drought && !q.grain.deficit) return
    q.grain.orderTick = w.tick
    q.grain.ship = s.id
    mirror(w,s.id,'粮情',s.purpose === '济粮' ? '邻城发粮' : '购粮启运',extra)
  } else {
    const o = q.ore
    if (!s.purpose && t.eco.ore > 12 && !o.wait && !o.seam) return
    const change = o.supplier !== undefined && o.supplier !== s.from
    if (o.reporting || !o.orderTick || w.tick-o.orderTick >= 12 || (change && !w.macro!.receipts.some(
      r=>r.to===s.to && r.good==='矿石' && r.from===s.from && r.tick>w.tick-16))) {
      o.ship = s.id
      mirror(w,s.id,'矿源',change ? '改向求矿' : '外矿启运',extra)
    }
    o.orderTick = w.tick
  }
}
export function followReceipt(w: World,s: Shipment,id: number,held: number) {
  const t = w.towns[s.to], q = supplyOf(w,t), row = current(w,t)
  if (!q || !row || (s.good !== '矿石' && s.good !== '粮食')) return
  const extra = { other:s.from, subject:s.id, good:s.good }
  if (s.status === '退还') {
    if (s.good === '矿石') mirror(w,id,'矿源','运矿中断',extra)
    else if (s.purpose || t.drought || q.grain.streak) mirror(w,id,'粮情','粮运中断',extra)
    return
  }
  if (s.good === '粮食') {
    const aid = s.purpose === '济粮'
    if (aid) row.relief += s.n
    else row.bought += s.n
    q.grain.arrivals += s.n
    q.grain.source = s.from
    if (s.purpose || t.drought || q.grain.streak || q.grain.ship === s.id)
      mirror(w,id,'粮情',aid ? '济粮入仓' : '购粮到仓',extra)
  } else {
    const o = q.ore
    row.imports += s.n-held
    const change = o.supplier !== undefined && o.supplier !== s.from
    if (o.ship === s.id || o.reporting || o.supplier === undefined)
      mirror(w,id,'矿源',held === s.n ? '矿存栈房' : change ? '新源交割' : '外矿到仓',extra)
    o.supplyTick=w.tick
    o.lead = Math.max(1,Math.ceil(((w.tick-1)*24+w.flow!.phase-s.start)/24))
    o.supplier=s.from
  }
}
export function depotAccepted(w: World,t: Town,n: number,emit: Emit) {
  const q = supplyOf(w,t)
  if (!q) return
  const row=current(w,t)
  if (row) row.released=(row.released??0)+n
  if (q.ore.wait || t.eco.stock.矿石 <= 12)
    record(w,emit,t,'矿源','栈房转仓',t.name+'从栈房取回矿石 '+n+' 份','公仓可用矿石 '+t.eco.stock.矿石+'。')
}
export function starOrder(w: World,f: Flight,id: number,docked=false) {
  if (!f.cargo.矿石) return
  mirror(w,id,'矿源',docked?'星矿抵港':'星矿离港',{subject:f.id,good:'矿石'})
}
export function customsCleared(w: World,t: Town,n: number,emit: Emit) {
  const r = current(w,t)
  if (!r || !n) return
  r.customs += n
  record(w,emit,t,'矿源','星矿转仓',t.name+'从关仓转入星矿 '+n+' 份',
    '已计入公仓，可用矿石 '+t.eco.stock.矿石+'，关仓仍有 '+w.orbit.customs[t.id]+'。')
}
