import type { Town, World } from './types'

const costs = [0, 0, 2, 1, 2, 3, 5, 0, 4]
/** Units of effort for entry into a tile. Zero marks an impassable tile. */
export function movementCost(tile: number): number {
  return costs[tile] ?? 0
}

export function reach(t: Pick<Town, 'pop' | 'era'>): number {
  return t.pop > 0 ? Math.min(52, 14 + Math.floor(Math.sqrt(t.pop)) + 4 * t.era) : 0
}

/**
 * Multi-source expansion using integer travel times. Towns grow simultaneously
 * to the same time limit. The first arrival claims the tile and can expand
 * from it. Ties go to the lower stable town id. Each claimed tile thus has a
 * cardinal land path back to its own town. Sea and snow peaks block expansion.
 * Returns town IDs, or -1. Neither the world nor its RNG is modified.
 */
export function territory(w: Pick<World, 'map' | 'towns'>): Int16Array {
  const { tiles, width } = w.map
  const town = new Int16Array(tiles.length).fill(-1)
  const time = new Int16Array(tiles.length).fill(32767)
  const max = 2704
  const front: (number[] | undefined)[] = Array(max + 1)
  const seeds: number[] = []
  const stride: number[] = []
  for (const t of w.towns) {
    const k = t.x + width * t.y
    if (!t.pop || !movementCost(tiles[k])) continue
    time[k] = 0
    town[k] = t.id
    seeds.push(k)
    stride[t.id] = Math.floor(max / reach(t))
  }
  front[0] = seeds
  for (let u = 0; u <= max; u++) {
    const list = front[u]
    if (!list) continue
    for (const i of list) {
      if (time[i] !== u) continue
      const id = town[i],
        x = i % width
      for (let d = 0; d < 4; d++) {
        if ((d === 2 && !x) || (d === 3 && x === width - 1)) continue
        const j = d === 0 ? i - width : d === 1 ? i + width : d === 2 ? i - 1 : i + 1
        const effort = movementCost(tiles[j])
        if (!effort) continue
        const next = u + stride[id] * effort
        if (next > max || next > time[j] || (next === time[j] && id >= town[j])) continue
        if (next < time[j]) (front[next] ??= []).push(j)
        town[j] = id
        time[j] = next
      }
    }
  }
  return town
}
