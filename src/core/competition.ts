import { record, type Contact } from './macro'
import { maxTowns, type Emit, type Town, type World } from './types'
import type { Dispute } from './social'

const pair = (a: Town, b: Town) => Math.min(a.id, b.id) * maxTowns + Math.max(a.id, b.id)
export function validPair(w: World, c: Contact) {
  const a = w.towns[c.a],
    b = w.towns[c.b]
  return !!a?.pop && !!b?.pop && a.polity.nation === c.home && b.polity.nation === c.away && c.home !== c.away
}
export function fairOpen(w: World, a: Town, b: Town) {
  const c = w.macro?.contacts[pair(a, b)]
  return !!c && c.fair > w.tick && validPair(w, c)
}

export function endFair(w: World, a: Town, b: Town) {
  if (!w.macro) return
  for (const c of Object.values(w.macro.contacts)) {
    if (
      (c.home === a.polity.nation && c.away === b.polity.nation) ||
      (c.away === a.polity.nation && c.home === b.polity.nation)
    ) {
      c.review = c.fair = 0
      c.cooldown = w.tick + 24
    }
  }
}

export function cleanBorders(w: World) {
  const m = w.macro
  if (!m) return
  for (const key in m.contacts) {
    const c = m.contacts[key]
    if (!validPair(w, c) || (Math.max(c.review, c.fair, c.cooldown) <= w.tick && w.tick - c.tick > 16))
      delete m.contacts[key]
  }
}

function settled(w: World, a: Town, b: Town) {
  const deliveries = w.macro!.receipts
  let orders = 0
  for (let i = deliveries.length - 1; i >= 0; i--) {
    const row = deliveries[i]
    if (row.tick <= w.tick - 16) break
    if ((row.from === a.id && row.to === b.id) || (row.from === b.id && row.to === a.id)) orders++
  }
  return orders
}

// Only nearby settlements compete for land or a catchment. Shared needs
// and overlapping expansion plans matter. Geography alone has no penalty.
export function localPressure(w: World, a: Town, b: Town, distance: number) {
  const m = w.macro!
  const reasons: string[] = []
  let total = 0
  if (distance <= 82 && w.tick - Math.max(a.founded, b.founded) >= 16) {
    const cramped = (t: Town) => t.pop * 2 >= t.capacity * (w.setup.limit / 1000)
    const surveying = (t: Town) => (m.camps[t.id]?.level ?? 0) >= 1
    const want = (t: Town) => t.food < t.pop * 2 || t.eco.nature.water < 30
    if ((surveying(a) && surveying(b)) || (cramped(a) && cramped(b))) {
      total += distance <= 60 ? 4 : 2
      reasons.push(surveying(a) && surveying(b) ? '两地同时拓殖' : '两城人口密集')
    }
    if ((want(a) && want(b)) || ((cramped(a) || cramped(b)) && (want(a) || want(b)))) {
      total += 3
      reasons.push('口粮或水源紧张')
    }
    if (
      a.era >= 2 &&
      b.era >= 2 &&
      ((!a.eco.ore && !b.eco.ore) || (m.grids[a.id]?.low >= 2 && m.grids[b.id]?.low >= 2))
    ) {
      total += 2
      reasons.push('矿源或能源短缺')
    }
    if (total && (a.polity.council.policy === '拓建家园' || b.polity.council.policy === '拓建家园')) {
      total++
      reasons.push('拓地议案')
    }
  }
  return { total: Math.min(8, total), reasons }
}

