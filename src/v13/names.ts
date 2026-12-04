import type { Town, World } from './types'

export const independenceAt = 36
export const minimumTenure = 72

export function unionName(w: World, t: Town): string {
  if (!t.pop) return t.name + '旧址'
  const capital = w.towns[t.polity.nation]
  const plural = w.towns.some((v) => v.pop > 0 && v !== capital && v.polity.nation === capital.id)
  return capital.name + (plural ? '联邦' : '城邦')
}

export function nationInfo(w: World, t: Town) {
  const p = t.polity
  const capital = w.towns[p.nation]
  const members = w.towns.filter((v) => v.pop > 0 && v.polity.nation === p.nation)
  const status = !t.pop
    ? '已废弃'
    : capital === t
      ? members.length === 1
        ? '独立城邦'
        : '首都'
      : p.loyalty <= 58
        ? '自治倾向'
        : '成员城'
  const years = Math.max(0, Math.ceil((minimumTenure - w.tick + p.aligned) / 4))
  const independence = !t.pop
    ? '无人居住，暂停外交。'
    : !capital.pop
      ? '原首都无人居住，下季迁都。'
      : capital === t
        ? p.truce > w.tick
          ? '暂不归附别国，还剩 ' + Math.ceil((p.truce - w.tick) / 4) + ' 年。'
          : '可以接纳新城或与长期盟友合并。'
        : '入国满 18 年，效忠不高于 36 可发起公投。效忠不高于 58 的邻城也须自行表决，赞成过半才脱离。' +
          (years ? '离年限还差 ' + years + ' 年。' : '已满年限。') +
          (p.pollAfter > w.tick ? '距下次可投票还差 ' + Math.ceil((p.pollAfter - w.tick) / 4) + ' 年。' : '')
  return { capital, members, status, reason: p.loyaltyNote, independence }
}
