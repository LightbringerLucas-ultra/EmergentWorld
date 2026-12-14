import { activeCountry } from './social'
import { localAid } from './provision'
import { observeCivic } from './civic'
import { plan, ongoing, conclude } from './plans'
import { allied } from './campaign'
import { independenceAt, minimumTenure, unionName } from './names'
import { electors, referendum } from './referendum'
import type { Town, World, Emit } from './types'

const members = (w: World, id: number) => w.towns.filter((t) => t.pop && t.polity.nation === id)
export const distance = (a: Town, b: Town) => Math.round(Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2))
const civic = (t: Town) => Math.round(Math.sqrt(t.pop) * 4) + t.era * 8 + Math.floor(t.polity.unity / 10)
const setBond = (a: Town, b: Town, n: number) => {
  a.polity.relations[b.id] = b.polity.relations[a.id] = n
}
const names = (a: Town[]) => a.map((t) => t.name).join('、')
function belong(w: World, t: Town, seat: Town, reason: string, loyalty: number) {
  const p = t.polity
  p.nation = seat.id
  p.pollAfter = 0
  p.pollLosses = 0
  p.aligned = w.tick
  p.loyalty = t === seat ? 100 : loyalty
  p.loyaltyNote = reason
}
function remember(members: Town[], id: number) {
  for (const t of members) t.polity.union = id
}
function reconcile(members: Town[]) {
  for (const a of members)
    for (const b of members) if (a.id < b.id) setBond(a, b, Math.max(20, a.polity.relations[b.id]))
}

// Called by migration only after a colony or reoccupied site has residents.
export function attach(w: World, parent: Town, child: Town, emit: Emit) {
  const seat = w.towns[parent.polity.nation]
  const peers = members(w, seat.id).filter((v) => v !== child)
  const why =
    parent.name +
    '居民迁居' +
    child.name +
    '，保留母国归属。首都为' +
    seat.name +
    '，参与国内粮援与边境协防。'
  belong(w, child, seat, why, 80)
  child.polity.aidTrust = 0
  child.polity.truce = 0
  child.polity.vacant = false
  setBond(parent, child, 75)
  const group = [...peers, child]
  reconcile(group)
  const move = w.events.at(-1)
  const id = emit(
    child,
    peers.length === 1 ? '建国' : '扩张',
    child.name + '加入' + unionName(w, parent),
    why,
    true,
    [
      parent.polity.union,
      child.polity.union,
      parent.polity.founder,
      child.polity.founder,
      move?.kind === '迁徙' && move.town === child.id ? move.id : -1,
    ],
  )
  remember(group, id)
}

