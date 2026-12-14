import type { World, Town } from './core/types'
import { civicLog, type CivicRecord } from './core/civic'
import { policies } from './core/council'
import { programs, portId } from './core/orbit'
import type { Plan } from './core/plans'

export const civicTopics = ['全部', '民生', '议政', '城邦', '星际'] as const
export type CivicTopic = (typeof civicTopics)[number]
export type CivicKind =
  | Exclude<CivicRecord['kind'], '充能'>
  | '公投'
  | '合并'
  | '迁入'
  | '疫病'
  | '星港'
  | '储备'
  | '航行'
  | '晨星'
export type CivicEvent = {
  key: string
  kind: CivicKind
  topic: Exclude<CivicTopic, '全部'>
  town: number
  site: 2 | 4 | 5 | 8 | 10
  tick: number
  phase: number
  rank: number
  // The short headline fits a world marker. The two others belong to the
  // actively selected site; they are never drawn on every town at once.
  label: string
  title: string
  detail: string
  value: string
  // 'other' is the provider of aid, the seat being petitioned or the
  // other side of a proposal. It never implies a real travelling party.
  other?: number
  counts?: number[]
  options?: readonly string[]
  winner?: number
  state?: 'active' | 'done' | 'idle' | 'withdrawn'
  steps?: number
  delta?: number
  total?: number
  noReplay?: boolean
  standing?: boolean
  remote?: boolean
  stores?: [Stock, Stock]
  chargeFrom?: number
  voyage?: { id: number; depart: number; due: number; progress: number; incoming: boolean }
}
export type Stock = { name: string; before: number; after: number }
export type CivicChoice = { topic: CivicTopic; key?: string; town?: number; level: '全境' | '城内' | '现场' }
export const allCities: CivicChoice = { topic: '全部', level: '全境' }
export const topicColor = {
  民生: '#ffd586',
  议政: '#8eebcc',
  城邦: '#ffaf99',
  星际: '#b8c6ff',
}
const count = (values: number[]) => values.reduce((a, b) => a + b, 0)
const recent = (w: World, tick: number) => tick <= w.tick && tick > w.tick - 4
const publicAge = (w: World, tick: number, phase: number) =>
  Math.max(0, ((w.tick - tick) * 24 + (w.flow?.phase ?? 24) - phase) / 24)
