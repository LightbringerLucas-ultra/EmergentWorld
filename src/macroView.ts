import type { World, Town } from './core/types'
import { tradeBook, type MacroTopic, type Milestone } from './core/macro'
import type { Good } from './core/economy'
import { campNames, expeditionGoal } from './core/migration'
import { validPair } from './core/competition'
import { grainView, isStop, isSupply, oreView, stopPoint, type StopName, type SupplyPoint } from './provisionView'

export type MacroWatch = {
  topic: MacroTopic | '总览'
  town?: number
  good?: Good
  focus?: boolean
  stop?: StopName
}
export type MacroChoice = MacroWatch & {
  key?: number
  close?: boolean
  folded?: boolean
  point?: SupplyPoint
  mine?: number
  tracking?: boolean
}
export const allWorld: MacroChoice = { topic: '总览' }
export const horizon = 400

export const colors = {
  总览: '#94e7ce',
  工业: '#ffb678',
  拓殖: '#ffdb86',
  商路: '#66e7d5',
  邦交: '#c0c0ff',
  粮情: '#ffda7b',
  矿源: '#89dafa',
}
export const pct = (part: number, total: number) =>
  total > 0 ? Math.min(100, Math.floor((100 * part) / total)) : 0

export function recentChange(w: World, watch?: MacroWatch) {
  const changes = w.macro?.notes
  if (!changes) return
  for (let j = changes.length - 1; j >= 0; j--) {
    const e = changes[j]
    const age = (w.tick - e.tick) * 24 + (w.flow?.phase ?? 24) - e.phase
    if (age > 26) return
    if (watch && !matches(e, watch)) continue
    if (
      age >= 0 &&
      (turning(e) || ['首次开机', '立棚', '备料', '装箱', '开市', '电力到货'].includes(e.stage))
    )
      return e
  }
}

export function headline(w: World, e: Milestone) {
  const t = w.towns[e.town].name
  const other = e.other === undefined ? '' : w.towns[e.other].name
  const before = e.prior === undefined ? '' : w.towns[e.prior].name
  if (e.stage === '货源转移') return t + '购' + e.good + ' · ' + before + ' → ' + other
  if (e.stage === '商埠易位') return '商埠易位 · ' + other + ' → ' + t
  if (e.stage === '电力到货') return other + '的能量已运抵' + t
  if (e.stage === '集结') return e.text.split('，')[0]
  if (e.stage === '商埠调停') return before + '调停' + t + '与' + other
  if (e.stage === '达成和解') return t + '与' + other + '和解'
  if (e.stage === '交涉破裂') return t + '与' + other + '开始动员'
  if (isSupply(e.topic)) {
    if (e.subject !== undefined && e.other !== undefined && e.good)
      return other + ' → ' + t + ' · ' + e.stage
    if (e.stage === '星矿抵港') return t + '收到星矿，暂存关仓'
    if (!e.text.includes(t)) return t + ' · ' + e.text
  }
  return e.text
}

export function involves(e: Milestone, town: number) {
  if (isSupply(e.topic)) return e.town === town || (e.stage === '避旱安家' && e.other === town)
  return e.town === town || (e.topic !== '工业' && (e.other === town || e.prior === town))
}

export const turning = (e: Milestone) => {
  if (e.topic === '粮情') return ['长旱来临','配给短缺','连季缺粮','恢复足额','粮仓回稳','离乡避旱','济粮入仓','粮运中断','旱期结束'].includes(e.stage)
  if (e.topic === '矿源') return ['本地采空','炉旁采空','炭炉待矿','复炉交货','供矿回稳','星矿抵港','星矿转仓','运矿中断','鼓风缺能','改用木材'].includes(e.stage)
  if (e.topic === '工业') return e.stage === '停摆' || e.stage === '复工' || e.stage === '持续复苏'
  if (e.topic === '商路')
    return e.stage === '货源转移' || e.stage.includes('商埠') || e.stage.startsWith('旧市')
  if (e.topic === '拓殖') return ['集结', '启程', '建村', '折返', '返抵', '远征中止'].includes(e.stage)
  return /交涉|调停|和解|动员|开战|争端中止|停战|重建/.test(e.stage)
}
export function matches(e: Milestone, watch: MacroWatch) {
  return (
    (watch.topic === '总览' || watch.topic === e.topic) &&
    (watch.town === undefined || involves(e, watch.town)) &&
    (!watch.good || e.good === watch.good) &&
    (!watch.focus || turning(e)) &&
    (!watch.stop || isStop(e,watch.stop))
  )
}

// Look back through this batch only. A jump can finish a partially shown
// season. Its opening and earlier beats must not fire twice.
export function nextMacro(w: World, watch: MacroWatch, start: number, phase: number) {
  const notes = w.macro?.notes
  if (!notes) return
  let best: Milestone | undefined
  for (let i = notes.length - 1; i >= 0; i--) {
    const e = notes[i]
    if (e.tick < start || (e.tick === start && e.phase <= phase)) break
    if (matches(e, watch) && (!best || +turning(e) >= +turning(best))) best = e
  }
  return best
}

