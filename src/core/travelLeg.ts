// All motion within a leg is parameterized by the same clock, whether
// viewed frame by frame, paused, restored from a save or fast-forwarded.
// The two intervals on either side are for gathering / leaving the party.
import { spanAt, spanStep, type TravelSpan } from './waterTravel'
export type TravelLeg = {
  tick: number; from: number; to: number; spans?: TravelSpan[]; obstructed?: boolean
}
export function legCursor({ from, to, spans }: TravelLeg, phase: number) {
  if (spans?.length) {
    const span = spanAt(spans, phase)
    return span ? spanStep(span, phase) : phase < spans[0].start ? from : to
  }
  return from + (to - from) * Math.min(1, Math.max(0, (phase - 2) / 16))
}
