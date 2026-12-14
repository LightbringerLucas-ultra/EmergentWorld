import type { Emit, Town, World } from './types'
import type { Lane } from './freightRoute'
import { duration, nextCursor } from './freightProgress'
import { repay, reserve, type Good } from './economy'
import { embargo } from './social'
import { closed } from './industry'
import { fund, paid } from './lifeEvents'
import { receive } from './macro'
import { followOrder, followReceipt, depotAccepted, orderWhy } from './provision'

export type Shipment = Lane & {
  purpose?: '备荒' | '济粮' | '接矿'
  id: number
  from: number
  to: number
  good: Good
  n: number
  price: number
  escrow: number
  woven: boolean
  cursor: number
  start: number
  status: '在途' | '交货' | '退还'
  end?: number
  reason?: string
}
const now = (w: World) => (w.tick - 1) * 24 + w.flow!.phase
function store(t: Town, k: Good, n: number) {
  if (k === '粮食') {
    t.food += n
    return 0
  }
  const qty = Math.min(reserve - t.eco.stock[k], n)
  t.eco.stock[k] += qty
  return n - qty
}
// A full warehouse may also belong to a seller receiving returned goods.
// Aggregate overflow by owner and good until working stock has room again.
export function addStock(w: World, t: Town, good: Good, n: number) {
  const held = store(t, good, n)
  if (held) {
    const depot = w.flow!.depot
    const bin = depot.find((d) => d.town === t.id && d.good === good)
    if (bin) bin.quantity += held
    else depot.push({ town: t.id, good, quantity: held })
  }
  return held
}
function escrow(t: Town, s: Shipment) {
  return { ...fund(t, '托管', s.id), name: t.name + '货运 #' + s.id + ' 托管' }
}
export function dispatch(
  w: World,
  seller: Town,
  buyer: Town,
  k: Good,
  n: number,
  price: number,
  woven: boolean,
  lane: Lane,
  emit: Emit,
  purpose?: Shipment['purpose'],
) {
  const a = seller.eco,
    b = buyer.eco
  const total = n * price
  if (k === '粮食') {
    seller.food -= n
    a.foodNote += '发运口粮 ' + n + '。'
  } else a.stock[k] -= n
  // One consignment of six bundles and six reserved bundles at destination.
  if (woven) b.stock.纤维 -= 6
  b.cash -= total
  const used = purpose === '济粮' ? 0 : Math.min(b.shipping, n)
  b.shipping -= used
  a.shipping -= n - used
  const detail = purpose === '济粮'
    ? seller.name + '给' + buyer.name + '送出 ' + n + ' 份粮食，保留三季口粮，自担运力，不收货款。预计 ' + duration(lane) + ' 刻后到达。'
    :
    seller.name +
    '发往' +
    buyer.name +
    '，装运' +
    k +
    ' ' +
    n +
    ' 份，单价 ' +
    price +
    ' 金。买方托管 ' +
    total +
    ' 金，预计 ' +
    duration(lane) +
    ' 刻后交割。' +
    (woven ? '买方另封存 6 份本地纤维，送达后合织船帆。' : '')
  const id = emit(
    buyer,
    '货运',
    (lane.sea ? '海运' : '陆运') + (purpose ? purpose : '发货') + ' · ' + k,
    detail + (purpose ? orderWhy(w,buyer,purpose) : ''),
    false,
    [seller.polity.anchor, buyer.polity.anchor, b.loan?.id ?? -1].filter((v) => v >= 0),
  )
  const order: Shipment = {
    ...lane,
    route: lane.route.slice(),
    id,
    from: seller.id,
    to: buyer.id,
    good: k,
    n,
    price,
    escrow: total,
    woven,
    cursor: 0,
    start: now(w),
    status: '在途',
    ...(purpose ? { purpose } : {}),
  }
  w.flow!.shipments.push(order)
  if (total) paid(w, fund(buyer, '国库'), escrow(buyer, order), total, '金', '货运托管 #' + id)
  if (w.macro?.provision) followOrder(w,order)
}
function arrive(w: World, s: Shipment, seller: Town, buyer: Town, emit: Emit) {
  const { good, n, price, woven } = s
  const stored = woven ? 0 : addStock(w, buyer, good, n)
  if (s.purpose === '济粮') {
    buyer.eco.foodNote += '邻城济粮到仓 ' + n + '。'
    s.status = '交货'
    s.reason = seller.name + '无偿运来的 ' + n + ' 份救济粮已存入' + buyer.name + '公仓。'
    const id = emit(buyer,'粮援','济粮 #' + s.id + ' 送达',s.reason,false,[s.id])
    followReceipt(w,s,id,0)
    return
  }
  if (woven) buyer.eco.sails = 8
  if (good === '粮食') buyer.eco.foodNote += '购粮到货 ' + n + '。'
  seller.eco.cash += s.escrow
  paid(w, escrow(buyer, s), fund(seller, '国库'), s.escrow, '金', '货运交割 #' + s.id)
  if (!seller.eco.loan && seller.eco.credit < 70)
    seller.eco.credit = Math.min(70, seller.eco.credit + Math.ceil(s.escrow / 4))
  repay(w, seller, s.escrow)
  s.status = '交货'
  s.reason =
    buyer.name +
    '收到' +
    good +
    ' ' +
    n +
    ' 份，' +
    seller.name +
    '收到 ' +
    s.escrow +
    ' 金。' +
    (woven ? '两地纤维各耗 6 份，合织的帆可用 8 季。' : stored ? '其中 ' + stored + ' 份暂存栈房。' : '')
  const id = emit(buyer, '贸易', '货运 #' + s.id + ' 送达', s.reason, false, [s.id])
  function book(t: Town, other: Town, qty: number) {
    t.polity.contacts[other.id]++
    t.eco.lastTrade = id
    t.eco.deals.push({ id, tick: w.tick, good, partner: other.id, quantity: qty, price, woven })
    if (t.eco.deals.length > 8) t.eco.deals.shift()
  }
  book(buyer, seller, n)
  book(seller, buyer, -n)
  if (w.macro) receive(w, s, id)
  if (w.macro?.provision) followReceipt(w,s,id,stored)
}
function refund(w: World, s: Shipment, seller: Town, buyer: Town, why: string, emit: Emit) {
  let held = addStock(w, seller, s.good, s.n)
  if (s.woven) held += addStock(w, buyer, '纤维', 6)
  if (s.good === '粮食') seller.eco.foodNote += '口粮退回 ' + s.n + '。'
  buyer.eco.cash += s.escrow
  if (s.escrow) paid(w, escrow(buyer, s), fund(buyer, '国库'), s.escrow, '金', '货运退款 #' + s.id)
  s.status = '退还'
  s.reason =
    why +
    '，撤销订单。' +
    seller.name +
    '收回' +
    s.good +
    ' ' +
    s.n +
    ' 份，' +
    buyer.name +
    '收回 ' +
    s.escrow +
    ' 金。' +
    (s.woven ? '本地纤维解除封存。' : '') +
    (held ? held + ' 份暂存栈房。' : '')
  if (s.purpose==='济粮') s.reason=why+'，'+seller.name+'收回 '+s.n+' 份救济粮。'
  const id = emit(buyer, '退货', '货运 #' + s.id + ' 取消', s.reason, false, [s.id])
  if (w.macro?.provision) followReceipt(w,s,id,held)
}
function interruption(w: World, s: Shipment, a: Town, b: Town, target: number) {
  if (!a.pop || !b.pop) return '城内无人办理交接'
  if (embargo(w, a, b)) return '两国禁运'
  if (a.polity.relations[b.id] < -50 || b.polity.relations[a.id] < -50) return '两城停止往来'
  if (closed(w, a) || closed(w, b)) return '城内道路封闭'
  // Check every intervening water tile even when a ship moves four in one tick.
  for (let i = s.cursor; i <= target; i++) {
    const kind = w.map.tiles[s.route[i]]
    const sea = i >= s.boarding && i < s.landing
    if (sea !== kind < 2 || kind === 7) return '地貌变化阻断路线'
  }
}

