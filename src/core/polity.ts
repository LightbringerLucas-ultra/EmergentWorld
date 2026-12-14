import { influence } from './people'
import { startDrought } from './provision'
import { cleanBorders, offerMediation, relationShift, reviewPair } from './competition'
import { mirror } from './macro'
import { observeCivic } from './civic'
import { ongoing } from './plans'
import { draw } from './random'
import { maxTowns, type World, type Town, type Emit } from './types'
import { dispute, canDispute, pending, embargo } from './social'
import { allied, opposed } from './campaign'
import { considerMission, validateAllies } from './diplomacy'
import { nations, distance, succession } from './nations'
export { unionName } from './names'

import { initialCouncil, choose, assembly, type Council } from './council'
export interface Polity {
  council: Council
  system: string
  leader: number | null
  name: string
  since: number
  relations: number[]
  contacts: number[]
  prior: number[]
  treaties: number[]
  cult: string
  ideal: string
  zeal: number
  unity: number
  hungry: number
  nation: number
  aligned: number
  pollAfter: number
  pollLosses: number
  loyalty: number
  loyaltyNote: string
  aid: number
  aidTrust: number
  truce: number
  vacant: boolean
  rifts: number[]
  union: number
  coexist: number
  machineLaw: number
  risk: number
  strain: number
  crisis: number
  eraOfPeace: number
  refugees: number
  legend: number
  anchor: number
  founder: number
  conflicts: number
  last: string
  effect: string
}
const zeros = () => Array<number>(maxTowns).fill(0)
const clamp = (n: number, min = 0, max = 100) => Math.min(max, Math.max(min, n))
export function initPolity(w: World, t: Town): Polity {
  const cult = ['山灵', '河神', '树灵', '日神'][draw(w, 4)]
  return {
    council: initialCouncil(),
    system: '氏族',
    leader: null,
    name: '未推举',
    since: 0,
    relations: zeros(),
    contacts: zeros(),
    prior: zeros(),
    treaties: zeros(),
    cult,
    ideal: '共食',
    zeal: 35 + draw(w, 31),
    unity: 65,
    hungry: 0,
    nation: t.id,
    aligned: w.tick,
    pollAfter: 0,
    pollLosses: 0,
    loyalty: 100,
    loyaltyNote: '独立城邦，自主外交。',
    aid: 0,
    aidTrust: 0,
    truce: 0,
    rifts: zeros(),
    vacant: false,
    union: -1,
    coexist: 0,
    machineLaw: -1,
    risk: 0,
    strain: 0,
    crisis: -1,
    eraOfPeace: 0,
    refugees: 0,
    legend: -1,
    anchor: -1,
    founder: -1,
    conflicts: 0,
    last: '尚未建立外交关系',
    effect: '共用食物储备',
  }
}

function elect(w: World, t: Town) {
  const p = t.polity
  let winner = null,
    best = -1,
    runner = null,
    second = -1
  for (const r of t.people.alive) {
    if (r.age < 64) continue
    const [work, invent, learn, social, valor] = r.traits
    const score =
      p.system === '王国'
        ? valor * 2 + social
        : p.system === '商贸共和国'
          ? social * 2 + Math.min(180, r.wealth)
          : p.system === '学者联邦'
            ? invent + 2 * learn
            : p.system === '长老议会'
              ? r.age + social
              : work + social
    if (score > best) {
      runner = winner
      second = best
      best = score
      winner = r
    } else if (score > second) {
      runner = r
      second = score
    }
  }
  winner = choose(winner, runner, t)
  p.leader = winner?.id ?? null
  p.name = winner?.name ?? '暂无成年候选人'
  p.since = w.tick
}
export function found(w: World, t: Town) {
  elect(w, t)
}

