import { replay } from './index'
import type { recipe } from './rules'
import { stride, maxTowns, type World, type Town } from './types'
import type { Person, Kin, Ancestor } from './people'
import { watchPolls } from './referendum'
import { crossingAt } from './waterTravel'

export type LifeEntry = { tick: number; age: number; kind: string; text: string; event?: number }
export type Biography = Kin & {
  status: '在世' | '在途' | '已故'
  place: string
  job: string
  start: number
  end: number
  note: string
  cause?: string
  children: { id: number; name: string }[]
  entries: LifeEntry[]
}
const date = (n: number) => '第 ' + (Math.floor(n / 4) + 1) + ' 年' + '春夏秋冬'[n % 4]
const occupation = (p: Person) => (p.age < 64 ? '未成年' : p.job)

function identity(k: Kin): Kin {
  const { id, name, age, sex, species, mother, father, clan, generation } = k
  return { id, name, age, sex, species, mother, father, clan, generation }
}
function recentDeath(t: Town, id: number, tick: number) {
  const dead = t.people.dead
  for (let i = dead.length - 1; i >= 0 && dead[i].tick === tick; i--) if (dead[i].id === id) return dead[i]
}

// Reconstruct events from the same steps and interventions that produced the
// world. Never store a separate biographical history in the simulation.
export function traceLife(
  record: ReturnType<typeof recipe>,
  id: number,
  progress?: (n: number) => void,
): Biography {
  if (!Number.isSafeInteger(id) || id < stride || id % stride > maxTowns) throw Error('居民编号无效')
  const origin = id % stride,
    serial = Math.floor(id / stride)
  const entries: LifeEntry[] = [],
    children: Biography['children'] = []
  const knownChildren = new Set<number>()
  const memories = new WeakSet<[number, string]>()
  let biography: Biography | undefined
  let p: Person | undefined, home: Town | undefined
  const all = (w: World) => (w.orbit.colony ? w.towns.concat(w.orbit.colony) : w.towns)
  let flight = -1
  let lastTrip = -1,
    boarded = false,
    ferried = false,
    returning = false,
    ruler = false,
    done = 0
  let lastAid = -1,
    short = false,
    blocked = false
  let election:
    | {
        event: number
        town: number
        community?: string
        score: number
        yes: number
        no: number
        passed: boolean
      }
    | undefined
  const imported = record.source
  const note = imported
    ? '旧档于' + date(imported.tick) + '接续。此前只知旧档留存的身份、亲属和故人记录。'
    : ''
  let omitted = 0

  function add(tick: number, age: number, kind: string, text: string, event?: number) {
    if (
      entries.length >= 180 &&
      !['迁徙', '渡海', '渡河', '公投', '家庭', '离世', '星际', '战事', '立愿', '践约', '结社'].includes(kind)
    ) {
      omitted++
      return
    }
    entries.push({ tick, age, kind, text, ...(event !== undefined ? { event } : {}) })
  }
  function initial(k: Kin, tick: number, place: string): Biography {
    return {
      ...identity(k),
      status: '在世',
      place,
      job: '未记录',
      start: tick,
      end: tick,
      note,
      children,
      entries,
    }
  }
  function child(k: Kin, w: World, recordBirth: boolean) {
    if ((k.mother !== id && k.father !== id) || knownChildren.has(k.id)) return
    children.push({ id: k.id, name: k.name })
    knownChildren.add(k.id)
    if (recordBirth) {
      const other = k.mother === id ? k.father : k.mother
      add(w.tick, p!.age, '家庭', '与 #' + other + ' 的孩子 ' + k.name + ' #' + k.id + ' 出生。')
    }
  }
  function findChildren(w: World, past: boolean) {
    // A child can depart, or die during a spring epidemic, on its birth date.
    for (const t of all(w)) {
      for (const k of t.people.alive) if (past || k.age === 0) child(k, w, !past)
      for (let i = t.people.dead.length - 1; i >= 0; i--) {
        const k = t.people.dead[i]
        if (!past && k.tick !== w.tick) break
        if (past || k.age === 0) child(k, w, !past)
      }
    }
    for (const r of [...w.trips, ...w.orbit.flights])
      for (const k of r.people) if (past || k.age === 0) child(k, w, !past)
  }
  function obituary(k: Ancestor, t: Town, w: World) {
    if (!biography) {
      biography = initial(k, k.tick, t.name)
      if (imported && k.tick <= imported.tick) findChildren(w, true)
      else if (k.age === 0) add(k.tick, 0, '出生', '出生于' + t.name + '。')
    }
    const b = biography
    b.status = '已故'
    b.age = k.age
    b.end = k.tick
    b.cause = k.cause
    if (p) b.job = occupation(p)
    b.place = k.cause.startsWith('旅途') ? '旅途（记于' + t.name + '）' : t.name
    add(
      k.tick,
      k.age,
      '离世',
      b.place + '，因' + k.cause + '离世。' + (p ? '一生完成 ' + p.completed + ' 次交付。' : ''),
    )
    return false
  }
  function observe(w: World): boolean | void {
    if (!p) {
      // No scan until the founding town actually issues this resident ID.
      const issued = origin === maxTowns ? w.orbit.colony : w.towns[origin]
      if (!issued || issued.people.next <= serial) return
      for (const town of all(w)) {
        p = town.people.alive.find((k) => k.id === id)
        if (p) {
          home = town
          break
        }
        const grave = town.people.dead.find((k) => k.id === id)
        if (grave) return obituary(grave, town, w)
      }
      if (!p) {
        for (const r of [...w.trips, ...w.orbit.flights]) {
          p = r.people.find((k) => k.id === id)
          if (p) {
            home = w.towns[r.from]
            break
          }
        }
      }
      if (!p || !home) throw Error('旧档已不再保留该居民的记录')
      biography = initial(p, w.tick, home.name)
      const old = !!imported && w.tick === imported.tick && w.actions.length === imported.actions.length
      const kind = old ? '接续' : p.age === 0 ? '出生' : w.tick === 0 && !w.actions.length ? '定居' : '迁入'
      const parents = p.mother || p.father ? '母亲 #' + p.mother + '，父亲 #' + p.father + '。' : ''
      add(
        w.tick,
        p.age,
        kind,
        (kind === '接续' ? '接续时居于' : kind === '出生' ? '出生于' : kind === '迁入' ? '迁入' : '定居于') +
          home.name +
          '。' +
          parents +
          (p.age >= 64 ? '从事' + p.job + '。' : '') +
          (p.creed >= 0 ? '属于' + w.society.guilds[p.creed].name + '。' : '未入社。'),
      )
      if (old) findChildren(w, true)
      else if (p.age > 0 && !imported) biography.note = '从首次定居开始记载。此前经历未记录。'
      for (const m of p.memories) memories.add(m)
      done = p.completed
    }
    const b = biography!
    b.age = p.age
    b.end = w.tick
    b.job = occupation(p)
    let childrenBorn = false
    for (const m of p.memories) {
      if (memories.has(m)) continue
      memories.add(m)
      const text = m[1]
      const war = /^战事 #(\d+)/.exec(text)
      if (war) {
        add(m[0], p.age, '战事', text, +war[1])
        continue
      }
      if (/^(立愿|践约|结社) · /.test(text)) {
        add(m[0], p.age, text.slice(0, 2), text.slice(5))
        continue
      }
      if (text.startsWith('孩子 ')) {
        childrenBorn = true
        continue
      }
      // Use the exact movement records below instead of duplicating memories.
      if (/^(从.*出发|抵达|返程回到)/.test(text)) continue
      const kind = text.startsWith('熟练')
        ? '成就'
        : text.includes('好友')
          ? '友谊'
          : /^(选择|成年|受指派|指派结束|向 #)/.test(text)
            ? '职业'
            : text.includes('口粮')
              ? '生计'
              : '经历'
      add(m[0], p.age, kind, text)
    }
    if (childrenBorn) findChildren(w, false)
    if (p.completed > done && [1, 10, 50, 100, 200].includes(p.completed))
      add(w.tick, p.age, '成就', '累计完成 ' + p.completed + ' 次工作交付。')
    done = p.completed
    if (election) {
      const vote = election.score > 0 ? '赞成脱离' : '留国'
      add(
        w.tick,
        p.age,
        '公投',
        '在' +
          w.towns[election.town].name +
          '投票' +
          vote +
          '，个人评分 ' +
          election.score +
          '。' +
          (election.community ? election.community + '。' : '') +
          '全城 ' +
          election.yes +
          ' 票赞成、' +
          election.no +
          ' 票留国，提案' +
          (election.passed ? '通过' : '未通过') +
          '。',
        election.event,
      )
      election = undefined
    }
    // The person object survives room changes. Look only at the current town's
    // newest graves and at the small lists of travelling parties.
    const grave = recentDeath(home!, id, w.tick)
    if (grave) return obituary(grave, home!, w)
    const trip = w.trips.find((r) => r.people.includes(p!))
    if (trip) {
      const goal = trip.to < 0 ? '新址' : w.towns[trip.to].name
      if (lastTrip !== trip.id) {
        boarded = ferried = returning = short = blocked = false
        add(
          w.tick,
          p.age,
          '迁徙',
          '从' + home!.name + '启程' + trip.tag + goal + '，全队 ' + trip.people.length + ' 人。',
          trip.id,
        )
        lastTrip = trip.id
      }
      if (!boarded && trip.seaSteps) {
        boarded = true
        add(w.tick, p.age, '渡海', trip.boat ? '随队乘' + trip.boat.kind + '渡海。' : '随队登船渡海。', trip.seaAnchor ?? trip.anchor)
      }
      if (!ferried && trip.riverSteps && trip.boat) {
        ferried = true
        add(w.tick, p.age, '渡河', '随队乘' + trip.boat.kind + '渡河。', trip.riverAnchor)
      }
      if (!returning && trip.returning) {
        returning = true
        add(w.tick, p.age, '迁徙', '队伍决定返回' + home!.name + '。', trip.anchor)
      }
      if (!short && trip.short) add(w.tick, p.age, '生计', '旅途中全队缺少 ' + trip.short + ' 份口粮。')
      short = trip.short > 0
      if (!blocked && trip.blocked) add(w.tick, p.age, '迁徙', '返程通路受阻，原地扎营等待救援。')
      blocked = trip.blocked
      const action = w.actions.at(-1)
      if (
        action?.tick === w.tick &&
        action.power === '援粮' &&
        action.target === trip.id &&
        lastAid !== trip.anchor
      ) {
        lastAid = trip.anchor
        add(w.tick, p.age, '生计', '旅团获赠两季口粮。', lastAid)
      }
      b.status = '在途'
      const crossing = crossingAt(w, trip)
      b.place = home!.name + ' → ' + goal + '（' + trip.mode + (crossing ? ' · ' + crossing.stage : '') + '）'
      return
    }
    if (lastTrip >= 0) {
      const arrival = w.moves.find((r) => r.departure === lastTrip)!
      home = w.towns[arrival.to]
      add(
        w.tick,
        p.age,
        '迁徙',
        (arrival.found ? '参与建立' : arrival.returned ? '返抵' : '抵达') +
          home.name +
          '。用时 ' +
          (w.tick - arrival.departed!) +
          ' 季，渡海 ' +
          arrival.seaSteps +
          ' 格。',
        arrival.id,
      )
      lastTrip = -1
    }
    const aboard = w.orbit.flights.find((r) => r.people.includes(p!))
    if (aboard) {
      if (flight !== aboard.id) {
        flight = aboard.id
        add(w.tick, p.age, '星际', '从' + home!.name + '登船，迁往晨星。', flight)
      }
      b.status = '在途'
      b.place = '前往晨星'
      return
    }
    if (flight >= 0 && w.orbit.colony) {
      home = w.orbit.colony
      add(w.tick, p.age, '星际', '抵达晨星，在' + home.name + '定居。', flight)
      flight = -1
      const late = recentDeath(home, id, w.tick)
      if (late) return obituary(late, home, w)
    }
    b.status = '在世'
    b.place = home!.name
    const leads = home!.polity.leader === id
    if (leads !== ruler) {
      add(w.tick, p.age, '议政', leads ? '担任' + home!.name + '的首领。' : '卸任' + home!.name + '首领。')
      ruler = leads
    }
  }
  watchPolls(
    (poll) => {
      const v = poll.votes?.find((v) => v.id === id)
      if (v)
        election = {
          event: poll.id,
          town: poll.town,
          score: v.score,
          community: v.community,
          yes: poll.yes,
          no: poll.no,
          passed: poll.passed,
        }
    },
    () => {
      replay(record, record.tick, progress, observe)
    },
  )
  if (!biography) throw Error('截至当前季度，没有这个居民编号')
  const result = biography as Biography
  if (omitted) result.note += '另有 ' + omitted + ' 条日常经历未展开。'
  progress?.(100)
  return result
}
