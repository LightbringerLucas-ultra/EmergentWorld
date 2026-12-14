import { apronScale, courtyards } from './homeGeometry'
import type { Point, Survey } from './streetPlan'
import type { Town, World } from './types'
import type { ProductionLine } from './productionLines'
import { hash } from './random'

export type Pad = Point & { hx: number; hy: number; site: number; patch?: '菜圃' | '果园' }
const terrain = (w: World, t: Town, p: Point) => {
  const x = t.x + Math.round(p.x), y = t.y + Math.round(p.y)
  return x >= 0 && x < w.map.width && y >= 0 && y < w.map.height ? w.map.tiles[x + y * w.map.width] : 0
}
const wet = (k: number) => k < 2 || k === 8
const overlaps = (a: Pad, b: Pad, gap: number) => Math.abs(a.x - b.x) < a.hx + b.hx + gap && Math.abs(a.y - b.y) < a.hy + b.hy + gap
function homes(w: World, t: Town, courts: Point[]) {
  const scale = apronScale(w, t)
  return courts.flatMap(a => [
    { ...a, site: 6, hx: .34, hy: .31 },
    { x: a.x, y: a.y + .36 + .225 * scale, site: 6, hx: .54 * scale, hy: .24 * scale },
  ])
}
function landing(land: Survey): Pad[] {
  const d = land.quay
  return d ? [{ x: d.x + d.dx * .58, y: d.y + d.dy * .58, hx: .27 + Math.abs(d.dx) * .25, hy: .27 + Math.abs(d.dy) * .25, site: 10 }] : []
}
const core: Pad = { x: 0, y: 0, hx: 2.28, hy: 1.78, site: -1 }
function footprint(w: World, t: Town, a: Pad) {
  let score = 0
  for (const x of [a.x - a.hx, a.x + a.hx]) for (const y of [a.y - a.hy, a.y + a.hy]) {
    const g = terrain(w, t, { x, y })
    if (wet(g)) score += 40
    else if (g >= 6) score += 9
  }
  return score
}

// Fit the entrance as well as the roof on dry ground. The open side of
// a courtyard faces its alley. Large starting populations retain more yard.
export function sitCourts(w: World, t: Town, land: Survey) {
  const model = courtyards(w.seed, t.name), selected: Point[] = []
  const scale = apronScale(w, t)
  if (scale > 1.5) return model
  const reserved = [core, ...landing(land)]
  for (let n = 0; n < model.length; n++) {
    const base = model[n], p = n % 3 === 0 ? land.farm : n % 3 === 1 ? land.trade : land.woods
    const d = Math.hypot(base.x, base.y)
    const k = (n % 2 ? 3.66 : 4.07) / d
    const bx = base.x * k + p.x * .23, by = base.y * k + p.y * .23 - .18
    let best = Infinity, result: Point | undefined
    const key = w.seed + '/' + t.id + '/' + n + '/'
    for (let i = -18; i <= 18; i++) for (let j = -18; j <= 16; j++) {
      const a = { x: i * .25, y: j * .25 }
      // All remaining penalties are nonnegative. Skip remote plots
      // before measuring their terrain or checking neighboring owners.
      if ((a.x - bx) ** 2 + (a.y - by) ** 2 >= best) continue
      if (Math.hypot(a.x, a.y) > 4.78 || Math.hypot(a.x, a.y + .8) > 5.12) continue
      const pad = { x: a.x, y: a.y + .24, hx: .55 * scale, hy: .62, site: 6 }
      if (reserved.some(b => overlaps(pad, b, .15))) continue
      const score = footprint(w, t, pad) + (a.x - bx) ** 2 + (a.y - by) ** 2 + hash(key + i + '/' + j) % 60 / 100
      if (score < best) { best = score; result = a }
    }
    if (!result) return model
    selected.push(result)
    reserved.push({ x: result.x, y: result.y + .24, hx: .55 * scale, hy: .62, site: 6 })
  }
  return selected
}

