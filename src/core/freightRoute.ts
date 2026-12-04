import type { Town, World } from './types'
import { seaPassage } from './landUse'
import { duration } from './freightProgress'

export type Lane = { route: number[]; sea: boolean; boarding: number; landing: number }
type Pier = { land: number; water: number }
type Approach = { prior: Int32Array; piers: Map<number, Pier> }
type Network = { seas: Int32Array; ways: Map<number, Approach>; lanes: Map<string, Lane | undefined> }
const networks = new WeakMap<World['map'], Network>()
const cell = (w: World, t: Town) => t.x + t.y * w.map.width

function neighbour(k: number, i: number, width: number) {
  if (i === 0) return k % width ? k - 1 : -1
  if (i === 1) return k % width < width - 1 ? k + 1 : -1
  return i === 2 ? k - width : k + width
}

// Label the connected water bodies once per map. A town's nearest fishing
// spot might be on a lake while the next shore opens onto a navigable sea.
function network(w: World) {
  const found = networks.get(w.map)
  if (found) return found
  const { width, tiles } = w.map,
    seas = new Int32Array(tiles.length),
    queue = new Int32Array(tiles.length)
  for (let k = 0; k < tiles.length; k++) {
    if (tiles[k] >= 2 || seas[k]) continue
    let end = 1
    queue[0] = k
    seas[k] = k + 1
    for (let at = 0; at < end; at++)
      for (let i = 0; i < 4; i++) {
        const j = neighbour(queue[at], i, width)
        if (j < 0 || j >= tiles.length || tiles[j] >= 2 || seas[j]) continue
        seas[j] = k + 1
        queue[end++] = j
      }
  }
  const result: Network = { seas, ways: new Map(), lanes: new Map() }
  networks.set(w.map, result)
  return result
}
function roads(w: World, net: Network, start: number) {
  const found = net.ways.get(start)
  if (found) return found
  const { width, tiles } = w.map
  const prior = new Int32Array(tiles.length).fill(-1),
    queue = new Int32Array(tiles.length)
  const piers = new Map<number, Pier>()
  let at = 0,
    end = 1
  prior[start] = start
  queue[0] = start
  for (let d = 0; at < end && d < 320; d++) {
    const boundary = end
    while (at < boundary) {
      const k = queue[at++]
      for (let i = 0; i < 4; i++) {
        const j = neighbour(k, i, width)
        if (j < 0 || j >= tiles.length || prior[j] >= 0 || tiles[j] === 7) continue
        const sea = net.seas[j]
        if (sea) {
          if (d < 40 && !piers.has(sea)) piers.set(sea, { land: k, water: j })
        } else {
          prior[j] = k
          queue[end++] = j
        }
      }
    }
  }
  const result = { prior, piers }
  net.ways.set(start, result)
  return result
}
function trace(prior: Int32Array, k: number) {
  const row = [k]
  while (prior[k] !== k) {
    k = prior[k]
    row.push(k)
  }
  return row.reverse()
}
export function freightLane(w: World, seller: Town, buyer: Town): Lane | undefined {
  const a = cell(w, seller),
    b = cell(w, buyer)
  if (a === b || ![a, b].every((k) => w.map.tiles[k] >= 2 && w.map.tiles[k] !== 7)) return
  const net = network(w),
    key = a + ':' + b
  if (net.lanes.has(key)) return net.lanes.get(key)
  const src = roads(w, net, a),
    dst = roads(w, net, b)
  const land = src.prior[b] === -1 ? undefined : trace(src.prior, b)
  let best: Lane | undefined = land ? { route: land, sea: false, boarding: -1, landing: -1 } : undefined
  for (const [body, p] of src.piers) {
    const q = dst.piers.get(body)
    if (!q) continue
    const sea = seaPassage(w, p.water, q.water)
    if (!sea) continue
    const out = trace(src.prior, p.land),
      home = trace(dst.prior, q.land).reverse()
    const lane = {
      route: out.concat(sea, home),
      sea: true,
      boarding: out.length,
      landing: out.length + sea.length,
    }
    if (!best || duration(lane) < duration(best)) best = lane
  }
  net.lanes.set(key, best)
  return best
}
