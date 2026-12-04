// All motion within a leg is parameterized by the same clock, whether
// viewed frame by frame, paused, restored from a save or fast-forwarded.
// The two intervals on either side are for gathering / leaving the party.
export type TravelLeg = { tick: number; from: number; to: number }
export function legCursor({ from, to }: TravelLeg, phase: number) {
  return from + (to - from) * Math.min(1, Math.max(0, (phase - 2) / 16))
}