// Annual bilateral review. Fair agreements depend on reciprocal dealings,
// not on a die roll, and must survive another spring before opening.
export function reviewPair(
  w: World,
  a: Town,
  b: Town,
  distance: number,
  contact: number,
  before: number,
  emit: Emit,
  allied: boolean,
) {
  const m = w.macro!
  const key = pair(a, b)
  const { total, reasons } = localPressure(w, a, b, distance)
  const old = m.contacts[key]
  if (!total && !contact && !old) return
  if (old && !validPair(w, old)) delete m.contacts[key]
  const c = (m.contacts[key] ??= {
    a: a.id,
    b: b.id,
    home: a.polity.nation,
    away: b.polity.nation,
    tick: w.tick,
    friction: 0,
    ties: 0,
    orders: 0,
    factors: '',
    review: 0,
    fair: 0,
    cooldown: 0,
    last: -1,
    before,
    after: before,
  })
  const former = c.friction
  const orders = settled(w, a, b)
  c.tick = w.tick
  c.before = before
  c.orders = orders
  c.factors = reasons.join('、')
  const truce = Math.max(w.society.cooling[c.home], w.society.cooling[c.away]) > w.tick
  c.friction = w.setup.rivalry ? 0 : allied || truce ? Math.floor(total / 3) : total
  const viable = before >= -30 && a.polity.unity >= 40 && b.polity.unity >= 40 && orders >= 2
  const log = (stage: string, why: string) => {
    c.last = record(w, emit, a, '邦交', stage, a.name + '与' + b.name + ' · ' + stage, why, { other: b.id }, [
      c.last,
      a.eco.lastTrade,
      b.eco.lastTrade,
    ])
  }
  if (c.fair && (w.tick >= c.fair || before < -50)) {
    c.fair = 0
    c.cooldown = w.tick + 12
    log('互市结束', '约期届满或两城禁运，同价优先结束。近 16 季交割 ' + orders + ' 单。')
  }
  if (c.review && w.tick >= c.review) {
    c.review = 0
    if (viable) {
      c.fair = w.tick + 16
      log('互市开张', '复核时近 16 季已交割 ' + orders + ' 单，两城约定互市 16 季，同价优先向对方采购。')
    } else {
      c.cooldown = w.tick + 12
      log(
        '互市搁置',
        '近 16 季交割 ' +
          orders +
          ' 单，关系 ' +
          before +
          '，凝聚力 ' +
          a.polity.unity +
          '/' +
          b.polity.unity +
          '。复核未通过。',
      )
    }
  } else if (!c.review && !c.fair && w.tick >= c.cooldown && viable && contact && (total || orders >= 3)) {
    c.review = w.tick + 4
    log('商议互市', '近 16 季交割 ' + orders + ' 单。下个春季复核贸易、关系和凝聚力。')
  }
  c.ties = Math.min(3, orders) + (c.fair > w.tick ? 2 : 0)
  if (!former && c.friction >= 3 && c.last < 0)
    log(
      '邻地竞争',
      c.factors +
        '。相距 ' +
        distance +
        ' 格，竞争 −' +
        c.friction +
        '，通商 +' +
        c.ties +
        '，关系仍会受信仰、贸易和民生影响。',
    )
  return c
}

export function relationShift(
  w: World,
  a: Town,
  b: Town,
  c: Contact | undefined,
  bond: number,
  why: string,
  emit: Emit,
) {
  if (!c) return
  c.after = bond
  const stage =
    c.before >= -50 && bond < -50
      ? '禁运'
      : c.before < -50 && bond >= -50
        ? '恢复贸易'
        : c.before > -35 && bond <= -35
          ? '关系紧张'
          : c.before <= -35 && bond > -35
            ? '关系缓和'
            : ''
  if (!stage) return
  if (bond < -50) c.fair = c.review = 0
  c.last = record(w, emit, a, '邦交', stage, a.name + '与' + b.name + ' · ' + stage, why, { other: b.id }, [
    c.last,
  ])
}

function neutral(w: World, a: Town, b: Town, mid: Town) {
  const seat = mid.polity.nation
  const tied = (t: Town) =>
    w.society.allies?.some((p) => p.nations.includes(seat) && p.nations.includes(t.polity.nation)) ?? false
  return (
    mid.pop > 0 &&
    seat !== a.polity.nation &&
    seat !== b.polity.nation &&
    mid.polity.unity >= 60 &&
    mid.food >= mid.pop &&
    tied(a) === tied(b) &&
    !w.society.cases.some((c) => c.stage !== '结束' && c.sides.some((s) => s.nation === seat))
  )
}

// An established third-party market can offer its good offices during an
// autonomous crisis. A one-sided military alliance precludes neutrality.
export function offerMediation(w: World, a: Town, b: Town, c: Dispute, emit: Emit) {
  const m = w.macro!
  const mid = w.towns[m.hub]
  if (!mid || !neutral(w, a, b, mid)) return
  const trade = (t: Town) =>
    m.receipts.filter(
      (r) =>
        w.tick - r.tick < 32 &&
        ((r.from === mid.id && r.to === t.id) || (r.from === t.id && r.to === mid.id)),
    ).length
  const x = trade(a),
    y = trade(b)
  if (x < 2 || y < 2) return
  const cause =
    mid.name +
    '近 32 季与' +
    a.name +
    '交割 ' +
    x +
    ' 单、与' +
    b.name +
    '交割 ' +
    y +
    ' 单。交涉期内需三季保持中立、各方粮足且两城稳定。'
  const id = record(
    w,
    emit,
    a,
    '邦交',
    '商埠调停',
    mid.name + '出面调停' + a.name + '与' + b.name,
    cause,
    { other: b.id, prior: mid.id, subject: c.id },
    [c.id, m.center],
  )
  c.mediation = { town: mid.id, nation: mid.polity.nation, count: 0, id }
  c.log = id
  c.campaign?.notes.push({ tick: w.tick, text: cause })
}

export function assessMediation(w: World, c: Dispute, a: Town, b: Town) {
  const m = c.mediation
  if (!m || c.cut) return ''
  const mid = w.towns[m.town]
  if (
    mid.polity.nation === m.nation &&
    neutral(w, a, b, mid) &&
    a.food >= a.pop &&
    b.food >= b.pop &&
    a.polity.unity >= 50 &&
    b.polity.unity >= 50
  )
    m.count++
  return mid.name + '调停，满足各方粮足、两城安定与商埠中立的共 ' + m.count + ' 季，需 3 季。'
}