export function changeFlag(w: World, win: Town, lose: Town, emit: Emit, settlement: number, occupied = false) {
  const old = w.towns[lose.polity.nation],
    seat = w.towns[win.polity.nation]
  if (old === seat || !seat.pop) return -1
  if (old === lose) {
    const remaining = members(w, old.id).filter(t => t !== lose)
    if (remaining.length && !occupied) return -1
    if (remaining.length) {
      const next = remaining.reduce((a,b) => civic(a) >= civic(b) ? a : b)
      const reason = old.name + '城门易手，其余 ' + remaining.length + ' 城另以' + next.name + '为首都。'
      for (const t of remaining) belong(w, t, next, reason, Math.max(50, t.polity.loyalty))
      const moved = emit(next, '迁都', next.name + '接任首都', reason, true, [settlement, old.polity.union])
      remember(remaining, moved)
    }
  }
  const why = occupied
    ? '野外交锋后队伍实际抵达城内并完成驻留。' + lose.name + '转归' + seat.name + '，居民家系、债务和产权保留。'
    : '停战时对方累计' +
    (w.progressive && w.society.cases.some((c) => c.campaign && c.log === settlement) ? '战果' : '支持') +
    '至少高出四分之一，本城转归' +
    seat.name +
    '。保留产权、债务和家系，低效忠时仍可独立公投。'
  belong(w, lose, seat, why, 36)
  lose.polity.aidTrust = 0
  const group = members(w, seat.id)
  reconcile(group)
  const id = emit(lose, '易帜', lose.name + '由' + old.name + '转归' + seat.name, why, true, [
    settlement,
    seat.polity.union,
    lose.polity.union,
  ])
  remember(group, id)
  return id
}
export function succession(w: World, emit: Emit) {
  for (const old of w.towns) {
    if (old.pop || old.polity.nation !== old.id) continue
    const country = members(w, old.id)
    if (!country.length) continue
    const next = country.reduce((a, b) => (civic(a) >= civic(b) ? a : b))
    const why =
      old.name +
      '已无人居住。综合人口、时代与凝聚力，' +
      next.name +
      '在剩余 ' +
      country.length +
      ' 城中居首。'
    for (const t of country) belong(w, t, next, why, Math.max(60, t.polity.loyalty))
    old.polity.vacant = true
    old.polity.loyaltyNote = why
    old.polity.aidTrust = 0
    const id = emit(next, '迁都', old.name + '联邦迁都' + next.name, why, true, [
      old.polity.union,
      old.polity.crisis,
      w.catalysts[old.id],
      next.polity.anchor,
    ])
    remember([...country, old], id)
    next.polity.truce = Math.max(next.polity.truce, w.tick + minimumTenure)
  }
  for (const t of w.towns) {
    const p = t.polity
    if (!t.pop && !p.vacant) {
      const seat = w.towns[p.nation]
      const why =
        '居民降至零，' +
        (t === seat ? '城邦暂时解散。' : '退出' + seat.name + '联邦。') +
        '旧址、公库与技术记录仍保留。'
      belong(w, t, t, why, 100)
      p.aidTrust = 0
      p.vacant = true
      const id = emit(t, '废城', t.name + '已无人居住', why, true, [p.union, p.crisis, w.catalysts[t.id]])
      remember([t, ...members(w, seat.id)], id)
    } else if (t.pop && p.vacant) {
      const why = '移民在旧址定居，恢复自治，保留旧城公库与技术。'
      belong(w, t, t, why, 100)
      p.truce = w.tick + 48
      p.vacant = false
      p.union = emit(t, '复居', t.name + '恢复城邦', why, true, [p.union, w.catalysts[t.id]])
    }
  }
}

// Keep two full seasons in donor stores. The poorest reserve ratio is served first.
function relief(w: World, group: Town[], emit: Emit) {
  for (const t of group) t.polity.aid = 0
  const short = group.filter((t) => t.food < t.pop).sort((a, b) => a.food * b.pop - b.food * a.pop)
  for (const buyer of short) {
    const supplies = group
      .filter((t) => t.food > 2 * t.pop)
      .sort((a, b) => distance(a, buyer) - distance(b, buyer))
    for (const seller of supplies) {
      const n = Math.min(seller.food - 2 * seller.pop, buyer.pop - buyer.food)
      if (!n) break
      buyer.food += n
      seller.food -= n
      observeCivic(w, buyer, { kind: '粮援', from: seller.id, amount: n, left:seller.food, stock:buyer.food })
      buyer.polity.aid += n
      seller.polity.aid -= n
      buyer.polity.aidTrust = Math.min(36, buyer.polity.aidTrust + Math.ceil((n * 36) / buyer.pop))
      const id = emit(
        buyer,
        '粮援',
        seller.name + '援助' + buyer.name + ' ' + n + ' 份粮食',
        '国内按粮食缺口和距离调拨。' +
          seller.name +
          '保留两季口粮，' +
          buyer.name +
          '获粮 ' +
          n +
          '，援助提高对国家的信任。',
        false,
        [buyer.polity.union, buyer.polity.crisis],
      )
      if (w.macro?.provision) localAid(w,buyer,id,n,seller.id)
    }
  }
}

function loyalty(w: World, t: Town, seat: Town, size: number) {
  const p = t.polity,
    c = seat.polity
  if (t === seat) {
    p.loyalty = 100
    return
  }
  const range = distance(t, seat)
  const far = Math.floor(range / 3)
  const reach = (size - 2) * 5
  const dissent = p.council.policy && c.council.policy && p.council.policy !== c.council.policy ? 5 : 0
  const difference = (p.cult === c.cult ? 0 : 12) + (p.ideal === c.ideal ? 0 : 9)
  const hardship = (t.food < t.pop ? 22 : 0) + (p.unity < 50 ? 14 : 0) + (c.unity < 45 ? 8 : 0)
  const mature = w.tick - p.aligned >= minimumTenure && t.era >= 2 && t.pop >= 16 ? 18 : 0
  const target = Math.max(
    0,
    Math.min(100, 100 - far - reach - difference - dissent - hardship - mature + p.aidTrust),
  )
  p.loyalty += Math.max(-4, Math.min(4, target - p.loyalty))
  p.loyaltyNote =
    '距首都 ' +
    range +
    ' 格（−' +
    far +
    '），国土规模 −' +
    reach +
    '，信仰与价值观差异 −' +
    difference +
    '，施政分歧 −' +
    dissent +
    '，缺粮或动荡 −' +
    hardship +
    '，自治诉求 −' +
    mature +
    '，粮援信任 +' +
    p.aidTrust +
    '。效忠趋向 ' +
    target +
    '，每年最多变化 4 点。'
}

