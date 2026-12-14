import type { City } from './industry'

export type Point = { x: number; y: number }
export const parcel = (i: number): Point => ({ x: (i % 9 - 4) / 2, y: (Math.floor(i / 9) - 3) / 2 })
export const lots = Array.from({ length: 63 }, (_, i) => parcel(i))
export const grid = lots.map((a, i) => [i - 9, i + 1, i + 9, i - 1].filter(j =>
  !!lots[j] && Math.abs(a.x - lots[j].x) + Math.abs(a.y - lots[j].y) === 0.5,
))
export const adjacent = (i: number): readonly number[] => grid[i] ?? []

// A breadth-first search prefers the first road built in case of ties.
// Never allow a move from parcel 8 to 9 across the edge of a row.
export function streetRoute(roads: number[], start?: number, goal?: number, block = -1) {
  if (start === undefined || goal === undefined || !roads.includes(start) || block === start) return []
  const seen = new Map<number, number>([[start, -1]])
  const queue = [start]
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h]
    if (i === goal) {
      const path: number[] = []
      for (let j = i; j !== -1; j = seen.get(j)!) path.push(j)
      return path.reverse()
    }
    for (const j of roads) {
      if (j === block || seen.has(j) || !adjacent(i).includes(j)) continue
      seen.set(j, i)
      queue.push(j)
    }
  }
  return []
}

export function freightRoute(c: City, start = c.urban?.trunk[0]) {
  const trunk = c.urban?.trunk
  if (start === undefined || !trunk) return []
  // The original trunk advances one parcel toward the warehouse at
  // every step. Its completed suffix is already a shortest path and
  // was built before every branch, so it also wins the BFS tie-break.
  if (c.block < 0 && c.road.length >= trunk.length) {
    const index = trunk.indexOf(start)
    if (index >= 0 && trunk.every((i, n) => c.road[n] === i)) return trunk.slice(index)
  }
  return streetRoute(c.road, start, trunk.at(-1), c.block)
}

// A town already served by a relief route does not need another. Otherwise
// compare the least expensive ways to bridge a single gap in the network.
// Never take down a house, remove a shared yard or open a planned road early.
export function missingLink(c: City, free: boolean[]) {
  const trunk = c.urban!.trunk
  const start = trunk[0], goal = trunk.at(-1)!
  const interior = trunk.slice(1, -1)
  if (!interior.length || interior.some(i => streetRoute(c.road, start, goal, i).length)) return
  const built = new Set(c.road)
  let best = Infinity, result: { tiles: number[]; bypass: number } | undefined
  for (const block of interior) {
    const score = new Array<number>(lots.length).fill(Infinity)
    const previous = new Array<number>(lots.length).fill(-1)
    const queue = [start]
    score[start] = 0
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k]
      for (const j of adjacent(i)) {
        if (j === block || (!free[j] && !built.has(j))) continue
        const cost = score[i] + 1 + (built.has(j) ? 0 : 64 + c.value[j] * 3)
        if (cost >= score[j] || cost >= best || cost >= 320) continue
        score[j] = cost
        previous[j] = i
        queue.push(j)
      }
    }
    if (score[goal] >= best) continue
    const tiles: number[] = []
    for (let i = goal; i !== -1; i = previous[i]) if (!built.has(i)) tiles.unshift(i)
    if (!tiles.length || tiles.length > 4) continue
    result = { tiles, bypass: block }
    best = score[goal]
  }
  return result
}