function fromRecord(w: World, r: Exclude<CivicRecord, { kind: '充能' }>, prior?: CivicRecord): CivicEvent {
  const { tick, phase, town, kind } = r
  const base = { key: kind + '/' + town + '/' + tick, kind, tick, phase, town }
  const village = w.towns[town] ?? w.orbit.colony!
  switch (r.kind) {
    case '口粮': {
      const served = r.people - r.missed
      const short = prior?.kind === '口粮' && prior.tick === tick - 1 && prior.missed > 0 ? prior.missed : 0
      return {
        ...base,
        topic: '民生',
        site: 10,
        rank: r.missed ? 91 : short ? 95 : 10,
        label: r.missed ? r.missed + ' 人缺粮' : short ? '口粮补足' : '分发口粮',
        title: r.missed ? '口粮不足' : short ? '本季恢复足额配给' : '公仓发放口粮',
        value: served + ' / ' + r.people + ' 人',
        detail:
          (short ? '上季有 ' + short + ' 人没领到粮。' : '') +
          '配给时有 ' +
          r.people +
          ' 人，' +
          served +
          ' 人领到' +
          (r.missed ? '，' + r.missed + ' 人缺粮。' : '，无人缺粮。'),
        delta: -r.missed,
        total: r.people,
        counts: [served, r.missed],
      }
    }
    case '义仓': {
      const gift = r.change > 0,
        amount = Math.abs(r.change)
      return {
        ...base,
        key: base.key + '/' + r.guild,
        topic: '民生',
        site: 10,
        rank: gift ? 49 : 108,
        label: (gift ? '存粮 ' : '开仓 ') + amount + ' 份',
        title: r.guild.replace(village.name + '·', '') + (gift ? '存粮' : '开仓济急'),
        value: (gift ? '公仓 → 义仓' : '义仓 → 公仓') + '  ' + amount + ' 份',
        detail:
          '义仓存粮 ' +
          r.prior +
          ' → ' +
          (r.prior + r.change) +
          ' 份。' +
          (gift ? '从本城余粮中留存。' : '转入本城公仓，供下季使用。'),
        delta: r.change,
        counts: [r.prior, r.prior + r.change],
        stores: [
          { name: '义仓', before: r.prior, after: r.prior + r.change },
          { name: '公仓', before: r.stock + r.change, after: r.stock },
        ],
      }
    }
    case '粮援': {
      const from = w.towns[r.from].name
      return {
        ...base,
        key: base.key + '/' + r.from,
        topic: '民生',
        site: 10,
        rank: 103,
        other: r.from,
        label: '获援 ' + r.amount + ' 份',
        title: '国内粮援',
        value: from + ' → ' + village.name + '  ' + r.amount + ' 份',
        detail: from + '公仓拨出 ' + r.amount + ' 份粮，' + village.name + '已收下。两城当季直接调拨。',
        delta: r.amount,
        stores: [
          { name: from, before: r.left + r.amount, after: r.left },
          { name: village.name, before: r.stock - r.amount, after: r.stock },
        ],
      }
    }
    case '议政': {
      const winner = policies.findIndex((v) => v === r.policy),
        high = r.tally[winner]
      const tie = r.tally.filter((n) => n === high).length > 1
      return {
        ...base,
        topic: '议政',
        site: 5,
        rank: 85,
        label: '议决' + r.policy,
        title: '居民议政',
        value: r.policy + '  ' + high + ' / ' + count(r.tally) + ' 票',
        detail: tie
          ? '最高票并列，' + (r.prior === r.policy ? '延续原政策。' : '按议案顺序确定结果。')
          : r.prior
            ? r.prior === r.policy
              ? '延续原政策。'
              : '原政策为' + r.prior + '。'
            : '首次议政，成年居民每人一票。',
        counts: r.tally,
        options: policies,
        winner,
      }
    }
    case '公学':
      return {
        ...base,
        topic: '议政',
        site: 2,
        rank: r.fibre ? 53 : 101,
        label: r.fibre ? '公学开课' : '公学停课',
        title: r.fibre ? '公学开课' : '公学未能开课',
        value: r.fibre ? '纤维 −' + r.fibre + '  ·  知识 +' + r.fibre * 2 : '缺少纤维',
        detail: r.fibre
          ? '开办公学的政策生效，每份纤维换来 2 点知识。'
          : '已通过开办公学，但本年没有可用纤维，未增加知识。',
        state: r.fibre ? 'done' : 'idle',
        delta: r.fibre,
      }
    case '结社':
      return {
        ...base,
        topic: '城邦',
        site: 5,
        rank: 79,
        label: '分会成立',
        title: r.name + '成立',
        value: r.founder + ' 创办',
        detail: '新分会奉行「' + r.custom + '」，自行保管本城的义仓储粮。',
      }
    case '社员变动': {
      const changes = [0, 0, 0]
      const name = (i: number) => (i < 0 ? '未入社' : (w.society.guilds[i]?.name ?? '社团'))
      const lines = r.moves.map(([from, to, n]) => {
        const i = from < 0 ? 0 : to < 0 ? 1 : 2
        changes[i] += n
        return (
          n +
          ' 人' +
          (i === 0 ? '加入' + name(to) : i === 1 ? '退出' + name(from) : '从' + name(from) + '转入' + name(to))
        )
      })
      const summary = changes
        .map((n, i) => (n ? ['入社', '退社', '转社'][i] + ' ' + n + ' 人' : ''))
        .filter(Boolean)
      return {
        ...base,
        topic: '城邦',
        site: 5,
        rank: 57,
        label: summary.length === 1 ? summary[0] : '社员变动 ' + count(changes) + ' 人',
        title: '社员变动',
        value: summary.join(' · '),
        detail: lines.join('。') + '。',
        counts: changes,
      }
    }
    case '推举':
      return {
        ...base,
        topic: '议政',
        site: 4,
        rank: r.system !== r.prior ? 69 : 58,
        label: r.system !== r.prior ? '转为' + r.system : '推举新首领',
        title: r.system !== r.prior ? '政体变更' : '推举新首领',
        value: r.leader + '  ·  ' + r.system,
        detail:
          r.prior === r.system
            ? '按本城政体的规则推举新首领。'
            : '从' + r.prior + '转为' + r.system + '，推举' + r.leader + '。',
      }
    case '机器议会':
      return {
        ...base,
        topic: '星际',
        site: 8,
        rank: 82,
        label: '机体选' + r.policy,
        title: '机器议会',
        value: r.policy + '  ·  ' + count(r.tally) + ' 台投票',
        detail: '参与工作的机体表决，代表为 #' + r.delegate + '。',
        counts: r.tally,
        options: programs,
        winner: programs.indexOf(r.policy),
      }
    case '启航':
      return {
        ...base,
        key: 'flight/' + r.flight,
        topic: '星际',
        site: 8,
        rank: 105,
        label: r.purpose === '移民' ? '移民启航' : '星贸启航',
        title: r.mode + '航班启航',
        value: r.passengers
          ? r.passengers + ' 人飞往晨星'
          : r.purpose === '出口'
            ? '晨星出口矿石'
            : '母星运出机件',
        detail: '星港消耗 60 点充能。航班 #' + r.flight + ' 预计第 ' + r.due + ' 季抵达。',
        total: r.passengers,
        delta: r.purpose === '出口' ? -1 : 1,
        voyage: { id: r.flight, depart: tick, due: r.due, progress: 0, incoming: r.purpose === '出口' },
      }
    case '到港':
      return {
        ...base,
        key: 'flight/' + r.flight,
        topic: '星际',
        site: 8,
        rank: 106,
        label: r.passengers ? '移民抵达' : '星贸交割',
        title: r.passengers ? '移民抵达晨星' : '星贸交割完成',
        value: r.passengers
          ? r.passengers + ' 人抵达 · 余粮 ' + r.food + ' 份'
          : r.incoming
            ? '矿石到达母星'
            : '机件到达晨星',
        detail: '航班 #' + r.flight + ' 历时 ' + (tick - r.depart) + ' 季。' + r.result + '。',
        state: 'done',
        total: r.passengers,
        voyage: { id: r.flight, depart: r.depart, due: tick, progress: 1, incoming: r.incoming },
      }
  }
}

