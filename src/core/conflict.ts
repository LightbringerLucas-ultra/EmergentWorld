import type { World, Town, Emit } from './types'
import { mirror } from './macro'
import { assessMediation } from './competition'
import { allied, deployed, type Army, type Campaign } from './campaign'
import { jointJourney, journey } from './migration'
import { manifest, packVessel } from './waterTravel'
import { march } from './diplomacy'
import { beginField } from './fieldCampaign'
import { busyCarriers } from './traffic'
import { draw } from './random'
import { support } from './nations'
import { cease, impact, type Dispute } from './social'
import { remember, type Person } from './people'

export function propose(w: World): Campaign {
  const army = (): Army => ({ cursor: 0, ids: [], morale: 100, supplies: 0 })
  return {
    phase: '交涉',
    route: [],
    sea: false,
    sides: [army(), army()],
    round: 0,
    concord: 0,
    last: -1,
    notes: [{ tick: w.tick, text: '边境争端进入交涉，两国有四季时间商议。' }],
  }
}

export function noteCampaign(w: World, c: Dispute, text: string) {
  c.campaign?.notes.push({ tick: w.tick, text })
}

function muster(w: World, t: Town) {
  const away = deployed(w, t.id)
  if (w.flow?.transitions) {
    for (const id of busyCarriers(w, t.id, w.flow.phase)) away.add(id)
    for (const hand of t.housing?.shift?.workers ?? []) if (!hand.stopped) away.add(hand.person)
    for (const id of w.industry.cities[t.id]?.shift?.people ?? []) away.add(id)
    for (const order of w.industry.cities[t.id]?.orders ?? [])
      if (order.status === '在途' || order.status === '滞留') away.add(order.worker.id)
    for (const line of t.eco.lines ?? []) if (line.person) away.add(line.person)
  }
  const ready = t.people.alive.filter((p) => p.age >= 64 && p.health > 30 && !away.has(p.id))
  const value = (p: Person) =>
    p.traits[4] + p.health + (p.job === '守护' ? 120 : 0) + Math.min(20, p.life - p.age)
  return ready.sort((a, b) => value(b) - value(a) || a.id - b.id).slice(0, Math.min(24, Math.ceil(t.pop / 7)))
}

export function negotiate(w: World, c: Dispute, emit: Emit) {
  const cm = c.campaign!,
    [a, b] = c.sides.map((s) => w.towns[s.town]),
    elapsed = w.tick - c.since
  const faith = a.polity.cult === b.polity.cult
  if (!c.cut && faith && a.food >= a.pop && b.food >= b.pop) cm.concord++
  const mediated = assessMediation(w, c, a, b)
  const reasons = c.cut
    ? '两国断交，自行和解暂停。'
    : `信仰${faith ? '相同' : '不同'}。储粮 / 人口为${a.name} ${a.food} / ${a.pop}，${b.name} ${b.food} / ${b.pop}。同信仰且两城储粮够一季的共 ${cm.concord} 季，需 3 季。`
  noteCampaign(w, c, '交涉第 ' + elapsed + ' 季。' + reasons + mediated)
  if (elapsed < 4) return
  if (!c.cut && cm.concord >= 3) {
    c.peace = true
    cease(w, c, emit, '四季交涉中有 ' + cm.concord + ' 季信仰相同且两城储粮充足，议会自行和解。', false)
    return
  }
  if (!c.cut && c.mediation && c.mediation.count >= 3) {
    c.peace = true
    cease(w, c, emit, mediated + '两城接受调停，自行和解。', false)
    return
  }
  const path = w.flow?.seasons ? jointJourney(w, a, b) : journey(w, a, b)
  const seats = path && 'seats' in path ? Number(path.seats) : 24
  const people = [muster(w, a).slice(0, seats), muster(w, b).slice(0, seats)]
  if (!path || people.some((ps) => !ps.length)) {
    cease(w, c, emit, path ? '一方已无可集结的成年人，争端中止。' : '两城间没有可用路线，争端中止。', false)
    return
  }
  cm.phase = '集结'
  cm.route = path.route
  cm.sea = !!path.water
  cm.sides.forEach((side, i) => {
    if (w.flow?.seasons && path.water) side.boat = packVessel(i ? b : a, people[i].length)
    side.ids = people[i].map((p) => p.id)
    side.enlisted = [...side.ids]
    side.cursor = i ? cm.route.length - 1 : 0
    for (const p of people[i]) remember(w, p, '战事 #' + c.id + ' · 集结出发，暂停本城工作')
  })
  if (w.flow?.transitions) beginField(w, c)
  const text = `四季交涉无果，两国禁运。${a.name}集结 ${people[0].length} 人，${b.name}集结 ${people[1].length} 人。两城相距 ${path.route.length - 1} 格，接近后交锋。` +
    cm.sides.map((s, i) => s.boat ? (i ? b : a).name + '携带' + manifest(s.boat) + '。' : '').join('')
  c.since = w.tick
  c.stage = '战事'
  cm.last = c.log = emit(a, '战事', a.name + '与' + b.name + '开始动员', text + reasons, true, [c.id, c.log])
  if (w.macro) mirror(w, c.log, '邦交', '交涉破裂', { other: b.id, subject: c.id })
  noteCampaign(w, c, text)
}

