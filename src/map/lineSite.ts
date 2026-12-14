import { designs, type ProductionLine } from '../core/productionLines'
import type { World } from '../core/types'
import type { ProcessTarget } from './processData'
import { location } from './travel'

export function siteTarget(town: number, line: ProductionLine): ProcessTarget {
  return { kind: 'production', town, id: designs.findIndex(d => d.kind === line.kind) }
}
export function findLine(w: World, key: ProcessTarget) {
  return w.towns[key.town]?.eco.lines?.find(line => line.kind === designs[key.id]?.kind)
}
// Several different technologies may use the same natural tile. Give each
// workshop its own footprint inside that tile, stable across reconstruction.
export function sitePoint(line: ProductionLine, width: number) {
  if (line.worklot) return line.worklot
  const i = designs.findIndex(d => d.kind === line.kind)
  const tile = location(line.tile, width)
  return { x: tile.x + ((i % 3) - 1) * 0.28, y: tile.y + (Math.floor(i / 3) - 1) * 0.25 }
}

