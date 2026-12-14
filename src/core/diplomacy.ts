import { legCursor } from './travelLeg'
import { mirror } from './macro'
import { canPack, carriedVessel, isWater, manifest, packVessel, planTravel } from './waterTravel'
import type { World, Town, Emit } from './types'
import { homeward, journey } from './migration'
import { movementCost } from './territory'
import { remember } from './people'
import { checkMission, allied, representative, paired, opposed, type Mission } from './campaign'

// Import established treaties once, including when an old world first opts in.
export function prepareDiplomacy(w: World) {
  if (w.society.allies) return
  w.society.allies = []
  for (const a of w.towns)
    for (const b of w.towns) {
      if (
        !a.pop ||
        !b.pop ||
        b.id <= a.id ||
        a.polity.nation === b.polity.nation ||
        a.polity.relations[b.id] < 60 ||
        allied(w, a, b) ||
        opposed(w, a, b)
      )
        continue
      w.society.allies.push({
        nations: [a.polity.nation, b.polity.nation],
        id: a.polity.treaties[b.id] - 1,
        since: w.tick,
      })
    }
}

// Both delegations and parties follow the terrain route selected at departure.
// Crossing a new snow peak or sea without passage aborts the outward journey.
// During evacuation, rough terrain slows the party rather than stranding it indefinitely.
export function march(
  w: World,
  path: { route: number[]; sea: boolean },
  party: { cursor: number },
  goal: number,
  budget: number,
  back = false,
) {
  const step = Math.sign(goal - party.cursor)
  while (party.cursor !== goal) {
    const tile = w.map.tiles[path.route[party.cursor + step]]
    const cost = movementCost(tile) || (tile < 2 && path.sea ? 2 : back ? 6 : 0)
    if (!cost) return false
    if (cost > budget) break
    party.cursor += step
    budget -= cost
  }
  return true
}

export function sendMission(w: World, a: Town, b: Town, goal: Mission['goal'], emit?: Emit, reason = '') {
  const block = checkMission(w, a, b, goal)
  if (block) {
    if (!emit) throw Error(block)
    return ''
  }
  const path = journey(w, a, b) ?? (w.flow?.seasons ? journey(w, a, b, true) : undefined)
  if (!path) {
    if (!emit) throw Error('暂时没有可通行的路线，请改从另一城出访')
    return ''
  }
  prepareDiplomacy(w)
  const p = representative(w, a)!
  const boat = w.flow?.seasons && path.water && canPack(a, 1) ? packVessel(a, 1) : undefined
  const waiting = w.flow?.seasons && path.water && !boat
  const text =
    a.name + '派' + p.name + ' #' + p.id + '前往' + b.name + '，提议' + goal + '。使团带回答复后才变更盟约。' +
    (boat ? '携带' + manifest(boat) + '。' : waiting ? '公仓船料不足，先在家等候。' : '')
  const pact = w.society.allies!.find((x) => paired(x, a, b))
  const id = emit
    ? emit(a, '外交', text, reason, true, [
        a.polity.union,
        b.polity.union,
        pact?.id ?? -1,
        a.polity.treaties[b.id] - 1,
      ])
    : w.nextId
  if (w.macro && emit) mirror(w, id, '邦交', '使团出访', { other: b.id, subject: id })
  const ms = (w.society.missions ??= [])
  if (ms.length >= 24)
    ms.splice(
      ms.findIndex((m) => m.phase === '结束'),
      1,
    )
  ms.push({
    ...(boat ? { boat } : {}),
    ...(waiting ? { waitingForBoat: w.tick } : {}),
    id,
    log: id,
    nations: [a.polity.nation, b.polity.nation],
    from: a.id,
    to: b.id,
    phase: '出访',
    goal,
    ...(w.flow?.individual
      ? w.flow.phase < 22 || waiting
        ? { gathering: true }
        : { leaving: (w.tick - 1) * 24 + w.flow.phase }
      : {}),
    envoy: p.id,
    start: w.tick,
    since: w.tick,
    end: -1,
    route: path.route,
    cursor: 0,
    sea: !!path.water,
    accepted: false,
    cancelled: '',
    outcome: '',
    notes: [{ tick: w.tick, text }],
  })
  remember(w, p, '外交 #' + id + ' · ' + text)
  return text
}