export function advanceCargo(w: World, emit: Emit) {
  const f = w.flow
  if (!f || !f.phase) return
  for (let i = f.depot.length - 1; i >= 0; i--) {
    const d = f.depot[i]
    if (w.towns[d.town].eco.receivingPaused) continue
    const before = d.quantity
    d.quantity = store(w.towns[d.town], d.good, d.quantity)
    if (w.macro?.provision && d.good === '矿石' && before > d.quantity)
      depotAccepted(w,w.towns[d.town],before-d.quantity,emit)
    if (!d.quantity) f.depot.splice(i, 1)
  }
  const at = now(w)
  for (let i = 0; i < f.shipments.length;) {
    const s = f.shipments[i]
    if (s.start >= at) {
      i++
      continue
    }
    const seller = w.towns[s.from],
      buyer = w.towns[s.to],
      target = nextCursor(s)
    const problem = interruption(w, s, seller, buyer, target)
    if (problem) refund(w, s, seller, buyer, problem, emit)
    else {
      s.cursor = target
      if (target !== s.route.length - 1) {
        i++
        continue
      }
      if (buyer.eco.receivingPaused) {
        s.reason = s.purpose==='济粮' ? '已抵达，暂缓收货，救济粮仍由运粮队保管。' :
          '抵达目的地，公仓暂缓收货。货物及托管款保留。'
        i++
        continue
      }
      arrive(w, s, seller, buyer, emit)
    }
    s.escrow = 0
    s.end = at
    f.shipments.splice(i, 1)
    f.receipts.push(s)
    if (f.receipts.length > 12) f.receipts.shift()
  }
}
