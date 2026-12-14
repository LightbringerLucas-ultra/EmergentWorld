import { fund, paid } from './lifeEvents'
import { localAid } from './provision'
import { observeCivic } from './civic'
import { endFair } from './competition'
import { mirror } from './macro'
import type { World, Town, Emit, Action } from './types'
import { jobs, remember, civilLoss, type Person } from './people'
import { support, changeFlag } from './nations'
import type { Alliance, Campaign, Mission } from './campaign'
import { diplomacy, prepareDiplomacy, sendMission, travelMission, validateAllies } from './diplomacy'
import { battle, negotiate, propose, noteCampaign, returnHome } from './conflict'

export const aspirations = ['照料乡邻', '传承工艺', '研习学问', '开通商路', '守护家人']
export const customs = ['共仓节', '传艺会', '读书夜', '互市日', '巡邻礼']
export function blankVow() {
  return { creed: -1, calling: -1, vowed: -1, sponsor: 0, kept: 0, progress: 0, trauma: -1, victimized: -1 }
}
export type PromiseFields = ReturnType<typeof blankVow>
export type Guild = {
  name: string
  cult: string
  rite: number
  origin: number
  since: number
  root: number
  stores: number[]
  given: number
  relief: number
  joined: number
  left: number
}
type Camp = {
  town: number
  nation: number
  food: number
  short: number
  score: number
  lost: number[]
  hurt: number[]
  wood: number
}
type Stage = '交涉' | '战事' | '重建' | '结束'
export type Dispute = {
  mediation?: { town: number; nation: number; count: number; id: number }
  campaign?: Campaign
  sides: [Camp, Camp]
  stage: Stage
  since: number
  start: number
  id: number
  log: number
  winner: number
  transfer: number
  cut: boolean
  peace: boolean
  gift: number
  outcome: string
  flag: number
  end: number
}
export type Society = {
  guilds: Guild[]
  cases: Dispute[]
  cooling: number[]
  allies?: Alliance[]
  missions?: Mission[]
}
function guild(t: Town, rite: number, root: number, tick: number): Guild {
  const cult = t.polity.cult
  return {
    name: t.name + '·' + cult + (root < 0 ? '社' : '分会'),
    cult,
    rite,
    root,
    since: tick,
    origin: t.id,
    stores: Array(17).fill(0),
    given: 0,
    relief: 0,
    joined: 0,
    left: 0,
  }
}
export function initSociety(w: World): Society {
  const guilds = w.towns.slice(0, 4).map((t, i) => guild(t, i, -1, w.tick))
  function reset(list: Person[], home: number) {
    for (const p of list) {
      Object.assign(p, blankVow())
      if (p.traits[3] >= 30) p.creed = home % 4
    }
  }
  for (const t of w.towns) reset(t.people.alive, t.origin < 0 ? t.id : t.origin)
  for (const r of w.trips) reset(r.people, r.from)
  return { guilds, cases: [], cooling: Array(16).fill(0) }
}
type Motive = { calling: number; rite: number; trauma: number; hiring: number }
export function intention(w: World, p: Person, j: number, city: number, detail?: Motive) {
  const hiring = j === 1 ? (w.industry?.cities[city]?.hiring ?? 0) : 0
  const rite = p.creed >= 0 ? w.society?.guilds[p.creed]?.rite : -1
  const goal = p.calling === j && p.progress < 6 ? 7 + Math.min(3, p.kept) : 0
  const practice = rite === j ? 2 : 0
  const memory = j === 4 && p.trauma > w.tick ? 8 : 0
  const work = p.wealth < 30 ? hiring : Math.trunc(hiring / 2)
  if (detail) {
    detail.calling = goal
    detail.rite = practice
    detail.trauma = memory
    detail.hiring = work
  }
  return goal + practice + memory + work
}
export function fulfill(w: World, p: Person, kin: Map<number, Person>) {
  if (p.progress >= 6 || ++p.progress < 6) return
  p.kept++
  p.focus = Math.min(100, p.focus + 12)
  const friend = kin.get(p.sponsor)
  if (friend) friend.focus = Math.min(100, friend.focus + 8)
  remember(w, p, '践约 · ' + aspirations[p.calling] + '，交付六次' + (friend ? '，鼓舞了 #' + friend.id : ''))
}
function community(w: World, t: Town, p: Person, kin: Map<number, Person>, local: number) {
  const groups = w.society.guilds
  const contacts = [p.friend, p.coParent, p.mother, p.father].map((x) => kin.get(x)?.creed ?? -1)
  const inherited = contacts.filter((x) => x >= 0)
  let choice = -1,
    best = 24 - Math.floor(p.traits[3] / 3)
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i]
    if (g.origin !== t.id && i !== p.creed && i !== local && !inherited.includes(i)) continue
    let score =
      (i === p.creed ? 5 : 0) +
      (local === i ? 3 : 0) +
      (g.cult === t.polity.cult ? 5 : 0) +
      Math.floor(p.traits[g.rite] / 9) +
      (p.calling === g.rite ? 4 : 0) +
      (p.hunger && g.stores[t.id] ? 6 : 0) +
      (g.root >= 0 && p.trauma > w.tick ? 5 : 0)
    for (const n of inherited) if (n === i) score += 4
    if (score > best) {
      best = score
      choice = i
    }
  }
  if (choice === p.creed) return
  let reason = ''
  if (p.creed >= 0) {
    groups[p.creed].left++
    reason = '退出' + groups[p.creed].name
  }
  if (choice >= 0) {
    groups[choice].joined++
    reason +=
      (reason ? '，' : '') +
      '加入' +
      groups[choice].name +
      '，' +
      (inherited.includes(choice) ? '亲友同社' : '认同' + customs[groups[choice].rite])
  }
  p.creed = choice
  remember(w, p, '结社 · ' + reason)
}
export function vows(w: World, t: Town, kin: Map<number, Person>) {
  if (!w.society) return
  const groups = w.society.guilds,
    count = Array<number>(groups.length).fill(0)
  for (const p of t.people.alive) if (p.creed >= 0) count[p.creed]++
  const local = count.indexOf(Math.max(...count))
  const changes:[number,number,number][]=[]
  for (const p of t.people.alive) {
    if (p.age < 64) continue
    const review = p.vowed < 0 || w.tick - p.vowed >= 48 || (p.progress === 6 && w.tick - p.vowed >= 24)
    if (review) {
      const relative = kin.get(p.coParent) ?? kin.get(p.grownChild) ?? kin.get(p.friend) ?? kin.get(p.mother)
      let best = -1,
        choice = 0
      for (let j = 0; j < 5; j++) {
        const score =
          p.traits[j] +
          (jobs[j] === p.job ? 16 : 0) +
          (groups[p.creed]?.rite === j ? 12 : 0) +
          (p.calling === j ? (p.progress === 6 ? -10 : -22) : 0) +
          (j === 0 && (p.fearsUntil > w.tick || relative?.hunger) ? 50 : 0) +
          (j === 4 && p.trauma > w.tick ? 44 : 0) +
          (j === 3 && p.wealth < 5 ? 12 : 0)
        if (score > best) {
          choice = j
          best = score
        }
      }
      const failed = p.vowed >= 0 && p.progress < 6
      if (failed) p.focus = Math.max(0, p.focus - 6)
      p.sponsor = relative?.id ?? 0
      p.vowed = w.tick
      p.progress = 0
      p.calling = choice
      remember(
        w,
        p,
        '立愿 · ' +
          (failed ? '旧约未成，' : '') +
          (relative ? '向 #' + relative.id + ' 承诺' : '自愿') +
          aspirations[choice],
      )
    }
    if (review || (w.tick / 4 + Math.floor(p.id / 32)) % 4 === 0) {
      const before=p.creed
      community(w, t, p, kin, count[local] ? local : -1)
      if (w.flow && p.creed!==before) {
        const row=changes.find(([from,to])=>from===before && to===p.creed)
        if (row) row[2]++
        else changes.push([before,p.creed,1])
      }
    }
  }
  if (changes.length) observeCivic(w,t,{kind:'社员变动',moves:changes})
}
function assembly(w: World, t: Town, emit: Emit) {
  const groups = w.society.guilds,
    counts = Array<number>(groups.length).fill(0)
  for (const p of t.people.alive) if (p.creed >= 0) counts[p.creed]++
  const total = Math.max(...counts),
    root = counts.indexOf(total),
    g = groups[root]
  if (!total) return
  if (
    groups.length < 12 &&
    total >= 4 &&
    g.origin !== t.id &&
    !groups.some((o) => o.origin === t.id) &&
    (g.cult !== t.polity.cult || t.food < t.pop || t.polity.unity < 65)
  ) {
    const rite = t.food < t.pop ? 0 : (g.rite + 1 + (t.id % 4)) % 5
    const branch = guild(t, rite, root, w.tick)
    let founder: Person | undefined
    for (const p of t.people.alive)
      if (p.age >= 64 && p.creed === root && (!founder || founder.traits[rite] < p.traits[rite])) founder = p
    if (founder) {
      founder.creed = groups.length
      g.left++
      branch.joined++
      groups.push(branch)
      observeCivic(w, t, { kind: '结社', name: branch.name, founder: founder.name, custom: customs[rite] })
      remember(w, founder, '结社 · 创立' + branch.name)
      emit(
        t,
        '结社',
        founder.name + ' #' + founder.id + '创立' + branch.name,
        '因地方信仰、生计或凝聚力与母社分歧，从' + g.name + '分出，奉行' + customs[rite] + '。',
        true,
      )
    }
  }
  if (total * 3 > t.pop * 2 && t.polity.cult !== g.cult) {
    t.polity.cult = g.cult
    t.polity.anchor = emit(t, '信仰', t.name + '转奉' + g.cult, g.name + '成员超过全城三分之二。', true, [
      t.polity.anchor,
    ])
  }
  // Each chapter's reserve is physical grain in THIS town, even after evacuation.
  for (let i = 0; i < counts.length; i++) {
    const o = groups[i],
      reserve = o.stores[t.id]
    const donated = Math.max(0, Math.min(Math.ceil(counts[i] / 10), t.food - t.pop * 2, counts[i] - reserve))
    const relief = Math.max(0, Math.min(t.pop - t.food, reserve))
    o.stores[t.id] += donated - relief
    t.food += relief - donated
    if (donated || relief) observeCivic(w, t, {
      kind: '义仓', guild: o.name, prior: reserve, change: donated - relief, stock:t.food,
    })
    o.given += donated
    o.relief += relief
    if (relief) {
      const id = emit(t, '义仓', o.name + '开仓 ' + relief + ' 份', '村粮不足一季，义仓转入公仓，供下季使用。')
      if (w.macro?.provision) localAid(w,t,id,relief)
    }
  }
}
const staffed = (c: Dispute) => c.stage !== '结束'
const involves = (c: Dispute, n: number) => c.sides.some((s) => s.nation === n)
export function embargo(w: World, a: Town, b: Town) {
  const x = a.polity.nation,
    y = b.polity.nation
  if (x === y) return false
  for (const c of w.society.cases)
    if ((c.stage === '战事' || (c.stage === '交涉' && c.cut)) && involves(c, x) && involves(c, y)) return true
  return false
}
export function activeCountry(w: World, t: Town) {
  return w.society.cases.some((c) => staffed(c) && involves(c, t.polity.nation))
}
export function canDispute(w: World, t: Town) {
  return !!t.pop && !activeCountry(w, t) && w.society.cooling[t.polity.nation] <= w.tick
}
function bond(a: Town, b: Town, value: number) {
  a.polity.relations[b.id] = b.polity.relations[a.id] = value
}
function camp(t: Town): Camp {
  return { town: t.id, nation: t.polity.nation, food: 0, short: 0, score: 0, lost: [], hurt: [], wood: 0 }
}
export function dispute(w: World, a: Town, b: Town, id: number) {
  if (w.macro) endFair(w, a, b)
  if (w.progressive) prepareDiplomacy(w)
  const cases = w.society.cases
  if (cases.length >= 24)
    cases.splice(
      cases.findIndex((c) => !staffed(c)),
      1,
    )
  cases.push({
    sides: [camp(a), camp(b)],
    stage: '交涉',
    since: w.tick,
    start: w.tick,
    id,
    log: id,
    winner: -1,
    transfer: 0,
    cut: false,
    peace: false,
    gift: 0,
    outcome: '',
    flag: -1,
    end: -1,
  })
  if (w.progressive) cases[cases.length - 1].campaign = propose(w)
  bond(a, b, -78)
  a.polity.conflicts++
  b.polity.conflicts++
}
export function pending(w: World, a: Town, b: Town) {
  return w.society.cases.find(
    (c) =>
      (c.stage === '交涉' || c.stage === '战事') &&
      c.sides.some((x) => x.town === a.id) &&
      c.sides.some((x) => x.town === b.id),
  )
}
export function socialPower(w: World, a: Town, action: Action) {
  const b = Number.isInteger(action.target) ? w.towns[action.target!] : undefined
  if (!b?.pop || !a.pop || a.polity.nation === b.polity.nation)
    throw Error('请选择不同国家的两个有人居住的城址')
  const pair = a.name + '与' + b.name
  if (action.power === '结盟' || action.power === '解盟') return sendMission(w, a, b, action.power)
  if (action.power === '争端') {
    if (!canDispute(w, a) || !canDispute(w, b)) throw Error('已有争端或仍受停战约束')
    dispute(w, a, b, w.nextId)
    return pair + '发生边境争端，四季内可以接济或和谈。'
  }
  const c = pending(w, a, b)
  if (!c) throw Error('这两城没有进行中的争端')
  if (action.power === '接济') {
    const amount = Math.max(1, Math.ceil(b.pop / 4))
    if (a.food < amount) throw Error('需从本城公仓调出 ' + amount + ' 份粮')
    a.food -= amount
    b.food += amount
    c.gift += amount
    noteCampaign(w, c, a.name + '送出 ' + amount + ' 份粮。双方同意和谈。')
    c.peace = true
    c.cut = false
    c.log = w.nextId
    return a.name + '从公仓接济' + b.name + amount + ' 份粮，下季缔结和约。'
  }
  if (action.power === '断交' && c.stage === '交涉' && !c.cut) {
    c.cut = true
    noteCampaign(w, c, '两国断交，停止贸易。')
    c.peace = false
    c.log = w.nextId
    return pair + '断交，两国停止贸易。若交涉期内没有转机，将进入战事。'
  }
  if (action.power === '和谈' && !c.peace) {
    noteCampaign(w, c, '议会接受和谈，下一季停战。')
    c.peace = true
    c.cut = false
    c.log = w.nextId
    return pair + '接受和谈，下季恢复往来。'
  }
  throw Error('此时无法执行这项外交操作')
}
export function impact(w: World, side: Camp, other: Camp, c: Dispute, loss: boolean, picked?: Person) {
  const t = w.towns[side.town]
  // Pick an adult deterministically, favoring those in public service.
  const pool = t.people.alive
  let p: Person | undefined = picked
  for (let k = 0; !picked && k < pool.length; k++) {
    const v = pool[(k + w.tick) % pool.length]
    if (v.age < 64 || side.hurt.includes(v.id)) continue
    p = v
    if (v.job === '守护') break
  }
  if (!p) return
  const fatal = loss && t.pop >= 8
  if (fatal) side.lost.push(p.id)
  else side.hurt.push(p.id)
  const why = '战事 #' + c.id + ' · ' + t.name + '与' + w.towns[other.town].name + '的争端'
  for (const v of pool) {
    if (
      v !== p &&
      v.coParent !== p.id &&
      v.friend !== p.id &&
      v.father !== p.id &&
      v.mother !== p.id &&
      p.mother !== v.id &&
      p.father !== v.id
    )
      continue
    v.trauma = w.tick + 64
    v.victimized = other.nation
    remember(
      w,
      v,
      why +
        (v === p ? (fatal ? '，本人遇难' : '，本人受伤') : '，亲友 #' + p.id + (fatal ? ' 遇难' : ' 受伤')),
    )
  }
  if (fatal) civilLoss(w, t, p, why)
  else {
    p.health = Math.max(1, p.health - 26)
    p.focus = Math.max(0, p.focus - 16)
  }
}
export function cease(w: World, c: Dispute, emit: Emit, why: string, settle: boolean) {
  const [x, y] = c.sides,
    a = w.towns[x.town],
    b = w.towns[y.town]
  const fought = c.stage === '战事'
  const [win, lose] = x.score > y.score ? [a, b] : [b, a]
  const won = settle && x.score !== y.score
  if (won) {
    c.winner = win.id
    c.transfer = Math.floor(lose.eco.cash / 10)
    win.eco.cash += c.transfer
    lose.eco.cash -= c.transfer
    if (w.living) paid(w, fund(lose, '国库'), fund(win, '国库'), c.transfer, '金', '停战赔款')
    why += lose.name + '向' + win.name + '移交 ' + c.transfer + ' 枚公库金币。'
  }
  bond(a, b, a.polity.nation === b.polity.nation ? 20 : c.peace ? 12 : -16)
  c.outcome = why
  const account = (s: Camp) =>
    w.towns[s.town].name +
    (c.campaign ? '累计战果 ' : '累计支持 ') +
    s.score +
    '，耗粮 ' +
    s.food +
    '，伤 ' +
    s.hurt.length +
    ' 人' +
    (s.hurt.length ? '（#' + s.hurt.join('、#') + '）' : '') +
    '，亡 ' +
    s.lost.length +
    ' 人' +
    (s.lost.length ? '（#' + s.lost.join('、#') + '）' : '') +
    '。'
  c.log = emit(
    a,
    '停战',
    a.name + '与' + b.name + '结束争端',
    why + account(x) + account(y) + '接济 ' + c.gift + ' 份粮。',
    true,
    c.campaign ? [c.id, c.log, c.campaign.last] : [c.id, c.log],
  )
  if (w.macro) mirror(w, c.log, '邦交', fought ? '停战重建' : c.peace ? '达成和解' : '争端中止', { other: b.id, subject: c.id })
  const field = c.campaign?.field
  if (won && (field ? field.occupied : Math.max(x.score, y.score) * 4 >= Math.min(x.score, y.score) * 5)) {
    c.flag = changeFlag(w, win, lose, emit, c.log, !!field)
  }
  for (const s of c.sides) w.society.cooling[s.nation] = w.tick + (fought ? 64 : 24)
  c.stage = fought ? '重建' : '结束'
  if (c.campaign) {
    c.campaign.phase = c.stage
    noteCampaign(
      w,
      c,
      why + (c.flag >= 0 ? lose.name + '易帜。' : '') + (fought ? '队伍撤回，两城开始重建。' : ''),
    )
  }
  c.since = w.tick
  if (!fought) c.end = w.tick
}
function advance(w: World, c: Dispute, emit: Emit) {
  const [x, y] = c.sides,
    a = w.towns[x.town],
    b = w.towns[y.town]
  const elapsed = w.tick - c.since
  if (c.stage === '重建') {
    const returned = c.campaign?.field ? c.campaign.field.stage === '已归' : !c.campaign || returnHome(w, c)
    for (const s of c.sides) {
      const t = w.towns[s.town]
      if (elapsed <= 8 && t.pop && t.eco.stock.木材 >= 1) {
        s.wood++
        t.eco.stock.木材--
        t.polity.unity = Math.min(100, t.polity.unity + 2)
      }
    }
    if (c.campaign && elapsed <= 8)
      noteCampaign(w, c, '重建第 ' + elapsed + ' 季，累计用木 ' + x.wood + ' / ' + y.wood + '。')
    if (elapsed >= 8 && returned) {
      c.stage = '结束'
      if (c.campaign) {
        c.campaign.phase = '结束'
        noteCampaign(w, c, '重建期结束。')
      }
      c.end = w.tick
      c.log = emit(
        a,
        '重建',
        a.name + '与' + b.name + '结束重建期',
        '两城分别投入木材 ' + x.wood + '、' + y.wood + '。每份木材恢复最多 2 点凝聚力，缺材的季度没有修复。',
        true,
        [c.id, c.log, c.flag],
      )
      if (w.macro) mirror(w, c.log, '邦交', '重建完成', { other: b.id, subject: c.id })
    }
    return
  }
  if (c.campaign?.field && c.stage === '战事') return
  if (!a.pop || !b.pop || a.polity.nation !== x.nation || b.polity.nation !== y.nation) {
    cease(w, c, emit, '城址已空或国家改变，争端终止。', false)
    return
  }
  if (c.peace) {
    cease(w, c, emit, c.gift ? '双方接受粮援和约。' : '双方接受和约。', false)
    return
  }
  if (w.progressive && c.campaign) {
    if (c.stage === '交涉') negotiate(w, c, emit)
    else battle(w, c, emit)
    return
  }
  if (c.stage === '交涉') {
    if (elapsed < 4) return
    if (!c.cut && a.polity.cult === b.polity.cult && a.food >= a.pop && b.food >= b.pop) {
      c.peace = true
      cease(w, c, emit, '同信仰且两城粮食充足，议会自行和解。', false)
      return
    }
    c.stage = '战事'
    c.since = w.tick
    c.log = emit(
      a,
      '战事',
      a.name + '与' + b.name + '进入战事',
      '交涉四季无果。两国禁运，最多八季，仍可接受和约。',
      true,
      [c.id, c.log],
    )
    return
  }
  for (const s of c.sides) {
    const t = w.towns[s.town],
      amount = Math.ceil(t.pop / 10),
      paid = Math.min(t.food, amount)
    t.food -= paid
    s.food += paid
    s.short += amount - paid
    let guards = 0
    for (const p of t.people.alive) if (p.age >= 64 && p.job === '守护') guards++
    const supplies = w.industry?.cities[t.id]?.supplies ?? 0
    const capacity = guards * 3 + t.machines + t.pop / 5 + support(w, t) + supplies
    s.score += Math.floor(((capacity * (4 + t.era)) / 4) * (paid === amount ? 1 : 0.5))
    t.polity.unity = Math.max(0, t.polity.unity - 2)
  }
  if (elapsed === 2 || elapsed === 5) {
    impact(w, x, y, c, elapsed === 5 && x.score <= y.score)
    impact(w, y, x, c, elapsed === 5 && y.score <= x.score)
  }
  if (elapsed >= 8) cease(w, c, emit, '八季后按累计支持议定停战。', true)
}
// A crisis can remove someone between seasons. Do not leave them on the map.
export function validateRoster(w: World, emit: Emit) {
  if (!w.progressive) return
  validateAllies(w, emit)
  for (const m of w.society.missions ?? [])
    if (m.phase !== '结束' && !w.towns[m.from].people.alive.some((p) => p.id === m.envoy))
      travelMission(w, m, emit)
  for (const c of w.society.cases)
    if (c.campaign && staffed(c))
      c.campaign.sides.forEach((s, i) => {
        if (!s.ids.length) return
        const t = w.towns[c.sides[i].town],
          present = new Set(t.people.alive.map((p) => p.id))
        const gone = s.ids.filter((id) => !present.has(id))
        if (!gone.length) return
        noteCampaign(w, c, t.name + '队伍减员，#' + gone.join('、#') + ' 已不在名册。')
        s.ids = s.ids.filter((id) => present.has(id))
      })
}

export function social(w: World, emit: Emit) {
  if (w.progressive) validateRoster(w, emit)
  if (w.progressive) diplomacy(w, emit)
  if (w.tick % 4 === 0) for (const t of w.towns) if (t.pop) assembly(w, t, emit)
  for (const c of w.society.cases) if (staffed(c)) advance(w, c, emit)
}
