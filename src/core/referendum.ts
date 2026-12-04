import { households } from './migration'
import { stride, type World, type Town, type Emit, type Job } from './types'

export const maxDetailedPolls = 20,
  maxBallots = 5000
export type Vote = {
  community?: string
  id: number
  name: string
  age: number
  job: Job
  household: number
  children: number
  wealth: number
  hunger: number
  courage: number
  social: number
  left: number
  joined: number
  roots: number
  factors: number[]
  score: number
}
export type Poll = {
  id: number
  town: number
  tick: number
  passed: boolean
  seat: number
  head: number
  yes: number
  no: number
  families: number
  loyalty: number
  closer: number
  trust: number
  grant: number
  hardship: boolean
  shortPay: boolean
  policyGap: number
  next: number
  common: number[]
  individual: number[]
  votes?: Vote[]
}
export const sharedLabels = ['效忠', '首都距离', '国内援助', '生计压力', '施政差异']
export const voterLabels = ['性格', '职业', '个人处境', '亲友与家系', '抚养负担', '结社与战事']
const jobScore: Record<Job, number> = { 采集: 1, 生产: 1, 研究: -1, 贸易: -5, 守护: -3 }
const total = (values: number[]) => values.reduce((a, b) => a + b, 0)
const dist = (a: Town, b: Town) => Math.round(Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2))
export function electors(w: World, seat: Town) {
  const location = new Map<number, number>()
  for (const v of w.towns)
    if (v.polity.nation === seat.id) for (const p of v.people.alive) location.set(p.id, v.id)
  return location
}

