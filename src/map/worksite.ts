import { pen, type C, surface } from './draw'
import type { Planned } from '../core/industry'

const cache = new Map<string, HTMLCanvasElement>()
export function worksite(c: C, x: number, y: number, s: Planned, phase: string, paused: boolean) {
  const ratio = s.work / s.need,
    road = s.type === '道路'
  const lift = ratio ? Math.ceil(ratio * 4) : 0
  const stored = phase === '施工'
  const key = [road, lift, stored, paused].join('/')
  let tile = cache.get(key)
  if (!tile) {
    const temp = surface(48, 48)
    const { p, o, r } = pen(temp, 24, 25)
    const beam = (x: number, y: number, w: number, h: number) => {
      r('#593742', x, y, w, h)
      r('#ba7453', x, y, w - 1, h - 1)
      r('#ffcf84', x, y, h > w ? 1 : w - 1, h > w ? h - 1 : 1)
    }
    o('#28233769', 3, 6, 23, 13)
    r('#6a4944', -21, -13, 42, 28)
    r(stored ? '#b68e59' : '#959558', -20, -12, 40, 25)
    for (let i = -19; i <= 19; i += 4) {
      r('#ffeb8f', i, -12, 2, 1)
      r('#ffeb8f', i, 13, 2, 1)
    }
    if (stored) {
      for (let i = 0; i < 4; i++) beam(-15 + i, 1 + i * 2, 17, 3)
      for (const [x, y] of [
        [3, 3],
        [11, 3],
        [6, -1],
      ]) {
        r('#443f48', x, y, 8, 6)
        r('#929098', x, y, 7, 5)
        r('#d5c9ba', x, y, 6, 2)
      }
    }
    if (lift) {
      r('#5f4845', -17, -9, 34, 20)
      for (let i = 0; i < (road ? lift : 4); i++)
        for (let j = 0; j < 4; j++) {
          const x = i * 8 - 16,
            y = j * 5 - 10
          r('#a6a294', x, y, 7, 5)
          r('#d1bf96', x, y, 7, 3)
          r('#ece1b4', x, y, 6, 1)
        }
      if (!road) {
        const h = lift * 4
        for (const y of [-8, 10]) {
          for (const x of [-15, 12]) beam(x, y - h, 3, h)
          beam(-16, y - h, 32, 3)
        }
        for (const x of [-14, 11]) beam(x, -8 - h, 3, 19)
        p('#794536', -13, 9, -10, 10, 10, 13 - h, 3, 12 - h)
        for (const x of [3, 10]) beam(x, 10 - h, 2, h + 2)
        for (let k = 0; k < h; k += 4) beam(3, 10 - k, 9, 2)
      }
    }
    for (const x of [-21, 18]) for (const y of [-10, 13]) beam(x, y - 6, 3, 8)
    beam(-21, -21, 3, 11)
    r('#463545', -19, -21, 12, 8)
    r(paused ? '#ca5356' : '#e5a042', -19, -21, 11, 7)
    r('#fff09e', -19, -21, 10, 1)
    for (const x of [-17, -13]) r('#fffde1', x, -19, 2, 4)
    tile = temp.canvas
    cache.set(key, tile)
  }
  c.drawImage(tile, x - 24, y - 25)
  const { r } = pen(c, x, y)
  r('#252536', -18, 16, 36, 4)
  r('#726450', -17, 17, 34, 2)
  if (ratio > 0) r(paused ? '#ff8c75' : '#ffda70', -17, 17, Math.max(1, Math.floor(34 * ratio)), 2)
}
