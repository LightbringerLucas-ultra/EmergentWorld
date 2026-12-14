import type { Emit, Town, World } from './types'
import type { Good } from './economy'
import type { Shipment } from './freight'
import type { ProductionLine } from './productionLines'

export const macroTopics = ['工业', '拓殖', '商路', '邦交', '粮情', '矿源'] as const
export type MacroTopic = (typeof macroTopics)[number]

export type Milestone = {
  id: number
  tick: number
  phase: number
  topic: MacroTopic
  stage: string
  town: number
  other?: number
  subject?: number
  good?: Good
  prior?: number
  text: string
  cause: string
}

export type Staging = {
  wood: number
  stone: number
  level: number
  since: number
  gain: number
  prior: number
  target: number
  reason: string
  last: number
}

export type Grid = {
  since: number
  lost: number
  low: number
  demand: number
  active: number
  supply: number
  outage: boolean
  last: number
  steps: number[]
  generated: number[]
  disrupted?: number
  recovered?: number
  wages?: { tick: number; amount: number }
  retained?: { tick: number; amount: number }
  delivery: number
  delivered: number
  source: number
}

// Each row represents ONE settled consignment, on the buyer's side.
// The exact route is a short direction string, so a later terrain change
// cannot move a historical shipment onto today's fastest path.
export type Receipt = {
  from: number
  to: number
  tick: number
  phase: number
  id: number
  order: number
  good: Good
  n: number
  gold: number
  sea: boolean
  path: string
}

export type Contact = {
  a: number
  b: number
  home: number
  away: number
  tick: number
  friction: number
  ties: number
  orders: number
  factors: string
  review: number
  fair: number
  cooldown: number
  last: number
  before: number
  after: number
}

export type MacroState = {
  provision?: import('./provision').Provision
  start: number
  notes: Milestone[]
  receipts: Receipt[]
  camps: Record<number, Staging>
  grids: Record<number, Grid>
  contacts: Record<number, Contact>
  hub: number
  hubSince: number
  markets: Record<number, { last: number; down?: { tick: number; prior: number; amount: number } }>
  center: number
  source: Record<string, { from: number; tick: number; last: number }>
}

export function newMacro(start: number): MacroState {
  return {
    start,
    notes: [],
    receipts: [],
    camps: {},
    grids: {},
    contacts: {},
    hub: -1,
    hubSince: -1,
    center: -1,
    markets: {},
    source: {},
  }
}

export type Extra = Pick<Milestone, 'other' | 'subject' | 'good' | 'prior'>
// A busy industrial city can generate more news in a decade than an
// expedition does in a century. Keep the newest occurrence of each key
// stage, then fill remaining slots by recency. Both lookups stay chronological.
const landmarks = new Set([
  '首次开机',
  '停摆',
  '补付工钱',
  '电力到货',
  '复工',
  '持续复苏',
  '立棚',
  '备料',
  '装箱',
  '待发',
  '集结',
  '启程',
  '建村',
  '折返',
  '返抵',
  '远征中止',
  '开市',
  '商埠兴起',
  '商埠易位',
  '货源转移',
  '旧市转冷',
  '旧市回暖',
  '边境交涉',
  '交涉破裂',
  '商埠调停',
  '达成和解',
  '停战重建',
  '互市开张',
])
function trimNotes(rows: Milestone[], provision = false) {
  if (rows.length <= 72) return
  // Preserve the original 72 entries for the four older topics. A run of
  // emergency orders must not evict a founding, a truce or a grid recovery.
  if (provision) {
    const group = (t: MacroTopic) => t === '粮情' || t === '矿源' ? t : '其他'
    const topic = group(rows.at(-1)!.topic)
    const related = rows.filter(e => group(e.topic) === topic)
    if (related.length <= 72) return
    const last = new Map<string, Milestone>()
    for (const row of related)
      if (topic !== '其他' || landmarks.has(row.stage)) last.set(row.stage, row)
    const first = related.find(row => last.get(row.stage) !== row) ?? related[0]
    rows.splice(rows.indexOf(first), 1)
    return
  }
  const last = new Map<string, Milestone>()
  for (const row of rows) if (landmarks.has(row.stage)) last.set(row.stage, row)
  const i = rows.findIndex((row) => last.get(row.stage) !== row)
  rows.splice(i, 1)
}

export function mirror(w: World, id: number, topic: MacroTopic, stage: string, extra?: Extra) {
  const m = w.macro
  if (!m) return
  const e = w.events.at(-1)?.id === id ? w.events.at(-1) : w.events.find((v) => v.id === id)
  if (!e) return
  m.notes.push({
    id,
    tick: e.tick,
    phase: w.flow?.phase ?? 24,
    topic,
    stage,
    town: e.town,
    text: e.text,
    cause: e.cause,
    ...extra,
  })
  trimNotes(m.notes, !!m.provision)
}