function govern(w: World, t: Town, emit: Emit) {
  const p = t.polity
  const pressure = p.hungry
  p.unity = clamp(p.unity + (t.food >= t.pop ? 2 : 0) - pressure * 5 + (p.system === '长老议会' ? 1 : 0))
  p.zeal = clamp(p.zeal + (pressure ? 2 : t.era >= 3 ? -1 : 1), 8, 95)
  p.hungry = 0
  const trade = p.contacts.reduce((a, n, i) => a + n - p.prior[i], 0)
  const science = t.people.alive.filter((r) => r.job === '研究' && r.age >= 64).length
  const crisis = p.unity < 28
  const revolution = crisis && p.system !== '氏族' && w.tick - p.since >= 16
  let system = p.system
  if (t.era > 0 && system === '氏族') system = '长老议会'
  else if (revolution) {
    system = system === '王国' ? '长老议会' : '王国'
    p.unity = 52
  } else if (t.era >= 2 && p.unity >= 58 && system === '长老议会') system = trade >= 2 ? '商贸共和国' : '王国'
  else if (t.era >= 3 && p.unity >= 70 && science * 12 >= t.pop && system !== '学者联邦') system = '学者联邦'
  else if (system === '王国' && trade >= 5 && p.unity >= 77 && w.tick - p.since >= 16) system = '商贸共和国'
  if (!crisis && w.tick - p.eraOfPeace >= 96 && t.era >= 2) {
    // Mature institutions can lose their mandate when the needs of the settlement change.
    const neighbors = p.relations.filter((n) => n < -20).length
    if (neighbors >= 2) system = '王国'
    else if (p.unity < 47) system = '长老议会'
    else if (t.eco.cash * w.towns.filter((v) => v.pop).length >= 1920 && trade >= 2) system = '商贸共和国'
  }
  if (system !== p.system && t.era >= 3 && w.tick - p.eraOfPeace < 96 && !revolution && p.system !== '氏族')
    system = p.system
  const prev = p.system
  const leaderGone = !t.people.alive.some((r) => r.id === p.leader)
  if (system !== prev || leaderGone || (system !== '王国' && w.tick - p.since >= 32)) {
    p.system = system
    const old = p.name
    elect(w, t)
    if (prev !== system || old !== p.name)
      observeCivic(w, t, { kind: '推举', leader: p.name, system, prior: prev })
    if (prev !== system) {
      p.eraOfPeace = w.tick
      const tech = Object.values(t.eco.tech).filter((v): v is number => typeof v === 'number')
      p.anchor = emit(
        t,
        '政体',
        t.name + (revolution ? '发生政变，' : '') + '成立' + system,
        prev +
          '转为' +
          system +
          '。' +
          (revolution
            ? '凝聚力低于 28，危机削弱了首领的威望。'
            : '凝聚力 ' + p.unity + '，本年贸易 ' + trade + ' 次，研究者 ' + science + ' 人。') +
          '推举 ' +
          p.name +
          '。',
        true,
        [p.anchor, p.crisis, t.eco.crisisId, ...tech.slice(-1)],
      )
    } else if (old !== p.name)
      emit(
        t,
        '选举',
        t.name + '推举 ' + p.name,
        (leaderGone ? '上任首领离任' : '八年任期届满') + '，按' + system + '的选人规则推举。',
        false,
        [p.anchor],
      )
  }
  p.ideal =
    system === '王国'
      ? '尚武'
      : system === '学者联邦'
        ? '求知'
        : system === '商贸共和国'
          ? '通商'
          : p.zeal > 65
            ? '敬神'
            : '共食'
  const bonus =
    system === '学者联邦' ? Math.ceil(science / 2) : system === '商贸共和国' ? Math.min(trade, 12) : 0
  t.eco.knowledge += bonus
  p.effect =
    system === '王国'
      ? '边境动员力增加 25%'
      : system === '长老议会'
        ? '每年额外恢复 1 点凝聚力'
        : system === '氏族'
          ? '共用食物储备'
          : '本年制度贡献 ' + bonus + ' 知识'
}
function meet(w: World, a: Town, b: Town, emit: Emit) {
  const p = a.polity,
    q = b.polity
  const before = p.relations[b.id],
    contact = p.contacts[b.id] - p.prior[b.id]
  if (p.nation === q.nation) {
    p.relations[b.id] = q.relations[a.id] = clamp(before + Math.min(3, 1 + contact), 20, 100)
    if (p.nation === a.id || q.nation === b.id) {
      a.eco.knowledge += b.era + 1
      b.eco.knowledge += a.era + 1
    }
    return
  }
  if (pending(w, a, b) || embargo(w, a, b)) return
  if (w.progressive && opposed(w, a, b)) return
  // Dormant distant contacts do not create new annual negotiations.
  // Established treaties and tensions still receive an occasional review.
  const separation = distance(a, b)
  const pressure =
    w.setup.rivalry && separation <= 150
      ? Math.max(1, 8 - Math.floor(separation / 32)) +
        (Math.abs(a.fertility - b.fertility) >= 10 ? 3 : 0) +
        (a.pop > a.capacity / 2 || b.pop > b.capacity / 2 ? 3 : 0) +
        (a.eco.stock.木材 < 4 || b.eco.stock.木材 < 4 ? 3 : 0)
      : 0
  const border = w.macro ? reviewPair(w, a, b, separation, contact, before, emit, allied(w, a, b)) : undefined
  const friction = border && !pressure ? border.friction : 0
  const commerce = border?.ties ?? 0
  const nearby = separation <= 48 || pressure > 0 || friction > 0 || commerce > 0
  const review = (w.tick / 4 + a.id + b.id) % 8 === 0 && (before !== 0 || p.treaties[b.id] > 0)
  if (!contact && !nearby && !review && before > -78) return
  const capitals = w.towns[p.nation].polity.relations[q.nation]
  const influence = a.id === p.nation && b.id === q.nation ? 0 : capitals >= 60 ? 2 : capitals < -50 ? -2 : 0
  const stress = a.food < a.pop || b.food < b.pop || p.unity < 40 || q.unity < 40
  const delta =
    influence + commerce - friction -
    pressure +
    (p.cult === q.cult ? 2 : -1) +
    Math.min(contact, 5) +
    (stress ? -7 : 1) +
    draw(w, 7) -
    3
  let bond = clamp(before + delta, -100, 100)
  const note = a.name + '与' + b.name
  const reason =
    '本年贸易 ' +
    contact +
    ' 次，' +
    (stress ? '粮食或凝聚力不足' : '局势稳定') +
    '，首都外交影响 ' +
    influence +
    (pressure ? '，资源争夺扣 ' + pressure : '') +
    (friction ? '，' + border!.factors + '扣 ' + friction : '') +
    (commerce ? '，持续通商加 ' + commerce : '') +
    '，关系从 ' +
    before +
    ' 变为 ' +
    bond +
    '。'
  const parents = [p.anchor, q.anchor, p.crisis, q.crisis, p.union, q.union, p.treaties[b.id] - 1]
  function treaty(text: string, why: string) {
    const id = emit(a, '外交', note + text, reason + why, true, parents)
    p.treaties[b.id] = q.treaties[a.id] = id + 1
    p.last = q.last = note + text + '。' + why
  }
  if (bond <= -78) {
    if (canDispute(w, a) && canDispute(w, b)) {
      treaty('发生边境争端', '四季交涉后仍未和解将进入战事。')
      dispute(w, a, b, p.treaties[b.id] - 1)
      if (border) border.after = -78
      if (w.macro) mirror(w, p.treaties[b.id] - 1, '邦交', '边境交涉', { other: b.id, subject: p.treaties[b.id] - 1 })
      if (w.macro) offerMediation(w, a, b, w.society.cases.at(-1)!, emit)
      return
    }
    bond = -77
  } else if (before >= -50 && bond < -50) treaty('互相禁运', '关系低于 -50，贸易暂停。')
  else if (before < -50 && bond >= -50) treaty('恢复贸易', '双方解除禁运。')
  else if (!w.progressive && before < 60 && bond >= 60) {
    treaty('缔结学术同盟', '双方共享知识，关系提升至 75。')
    bond = 75
  } else if (!w.progressive && before >= 60 && bond < 60) {
    treaty('解除同盟', '知识交流停止，关系降至 45。')
    bond = 45
  }
  if (w.macro) relationShift(w, a, b, border, bond, reason, emit)
  if (w.progressive) bond = considerMission(w, a, b, bond, emit, reason)
  if (bond >= 60 && (!w.progressive || allied(w, a, b))) {
    if (!w.progressive) {
      a.eco.knowledge += b.era + 1
      b.eco.knowledge += a.era + 1
    }
    if (p.cult !== q.cult && Math.abs(p.zeal - q.zeal) >= 15 && draw(w, 6) === 0) {
      const [src, dst] = p.zeal > q.zeal ? [a, b] : [b, a]
      dst.polity.cult = src.polity.cult
      dst.polity.anchor = emit(
        dst,
        '信仰',
        dst.name + '转奉' + src.polity.cult,
        '同盟往来，' + src.name + '的信仰强度高出 ' + Math.abs(p.zeal - q.zeal) + ' 点。',
        true,
        [...parents, p.treaties[b.id] - 1],
      )
    }
  }
  p.relations[b.id] = q.relations[a.id] = bond
}
function institutions(w: World, t: Town, emit: Emit) {
  const p = t.polity
  if (t.era === 4 && t.pop) {
    const votes = (p.ideal === '求知' ? 5 : 1) + (t.eco.active >= 6 ? 3 : -3) + (p.unity >= 70 ? 1 : -5)
    p.coexist = clamp(p.coexist + votes)
    if (p.machineLaw < 0 && p.coexist >= 80 && t.eco.active >= 6) {
      p.machineLaw = emit(
        t,
        '制度',
        t.name + '批准人机共治',
        '机械参与生产，社会接纳度达到 ' +
          p.coexist +
          '，在岗机体 ' +
          t.eco.active +
          ' 台。机体加入治理，每春协助控制疫病风险、增加知识。',
        true,
        [t.eco.tech.机械生命 ?? -1, p.anchor],
      )
    }
    if (p.machineLaw >= 0) {
      if (p.coexist < 30) {
        emit(
          t,
          '制度',
          t.name + '撤销人机共治',
          '在岗机体减少或凝聚力不足，接纳度降至 ' + p.coexist + '。',
          true,
          [p.machineLaw, p.crisis, t.eco.crisisId],
        )
        p.machineLaw = -1
      } else if (t.eco.active) {
        p.risk = clamp(p.risk - 1)
        t.eco.knowledge += Math.ceil(t.eco.active / 4)
      }
    }
  }
}

