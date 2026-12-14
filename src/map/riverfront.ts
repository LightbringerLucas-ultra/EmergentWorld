import type { Lot, Path, Plan, Streets } from './cityPlan'
import { along } from './lanes'
import { pen, rng, type C } from './draw'

const wet = (g: number) => g < 2 || g === 8
const cell = (i: number, j: number) => i + j * 256
type Plank = { i: number; j: number }

// Use the same narrow footprint for rendering and pedestrian access.
// A half-parcel raster would put a broad timber platform under a towpath.
export function boardwalk(terrain: Streets['terrain'], paths: Path[], lots: Lot[], apron: number) {
  const cells = new Map<number, Plank>()
  function fill(x: number, y: number, rx: number, ry: number) {
    const left = Math.floor((x - rx) * 10), right = Math.ceil((x + rx) * 10)
    const top = Math.floor((y - ry) * 10), bottom = Math.ceil((y + ry) * 10)
    for (let i = left; i < right; i++) for (let j = top; j < bottom; j++) {
      if (!wet(terrain((i + .5) / 10, (j + .5) / 10))) continue
      const k = cell(i, j)
      if (!cells.has(k)) cells.set(k, { i, j })
    }
  }
  for (const p of paths) {
    if (p.kind === '码头') continue
    const width = .04 + p.wide / 2
    along(p, .065, (x, y) => fill(x, y, width, width))
  }
  for (const l of lots) {
    if (l.kind === '道路' || l.use === '码头') continue
    fill(l.x, l.y, l.hx + .04, l.hy + .045)
    if (l.use === '院落') {
      const south = Math.max(.88, .38 + .47 * apron)
      fill(l.x, l.y + (south + .25) / 2, .56 * apron, (south - .25) / 2)
    }
  }
  return {
    planks: Array.from(cells.values()),
    paved: (x: number, y: number) => cells.has(cell(Math.floor(x * 10), Math.floor(y * 10))),
  }
}

export function riverside(c: C, g: Plan, boards: CanvasPattern) {
  const { R, terrain, paved } = g
  const q = rng('shore'), { r, o } = pen(c)
  const n = Math.ceil(R)
  // Reeds and patches of sand follow the wet side of the bank. Preserve
  // the navigable channel and keep the outer fade of the landscape.
  for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) {
    if (x * x + y * y > R * R || wet(terrain(x, y))) continue
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!wet(terrain(x + dx, y + dy))) continue
      for (let i = -48; i < 50; i += 4) {
        const a = 100 * x + dx * 50 + i * dy, b = 100 * y + dy * 50 + i * dx
        const d = Math.hypot(a, b) / 100
        if (d > R - .35) continue
        const k = 3 + Math.round(Math.sin((a + b) * .082) * 2.5 + q() * 2.6)
        o('#68dad15e', a + dx * (k + 4), b + dy * (k + 4), 6, 5)
        o('#52704c', a + dx * k, b + dy * k, 4, 3.5)
        o('#d1bd72', a + dx * (k - 2), b + dy * (k - 2), 4.6, 3.5)
        o('#76974a', a - 3 * dx, b - 3 * dy, 6.8, 4.8)
        r(q() < .5 ? '#add263' : '#53824d', a - 4 * dx, b - 4 * dy, 3, 2)
        if (q() < .19) {
          const u = a - 5 * dx, v = b - 5 * dy
          r('#466d48', u, v - 7, 2, 8)
          r('#a1c34f', u + 1, v - 6, 1, 5)
          r('#6f8742', u - 2, v - 4, 2, 5)
          r('#f3d48a', u, v - 8, 2, 3)
        }
      }
    }
  }
  const cells = g.district!.planks
  if (!cells.length) return
  c.beginPath()
  for (const { i, j } of cells) c.rect(i * 10, j * 10, 10, 10)
  c.lineWidth = 5
  c.strokeStyle = '#3c333932'
  c.stroke()
  c.fillStyle = boards
  c.fill()
  for (const { i, j } of cells) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = (i + dx + .5) / 10, b = (j + dy + .5) / 10
      if (!wet(terrain(a, b)) || paved(a, b)) continue
      const x = i * 10 + Math.max(dx, 0) * 10, y = j * 10 + Math.max(dy, 0) * 10
      r('#4e3a39', x - Math.abs(dx), y - Math.abs(dy), dx ? 3 : 10, dy ? 3 : 10)
      r('#ffcc7a', x, y, dx ? 1 : 10, dy ? 1 : 10)
      if ((dx ? j : i) % 3 === 0) {
        o('#473133', x + 5 * Math.abs(dy), y + 5 * Math.abs(dx), 3.4, 3)
        o('#e6a267', x + 5 * Math.abs(dy), y + 5 * Math.abs(dx) - 1, 2.3, 2)
      }
    }
  }
}