function secede(w: World, seat: Town, group: Town[], emit: Emit) {
  const ready = group.filter(
    (t) =>
      t !== seat &&
      w.tick - t.polity.aligned >= minimumTenure &&
      w.tick >= t.polity.pollAfter &&
      t.people.alive.some((p) => p.age >= 64),
  )
  const head = ready
    .filter((t) => t.polity.loyalty <= independenceAt)
    .sort((a, b) => a.polity.loyalty - b.polity.loyalty || civic(b) - civic(a))[0]
  if (!head) return
  // Vote before updating membership or frontier relationships. All cities see
  // the same world, and every neighbour retains its own independent veto.
  const voters = electors(w, seat)
  const notice = ongoing(w, head.id, '公投')
  if (w.progressive) {
    if (!notice) {
      plan(
        w,
        head,
        '公投',
        seat.name,
        '效忠 ' + head.polity.loyalty + '。公示四季，来春复核效忠和表决资格，再由各户投票。',
        4,
        emit,
      )
      return
    }
    if (notice.subject !== seat.name || notice.due > w.tick) return
  }
  const proposal = referendum(w, head, head, seat, emit, voters, notice?.id)
  if (notice)
    conclude(
      w,
      notice,
      (proposal.passed ? '通过' : '否决') + ' · 赞成 ' + proposal.yes + '，留国 ' + proposal.no,
    )
  if (!proposal.passed) return
  const ballots = [proposal.id],
    rebels = [head]
  for (const town of ready) {
    if (
      town === head ||
      town.polity.loyalty > 58 ||
      distance(town, head) > 76 ||
      distance(town, head) >= distance(town, seat)
    )
      continue
    const decision = referendum(w, town, head, seat, emit, voters, proposal.id)
    ballots.push(decision.id)
    if (decision.passed) rebels.push(town)
  }
  const oldName = unionName(w, seat)
  const why =
    head.name +
    '效忠降至 ' +
    head.polity.loyalty +
    '。' +
    head.polity.loyaltyNote +
    (rebels.length > 1 ? '各城公投分别通过，推举' + head.name + '为首都。' : '公投通过，本城独立。')
  for (const t of rebels) {
    belong(w, t, head, '脱离' + oldName + '，推举' + head.name + '为首都。', 72)
    t.polity.aidTrust = 0
    for (const other of group)
      if (!rebels.includes(other)) {
        setBond(t, other, Math.min(25, t.polity.relations[other.id]))
        // The preference for local rule survives changes of capital.
        t.polity.rifts[other.id]++
        other.polity.rifts[t.id]++
      }
  }
  const id = emit(head, '分裂', names(rebels) + '脱离' + oldName + '，成立' + unionName(w, head), why, true, [
    ...ballots,
    head.polity.union,
    head.polity.anchor,
    head.polity.council.anchor,
    seat.polity.council.anchor,
    head.polity.crisis,
    head.eco.crisisId,
    seat.polity.anchor,
  ])
  remember(group, id)
  // Newly independent cities refuse national mergers for eighty years.
  head.polity.truce = w.tick + 320
  seat.polity.truce = Math.max(seat.polity.truce, w.tick + 48)
}