export function record(
  w: World,
  emit: Emit,
  t: Town,
  topic: MacroTopic,
  stage: string,
  text: string,
  cause: string,
  extra?: Extra,
  links: number[] = [],
  permanent = false,
) {
  const id = emit(
    t,
    topic === '拓殖' ? '整备' : topic === '邦交' ? '斡旋' : topic,
    text,
    cause,
    permanent,
    links,
  )
  mirror(w, id, topic, stage, extra)
  return id
}

export function supplyTarget(w: World, t: Town) {
  const grid = w.macro?.grids[t.id]
  if (!grid || grid.outage || grid.low < 2 || !t.machines || t.food < t.need) return 0
  return Math.min(24, t.machines)
}

export const powerLine = (l: ProductionLine) =>
  l.kind === '风场' || l.kind === '灵能工场' || l.kind === '蒸汽工场'
export function generators(t: Town) {
  const lines = (t.eco.lines ?? []).filter(powerLine)
  const owed = lines.reduce((v, l) => v + (l.wage ? l.wage.due - l.wage.paid : 0), 0)
  return { lines, owed }
}

// A delivery may power a single shift. Call a recovery sustained only after
// four uninterrupted dispatches, with local supply in three or more seasons.
export function finishIndustry(w: World, emit: Emit) {
  if (!w.macro) return
  for (const t of w.towns) {
    const g = w.macro.grids[t.id]
    if (!g) continue
    g.generated.push(t.eco.generated)
    if (g.generated.length > 16) g.generated.shift()
    if (!g.disrupted || w.tick - g.disrupted < 4) continue
    const recent = g.steps.slice(-4)
    if (recent.some((v) => v < 100)) continue
    const local = g.generated.slice(-4)
    if (local.filter((n) => n > 0).length < 3) continue
    const used = recent.reduce((n, x) => n + Math.floor(x / 100), 0)
    const slots = recent.reduce((n, x) => n + (x % 100), 0)
    if (used * 2 < slots) continue
    const imported = w.macro.receipts.reduce(
      (n, r) => n + (r.to === t.id && r.good === '能量' && r.tick > w.tick - 4 ? r.n : 0),
      0,
    )
    g.recovered = w.tick
    delete g.disrupted
    g.last = record(
      w,
      emit,
      t,
      '工业',
      '持续复苏',
      t.name + '工业连续四季运转',
      '四季累计开机 ' +
        used +
        '/' +
        slots +
        ' 台次，本地交付能量 ' +
        local.reduce((a, b) => a + b, 0) +
        '，外地运抵 ' +
        imported +
        '。至少三季有本地产出，平均开机不低于一半。',
      {},
      [g.last],
    )
  }
}

export function dispatchGrid(w: World, t: Town, emit: Emit) {
  const m = w.macro
  if (!m) return
  const e = t.eco
  if (!e.units.length) {
    if (m.grids[t.id]) delete m.grids[t.id]
    return
  }
  const q = (m.grids[t.id] ??= {
    since: w.tick,
    lost: 0,
    low: 0,
    demand: 0,
    active: 0,
    supply: 0,
    outage: false,
    last: -1,
    steps: [],
    generated: [],
    delivery: -1,
    delivered: 0,
    source: -1,
  })
  const first = q.demand === 0
  const before = q.lost
  q.demand = e.units.length
  q.active = e.active
  q.supply = e.stock.能量 + e.active
  q.outage = (w.orbit.seat[t.id]?.outage ?? 0) > 0
  q.lost = q.active ? 0 : before + 1
  q.low = q.active * 2 < q.demand ? q.low + 1 : 0
  q.steps.push(q.active * 100 + q.demand)
  if (q.steps.length > 16) q.steps.shift()
  if (q.lost === 2) q.disrupted = w.tick
  const stage =
    first && q.active
      ? '首次开机'
      : q.lost === 2
        ? '停摆'
        : before >= 2 && q.active
          ? '复工'
          : q.active && q.low === 2
            ? '限产'
            : undefined
  if (!stage) return
  const delivery =
    q.source >= 0 && q.delivery >= w.tick - Math.max(1, before)
      ? '近期从' + w.towns[q.source].name + '收到能量 ' + q.delivered + '。'
      : ''
  const cause = q.outage
    ? '磁暴令电网停摆，库存不能供电。'
    : '调度时可用能量 ' + q.supply + '，每台消耗 1。' + delivery
  const debt = generators(t).owed
  const why =
    stage === '复工'
      ? '连续停机 ' + before + ' 季后恢复。'
      : stage === '停摆'
        ? '已连续两季全体休眠。'
        : stage === '限产'
          ? '已连续两季开机不足一半。'
          : ''
  q.last = record(
    w,
    emit,
    t,
    '工业',
    stage,
    t.name + '机械' + stage + ' · ' + q.active + '/' + q.demand + ' 台',
    why + cause + (debt ? '本地供能班组尚欠工钱 ' + debt + ' 铜。' : ''),
    delivery ? { other: q.source } : {},
    [q.last, e.tech.机械生命 ?? -1, w.catalysts[t.id]],
    first,
  )
}