// A proposal is not an outcome. The important boundary here is the actual
// institutional settlement at beat 22, including when a due date is missed.
function publicPlan(w: World, p: Plan): CivicEvent | undefined {
  const t = w.towns[p.town]
  if (!t || (p.end !== undefined && !recent(w, p.end))) return
  const last = w.tick - Number(!!w.flow && w.flow.phase < 22)
  const steps = Math.max(0, Math.min(4, (p.end ?? last) - p.start))
  const done = p.end !== undefined
  const withdrawn = !!p.result?.startsWith('撤回')
  const state = withdrawn ? ('withdrawn' as const) : done ? ('done' as const) : ('active' as const)
  const base = {
    key: 'plan/' + p.id,
    town: p.town,
    tick: p.end ?? p.start,
    phase: 22,
    state,
    steps,
  }
  if ((p.kind === '迁入' || p.kind === '疫病') && p.batch) {
    const sick = p.kind === '疫病',
      { count, done: n } = p.batch
    const notes = p.notes ?? []
    const action =
      notes.length <= 1 && w.actions.find((a) => a.tick === p.start && a.town === p.town && a.power === p.kind)
    return {
      ...base,
      kind: p.kind,
      topic: '城邦',
      site: sick ? 4 : 5,
      rank: sick ? 112 : 83,
      tick: p.end ?? notes.at(-1)?.tick ?? p.start,
      phase: action ? (action.phase ?? 24) : 22,
      steps: Math.min(4, Math.max(0, notes.length - 1)),
      label: (sick ? '疫病' : '落户') + (done ? '结束' : ' ' + Math.max(0, notes.length - 1) + '/4'),
      title: (sick ? '疫病' : '分批落户') + (done ? '结束' : sick ? '流行' : '登记'),
      value: (sick ? '累计离世 ' : '累计落户 ') + n + ' 人',
      detail: (done ? p.result : notes.at(-1)?.text) ?? p.reason,
      total: count,
      delta: n,
    }
  }
  if (p.kind === '公投' || p.kind === '合并') {
    const other = w.towns.find((a) => a.name === p.subject)
    const name = p.kind === '公投' ? '独立公投' : '合并提议'
    const poll =
      p.kind === '公投' && done && !withdrawn
        ? w.polls.find((q) => q.tick === p.end && q.town === t.id && q.head === t.id)
        : undefined
    const result = withdrawn
      ? '已撤回'
      : (poll && !poll.passed) || p.result?.startsWith('否决')
        ? '未通过'
        : '已通过'
    return {
      ...base,
      kind: p.kind,
      topic: '城邦',
      site: 5,
      rank: 110,
      other: other?.id,
      label: p.kind + (done ? result : '公示 ' + steps + '/4'),
      title: name + (done ? result : '公示'),
      value: t.name + (p.kind === '合并' ? ' 与 ' : done ? ' · 表决时首都为' : ' · 首都为') + p.subject,
      detail: p.result ?? '第 ' + p.due + ' 季复核。' + p.reason.split('。')[0] + '。',
      counts: poll && [poll.yes, poll.no],
      options: poll && ['独立', '留国'],
      winner: poll && Number(!poll.passed),
    }
  }
  if (p.kind === '星港' && (w.orbit.port !== t.id || withdrawn)) {
    return {
      ...base,
      key: 'port/' + t.id,
      kind: p.kind,
      topic: '星际',
      site: 8,
      rank: 81,
      label: withdrawn ? '星港撤回' : steps === 4 ? '等待验收' : '星港建设 ' + steps + '/4',
      title: p.subject + '星港' + (withdrawn ? '撤回' : '建设'),
      value: '工期 ' + steps + ' / 4 季',
      detail: p.result ?? '第 ' + p.due + ' 季起，有人值守且供电时验收。',
      noReplay: !done,
    }
  }
  if (p.kind === '晨星') {
    return {
      ...base,
      kind: '晨星',
      topic: '星际',
      site: 8,
      remote: true,
      rank: 71,
      title: '曙港 · ' + p.subject + (done ? (withdrawn ? '撤回' : '投用') : '建设'),
      label: '曙港' + p.subject + (done ? (withdrawn ? '撤回' : '投用') : steps + '/4'),
      value: '工期 ' + steps + ' / 4 季',
      detail: p.result ?? p.reason,
      noReplay: !done,
    }
  }
}
function portScene(w: World, town: number, charge?: Extract<CivicRecord, { kind: '充能' }>): CivicEvent {
  const o = w.orbit,
    seat = o.seat[town]
  const dark = !!seat.outage,
    idle = dark || o.paused || !w.towns[town].pop
  const live =
    charge && !idle && charge.tick === w.tick && charge.town === town && o.charge === charge.prior + charge.amount
      ? charge
      : undefined
  const kind = !w.towns[town].pop
    ? '无人值守'
    : dark
      ? '磁暴断电'
      : o.paused
        ? '暂停发射'
        : o.charge === 60
          ? o.flights.length
            ? '等候交割'
            : '充能就绪'
          : '星港充能'
  return {
    key: 'port/' + town,
    kind: '星港',
    town,
    topic: '星际',
    site: 8,
    tick: w.tick,
    phase: live?.phase ?? w.flow!.phase,
    rank: idle ? 77 : o.charge === 60 ? 48 : 40,
    label: kind,
    title: o.mode + '星港',
    detail: dark
      ? '本地还有 ' + seat.outage + ' 季断电。'
      : o.paused
        ? '暂停新的发射，在途航班仍可抵达。'
        : !w.towns[town].pop
          ? '原址无人值守。'
          : live
            ? (live.arc ? '消耗 1 份灵晶' : '电网供能 ' + live.amount + ' 点') +
              '，充能从 ' +
              live.prior +
              ' 升至 ' +
              o.charge +
              '。'
            : o.charge === 60 && !o.flights.length
              ? '已充满，等待满足实际发射条件。'
              : o.routeNote || '需要 60 点充能才能启航。',
    value: kind + '  ' + o.charge + ' / 60',
    state: idle ? 'idle' : 'done',
    total: 60,
    delta: o.charge,
    steps: 4,
    noReplay: !live,
    chargeFrom: live?.prior,
  }
}
function reserves(w: World, t: Town): CivicEvent {
  const joint = w.society.guilds.reduce((sum, g) => sum + (g.stores[t.id] ?? 0), 0)
  const short = t.food < t.pop
  return {
    kind: '储备',
    topic: '民生',
    key: 'stores/' + t.id,
    town: t.id,
    tick: w.tick,
    phase: w.flow!.phase,
    site: 10,
    rank: 0,
    value: '公仓 ' + t.food + '  ·  义仓 ' + joint + ' 份',
    label: '公仓 ' + t.food + ' 份',
    title: '城镇储粮',
    detail:
      '全城 ' +
      t.pop +
      ' 人。' +
      (short ? '公仓存粮低于现有人数，配给还取决于收成与调拨。' : '义仓按本城各社团合计，单独保管。'),
    counts: [joint, t.food],
    total: t.pop,
    noReplay: true,
    stores: [
      { name: '义仓', before: joint, after: joint },
      { name: '公仓', before: t.food, after: t.food },
    ],
  }
}
export function civicEvents(w: World): CivicEvent[] {
  if (!w.flow) return []
  const list: CivicEvent[] = []
  const latest = new Map<number, Extract<CivicRecord, { kind: '口粮' }>>()
  const priorMeal = (r: CivicRecord) =>
    civicLog(w).find((p) => p.kind === '口粮' && p.town === r.town && p.tick === r.tick - 1)
  let charge: Extract<CivicRecord, { kind: '充能' }> | undefined
  for (const r of civicLog(w)) {
    if (!recent(w, r.tick) || (!w.towns[r.town] && !(r.town === portId && w.orbit.colony))) continue
    if (r.kind === '充能') {
      charge = r
      continue
    }
    if (r.kind === '启航' && r.tick !== w.tick) continue
    if (r.kind === '口粮') {
      const old = latest.get(r.town)
      // A previous shortage remains available for comparison. It must not
      // regain the headline after full rations have been restored.
      if (old) {
        const previous = priorMeal(old)
        if (old.missed || (previous?.kind === '口粮' && previous.missed))
          list.push({ ...fromRecord(w, old, previous), rank: 1 })
      }
      latest.set(r.town, r)
    } else list.push(fromRecord(w, r))
  }
  for (const r of latest.values()) {
    list.push(fromRecord(w, r, priorMeal(r)))
  }
  // The colony has its own government and no coordinates on the mother
  // planet. Its reports are clearly identified at the real orbital port.
  for (const e of list)
    if (e.town === portId) {
      e.town = w.orbit.port
      e.topic = '星际'
      e.remote = true
      e.site = 8
      e.label = '曙港' + e.label
      e.title = '曙港 · ' + e.title
      e.rank = e.rank <= 10 ? 2 : e.rank
    }
  const colonyVote = w.orbit.poll
  if (colonyVote && recent(w, colonyVote.tick) && w.towns[w.orbit.port]) {
    const yes = colonyVote.yes > colonyVote.no
    list.push({
      key: 'colony/' + colonyVote.id,
      kind: '公投',
      topic: '星际',
      town: w.orbit.port,
      site: 8,
      rank: 114,
      remote: true,
      tick: colonyVote.tick,
      phase: 22,
      state: 'done',
      label: yes ? '曙港独立' : '曙港留属',
      title: '曙港 · 独立公投',
      value: yes ? '成立晨星共和国' : '继续接受母星管理',
      detail: colonyVote.reasons + '。每位成年定居者各投一票。',
      counts: [colonyVote.yes, colonyVote.no],
      options: ['赞成', '反对'],
      winner: Number(!yes),
    })
  }
  for (const p of w.plans ?? []) {
    const item = publicPlan(w, p)
    if (item) list.push(item)
  }
  // A neighbouring city votes separately after the petitioner's success.
  // Its decision has no new proposal in w.plans.
  for (const q of w.polls) {
    if (q.head === q.town || !recent(w, q.tick) || !w.towns[q.town] || !w.towns[q.head]) continue
    const head = w.towns[q.head].name
    list.push({
      key: 'poll/' + q.id,
      kind: '公投',
      town: q.town,
      other: q.head,
      topic: '城邦',
      site: 5,
      tick: q.tick,
      phase: 22,
      state: 'done',
      rank: 107,
      label: q.passed ? '公投加入' + head : '公投留国',
      title: '邻城单独表决',
      value: q.passed ? '跟随' + head + '独立' : '留在原国家',
      detail: head + '公投通过后，本城另行投票，赞成票须超过留国票。',
      counts: [q.yes, q.no],
      options: ['加入', '留国'],
      winner: Number(!q.passed),
    })
  }
  for (const f of w.orbit.flights) {
    if (list.some((e) => e.voyage?.id === f.id)) continue
    const incoming = f.from === portId
    const id = incoming ? f.to : f.from,
      town = w.towns[id]
    if (!town) continue
    const cargo = Object.entries(f.cargo)
      .map(([k, n]) => k + ' ' + n + ' 份')
      .join('、')
    const elapsed = Math.max(0, w.tick - Number(w.flow.phase < 22) - f.departed)
    const duration = f.due - f.departed
    list.push({
      key: 'flight/' + f.id,
      kind: '航行',
      topic: '星际',
      town: id,
      site: 8,
      rank: 61,
      state: 'active',
      tick: f.departed,
      phase: 22,
      noReplay: true,
      total: f.people.length,
      title: f.people.length ? '星际移民在途' : '星贸航班在途',
      label: '在途 ' + elapsed + '/' + duration,
      value:
        (incoming ? '晨星 → ' + town.name : town.name + ' → 晨星') + '  ' + elapsed + ' / ' + duration + ' 季',
      detail:
        '航班 #' +
        f.id +
        ' 预计第 ' +
        f.due +
        ' 季抵达。' +
        (f.people.length ? f.people.length + ' 人，余粮 ' + f.food + ' 份。' : cargo + '。'),
      voyage: { id: f.id, depart: f.departed, due: f.due, progress: elapsed / duration, incoming },
    })
  }
  if (w.orbit.port >= 0 && w.towns[w.orbit.port]) list.push(portScene(w, w.orbit.port, charge))
  for (const t of w.towns)
    if (t.pop) {
      list.push(reserves(w, t))
      // The vote itself is infrequent, but the decision remains in force.
      // Never turn a standing policy into a fresh vote or a replay.
      const c = t.polity.council
      if (
        c.policy &&
        c.tick >= 0 &&
        !list.some((e) => !e.remote && e.kind === '议政' && e.town === t.id && e.tick === c.tick)
      ) {
        const choice = policies.findIndex((v) => v === c.policy)
        if (choice >= 0)
          list.push({
            key: '议政/' + t.id + '/' + c.tick,
            kind: '议政',
            topic: '议政',
            town: t.id,
            site: 5,
            tick: c.tick,
            phase: 22,
            rank: 5,
            label: '现行' + c.policy,
            title: '现行政策',
            value: c.policy + '  ' + c.tally[choice] + ' / ' + count(c.tally) + ' 票',
            detail: '第 ' + c.tick + ' 季表决通过，目前仍在施行。',
            options: policies,
            counts: c.tally,
            winner: choice,
            noReplay: true,
            standing: true,
          })
      }
      const seat = w.orbit.seat[t.id]
      if (
        seat?.active &&
        seat.policy &&
        !list.some((e) => e.kind === '机器议会' && e.town === t.id && e.tick === seat.tick)
      )
        list.push({
          key: '机器议会/' + t.id + '/' + seat.tick,
          kind: '机器议会',
          topic: '星际',
          town: t.id,
          site: 8,
          tick: seat.tick,
          phase: 22,
          rank: 5,
          label: '机体主张' + seat.policy,
          title: '机器议会现行决议',
          value: seat.policy + '  ·  ' + count(seat.seats) + ' 台投票',
          detail: '第 ' + seat.tick + ' 季表决，机体代表为 #' + seat.delegate + '。',
          counts: seat.seats,
          options: programs,
          winner: programs.indexOf(seat.policy),
          noReplay: true,
          standing: true,
        })
    }
  const priority = (a: CivicEvent) =>
    a.rank - (a.state === 'active' || a.standing ? 0 : publicAge(w, a.tick, a.phase) * 18)
  return list.sort((a, b) => priority(b) - priority(a) || a.town - b.town)
}
export const concerns = (a: CivicEvent, town: number) => a.town === town || a.other === town
export function inTopic(rows: CivicEvent[], topic: CivicTopic) {
  return topic === '全部' ? rows : rows.filter((a) => a.topic === topic)
}
export function highlighted(rows: CivicEvent[], choice: CivicChoice) {
  return (
    rows.find((a) => a.key === choice.key) ??
    (choice.town !== undefined ? rows.find((a) => concerns(a, choice.town!)) : rows[0])
  )
}
export const localLabel = (a: CivicEvent, town: number) => {
  if (a.town === town) return a.label
  if (a.kind === '粮援') return '拨粮 ' + a.delta + ' 份'
  if (a.kind === '公投') return a.key.startsWith('poll/') ? '邻城表决' : '属城公投'
  return a.label
}