function unlink(w: World, a: Town, b: Town) {
  w.society.allies = w.society.allies!.filter((x) => !paired(x, a, b))
  for (const t of w.towns)
    if (t.polity.nation === a.polity.nation)
      for (const u of w.towns)
        if (u.polity.nation === b.polity.nation)
          t.polity.relations[u.id] = u.polity.relations[t.id] = Math.min(45, t.polity.relations[u.id])
}
export function validateAllies(w: World, emit: Emit) {
  for (const pact of w.society.allies ?? []) {
    const [a, b] = pact.nations.map((id) => w.towns[id])
    const fallen = !a.pop || !b.pop || a.id !== a.polity.nation || b.id !== b.polity.nation
    if (!fallen && !opposed(w, a, b)) continue
    if (fallen) w.society.allies = w.society.allies!.filter((p) => p !== pact)
    else unlink(w, a, b)
    emit(
      a,
      '外交',
      a.name + '与' + b.name + '的旧盟约失效',
      fallen ? '原签约国首都变更或空置。' : '两国进入争端，撤销原有互助与知识共享。',
      true,
      [pact.id, a.polity.union, b.polity.union],
    )
  }
}

export function travelMission(w: World, m: Mission, emit: Emit) {
  const a = w.towns[m.from],
    b = w.towns[m.to],
    p = a.people.alive.find((p) => p.id === m.envoy)
  const note = (text: string) => m.notes.push({ tick: w.tick, text })
  function phase(stage: Mission['phase']) {
    m.phase = stage
    m.since = w.tick
  }
  function recall(why: string) {
    m.accepted = false
    m.cancelled = why
    phase('返程')
    note(why + '，撤回提议。')
  }
  if (!p) {
    const death = a.people.dead.find((x) => x.id === m.envoy)
    recall(death ? '代表 #' + m.envoy + ' 因' + death.cause + '离世' : '代表已不在出发城名册中')
  } else if (!m.cancelled) {
    if (!b.pop || a.polity.nation !== m.nations[0] || b.polity.nation !== m.nations[1])
      recall('城址空置或国家归属改变')
    else if (opposed(w, a, b)) recall('两国发生争端')
    else if (m.goal === '结盟' && a.polity.relations[b.id] < -50) recall('两城已互相禁运')
    else if (allied(w, a, b) === (m.goal === '结盟')) recall('原有盟约状态改变')
  }
  if (p && m.waitingForBoat !== undefined && !m.cancelled) {
    if (canPack(a, 1)) {
      m.boat = packVessel(a, 1)
      delete m.waitingForBoat
      note('公仓交给代表' + manifest(m.boat) + '。')
    } else if (w.tick - m.waitingForBoat >= 8) recall('两年仍未备齐船料')
    else {
      note(`等候造筏材料。公仓木材 ${a.eco.stock.木材}/4、纤维 ${a.eco.stock.纤维}/2。`)
      return
    }
  }
  if (p && m.gathering && !m.cancelled) {
    delete m.gathering
    m.leaving = (w.tick - 1) * 24 + 22
    note('代表完成本季工作，从家出发。')
    return
  }
  const timed = w.flow?.individual
  const speed = 50 + 4 * a.era
  if (m.phase === '出访') {
    const end = m.route.length - 1
    if (m.leg?.obstructed) {
      recall('前路中断')
      return
    }
    if (!timed && !march(w, m, m, end, speed)) {
      recall('前路中断')
      return
    }
    if (m.cursor === end) {
      phase('磋商')
      note('使团抵达' + b.name + '，等待议会答复。')
    } else note('使团向' + b.name + '行进，余 ' + (end - m.cursor) + ' 格。')
    return
  }
  if (m.phase === '磋商') {
    const relation = a.polity.relations[b.id]
    const diplomacy = Math.floor(p!.traits[3] / 5),
      supply = b.food >= b.pop ? 12 : -12,
      stress = b.polity.unity < 40 ? -12 : 0,
      rival = w.setup.rivalry ? -18 : 0
    const trust = relation + diplomacy + supply + stress + rival
    m.accepted = m.goal === '解盟' || trust >= 0
    note(
      (m.goal === '解盟'
        ? '议会签收解盟通知。'
        : `关系 ${relation}，代表交际 ${diplomacy}，储粮 ${supply}，内政 ${stress}，竞争 ${rival}。合计 ${trust}（须 ≥ 0），${m.accepted ? '同意' : '拒绝'}结盟。`) +
        '使团带回答复。',
    )
    phase('返程')
    return
  }
  if (p) {
    if (!timed) march(w, m, m, 0, speed, true)
    if (m.cursor) {
      note('使团返程，距' + a.name + ' ' + m.cursor + ' 格。')
      return
    }
  }
  phase('结束')
  m.end = w.tick
  m.outcome = m.cancelled
    ? '出访中止，' + m.cancelled
    : m.accepted
      ? m.goal === '结盟'
        ? '盟约生效，共享学识与战时支援'
        : '盟约解除，停止共享学识与支援'
      : '对方拒绝结盟'
  const pact = w.society.allies!.find((x) => paired(x, a, b))
  const title = a.name + '与' + b.name + ' · ' + m.outcome
  m.log = emit(
    a,
    '外交',
    title,
    m.notes.find((n) => n.text.endsWith('使团带回答复。'))?.text ?? m.outcome,
    true,
    [m.id, pact?.id ?? -1, a.polity.union, b.polity.union],
  )
  if (w.macro) mirror(w, m.log, '邦交', m.accepted ? m.goal : '出访结束', { other: b.id, subject: m.id })
  if (m.accepted) {
    if (m.goal === '结盟') {
      w.society.allies!.push({ nations: m.nations, id: m.log, since: w.tick })
      a.polity.relations[b.id] = b.polity.relations[a.id] = 75
    } else unlink(w, a, b)
    a.polity.treaties[b.id] = b.polity.treaties[a.id] = m.log + 1
    a.polity.last = b.polity.last = title
  }
  note(m.outcome + '。')
  if (p) remember(w, p, '外交 #' + m.id + ' · ' + m.outcome)
}