export const tradeWindow = 32
export function beginMacro(w: World) {
  const m = w.macro
  if (!m) return
  let expired = 0
  while (m.receipts[expired]?.tick <= w.tick - tradeWindow * 2) expired++
  if (expired) m.receipts.splice(0, expired)
}

function trace(route: number[], width: number) {
  let out = ''
  for (let i = 1; i < route.length; i++) {
    const d = route[i] - route[i - 1]
    const y = Math.round(d / width)
    out += String.fromCharCode(69 + 3 * y + d - y * width)
  }
  return out
}

export function recordedPath(w: World, row: Receipt) {
  const start = w.towns[row.from],
    width = w.map.width
  const cells = [start.x + start.y * width]
  for (let i = 0; i < row.path.length; i++) {
    const code = row.path.charCodeAt(i) - 69
    const y = Math.round(code / 3)
    cells.push(cells[i] + width * y + code - 3 * y)
  }
  return cells
}

export function receive(w: World, s: Shipment, id: number) {
  const m = w.macro
  if (!m) return
  const { from, to, n, good, sea, escrow: gold } = s
  m.receipts.push({
    from,
    to,
    tick: w.tick,
    phase: w.flow!.phase,
    id,
    order: s.id,
    n,
    gold,
    good,
    sea,
    path: trace(s.route, w.map.width),
  })
  if (m.receipts.length === 1) mirror(w, id, '商路', '开市', { other: from, good, subject: s.id })
  if (good === '能量' && m.grids[to]) {
    const q = m.grids[to]
    q.source = from
    q.delivery = w.tick
    q.delivered = n
    if (q.low >= 2) mirror(w, id, '工业', '电力到货', { other: from, good, subject: s.id })
  }
}

export type MarketRow = {
  from: number
  to: number
  good: Good
  amount: number
  prior: number
  count: number
  gold: number
  last: Receipt
}
const totals = (id: number) => ({
  id,
  imports: 0,
  exports: 0,
  prior: 0,
  amount: 0,
  orders: 0,
  gold: 0,
  peers: new Set<number>(),
})

// Rolling, non-overlapping windows. During play this only includes receipts
// already confirmed at the displayed beat, including those in this season.
export function tradeBook(w: World, filter?: Good) {
  const cities = w.towns.map((t) => totals(t.id))
  const entries = new Map<string, MarketRow>()
  for (const lot of w.macro?.receipts ?? []) {
    if (filter && lot.good !== filter) continue
    const { from, to, n, good } = lot
    const key = from + '/' + to + '/' + good
    const row = entries.get(key) ?? { from, to, good, amount: 0, prior: 0, count: 0, gold: 0, last: lot }
    entries.set(key, row)
    row.last = lot
    if (lot.tick <= w.tick - tradeWindow) {
      row.prior += n
      cities[from].prior += n
      cities[to].prior += n
    } else {
      row.amount += n
      row.count++
      row.gold += lot.gold
      cities[from].exports += n
      cities[to].imports += n
      for (const i of [from, to]) {
        cities[i].peers.add(i === from ? to : from)
        cities[i].amount += n
        cities[i].orders++
        cities[i].gold += lot.gold
      }
    }
  }
  const lanes = [...entries.values()].sort((x, y) => y.amount - x.amount || y.last.id - x.last.id)
  const ranking = cities
    .filter((c) => c.orders && w.towns[c.id].pop)
    .sort((x, y) => y.amount - x.amount || y.peers.size - x.peers.size || x.id - y.id)
  return { cities, lanes, ranking }
}

