import type { Town, World } from './types'
import type { Good } from './economy'
import type { Shipment } from './freight'
import type { Lane } from './freightRoute'
import { freightLane } from './freightRoute'
import { duration } from './freightProgress'
import { allied } from './campaign'
import { embargo } from './social'
import { current, furnace, metalGoal, seamLeft, shortfall, supplyOf } from './provision'

// All prices, vessel requirements, shipping capacities and escrow limits still
// come from the ordinary market. Only proven demand and choice of route change.
export function reserveTargets(w: World, t: Town) {
  const city = supplyOf(w,t)
  const goals: Partial<Record<Good,number>> = { 粮食: t.need }
  if (!city || !t.pop) return goals
  const { grain, ore } = city
  const loss = Math.max(0,t.need-t.harvest)
  if (loss && (t.drought || shortfall(w,t))) {
    // Reserve only the next exposed draw, up to one season's consumption.
    // A city can still lose a crop before a caravan reaches the door.
    const buffer = Math.min(t.need, loss + (t.drought > 2 && t.eco.nature.water < 30 ? Math.ceil(loss / 2) : 0))
    goals.粮食 = t.need + buffer
    grain.target = goals.粮食
    grain.reason = '本季收成比需求少 ' + loss + '，加留 ' + buffer + ' 份备荒'
  }
  const l = furnace(t)
  if (!l?.built || t.eco.tech.冶炼 === undefined) return goals
  const goal = metalGoal(w,t,l)
  if (t.eco.stock.金属 >= goal) return goals
  const remaining = Math.min(t.eco.ore, seamLeft(w,t,l)!)
  if (remaining > 8) return goals
  const store = t.eco.stock
  const recent = city.rows.slice(-7,-1)
  const use = recent.reduce((n,r)=>n+r.fed,0)
  const lag = Math.min(5,ore.lead ?? 3)
  const exposure = Math.ceil(lag * use / (4 * Math.max(1,recent.length)))
  const capacity = t.eco.cash >= 60 ? 6 : t.eco.cash >= 28 ? 4 : t.eco.cash >= 12 ? 2 : 1
  const batches = remaining ? 1 : Math.min(capacity, Math.max(ore.wait ? 3 : 2, 1+exposure))
  const needed = Math.min(batches, Math.ceil((goal-store.金属) / 2))
  // Paid but unavailable quantities cannot be fired. They DO count against
  // another purchase. An order on the road is already excluded by trade().
  const held = pendingOre(w,t)
  const target = Math.max(0, needed * 4 - held)
  ore.target = needed * 4
  ore.reason = (remaining ? '炉旁余矿 ' + remaining : '炉旁无矿可取') + '，预备 ' + needed +
    ' 炉' + (ore.lead ? '，上批用时约 ' + ore.lead + ' 季' : '') + (held ? '，另有 ' + held + ' 份未转仓' : '')
  // Cash-poor towns reserve food money first. Never borrow for a speculative
  // buffer. The old market can still meet research and basic industry demand.
  if (t.food >= (goals.粮食 ?? 0) && (t.eco.cash >= 12 || !!ore.wait)) goals.矿石 = target
  return goals
}
export function pendingOre(w: World,t: Town) {
  const depot = w.flow?.depot.find(d => d.town === t.id && d.good === '矿石')?.quantity ?? 0
  const flight = w.orbit.flights.find(f => f.to === t.id && f.cargo.矿石)?.cargo.矿石 ?? 0
  return depot + (w.orbit.customs[t.id] ?? 0) + flight
}
export function needsStarOre(w:World, t:Town) {
  const q = supplyOf(w,t)
  if (!q || t.eco.receivingPaused || !t.pop || t.food < t.need || t.eco.stock.金属 >= metalGoal(w,t)) return false
  if (w.flow!.shipments.some(s => s.to === t.id && s.good === '矿石')) return false
  return q.ore.target >= 4 && t.eco.stock.矿石 + pendingOre(w,t) < 4
}
export function purposeOf(w: World, buyer: Town, k: Good): Shipment['purpose'] {
  const city = supplyOf(w,buyer)
  if (!city) return
  if (k === '粮食' && city.grain.target) return '备荒'
  if (k === '矿石' && city.ore.target) return '接矿'
}
export function protectSeller(w: World, seller: Town, k: Good, floor: number) {
  const city = supplyOf(w,seller)
  if (!city) return floor
  if (k==='粮食' && (seller.drought || city.grain.streak)) return Math.max(floor, 3 * seller.need)
  if (k==='矿石' && !seller.eco.ore && furnace(seller)?.built) return Math.max(floor,8,city.ore.target)
  if (k==='矿石' && city.ore.target) return Math.max(floor,city.ore.target)
  return floor
}