// Direct links use actual dates, places and vote IDs. A neighbour has its
// own tally. A transfer adds to the public store, never to past rations.
export function civicLinks(rows: CivicEvent[], e: CivicEvent) {
  const local = rows.filter((a) => a.town === e.town && !!a.remote === !!e.remote)
  const group = (title: string, candidates: CivicEvent[]) => {
    const items = candidates
      .filter((a) => a.key !== e.key)
      .sort((a, b) => a.tick - b.tick || a.phase - b.phase || a.town - b.town)
    if (items.length) return { title, items }
  }
  if (e.kind === '公学' || (e.kind === '议政' && e.winner === 2)) {
    return group(
      e.kind === '公学' ? '办学决议' : '办学执行结果',
      local.filter((a) =>
        e.kind === '公学'
          ? a.kind === '议政' && a.winner === 2 && a.tick <= e.tick
          : a.kind === '公学' && a.tick >= e.tick,
      ),
    )
  }
  if (e.kind === '公投' && e.counts && !e.remote) {
    const head = (a: CivicEvent) => (a.key.startsWith('poll/') ? a.other : a.town)
    return group(
      '同次公投 · 分城表决',
      rows.filter((a) => a.kind === '公投' && !!a.counts && !a.remote && a.tick === e.tick && head(a) === head(e)),
    )
  }
  const release = (a: CivicEvent) => (a.kind === '义仓' && (a.delta ?? 0) < 0) || a.kind === '粮援'
  if (e.kind !== '口粮' && !release(e)) return
  const seasons = e.kind === '口粮' ? [e.tick - 1, e.tick] : [e.tick]
  const short = local.filter((a) => a.kind === '口粮' && a.delta && seasons.includes(a.tick))
  return group(
    '配给与调拨 · 按时间查看',
    local.filter((a) =>
      short.some(
        (s) =>
          (a.tick === s.tick && release(a)) || (a.kind === '口粮' && (a.tick === s.tick || a.tick === s.tick + 1)),
      ),
    ),
  )
}