export function reviewTrade(w: World, emit: Emit) {
  const m = w.macro
  if (!m || w.tick % 4) return
  const { cities, lanes, ranking } = tradeBook(w)
  const lead = ranking.find((c) => c.peers.size >= 2 && c.orders >= 4 && c.amount >= 16)
  const old = cities[m.hub]
  const viable = old && w.towns[old.id].pop && old.peers.size >= 2 && old.orders >= 4 && old.amount >= 16
  // Require a clear lead before handing over an established market.
  if ((!viable || (lead && lead.amount * 5 >= old.amount * 6)) && m.hub !== (lead?.id ?? -1)) {
    const next = lead ? w.towns[lead.id] : undefined
    const former = old ? w.towns[old.id] : undefined
    const detail =
      next && lead
        ? '近 32 季与 ' + lead.peers.size + ' 城交割 ' + lead.orders + ' 单，进出 ' + lead.amount + ' 份。'
        : '近 32 季活跃商路不足，暂时没有城市达到商埠条件。'
    m.center = record(
      w,
      emit,
      next ?? former!,
      '商路',
      next ? (former ? '商埠易位' : '商埠兴起') : '商埠回落',
      next
        ? (former ? '商贸中心从' + former.name + '转到' : '商埠兴起 · ') + next.name
        : former!.name + '商埠回落',
      detail + (old ? former!.name + '同期进出 ' + old.amount + ' 份。' : ''),
      next && old ? { other: old.id } : {},
      [m.center, (next ?? former!).eco.lastTrade],
      m.center < 0,
    )
    m.hub = lead?.id ?? -1
    m.hubSince = w.tick
    if (lead) m.markets[lead.id] = { last: m.center }
  }
  // Losing the lead alone does not close a market. A former centre only
  // contracts after a large fall in realised volume. Remember the comparison
  // period so two thin windows cannot turn into a spurious recovery.
  for (const c of cities) {
    const hub = m.markets[c.id],
      town = w.towns[c.id]
    if (!hub || c.id === m.hub || !town.pop) continue
    const dip = hub.down
    if (!dip && c.prior >= 36 && c.amount * 3 <= c.prior) {
      hub.down = { tick: w.tick, prior: c.prior, amount: c.amount }
      hub.last = record(
        w,
        emit,
        town,
        '商路',
        '旧市转冷',
        town.name + '旧市转冷 · ' + c.prior + ' → ' + c.amount + ' 份',
        '曾任商埠。近 32 季进出量降至前期的三分之一或更低，现有 ' +
          c.orders +
          ' 单，与 ' +
          c.peers.size +
          ' 城往来。',
        {},
        [hub.last],
      )
    } else if (dip && c.amount * 3 >= dip.prior * 2 && c.peers.size >= 2 && c.orders >= 4) {
      delete hub.down
      hub.last = record(
        w,
        emit,
        town,
        '商路',
        '旧市回暖',
        town.name + '市集回暖 · ' + c.amount + ' 份',
        '第 ' +
          dip.tick +
          ' 季仅 ' +
          dip.amount +
          ' 份。近 32 季进出量已回到转冷前的三分之二以上，与 ' +
          c.peers.size +
          ' 城交割 ' +
          c.orders +
          ' 单。',
        {},
        [hub.last, town.eco.lastTrade],
      )
    }
  }
  const summaries = new Map<string, MarketRow[]>()
  for (const r of lanes) {
    if (!r.amount) continue
    const key = r.to + '/' + r.good
    const list = summaries.get(key) ?? []
    list.push(r)
    summaries.set(key, list)
  }
  for (const [key, suppliers] of summaries) {
    const old = m.source[key]
    const lead = suppliers[0]
    if (old && old.from === lead.from) {
      old.tick = w.tick
      continue
    }
    if (lead.count < 2 || lead.amount < 6 || lead.amount <= (suppliers[1]?.amount ?? 0)) continue
    if (old && w.tick - old.tick <= tradeWindow) {
      const prior = suppliers.find((r) => r.from === old.from)?.amount ?? 0
      if (lead.amount < prior + 4) continue
      const town = w.towns[lead.to]
      const id = record(
        w,
        emit,
        town,
        '商路',
        '货源转移',
        town.name + '的' + lead.good + '主供城改为' + w.towns[lead.from].name,
        '近 32 季到货，' +
          w.towns[lead.from].name +
          ' ' +
          lead.amount +
          ' 份，原主供城' +
          w.towns[old.from].name +
          ' ' +
          prior +
          ' 份。按交货量评定，在途和退款不计。',
        { other: lead.from, prior: old.from, good: lead.good },
        [lead.last.id, old.last],
      )
      m.source[key] = { from: lead.from, tick: w.tick, last: id }
    } else m.source[key] = { from: lead.from, tick: w.tick, last: lead.last.id }
  }
  for (const key in m.source) if (w.tick - m.source[key].tick > tradeWindow) delete m.source[key]
}