// The seasonal mission state machine still makes diplomatic decisions at
// phase 22. Walking to the next point happens earlier in real world time.
export function advanceEnvoys(w: World, phase: number) {
  for (const m of w.society.missions ?? []) {
    if (m.gathering || (m.phase !== '出访' && m.phase !== '返程')) continue
    if (phase === 2) {
      const back = m.phase === '返程'
      const dest = back ? 0 : m.route.length - 1
      if (w.flow?.seasons) {
        const town = w.towns[m.from]
        if (!m.boat && (m.sea || isWater(w.map, m.route[m.cursor]))) m.boat = carriedVessel(1)
        const plan = { pace: 30 + 3 * town.era, passengers: 1 }
        m.leg = planTravel(w, m, dest, plan)
        if (back && m.leg.obstructed) {
          const detour = homeward(w, town, m.route[m.cursor], m.boat)
          if (detour) {
            m.route = detour.reverse()
            m.cursor = m.route.length - 1
            m.leg = planTravel(w, m, 0, plan)
            m.notes.push({ tick: w.tick, text: '原路中断，带着答复沿新路线回家。' })
          }
        }
        continue
      }
      const route = { cursor: m.cursor }
      if (!march(w, m, route, dest, 50 + 4 * w.towns[m.from].era, back)) {
        m.accepted = false
        m.cancelled = '前路中断'
        m.phase = '返程'
        m.since = w.tick
        m.notes.push({ tick: w.tick, text: '前路中断，撤回提议。' })
        route.cursor = m.cursor
      }
      m.leg = { tick: w.tick, from: m.cursor, to: route.cursor }
    } else if (m.leg?.tick === w.tick) {
      const step = legCursor(m.leg, phase)
      m.cursor = m.leg.from > m.leg.to ? Math.ceil(step) : Math.floor(step)
    }
  }
}

export function diplomacy(w: World, emit: Emit) {
  prepareDiplomacy(w)
  validateAllies(w, emit)
  for (const m of w.society.missions ?? []) if (m.phase !== '结束') travelMission(w, m, emit)
  // One exchange between capitals per agreement, independent of town counts.
  if (w.tick % 4 === 0)
    for (const pact of w.society.allies!) {
      const [a, b] = pact.nations.map((i) => w.towns[i])
      a.eco.knowledge += 1 + b.era
      b.eco.knowledge += 1 + a.era
    }
}

export function considerMission(w: World, a: Town, b: Town, bond: number, emit: Emit, why: string) {
  const friends = allied(w, a, b)
  const pact = w.society.allies?.find((x) => paired(x, a, b))
  const resign = friends && bond < 60 && (a.polity.treaties[b.id] - 1 === pact?.id || bond < -50)
  if ((!friends && bond >= 60) || resign) {
    const recent = w.society.missions?.some((m) => paired(m, a, b) && m.end > w.tick - 16)
    if (!recent) sendMission(w, a, b, resign ? '解盟' : '结盟', emit, why)
  }
  return friends ? bond : Math.min(59, bond)
}