export const civicHorizon = 36
export const jumpLabel = {
  全部: '下件公事',
  民生: '下次配给',
  议政: '下轮表决',
  城邦: '城邦变动',
  星际: '星际进展',
}
// Match a new occurrence, never a retained receipt, a standing reserve or
// a fully built port that happens to be present every season.
export function nextCivic(w: World, topic: CivicTopic, tick: number, phase: number, town?: number) {
  const rows = inTopic(civicEvents(w), topic).filter(
    (a) => !a.standing && (a.tick > tick || (a.tick === tick && a.phase > phase)),
  )
  const candidates = rows.filter((e) => {
    if (topic === '民生') return e.kind === '口粮'
    if (topic === '议政') return e.kind === '议政'
    if (e.remote && e.kind === '口粮' && !e.delta) return false
    if (e.kind === '储备' || (e.kind === '星港' && e.state === 'idle')) return false
    if (e.kind === '星港' && e.state === 'done')
      return (
        (topic === '星际' && e.chargeFrom !== undefined) ||
        w.plans?.some((p) => p.kind === '星港' && p.end === w.tick)
      )
    return e.kind !== '口粮' || e.rank > 10
  })
  return (town !== undefined && candidates.find((e) => concerns(e, town))) || candidates[0]
}

export type CivicStep = { label: string; tick: number; key: string; town: number; kind: CivicKind }
// When a public process is selected, use its real next settlement. The
// result is read only after stepping, including failed reviews and outages.
export function followCivic(w: World, e?: CivicEvent): CivicStep | undefined {
  if (!e || !w.flow) return
  const next = w.tick + Number(w.flow.phase >= 22)
  const target = (label: string, tick = next): CivicStep => ({
    label,
    tick,
    key: e.key,
    town: e.town,
    kind: e.kind,
  })
  if (e.kind === '口粮' && !e.remote && e.tick === w.tick && e.delta && w.flow.phase < 22)
    return target('本季结算')
  if (e.kind === '义仓' && e.delta! < 0 && e.tick === w.tick) return target('下次配给')
  if (e.voyage && e.kind !== '到港') {
    const half = Math.ceil((e.voyage.depart + e.voyage.due) / 2)
    return next <= half ? target('航程中点', half) : target('到港季', e.voyage.due)
  }
  if (e.kind === '晨星' && e.state === 'active') return target('下季建设')
  if (e.kind === '星港' && e.state !== 'withdrawn') return target(e.state === 'active' ? '下次施工' : '下季星港')
  if (e.state === 'active' && (e.kind === '合并' || e.kind === '公投' || e.kind === '迁入' || e.kind === '疫病')) {
    return target(e.steps === 3 ? '期满复核' : '下季进展', Math.max(next, e.tick + 1))
  }
}
export function resolveCivicStep(w: World, step: CivicStep) {
  const rows = civicEvents(w).filter((e) => concerns(e, step.town))
  if (step.kind === '口粮')
    return (
      rows.find((e) => e.tick === w.tick && ((e.kind === '义仓' && e.delta! < 0) || e.kind === '粮援')) ??
      rows.find((e) => e.key === step.key)
    )
  if (step.kind === '义仓') return rows.find((e) => !e.remote && e.kind === '口粮' && e.tick === w.tick)
  if (step.kind === '星港')
    return rows.find((e) => e.kind === '启航' && e.tick === w.tick) ?? rows.find((e) => e.key === step.key)
  return rows.find((e) => e.key === step.key)
}