// Save the numbers and household membership AS CAST. Future births, moves
// and deaths must never be used to reconstruct old votes from today's people.
export function countVotes(w: World, t: Town, head: Town, seat: Town, location = electors(w, seat)): Poll {
  const b = t.people.budget,
    p = t.polity,
    loyalty = p.loyalty
  const closer = dist(t, seat) - dist(t, head)
  const trust = p.aidTrust,
    grant = b.grant
  const hardship = t.food < t.pop,
    shortPay = b.paid * 2 < b.due
  const differs = (other: Town) =>
    p.council.policy && other.polity.council.policy && p.council.policy !== other.polity.council.policy
      ? 2
      : 0
  const policyGap = differs(seat) - differs(head)
  const common = [
    Math.floor((36 - loyalty) / 2),
    Math.floor(closer / 20),
    0 - Math.ceil(trust / 4) - Math.min(5, Math.ceil(grant / Math.max(1, t.pop))),
    (hardship ? 4 : 0) + (shortPay ? 2 : 0),
    policyGap,
  ]
  const shared = total(common),
    individual = [0, 0, 0, 0, 0, 0],
    votes: Vote[] = []
  let yes = 0,
    no = 0,
    families = 0
  for (const group of households(t)) {
    const children = group.filter((r) => r.age < 64).length
    if (children === group.length) continue
    families++
    const household = group.reduce((id, r) => Math.min(id, r.id), Infinity)
    for (const r of group) {
      if (r.age < 64) continue
      const courage = r.traits[4],
        social = r.traits[3]
      let joined = 0,
        left = 0
      const contacts = new Set([r.mother, r.father, r.coParent, r.friend, r.grownChild])
      for (const id of contacts) {
        const home = location.get(id)
        if (home === undefined || home === t.id) continue
        if (home === head.id) joined++
        else left++
      }
      const root = w.towns[r.clan % stride]
      const roots = root === t || root === head ? 1 : root.pop && root.polity.nation === seat.id ? -2 : 0
      const guild = w.society.guilds[r.creed]
      const match = (u: Town) => (guild?.cult === u.polity.cult ? 3 : 0)
      const conviction = match(head) - match(seat)
      const scar = r.trauma > w.tick ? (r.victimized === seat.id ? 6 : r.victimized === head.id ? -6 : 0) : 0
      const factors = [
        Math.floor((courage - 50) / 4) + Math.floor((50 - social) / 8),
        jobScore[r.job],
        (r.wealth < 4 ? 3 : r.wealth >= 40 ? -1 : 0) + Math.floor(r.hunger / 20),
        roots + 2 * joined - 3 * left,
        0 - Math.min(3, children),
        conviction + scar,
      ]
      const score = shared + total(factors)
      if (score > 0) yes++
      else no++
      for (let i = 0; i < factors.length; i++) individual[i] += factors[i]
      votes.push({
        community: (guild?.name ?? '未入社') + '，信仰倾向 ' + conviction + '，战事记忆 ' + scar,
        id: r.id,
        name: r.name,
        job: r.job,
        age: r.age,
        household,
        children,
        wealth: r.wealth,
        hunger: r.hunger,
        courage,
        social,
        joined,
        left,
        roots,
        factors,
        score,
      })
    }
  }
  return {
    id: -1,
    town: t.id,
    seat: seat.id,
    head: head.id,
    tick: w.tick,
    passed: yes > no,
    yes,
    no,
    families,
    loyalty,
    closer,
    trust,
    grant,
    hardship,
    shortPay,
    policyGap,
    common,
    individual,
    votes,
    next: 0,
  }
}
// This listener exists only during synchronous replay in the preview worker.
// Copy the event before any later poll, even one held in the same season,
// can retire its detail. The hook never enters world state or the save digest.
let onVote: ((p: Poll) => void) | undefined
export function watchPolls(listener: (p: Poll) => void, run: () => void): void {
  const previous = onVote
  onVote = (p) => listener({ ...p })
  try {
    run()
  } finally {
    onVote = previous
  }
}
export function captureBallots(expected: Poll, run: () => void): Poll {
  const found: { poll?: Poll } = {}
  watchPolls((p) => {
    if (p.id === expected.id) found.poll = p
  }, run)
  const ballot = found.poll
  const key = ({ votes, ...summary }: Poll) => JSON.stringify(summary)
  if (!ballot?.votes || key(ballot) !== key(expected)) throw Error('重演票数与公投记录不符，未展示个人明细')
  return ballot
}
export function keepPoll(w: World, poll: Poll) {
  onVote?.(poll)
  w.polls.push(poll)
  let kept = 0,
    voters = 0
  // Never truncate a single result. The oldest polls lose individual notes
  // but keep both totals and the aggregate explanation permanently.
  for (let i = w.polls.length - 1; i >= 0; i--) {
    const record = w.polls[i]
    if (!record.votes) break
    voters += record.votes.length
    if (++kept > maxDetailedPolls || voters > maxBallots) delete record.votes
  }
}
export function referendum(
  w: World,
  t: Town,
  head: Town,
  seat: Town,
  emit: Emit,
  location: Map<number, number>,
  leadEvent = -1,
) {
  const vote = countVotes(w, t, head, seat, location),
    p = t.polity
  if (!vote.yes && !vote.no) throw Error('没有成年选民')
  p.pollLosses = vote.passed ? 0 : Math.min(p.pollLosses + 1, 4)
  p.pollAfter = vote.next = vote.passed ? 0 : w.tick + 64 * 2 ** (p.pollLosses - 1)
  const proposal = t === head ? '独立' : '随' + head.name + '脱离'
  const text = t.name + '公投' + (vote.passed ? '批准' : '否决') + proposal
  const cause =
    '原首都' +
    seat.name +
    '，本城效忠 ' +
    p.loyalty +
    '。' +
    vote.families +
    ' 户成年居民一人一票。赞成 ' +
    vote.yes +
    '，留国 ' +
    vote.no +
    '。' +
    (vote.passed
      ? '赞成过半。'
      : (vote.yes === vote.no ? '平票留国。' : '赞成未过半。') +
        '至少 ' +
        (vote.next - w.tick) / 4 +
        ' 年后才可再次表决。')
  vote.id = emit(t, '公投', text, cause, true, [
    leadEvent,
    p.union,
    p.anchor,
    p.crisis,
    p.council.anchor,
    t.eco.crisisId,
    seat.polity.council.anchor,
  ])
  keepPoll(w, vote)
  return vote
}
