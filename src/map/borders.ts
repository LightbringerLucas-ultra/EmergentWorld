import { territory, reach } from '../core/territory'
import type { World } from '../core/types'
import { colors, cellSize, surface } from './draw'
import { conditions } from './environment'

// Clockwise tile edges form closed rings (including lake and enclave holes).
export function boundaries(nation: Int16Array, width: number) {
  const stride = width + 1
  const regions = new Map<number, Map<number, number[]>>()
  const edge = (edges: Map<number, number[]>, a: number, b: number) => {
    const destinations = edges.get(a)
    if (destinations) destinations.push(b)
    else edges.set(a, [b])
  }
  for (let i = 0; i < nation.length; i++) {
    const id = nation[i]
    if (id < 0) continue
    const row = Math.floor(i / width),
      x = i % width,
      k = i + row
    if (!regions.has(id)) regions.set(id, new Map())
    const edges = regions.get(id)!
    if (nation[i - width] !== id) edge(edges, k, k + 1)
    if (x === width - 1 || nation[i + 1] !== id) edge(edges, k + 1, k + 1 + stride)
    if (nation[i + width] !== id) edge(edges, k + 1 + stride, k + stride)
    if (x === 0 || nation[i - 1] !== id) edge(edges, k + stride, k)
  }
  const outlines = new Map<number, number[][]>()
  for (const [id, edges] of regions) {
    const contours: number[][] = []
    for (const [start, ends] of edges)
      while (ends.length) {
        let k = start
        const contour: number[] = []
        do {
          contour.push(k)
          k = edges.get(k)!.pop()!
        } while (k !== start)
        contours.push(contour)
      }
    outlines.set(id, contours)
  }
  return outlines
}

export function borders() {
  let map: World['map'] | undefined,
    signature = ''
  let owner = new Int16Array(0) as Int16Array
  const canvas = surface(1, 1)
  return (w: World, selected: number | null, ecology = false) => {
    const state = w.towns.map((t) => [t.x, t.y, t.polity.nation, reach(t)].join('.')).join('/')
    const palette = ecology ? w.towns.map((t) => conditions(t).color) : colors
    const active = selected === null ? -1 : ecology ? selected : (w.towns[selected]?.polity.nation ?? -1)
    const key = state + ':' + active + (ecology ? palette.join('') : '')
    if (w.map !== map || signature !== key) {
      signature = key
      const { width, height } = w.map,
        T = cellSize(width),
        stride = width + 1
      if (w.map !== map) {
        canvas.canvas.width = width * T
        canvas.canvas.height = height * T
        map = w.map
      }
      owner = territory(w)
      const overlay = ecology ? owner : owner.map((id) => (id < 0 ? -1 : w.towns[id].polity.nation))
      const paths: [number, Path2D][] = []
      for (const [id, contours] of boundaries(overlay, width)) {
        const path = new Path2D()
        // Round just the tile corners. All occupied centers remain enclosed.
        for (const ring of contours) {
          const pos = (k: number) => ({ x: (k % stride) * T, y: Math.floor(k / stride) * T })
          let a = pos(ring[ring.length - 1]),
            b = pos(ring[0])
          path.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2)
          for (let j = 0; j < ring.length; j++) {
            const d = pos(ring[(j + 1) % ring.length])
            path.quadraticCurveTo(b.x, b.y, (b.x + d.x) / 2, (b.y + d.y) / 2)
            b = d
          }
          path.closePath()
        }
        paths.push([id, path])
      }
      canvas.clearRect(0, 0, width * T, height * T)
      for (const [id, path] of paths) {
        canvas.fillStyle = palette[id] + (active < 0 ? '7a' : active === id ? '98' : '53')
        canvas.fill(path, 'evenodd')
        canvas.lineWidth = 7
        canvas.strokeStyle = '#111a30da'
        canvas.stroke(path)
      }
      for (const [id, path] of paths) {
        canvas.save()
        canvas.clip(path, 'evenodd')
        canvas.lineWidth = active === id ? 10 : 7
        canvas.strokeStyle = palette[id]
        canvas.stroke(path)
        canvas.restore()
      }
    }
    return { map: canvas.canvas, owner }
  }
}