export function publicTotals(w: World, rows: CivicEvent[], topic: CivicTopic) {
  const towns = w.towns.filter((t) => t.pop)
  const current = rows.filter((e) => e.tick === w.tick && !e.standing && !e.remote)
  const sum = (kind: CivicKind) => current.filter((a) => a.kind === kind)
  if (topic === '民生') {
    const meals = sum('口粮')
    if (!meals.length) return '本季配给尚未结算 · 各城在第 16 至 20 刻分粮'
    const served = count(meals.map((e) => e.counts![0])),
      missed = count(meals.map((e) => e.counts![1]))
    return '本季已结算 ' + meals.length + ' 城 · ' + served + ' 人领粮 · ' + missed + ' 人缺粮'
  }
  if (topic === '议政') {
    const schools = sum('公学'),
      open = schools.filter((e) => e.state === 'done').length
    return '本季 ' + sum('议政').length + ' 城表决 · ' + open + ' 城开课 · ' + (schools.length - open) + ' 城停课'
  }
  if (topic === '城邦') {
    const states = new Set(towns.map((t) => t.polity.nation)).size
    const active = rows.filter((e) => e.topic === '城邦' && e.state === 'active').length
    return '当前 ' + states + ' 国 · ' + towns.length + ' 城 · ' + active + ' 项进行中'
  }
  if (topic === '星际') {
    const orbit = w.orbit
    return (
      '机器议会 ' +
      towns.filter((t) => orbit.seat[t.id]?.active).length +
      ' 城 · ' +
      (orbit.port < 0 ? '星港尚未启用' : '充能 ' + orbit.charge + ' / 60') +
      ' · 在途 ' +
      orbit.flights.length +
      ' 班'
    )
  }
  const crisis = sum('口粮').reduce((n, e) => n + (e.counts?.[1] ?? 0), 0)
  const aid = sum('粮援').reduce((n, e) => n + (e.delta ?? 0), 0)
  const relief = sum('义仓').reduce((n, e) => n + Math.max(0, -(e.delta ?? 0)), 0)
  if (crisis || aid || relief) {
    return '本季 ' + crisis + ' 人缺粮 · 开仓 ' + relief + ' 份 · 跨城调拨 ' + aid + ' 份'
  }
  const live = current.filter(
    (e) => e.kind !== '储备' && e.kind !== '星港' && e.kind !== '航行' && e.kind !== '口粮',
  )
  return live.length
    ? '全境 ' + towns.length + ' 城 · 本季新增 ' + live.length + ' 件公事'
    : '全境 ' + towns.length + ' 城 · 点城名查看城内公事'
}