export const venture = (w: World, id: number) => w.trips.find((r) => r.tag === '开拓' && r.from === id)
export const newVillage = (w: World, t: Town) =>
  t.founded > 0 && t.founded >= w.tick - 4
    ? w.moves.find((r) => r.found && r.to === t.id && r.tick === t.founded)
    : undefined

export const expedition = (w: World, t: Town) => {
  const trip = venture(w, t.id),
    yard = w.macro?.camps[t.id]
  const village = newVillage(w, t)
  const muster = trip?.musterThrough ? (w.tick - trip.departed) * 24 + (w.flow?.phase ?? 24) - 22 : undefined
  const target = expeditionGoal(w, t)
  const stage = trip
    ? trip.returning
      ? '返程'
      : trip.musterThrough
        ? '集结'
        : trip.survey !== undefined
          ? '落脚'
          : '远征'
    : village
      ? '新村'
      : campNames[yard?.level ?? 0]
  const ratio = trip ? pct(trip.cursor, trip.route.length - 1) : pct(t.expedition, target)
  return { trip, yard, stage, ratio, target, village, muster }
}
export const industry = (w: World, t: Town) => {
  const q = w.macro?.grids[t.id]
  const ratio = q ? pct(q.active, q.demand) : 0
  const stage = !q?.demand
    ? t.eco.units.length
      ? '待调度'
      : '未装机'
    : q.outage
      ? '断电'
      : q.lost >= 2
        ? '停摆'
        : !q.active
          ? '停机'
          : q.active < q.demand
            ? q.low >= 2
              ? '限产'
              : '部分开机'
            : '满载'
  return { q, ratio, stage }
}

export function tensions(w: World) {
  return Object.values(w.macro?.contacts ?? {})
    .filter((c) => validPair(w, c))
    .sort((a, b) => a.after - b.after || b.orders - a.orders || a.a - b.a)
}
export const disputes = (w: World) => w.society.cases.filter((c) => c.stage !== '结束')
export const partners = (w: World, id: number) => tensions(w).filter((c) => c.a === id || c.b === id)
export const disputeAt = (w: World, id: number) =>
  disputes(w).find((c) => c.sides.some((s) => s.town === id) || c.mediation?.town === id)

export function important(w: World, topic: MacroChoice['topic']) {
  const m = w.macro
  const top = (score: (t: Town) => number) => w.towns.reduce((a, b) => (score(a) >= score(b) ? a : b)).id
  if (!m) return 0
  if (topic === '粮情') return top(t=>grainView(w,t).score)
  if (topic === '矿源') return top(t=>oreView(w,t).score)
  if (topic === '拓殖')
    return top((t) => {
      const x = expedition(w, t)
      return x.trip?.musterThrough ? 200 : x.trip ? 150 : t.pop ? x.ratio : -1
    })
  if (topic === '工业')
    return top((t) => {
      const q = m.grids[t.id]
      return q?.demand ? (q.lost ? 200 : 100) + q.demand : t.era * 10 + (t.pop > 0 ? 1 : 0)
    })
  if (topic === '商路') return m.hub >= 0 ? m.hub : (tradeBook(w).ranking[0]?.id ?? 0)
  if (topic === '邦交') return disputes(w)[0]?.sides[0].town ?? tensions(w)[0]?.a ?? 0
  return m.notes.at(-1)?.town ?? 0
}

export function atNote(choice: MacroChoice, note: Milestone, keepTown = false): MacroChoice {
  const topic = note.topic
  return {
    topic,
    town:
      keepTown && note.stage !== '建村' && choice.town !== undefined && involves(note, choice.town)
        ? choice.town
        : note.town,
    good: topic === '商路' ? (note.stage === '货源转移' ? note.good : choice.good) : undefined,
    key: note.id,
    ...(isSupply(topic) ? { point: stopPoint(note), ...(choice.tracking ? {tracking:true} : {}) } : {}),
    close: topic !== '邦交' && (topic !== '商路' || note.stage.startsWith('旧市')) && choice.close,
    folded: false,
  }
}

export function macroSpace(width: number, height: number, folded = false) {
  const small = width < 740
  const wide = width >= 650
  const top = wide ? 56 : 49
  const panel = folded
    ? 0
    : small
      ? Math.max(156, Math.min(280, Math.round(height * 0.42))) + 10
      : Math.min(342, Math.max(292, Math.round(width * 0.25))) + 20
  return {
    x: 8,
    y: top,
    width: Math.max(100, width - (small ? 0 : panel) - 16),
    height: Math.max(84, height - top - (small ? panel : 0) - (wide ? 42 : 36)),
  }
}
