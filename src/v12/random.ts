// FNV-1a over UTF-16 code units. All state arithmetic wraps to 32 bits.
export function hash(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return h >>> 0
}

export function mix(n: number): number {
  n = Math.imul(n ^ (n >>> 16), 0x85ebca6b)
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35)
  return (n ^ (n >>> 16)) >>> 0
}

// Counter plus avalanche. No external clock, global generator or iteration-order dependency.
export function draw(state: { rng: number }, bound: number) {
  state.rng = (state.rng + 0x9e3779b9) >>> 0
  return Math.floor((mix(state.rng) * bound) / 4294967296)
}
