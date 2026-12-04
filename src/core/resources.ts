import type { World } from './types'

export type Deposit = '林木' | '矿石' | '煤炭' | '鱼群'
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
  if (kind === '林木') return ground === 4 ? 12 + n : 0
  if (kind === '鱼群') return ground < 2 ? 14 + n : 0
  if (ground !== 5 && ground !== 6) return 0
  return kind === '矿石' ? 36 + 4 * n : 24 + 3 * n
}
function growth(w: World, kind: Deposit, tick: number) {
  // Spring and summer restore saplings. Fish also recover in autumn.
  // A severe climate removes the summer recovery pulse.
  if (tick <= 0 || (kind !== '鱼群' && kind !== '林木')) return 0
  return (
    Math.floor(tick / 4) +
    (w.setup.climate === '严酷' ? 0 : Math.floor((tick + 3) / 4)) +
    (kind === '鱼群' ? Math.floor((tick + 2) / 4) : 0)
  )
}
export function stockAt(w: World, tile: number, kind: Deposit): TileStock | undefined {
  if (!w.flow || !Number.isInteger(tile) || tile < 0 || tile >= w.map.tiles.length) return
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
