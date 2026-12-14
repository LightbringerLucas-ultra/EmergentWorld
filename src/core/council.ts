import type { Town, World, Emit } from './types'
import type { Person } from './people'
import { observeCivic } from './civic'

export const policies = ['休养山林', '邻里互济', '开办公学', '拓建家园'] as const
export function initialCouncil() {
  return {
    policy: '',
    tick: -1,
    anchor: -1,
    tally: [0, 0, 0, 0],
    samples: ['', '', '', ''],
    seen: [-1, -1, -1, -1],
    leaderVote: '',
    effect: '',
  }
}
export type Council = ReturnType<typeof initialCouncil>

export function preferences(t: Town, r: Person) {
  const n = t.eco.nature
  const [, invent, learn, social, valor] = r.traits
  const scores = [
    Math.floor(r.traits[0] / 2 + n.pollution / 2) +
      (n.water < 30 ? 23 : 0) +
      (r.job === '采集' ? 10 : 0) +
      (t.eco.animals === 0 ? 10 : 0),
    Math.floor(social / 2) + (r.wealth < 4 ? 25 : 0) + (r.hunger > 0 ? 28 : 0) + (r.health < 50 ? 13 : 0),
    Math.floor((invent + learn) / 4) + (r.job === '研究' ? 17 : 0) + (t.era < 4 ? 7 : 0),
    Math.floor(valor / 2) +
      (r.age < 152 ? 8 : 0) +
      (t.pop >= t.capacity ? 15 : 0) +
      (r.job === '贸易' ? 7 : 0),
  ]
  // Stable family custom shared by descendants and carried across migrations.
  const custom = Math.imul(r.clan, 2654435761) >>> 30
  scores[custom] += 11
  return { scores, custom }
}
export function assembly(w: World, t: Town, emit: Emit) {
  const c = t.polity.council
  if (c.tick < 0 || w.tick - c.tick >= 32) {
    c.tally = [0, 0, 0, 0]
    c.samples = ['', '', '', '']
    for (const r of t.people.alive) {
      if (r.age < 64) continue
      const { scores, custom } = preferences(t, r)
      const pick = scores.indexOf(Math.max(...scores))
      c.tally[pick]++
      if (!c.samples[pick]) {
        c.samples[pick] =
          r.name +
          ' #' +
          r.id +
          '，' +
          r.job +
          '，家族偏好' +
          policies[custom] +
          '。四项评分 ' +
          scores.join(' / ') +
          '。'
      }
    }
    const max = Math.max(...c.tally)
    if (!max) {
      c.tick = -1
      c.policy = ''
      c.effect = ''
      c.anchor = -1
      return
    }
    const old = policies.findIndex((k) => k === c.policy)
    const pick = c.tally[old] === max ? old : c.tally.indexOf(max)
    c.tick = w.tick
    c.policy = policies[pick]
    observeCivic(w, t, { kind: '议政', tally: c.tally.slice(), policy: c.policy, prior: policies[old] ?? '' })
    const id = emit(
      t,
      '议政',
      t.name + '表决通过' + c.policy,
      policies.map((k, i) => k + ' ' + c.tally[i] + ' 票').join('，') + '。' + c.samples[pick],
      c.seen[pick] < 0,
      [t.polity.anchor, t.eco.nature.anchor, w.catalysts[t.id]],
    )
    if (c.seen[pick] < 0) c.seen[pick] = id
    c.anchor = c.seen[pick]
  }
  if (c.policy === '开办公学') {
    const cost = Math.min(1 + Math.floor(t.pop / 100), t.eco.stock.纤维)
    t.eco.stock.纤维 -= cost
    t.eco.knowledge += cost * 2
    observeCivic(w, t, { kind: '公学', fibre: cost })
    c.effect = cost
      ? '本年消耗 ' + cost + ' 份纤维，获得 ' + cost * 2 + ' 点知识。'
      : '今年纤维不足，未开课。'
  } else c.effect = ''
}

// Institutions select finalists. Adults then vote in the two representative systems.
export function choose(winner: Person | null, runner: Person | null, t: Town) {
  const c = t.polity.council
  c.leaderVote = ''
  if (!winner || !runner || !['学者联邦', '商贸共和国'].includes(t.polity.system)) return winner
  let a = 0,
    b = 0
  function score(r: Person, k: Person) {
    return (
      (k.job === r.job ? 18 : 0) +
      (r.clan === k.clan ? 26 : 0) +
      (r.friend === k.id || r.coParent === k.id ? 32 : 0) -
      Math.floor(r.traits.reduce((sum, v, i) => sum + Math.abs(v - k.traits[i]), 0) / 5)
    )
  }
  for (const r of t.people.alive)
    if (r.age >= 64) {
      if (score(r, winner) >= score(r, runner)) a++
      else b++
    }
  c.leaderVote =
    winner.name +
    ' #' +
    winner.id +
    ' 得 ' +
    a +
    ' 票，' +
    runner.name +
    ' #' +
    runner.id +
    ' 得 ' +
    b +
    ' 票。'
  return a >= b ? winner : runner
}