function refresh(t: Town, s: Army) {
  const ids = new Set(s.ids)
  const live = t.people.alive.filter((p) => ids.has(p.id))
  s.ids = live.map((p) => p.id)
  return live
}

function provision(w: World, c: Dispute, i: number, t: Town, s: Army) {
  const need = Math.max(1, Math.ceil(s.ids.length / 2)),
    paid = Math.min(t.food, need)
  const account = c.sides[i]
  t.food -= paid
  account.food += paid
  const short = need - paid
  account.short += short
  t.polity.unity = Math.max(0, t.polity.unity - 2)
  if (short) s.morale = Math.max(0, s.morale - 12)
  const text = t.name + '耗粮 ' + paid + (short ? '，欠 ' + short + '，士气减 12' : '')
  return { short, text }
}

// An allied capital with spare food may supply support to one side. A shared
// ally remains neutral. The party stays on its home census for inheritance.
function assist(w: World, t: Town, foe: Town) {
  let backup = Math.min(10, support(w, t))
  let text = '国内援助 ' + backup
  for (const ally of w.towns)
    if (
      ally.id === ally.polity.nation &&
      ally.food > ally.pop &&
      allied(w, ally, t) &&
      !allied(w, ally, foe)
    ) {
      ally.food--
      backup += 4
      text += '，' + ally.name + '耗粮 1 援助 4'
      break
    }
  return { backup, text }
}