// A blocked or very small lot should not win solely on distance. With urgent
// orders, compare affordable deliveries per unit of journey time and price.
// This can move a struggling buyer to a nearby source or back to a bulk route.
export type Offer = { seller: Town; n: number; price: number; spare: number; lane?: Lane }
export function priorityScore(o: Offer, urgency: number) {
  const travel = duration(o.lane!)
  return Math.floor(10000 * Math.min(urgency, o.n) / ((travel + 12) * (2 + o.price)))
}
export function urgentAmount(w: World, t: Town, k: Good) {
  if (!w.macro?.provision) return 0
  const q = supplyOf(w,t)
  if (k === '粮食' && q?.grain.target && t.food < t.need * 2) return Math.max(1,q.grain.target-t.food)
  if (k === '矿石' && q?.ore.target && t.eco.stock.矿石 < 4) return 4-t.eco.stock.矿石
  return 0
}

// Keep the market's actual rejection, rather than reconstructing one from
// a treasury that can be very different by the end of the season.
export function bidResult(w:World, t:Town, good:Good, result:string) {
  if (good!=='粮食' && good!=='矿石') return
  const r=current(w,t),q=supplyOf(w,t)
  if (!r || !q || (good==='粮食' ? !q.grain.target && !q.grain.deficit && !t.drought :
    !q.ore.target && !q.ore.wait)) return
  const market=r.market??={}
  market[good]=result
}
export function prepareBids(w:World,t:Town,wanted:Partial<Record<Good,number>>,pending:Shipment[]) {
  const city=supplyOf(w,t)
  if (!city) return
  for(const good of ['粮食','矿石'] as const) {
    const n=good==='粮食'?t.food:t.eco.stock.矿石
    const demand=good==='粮食' ? (wanted.粮食??0) : city.ore.target
    if (n>=demand) continue
    const shipment=pending.find(s=>s.good===good)
    if (shipment) bidResult(w,t,good,w.towns[shipment.from].name+'已有 '+shipment.n+' 份在途，等到货')
    else if (pending.length>=2) bidResult(w,t,good,'已有两单在途，暂不加单')
    else if (good==='矿石' && n>=(wanted.矿石??0)) {
      if (pendingOre(w,t)+n>=demand) bidResult(w,t,good,'已订或待转仓的矿石足够，暂不添购')
      else if (t.food<(wanted.粮食??0)) bidResult(w,t,good,'先保障口粮，暂停备矿')
      else if (t.eco.cash<12) bidResult(w,t,good,'国库不足 12 金，暂缓额外备矿')
    }
  }
}

// A real, non-commercial caravan. Donors spend THEIR remaining freight
// capacity and keep three seasons at home. Repeated reciprocal shipments
// can qualify a neighbour even without a political union. No fabricated sale.
export function reliefOffer(w: World, buyer: Town, active: Town[]) {
  const q = supplyOf(w,buyer)
  if (!q || !buyer.drought || !buyer.need || buyer.eco.receivingPaused ||
    buyer.food >= buyer.need * 1.5 || w.tick-q.grain.aidTick < 4 ||
    (!q.grain.streak && !(q.grain.warning && buyer.food < buyer.need))) return
  const target = Math.min(Math.ceil(buyer.need/3), Math.ceil(buyer.need * 1.5)-buyer.food)
  let best: Offer | undefined
  for (const seller of active) {
    const spare = seller.food - 3 * seller.need
    if (seller === buyer || seller.drought || spare < 1 || !seller.eco.shipping ||
        seller.polity.relations[buyer.id] < -50 || buyer.polity.relations[seller.id] < -50 ||
        embargo(w,buyer,seller)) continue
    const kin = seller.polity.nation === buyer.polity.nation || allied(w,buyer,seller)
    if (!kin) {
      if (seller.polity.relations[buyer.id] < 0 || buyer.polity.relations[seller.id] < 0) continue
      let count = 0
      for (const r of w.macro!.receipts) {
        if (r.tick <= w.tick-32 || !((r.from===seller.id && r.to===buyer.id) ||
            (r.to===seller.id && r.from===buyer.id))) continue
        if (++count >= 2) break
      }
      if (count < 2) continue
    }
    const lane = freightLane(w,seller,buyer)
    if (!lane) continue
    const n = Math.min(target,spare,seller.eco.shipping)
    const offer = { seller,n,price:0,spare,lane }
    if (!best || priorityScore(offer,target) > priorityScore(best,target)) best=offer
  }
  return best
}