function society(w: World, t: Town, emit: Emit) {
  const p = t.polity,
    ec = t.eco
  const crowded = t.pop * 4 >= w.setup.limit * 0.87
  const wooded = ec.trees * 3 >= ec.forestMax
  const herbal = ec.stock.草药 >= 8
  const pressure = (crowded ? 4 : -3) + p.hungry + (wooded ? 0 : 1) - (herbal ? 1 : 0)
  p.risk = clamp(p.risk + pressure)
  if (
    p.risk > 65 &&
    draw(w, 100) < (p.risk - 64) / 4 &&
    t.pop >= 20 &&
    (!w.progressive || !ongoing(w, t.id, '疫病'))
  ) {
    const old = t.pop
    const note = influence(w, t, { town: t.id, power: '疫病' })
    t.delta += t.pop - old
    if (herbal) ec.stock.草药 -= 8
    p.crisis = emit(
      t,
      '灾害',
      w.progressive ? t.name + '暴发疫病' : t.name + '暴发疫病，' + (old - t.pop) + ' 人离世',
      '人口密度、粮食与药材共同决定压力。风险指数达 ' +
        p.risk +
        '，' +
        note +
        (w.progressive ? '' : '。') +
        (herbal ? '以 8 份草药缓解恐慌。' : '草药不足，恐慌加重。'),
      true,
      [p.crisis, w.catalysts[t.id], p.anchor],
    )
    p.risk = 0
    p.unity = clamp(p.unity - (herbal ? 24 : 48))
    p.zeal = clamp(p.zeal + 18)
    const leader = t.people.alive.find((r) => r.id === p.leader)
    if (leader && leader.traits[3] + leader.traits[4] >= 125 && t.food >= t.pop) {
      const aid = Math.ceil(t.pop / 6)
      t.food -= aid
      p.unity = clamp(p.unity + 16)
      p.legend = emit(
        t,
        '人物',
        leader.name + '在' + t.name + '主持赈灾',
        '首领 #' +
          leader.id +
          '，家系 #' +
          leader.clan +
          ' 第 ' +
          leader.generation +
          ' 代。合群与勇敢合计 ' +
          (leader.traits[3] + leader.traits[4]) +
          '，分发 ' +
          aid +
          ' 份粮食，凝聚力恢复 16 点。',
        true,
        [p.crisis, p.anchor],
      )
      leader.memories.push([w.tick, '带领族人赈灾'])
      leader.memories = leader.memories.slice(-5)
    }
  }
  // Long dry cycles are more likely where forest cover has been depleted.
  p.strain = clamp(p.strain + (wooded ? 1 : 4) + (w.setup.climate === '严酷' ? 2 : 0))
  if (!t.blessing && !t.drought && p.strain >= 40 && draw(w, 100) < p.strain / 12) {
    t.drought = 8 + draw(w, 9)
    p.crisis = emit(
      t,
      '灾害',
      t.name + '进入长旱期',
      '气候 ' +
        w.setup.climate +
        '，林木 ' +
        ec.trees +
        ' / ' +
        ec.forestMax +
        '。水分压力累积至 ' +
        p.strain +
        '，未来 ' +
        t.drought +
        ' 季持续干旱。',
      true,
      [w.catalysts[t.id]],
    )
    if (w.macro?.provision) startDrought(w,t,p.crisis)
    p.strain = 0
  }
}
export function politics(w: World, emit: Emit) {
  if (w.tick % 4) {
    if (w.towns.some((t) => !t.pop)) succession(w, emit)
    return
  }
  const active = w.towns.filter((t) => t.pop > 0)
  for (const t of active) {
    society(w, t, emit)
    govern(w, t, emit)
    assembly(w, t, emit)
  }
  nations(w, emit)
  if (w.macro) cleanBorders(w)
  if (w.progressive) validateAllies(w, emit)
  for (const a of active) for (const b of active) if (b.id > a.id) meet(w, a, b, emit)
  for (const t of w.towns) institutions(w, t, emit)
  for (const t of active) t.polity.prior = [...t.polity.contacts]
  w.devotion = clamp(w.devotion + active.reduce((n, t) => n + Math.ceil(t.polity.zeal / 35), 0))
}
