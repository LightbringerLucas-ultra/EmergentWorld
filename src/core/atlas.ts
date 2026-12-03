import type { World, Log } from './types'
import { territory } from './territory'

/** City coordinates never change. Reverse only the terrain edits after this
 * event, not those before it in the same season. The live map stays immutable. */
export function atlasAt(w: World, e: Log) {
  if (!e.borders) throw Error('这条记录没有版图')
  const map = { ...w.map, tiles: w.map.tiles.slice() }
  for (let k = w.history.length - 1; k >= 0 && w.history[k].id > e.id; k--)
    for (const [tile, was] of w.history[k].altered ?? []) map.tiles[tile] = was
  const towns = e.borders.map(([nation, pop, era], i) => {
    const t = w.towns[i]
    return { ...t, polity: { ...t.polity, nation }, pop, era }
  })
  return { map, towns, claims: territory({ map, towns }) }
}
