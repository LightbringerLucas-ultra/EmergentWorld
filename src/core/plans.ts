import type { World, Town, Emit } from './types'

export type Plan = {
  id: number
  kind: '公投' | '合并' | '研究' | '星港' | '晨星' | '迁入' | '疫病'
  batch?: { count: number; done: number; species?: '人类' | '森灵' }
  notes?: { tick: number; text: string }[]
  town: number
  subject: string
  start: number
  due: number
  reason: string
  end?: number
  result?: string
}

export function ongoing(w: World, town: number, kind: Plan['kind']) {
  return w.plans?.find((p) => p.town === town && p.kind === kind && p.end === undefined)
}
export function plan(
  w: World,
  t: Town,
  kind: Plan['kind'],
  subject: string,
  reason: string,
  seasons: number,
  emit: Emit,
) {
  const id = emit(t, '筹备', t.name + ' · ' + kind + ' · ' + subject, reason, true, [t.polity.anchor])
  const p: Plan = { id, kind, subject, town: t.id, reason, start: w.tick, due: w.tick + seasons }
  ;(w.plans ??= []).push(p)
  return p
}
export function conclude(w: World, p: Plan, result: string) {
  p.end = w.tick
  p.result = result
}
// Decisions must qualify twice. Failed proposals and abandoned projects
// never change sovereignty or unlock a technology.
export function settlePlans(w: World, emit: Emit) {
  if (!w.plans) return
  let recent = 0
  for (let i = w.plans.length - 1; i >= 0; i--) {
    const p = w.plans[i],
      t = w.towns[p.town]
    if (
      p.end === undefined &&
      ((!t.pop && p.kind !== '晨星' && !p.batch) ||
        ((p.kind === '公投' || p.kind === '合并') && p.due <= w.tick))
    ) {
      conclude(
        w,
        p,
        !t.pop ? '撤回 · 城址无人，未完成的投入不返还' : '撤回 · 本季未再达到提议条件或已有更优先的提案',
      )
      emit(t, '撤回', t.name + '撤回' + p.kind, p.result!, true, [p.id])
    }
    if (p.end !== undefined && ++recent > 40) w.plans.splice(i, 1)
  }
}
