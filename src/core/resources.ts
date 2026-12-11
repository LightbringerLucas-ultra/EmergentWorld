import type { World } from './types'

export type Deposit = '林木' | '矿石' | '煤炭' | '鱼群' | '地力' | '药草' | '野麻'
export type TileStock = {
  kind: Deposit
  max: number
  before: number
  grew: number
  taken: number
  after: number
}
type Entry = TileStock & { tick: number; extra: number }
export type Resources = Record<number, Partial<Record<Deposit, Entry>>>

// Undisturbed sites are full. Keep only changed cells; derive growth in
// constant time even if a site lies unused for thousands of seasons.
function capacity(w: World, tile: number, kind: Deposit) {
  const ground = w.map.tiles[tile]
  const n = (Math.imul(tile, 2654435761) >>> 12) % 7
  if (kind === '药草') return ground === 4 || (ground === 3 && n < 3) ? 6 + n : 0
  if (kind === '野麻') return ground === 2 || (ground === 3 && n >= 3) ? 7 + n : 0
  if (kind === '地力') return ground === 3 || ground === 2 ? 12 + 2 * n : 0
  if (kind === '林木') return ground === 4 ? 12 + n : 0
  if (kind === '鱼群') return ground < 2 ? 14 + n : 0
  if (ground !== 5 && ground !== 6) return 0
  return kind === '矿石' ? 36 + 4 * n : 24 + 3 * n
}
function growth(w: World, kind: Deposit, tick: number) {
  // Spring and summer restore saplings. Fish also recover in autumn.
  // A severe climate removes the summer recovery pulse.
  if (kind === '药草' || kind === '野麻') {
    if (tick <= 0) return 0
    const seasons = Math.floor(tick / 4)
    return seasons + (w.setup.climate === '严酷' ? 0 : Math.floor((tick + (kind === '药草' ? 3 : 2)) / 4))
  }
  if (kind === '地力') return Math.max(0, tick) * (w.setup.climate === '严酷' ? 1 : 2)
  if (tick <= 0 || (kind !== '鱼群' && kind !== '林木')) return 0
  return (
    Math.floor(tick / 4) +
    (w.setup.climate === '严酷' ? 0 : Math.floor((tick + 3) / 4)) +
    (kind === '鱼群' ? Math.floor((tick + 2) / 4) : 0)
  )
}
export function stockAt(w: World, tile: number, kind: Deposit): TileStock | undefined {
  if (!w.flow || !Number.isInteger(tile) || tile < 0 || tile >= w.map.tiles.length) return
  if (kind === '地力' && !w.flow.transitions) return
  if ((kind === '药草' || kind === '野麻') && !w.flow.community) return
  const old = w.flow.resources[tile]?.[kind]
  const base = capacity(w, tile, kind)
  const extra = old?.extra ?? 0
  // A gifted subterranean vein can lie beneath flat land. A flooded or
  // inaccessible vein keeps its inventory but cannot be extracted.
  if (!base && (!extra || w.map.tiles[tile] < 2 || w.map.tiles[tile] === 7)) return
  const max = base + extra
  if (!old) return { kind, max, before: max, grew: 0, taken: 0, after: max }
  if (old.tick === w.tick)
    return { kind, max: old.max, before: old.before, grew: old.grew, taken: old.taken, after: old.after }
  const prior = growth(w, kind, w.tick - 1)
  const before = Math.max(0, Math.min(max, old.after + max - old.max + prior - growth(w, kind, old.tick)))
  const after = Math.min(max, before + growth(w, kind, w.tick) - prior)
  return { kind, max, before, grew: after - before, taken: 0, after }
}
export function tileResources(w: World, tile: number): TileStock[] {
  const out: TileStock[] = []
  for (const kind of ['林木', '矿石', '煤炭', '鱼群'] as const) {
    const v = stockAt(w, tile, kind)
    if (v) out.push(v)
  }
  if (w.flow?.community) {
    for (const kind of ['药草', '野麻'] as const) {
      const stock = stockAt(w, tile, kind)
      if (stock) out.push(stock)
    }
  }
  if (w.flow?.resources[tile]?.地力) {
    const soil = stockAt(w, tile, '地力')
    if (soil) out.push(soil)
  }
  return out
}
export function withdraw(w: World, tile: number, kind: Deposit, requested: number) {
  const stock = stockAt(w, tile, kind)
  const n = Math.min(Math.floor(requested), stock?.after ?? 0)
  if (!w.flow || !stock || !(n > 0)) return 0
  const cell = (w.flow.resources[tile] ??= {})
  stock.taken += n
  stock.after -= n
  cell[kind] = { ...stock, tick: w.tick, extra: cell[kind]?.extra ?? 0 }
  return n
}
export function replenish(w: World, tile: number, kind: '矿石' | '煤炭', amount: number) {
  if (!w.flow || amount <= 0) return
  const stock = stockAt(w, tile, kind) ?? { kind, max: 0, before: 0, grew: 0, taken: 0, after: 0 }
  const cell = (w.flow.resources[tile] ??= {})
  // Backfill or an intervention first restores a depleted deposit, expanding
  // capacity only if the additions exceed its former capacity.
  const expand = Math.max(0, stock.after + amount - stock.max)
  stock.max += expand
  stock.after += amount
  stock.grew += amount
  cell[kind] = { ...stock, tick: w.tick, extra: (cell[kind]?.extra ?? 0) + expand }
}