// Allocate the public institutions once. Reserve the cadastral rectangle,
// actual family entrances and the dock before admitting production buildings.
export function outskirts(w: World, t: Town, land: Survey, courts: Point[]) {
  const reserved: Pad[] = [core, ...homes(w, t, courts), ...landing(land)]
  const places: Pad[] = []
  const key = w.seed + '/place/' + t.id + '/'
  const spin = (hash(key) % 8) * Math.PI / 4
  function put(site: number, hx: number, hy: number, p: Point, range = 3.1) {
    let best = Infinity, result: Pad | undefined
    const length = Math.max(.1, Math.hypot(p.x, p.y))
    const tx = range * p.x / length, ty = range * p.y / length
    for (let i = -18; i <= 18; i++) for (let j = -18; j <= 18; j++) {
      const x = i / 4, y = j / 4, d = x * x + y * y
      if (d < 4.4 || d > 22.5 || (x - tx) ** 2 + (y - ty) ** 2 >= best) continue
      const a = { x, y, hx, hy, site }
      if (reserved.some(b => overlaps(a, b, .14))) continue
      const score = footprint(w, t, a) + Math.abs(Math.sqrt(d) - range) * 5 +
        (x - tx) ** 2 + (y - ty) ** 2 + hash(key + site + '/' + i + '/' + j) % 22 / 10
      if (score < best) { best = score; result = a }
    }
    if (!result) return
    places.push(result)
    reserved.push(result)
  }
  function radial(site: number, hx: number, hy: number, offset: number, radius = 3.15) {
    put(site, hx, hy, { x: Math.cos(spin + offset), y: Math.sin(spin + offset) }, radius)
  }
  put(0, .43, .34, land.farm)
  put(3, .41, .29, land.trade, 2.92)
  radial(2, .31, .32, 1.9)
  radial(4, .28, .26, 4.3, 3.65)
  put(8, .28, .24, land.woods, 2.96)
  put(14, .19, .21, land.quay ?? land.farm, 2.66)
  radial(7, .47, .36, .1, 4.4)
  radial(11, .34, .28, 3.1, 4.55)
  put(12, .32, .28, land.woods, 4.45)
  radial(13, .23, .19, 4.9, 4.45)
  const farm = places.find(p => p.site === 0)
  if (farm) {
    let beds = 0
    for (const [x, y] of [[0, -.75], [-.90, 0], [.90, 0], [0, .91], [-.88, -.75], [.88, -.75], [-.88, .84], [.88, .84]]) {
      const pad: Pad = { x: farm.x + x, y: farm.y + y, hx: .29, hy: .226, site: 0, patch: beds === 1 ? '果园' : '菜圃' }
      if (footprint(w, t, pad) || pad.x ** 2 + pad.y ** 2 > 24 || reserved.some(b => overlaps(pad, b, .115))) continue
      places.push(pad); reserved.push(pad)
      if (++beds >= 3) break
    }
  }
  return places
}

function obstacles(w: World, t: Town) {
  const u = w.industry?.cities[t.id]?.urban
  if (!u) return []
  const existing: Pad[] = []
  for (const l of t.eco.lines ?? []) {
    if (!l.worklot) continue
    existing.push({ x: l.worklot.x - t.x, y: l.worklot.y - t.y, site: -1, hx: .32, hy: .3 })
  }
  return [core, ...homes(w, t, u.courts), ...landing(u.land), ...u.pads, ...existing]
}

export function plantSurvey(w: World, t: Town, kind: ProductionLine['kind']) {
  const u = w.industry?.cities[t.id]?.urban
  if (!u) return
  const reserved = obstacles(w, t), { width } = w.map
  const focus = kind === '梯田' ? u.land.farm : u.land.woods
  return (tile: number) => {
    const x = tile % width - t.x, y = Math.floor(tile / width) - t.y
    if (x * x + y * y > 36) return 0
    const a = { x, y, hx: .33, hy: .33, site: -1 }
    if (reserved.some(r => overlaps(r, a, .12))) return 90
    return Math.min(6, Math.abs(x - focus.x) + Math.abs(y - focus.y))
  }
}

// The production tile owns its natural stock and survey route. A working
// apron is a distinct address. Existing saves can have an occupied source,
// and two different production lines can draw from the same source.
export function placePlant(w: World, t: Town, l: ProductionLine) {
  const { width } = w.map
  const ex = l.tile % width - t.x, ey = Math.floor(l.tile / width) - t.y
  const avoid = obstacles(w, t)
  let best = Infinity, chosen = { x: ex, y: ey }
  for (let radius = 0; radius <= 16; radius++) {
    if (best < radius * radius / 16) break
    for (let i = -radius; i <= radius; i++) for (let j = -radius; j <= radius; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== radius) continue
      const a = { x: ex + i * .25, y: ey + j * .25, hx: .32, hy: .31, site: -1 }
      if (avoid.some(r => overlaps(a, r, .09))) continue
      const score = footprint(w, t, a) + (i * i + j * j) / 16
      if (score < best) { best = score; chosen = a }
    }
  }
  l.worklot = { x: t.x + chosen.x, y: t.y + chosen.y }
}