function merge(w: World, active: Town[], emit: Emit) {
  const countries = active
    .filter((t) => t.id === t.polity.nation && !activeCountry(w, t) && t.polity.truce <= w.tick && t.era >= 1)
    .map((seat) => {
      const cities = members(w, seat.id)
      return { seat, cities, power: cities.reduce((n, t) => n + civic(t), 0) }
    })
  let best = 0,
    unite: (() => void) | undefined
  // A trading frontier may negotiate on behalf of both capitals. Larger
  // empires need stronger support; a hostile frontier can veto the merger.
  for (const a of countries)
    for (const b of countries) {
      if (a.seat.id >= b.seat.id) continue
      const [host, guest] = a.power >= b.power ? [a, b] : [b, a]
      const seat = host.seat,
        other = guest.seat
      if (w.progressive && !allied(w, seat, other)) continue
      if (seat.era < 2 || seat.polity.unity < 48) continue
      let strongest = 0,
        weakest = 0,
        u = seat,
        v = other
      for (const x of host.cities)
        for (const y of guest.cities) {
          const bond = x.polity.relations[y.id]
          weakest = Math.min(weakest, bond)
          if (bond > strongest) {
            strongest = bond
            u = x
            v = y
          }
        }
      if (weakest < -50 || strongest < 60) continue
      const territory = 4 * (host.cities.length + guest.cities.length - 2)
      const culture =
        (seat.polity.cult !== other.polity.cult ? 5 : 0) + (seat.polity.ideal !== other.polity.ideal ? 6 : 0)
      const pressure = other.food < other.pop && seat.food > 2 * seat.pop ? 10 : 0
      const autonomy = Math.min(24, 8 * seat.polity.rifts[other.id])
      const cost = Math.floor(distance(seat, other) / 18) + territory + culture + autonomy
      const score = strongest + pressure - cost
      if (score < 66 || score <= best) continue
      best = score
      unite = () => {
        const notice = ongoing(w, seat.id, '合并')
        if (w.progressive) {
          if (!notice) {
            plan(
              w,
              seat,
              '合并',
              other.name,
              '合并支持度 ' + score + '，门槛 66。协商四季后复核双方国力、盟约与其他提案。',
              4,
              emit,
            )
            return
          }
          if (notice.subject !== other.name || notice.due > w.tick) return
          conclude(w, notice, '通过 · 支持度 ' + score)
        }
        const before = unionName(w, other)
        const why =
          u.name +
          '与' +
          v.name +
          '关系 ' +
          strongest +
          '，粮食互补 +' +
          pressure +
          '，国土、距离与文化差异 −' +
          (cost - autonomy) +
          '，分裂经历 −' +
          autonomy +
          '，合并支持度 ' +
          score +
          ' 达到 66。' +
          '按各城人口、时代和凝聚力计算国力，' +
          seat.name +
          '一方 ' +
          host.power +
          '，' +
          other.name +
          '一方 ' +
          guest.power +
          '。各城保留本地政体。'
        const group = [...host.cities, ...guest.cities]
        for (const t of guest.cities) belong(w, t, seat, why, 72)
        reconcile(group)
        const id = emit(
          seat,
          group.length === 2 ? '建国' : '扩张',
          before + '归附' + unionName(w, seat) + '，共有 ' + group.length + ' 城',
          why,
          true,
          [
            seat.polity.union,
            other.polity.union,
            notice?.id ?? -1,
            u.polity.treaties[v.id] - 1,
            seat.polity.anchor,
            other.polity.anchor,
          ],
        )
        remember(group, id)
        seat.polity.truce = w.tick + 48
      }
    }
  unite?.()
}

export function nations(w: World, emit: Emit) {
  succession(w, emit)
  for (const t of w.towns) if (!t.pop) t.polity.aid = 0
  const active = w.towns.filter((t) => t.pop)
  const capitals = active.filter((t) => t.polity.nation === t.id)
  for (const seat of capitals) {
    const group = members(w, seat.id)
    seat.polity.loyaltyNote = group.length === 1 ? '独立城邦，自主外交。' : '首都负责国内粮援与边境协防。'
    for (const t of group) t.polity.aidTrust = Math.max(0, t.polity.aidTrust - 4)
    relief(w, group, emit)
    for (const t of group) loyalty(w, t, seat, group.length)
    if (group.length > 1) secede(w, seat, group, emit)
  }
  merge(w, active, emit)
}

// Defense projection falls with distance. Reuse the same readiness value
// for every ally without counting its population as residents of the frontier.
export function support(w: World, t: Town) {
  let value = 0
  for (const ally of w.towns) {
    if (ally === t || !ally.pop || ally.polity.nation !== t.polity.nation) continue
    value += Math.floor(
      ((ally.pop + 5 * ally.machines) * ally.polity.loyalty) / (500 + 6 * distance(t, ally)),
    )
  }
  return value
}