export function battle(w: World, c: Dispute, emit: Emit, decision?: (why: string, settle: boolean) => void) {
  const resolve = (why: string, settle: boolean) => decision ? decision(why, settle) : cease(w, c, emit, why, settle)
  const cm = c.campaign!,
    parties = cm.sides
  const towns = c.sides.map((x) => w.towns[x.town])
  const able = parties.map((s, i) => refresh(towns[i], s).filter((p) => !c.sides[i].hurt.includes(p.id)))
  if (able.some((ps) => !ps.length)) {
    resolve('一方已无参战居民，结束战事。', cm.round > 0)
    return
  }
  const meals = parties.map((s, i) => provision(w, c, i, towns[i], s))
  const food = meals.map((m) => m.text).join('，') + '。'
  if (cm.phase !== '交锋') {
    cm.phase = '行军'
    const mid = Math.floor((cm.route.length - 2) / 2)
    for (let i = 0; i < 2; i++) {
      const target = mid + i
      if (!march(w, cm, parties[i], target, (meals[i].short ? 16 : 30) + towns[i].era * 3)) {
        cease(w, c, emit, food + '地形变化阻断行军，双方撤回。', false)
        return
      }
    }
    if (parties.some((s) => s.morale === 0)) {
      cease(w, c, emit, food + '补给不足，队伍无力继续行军。', false)
      return
    }
    const gap = parties[1].cursor - parties[0].cursor
    if (gap <= 1) cm.phase = '交锋'
    noteCampaign(
      w,
      c,
      food + (gap <= 1 ? '两军抵达交锋地点，下一季开始首轮攻守。' : '两军相距 ' + gap + ' 格。'),
    )
    return
  }
  const attack = cm.round++ % 2
  const forces = parties.map((s, i) => {
    const t = towns[i]
    const company = w.industry.cities[t.id]
    const kit = company?.supplies > 0 ? 6 : 0
    if (kit) {
      company.supplies--
      company.used++
      s.supplies++
    }
    const sum = able[i].reduce(
      (n, p) => n + 4 + (p.job === '守护' ? 2 : 0) + Math.floor(p.health / 40) + Math.floor(p.traits[4] / 40),
      0,
    )
    const spirit = Math.floor((sum * (50 + s.morale)) / 150)
    const tech = t.era * 3 + Math.min(6, t.machines)
    const help = assist(w, t, towns[1 - i])
    const terrain = w.map.tiles[cm.route[s.cursor]]
    const role = i === attack ? 3 + Math.floor(s.morale / 25) : 3 + (terrain >= 4 && terrain <= 6 ? 6 : 1)
    const turn = draw(w, 17) - 8
    const hunger = meals[i].short ? 12 : 0
    const value = Math.max(1, spirit + tech + help.backup + kit + role + turn - hunger)
    const text = `${t.name}${i === attack ? '攻' : '守'} ${value}（${able[i].length} 人按士气折算 ${spirit}，技术 ${tech}，${help.text}，物资 ${kit}，${i === attack ? '士气攻势' : '地形守势'} ${role}，变数 ${turn}${hunger ? '，缺粮扣 12' : ''}）`
    return { value, text }
  })
  const points = forces.map(({ value }, i) =>
    Math.min(40, Math.max(4, Math.round((36 * value) / (value + forces[1 - i].value)))),
  )
  for (let i = 0; i < 2; i++) {
    c.sides[i].score += points[i]
    parties[i].morale = Math.max(0, parties[i].morale - points[1 - i])
  }
  let losses = ''
  if (cm.round % 2 === 0) {
    const i = forces[0].value === forces[1].value ? attack : forces[0].value < forces[1].value ? 0 : 1
    const p = able[i][draw(w, able[i].length)]
    impact(w, c.sides[i], c.sides[1 - i], c, cm.round >= 4, p)
    refresh(towns[i], parties[i])
    losses = p.name + ' #' + p.id + (c.sides[i].lost.includes(p.id) ? '遇难。' : '受伤，退出交锋。')
  }
  const text = `第 ${cm.round} 轮。${food}${forces.map((f) => f.text).join('，')}。战果 +${points[0]} / +${points[1]}，士气 ${parties[0].morale} / ${parties[1].morale}。${losses}`
  noteCampaign(w, c, text)
  // Keep each round as a durable link in the ceasefire chain.
  cm.last = c.log = emit(
    towns[attack],
    '交锋',
    towns[attack].name + '进攻，' + towns[1 - attack].name + '防守',
    text,
    true,
    [c.id, c.log],
  )
  const broken = parties.map((s, i) => !s.morale || s.ids.every((id) => c.sides[i].hurt.includes(id)))
  if (broken[0] !== broken[1]) {
    const win = broken[0] ? 1 : 0
    const bonus = Math.max(12, c.sides[1 - win].score - c.sides[win].score + 1)
    c.sides[win].score += bonus
    resolve(
      towns[1 - win].name + '已无力继续交锋，' + towns[win].name + '留守战场，战果 +' + bonus + '。',
      true,
    )
  } else if (broken[0] || cm.round >= 5) resolve(decision ? '双方完成本轮会战。' : '双方按累计战果议定停战。', true)
}

export function returnHome(w: World, c: Dispute) {
  const cm = c.campaign!
  cm.sides.forEach((s, i) => {
    if (!s.ids.length) return
    const t = w.towns[c.sides[i].town],
      goal = i ? cm.route.length - 1 : 0
    const people = refresh(t, s)
    march(w, cm, s, goal, 40 + t.era * 3, true)
    if (s.cursor !== goal || !people.length) return
    for (const p of people) remember(w, p, '战事 #' + c.id + ' · 停战后返回' + t.name)
    noteCampaign(w, c, t.name + '的 ' + s.ids.length + ' 人返乡，下季恢复工作。')
    s.ids = []
  })
  return cm.sides.every((s) => !s.ids.length)
}
