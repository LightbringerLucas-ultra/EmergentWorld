import { resettle, type Person } from './people'
import type { World, Town, Action } from './types'

const need = (ok: boolean, why: string) => {
  if (!ok) throw Error(why)
}
/** Possession is visual. Only an explicit interaction changes the replayable world. */
export function encounter(w: World, t: Town, a: Action) {
  const p = t.people.alive.find((r) => r.id === a.person)
  const q = t.people.alive.find((r) => r.id === a.target)
  if (!p || !q || p.id === q.id || p.age < 64) throw Error('请附身成年居民，再选择同村的另一人')
  const last = w.actions.find((e) => e.tick === w.tick && e.person === p.id && e.target !== undefined)
  need(!last, '这位居民本季已参与互动，请先推进一季')
  const actor = p.name + ' #' + p.id,
    target = q.name + ' #' + q.id
  let note = ''
  const memo = (r: Person, s: string) => {
    r.memories.push([w.tick, s])
    r.memories = r.memories.slice(-5)
  }
  switch (a.power) {
    case '相助': {
      const gift = Math.min(5, p.wealth)
      need(gift > 0, '没有可赠与的铜币')
      transfer(w, t, p, q, gift, 10)
      note = actor + ' 赠给 ' + target + ' ' + gift + ' 铜币，已记入双方账目。'
      break
    }
    case '结友': {
      need(q.age >= 64, '只能与成年人结为工作伙伴')
      need(p.friend !== q.id || q.friend !== p.id, '两人已经是好友')
      const affinity = Number(p.job === q.job) * 30 + Math.floor((p.traits[3] + q.traits[3]) / 2)
      need(affinity >= 45, '亲和度 ' + affinity + '，还未达到 45。同职业更容易成为伙伴')
      for (const r of [p, q]) {
        const old = t.people.alive.find((o) => o.id === r.friend)
        if (old?.friend === r.id) {
          old.friend = 0
          memo(old, '与 ' + r.name + ' 解除伙伴关系')
        }
      }
      p.friend = q.id
      q.friend = p.id
      note = actor + ' 和 ' + target + ' 成为互助伙伴，亲和度 ' + affinity + '。取代原伙伴关系。'
      break
    }
    case '切磋': {
      need(q.age >= 64 && p.job === q.job, '两位成年人需从事同一种职业')
      need(p.focus >= 15 && q.focus >= 15, '双方各需 15 点专注')
      const [teacher, learner] = p.skill >= q.skill ? [p, q] : [q, p]
      const gain = Math.min(48 - learner.skill, Math.max(1, Math.ceil((teacher.skill - learner.skill) / 4)))
      need(gain > 0, '已没有可以提升的技能')
      p.focus -= 15
      q.focus -= 15
      learner.skill += gain
      note =
        actor +
        ' 与 ' +
        target +
        ' 切磋' +
        p.job +
        '，各用 15 点专注。' +
        learner.name +
        '技能提高 ' +
        gain +
        '。'
      break
    }
    default:
      throw Error('未知个人互动')
  }
  memo(p, note)
  memo(q, note)
  resettle(t)
  return note
}
import { transfer } from './household'
