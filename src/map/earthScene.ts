import type { World } from '../core/types'
import { detailTerrain } from './detail'
import { pen, type C } from './draw'
import { unitInterval, glint } from './hearthArt'
import type { XY } from './travel'
const swatches = [
  '#21557a',
  '#3292a0',
  '#f0cf92',
  '#93bf69',
  '#527644',
  '#777554',
  '#938477',
  '#f0eee0',
  '#38aeba',
]
export function earthScene() {
  const terrain = detailTerrain()
  let previous: World | undefined,
    latest: World['map'] | undefined,
    shown = false
  let hits: XY[] = []
  function clear() {
    if (previous) terrain.clear()
    previous = undefined
    latest = undefined
    hits = []
  }
  function draw(
    c: C,
    w: World,
    point: (x: number, y: number) => XY,
    px: number,
    width: number,
    height: number,
    u: number,
    selected: boolean,
  ) {
    hits = []
    const e = w.earth
    if (!e || w.tick > e.start + e.duration) {
      clear()
      return
    }
    const at = (i: number) => point(i % w.map.width, Math.floor(i / w.map.width))
    const tone =
      e.target === 1 ? '#84eeff' : e.target === 6 ? '#ffdf98' : e.target === 4 ? '#cafa89' : '#ffe7ae'
    if (!e.step || e.step < e.duration)
      for (const [i] of e.area.slice(e.done)) {
        const q = at(i)
        hits.push(q)
        c.fillStyle = '#fff4b022'
        c.fillRect(q.x - px / 2, q.y - px / 2, px, px)
        if (px > 16) {
          c.fillStyle = tone
          c.fillRect(q.x - 2, q.y - 2, 4, 4)
          c.strokeStyle = '#ffe9ac66'
          c.lineWidth = 1
          c.strokeRect(q.x - px / 2, q.y - px / 2, px, px)
        }
      }
    const list = e.recent
    hits.push(...list.map(([k]) => at(k)))
    if (u >= 1 || !list.length) return
    if (latest !== w.map || previous?.towns.length !== w.towns.length) {
      latest = w.map
      const tiles = latest.tiles.slice()
      for (const [i, old] of list) tiles[i] = old
      previous = { ...w, map: { ...latest, tiles } }
      shown = false
    }
    const patches = list.map(([k, old], j) => {
      const { x, y } = at(k)
      const a = unitInterval((u - 0.16 - (0.52 * j) / list.length) * 3.6)
      return { x, y, a, old, k }
    })
    c.save()
    const mask = new Path2D()
    for (const { x, y, a, old } of patches) {
      const left = x - px / 2,
        top = y - px / 2,
        h = (1 - a) * px
      // Lift the old surface to reveal the real new tiles underneath.
      if (!shown || px < 35) {
        c.fillStyle = swatches[old]
        c.fillRect(left, top, px, h)
      }
      mask.rect(left, top, px + 0.2, h)
    }
    c.clip(mask)
    terrain.draw(c, previous!, point, px, width, height, 0)
    shown = terrain.settled()
    c.restore()
    for (const { x, y, a, k } of patches) {
      if (!a || a >= 1) continue
      const front = y + (0.5 - a) * px
      const { r } = pen(c, x, front)
      r(tone, -px / 2, 0, px, Math.max(1, px * 0.032))
      if (px > 20 || selected) {
        c.save()
        c.globalAlpha *= Math.sin(a * Math.PI)
        for (let j = 0; j < 9; j++) {
          const at = (((j * 19 + k * 7) % 23) / 23 - 0.5) * px
          r(j % 2 ? tone : '#fff6e1', at, (-((a * 23 + j * 12) % 14) * px) / 38, px * 0.056, px * 0.063)
        }
        glint(c, x, front, tone)
        c.restore()
      }
    }
  }
  return {
    draw,
    clear,
    hit(x: number, y: number, px: number) {
      return hits.some((p) => Math.max(Math.abs(x - p.x), Math.abs(y - p.y)) <= px * 0.5)
    },
  }
}
