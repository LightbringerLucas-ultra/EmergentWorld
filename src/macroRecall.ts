import { replay, type World } from './core'
import type { Milestone } from './core/macro'
import { current } from './core/provision'
import type { recipe } from './core/rules'

export type SupplyMoment = { town: number; tick: number; phase: number }
const wrong = () => Error('未能复原这条记录，当前进度未变。')
function through(data: ReturnType<typeof recipe>, tick: number, phase: number) {
  const stop = tick * 25 + phase
  if (!Number.isInteger(tick) || tick < 0 || !Number.isInteger(phase) || phase < 0 || phase > 24 ||
      stop > data.tick * 25 + (data.phase ?? 24)) throw wrong()
  const file = { ...data, tick, actions: data.actions.filter(a => a.tick * 25 + (a.phase ?? 24) <= stop) }
  if (phase < 24) file.phase = phase
  else delete file.phase
  return file
}

// A date refers to the end of the selected beat, including every action at
// that time. It doesn't require a milestone or a retained seasonal balance.
export function recallSupply(data: ReturnType<typeof recipe>, at: SupplyMoment, progress?: (n:number)=>void) {
  const {town,tick,phase} = at
  if (!Number.isInteger(town) || town < 0 || !data.summary[town]) throw wrong()
  const w = replay(through(data,tick,phase),tick,progress)
  const t = w.towns[town]
  if (w.tick !== tick || w.flow?.phase !== phase || !t || !current(w,t)) throw wrong()
  return w
}

// Only for an event on the player's displayed timeline. Replay in a candidate
// Worker. Never trust a snapshot or treat the event itself as a new action.
export function recallMoment(
  data: ReturnType<typeof recipe>,
  event: Milestone,
  progress?: (n: number) => void,
) {
  const { tick, phase } = event
  const file = through(data,tick,phase)
  const reached = (w: World) =>
    w.tick === tick &&
    w.flow?.phase === phase &&
    !!w.macro?.notes.some(
      (n) =>
        n.id === event.id &&
        n.topic === event.topic &&
        n.stage === event.stage &&
        n.tick === tick &&
        n.phase === phase &&
        n.town === event.town &&
        n.text === event.text &&
        n.cause === event.cause,
    )
  // Several manual actions can share a beat. Stop just after the matching
  // action, or before the first one if simulation rules produced the event.
  const w = replay(file, tick, progress, (s) => !reached(s))
  if (!reached(w)) throw wrong()
  return w
}
