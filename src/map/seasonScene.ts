import { weatherFront } from '../core/phenology'
import { hash, mix } from '../core/random'
import type { Terrain } from '../core/terrain'
import type { World } from '../core/types'
import type { C } from './draw'
import type { SeasonFrame } from './seasonArt'
import type { XY } from './travel'

type Project = (x: number, y: number) => XY
const unit = (v: number) => Math.max(0, Math.min(1, v))
const random = (n: number) => mix(n) / 4294967296

// Trace the actual cardinal river network back from every estuary. An inland
// pool cut off by a terrain edit loses the current. No flow crosses dry land.
export function currents(map: Terrain) {
  const { width: w, tiles } = map
  const next = new Int32Array(tiles.length).fill(-1)
  const queue: number[] = []
  const side = (i: number, j: number) => Math.abs(i % w - j % w) <= 1
  const offsets = [-w, 1, w, -1]
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === 8) {
    for (const d of offsets) {
      const j = i + d
      if (tiles[j] < 2 && side(i, j)) {
        queue.push(i)
        next[i] = j
        break
      }
    }
  }
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n]
    for (const d of offsets) {
      const j = i + d
      if (tiles[j] === 8 && next[j] === -1 && side(i, j)) {
        next[j] = i
        queue.push(j)
      }
    }
  }
  return { next, queue }
}

function visible(origin: XY, px: number, width: number, height: number, map: Terrain) {
  return {
    left: Math.max(0, Math.floor(-origin.x / px) - 1),
    right: Math.min(map.width - 1, Math.ceil((width - origin.x) / px) + 1),
    top: Math.max(0, Math.floor(-origin.y / px) - 1),
    bottom: Math.min(map.height - 1, Math.ceil((height - origin.y) / px) + 1),
  }
}

/** World-space climate. Object locations are stable across pans and saves.
 * A subsequent simulation frame is the only way for the weather to advance. */
export function seasonalScene() {
  let previous: Terrain | undefined, drainage: ReturnType<typeof currents> | undefined
  function clear() {
    previous = drainage = undefined
  }
  function surface(c: C, w: World, point: Project, px: number, width: number, height: number, frame: SeasonFrame) {
    if (px < 6) return
    if (previous !== w.map || !drainage) {
      previous = w.map
      drainage = currents(w.map)
    }
    const { width: W, tiles } = w.map
    const origin = point(0, 0), field = visible(origin, px, width, height, w.map)
    const salt = hash(w.seed), time = frame.season * 15.6
    const alpha = c.globalAlpha
    c.save()
    // Foam travels towards the mouth. Spring thaw and heavy showers add a
    // broader second current without ever rewinding an existing wave.
    for (const i of drainage.queue) {
      const x = i % W, y = Math.floor(i / W)
      if (x < field.left || x > field.right || y < field.top || y > field.bottom) continue
      const j = drainage.next[i]
      const dx = j % W - x, dy = Math.floor(j / W) - y
      const rain = frame.at(x, y)
      const flow = unit(0.18 + rain.rain * 0.65 + rain.melt * 0.85)
      const tone = random(i ^ salt)
      for (let k = 0; k < 4; k++) {
        const p = (time * (0.29 + k * 0.105) + tone + k * 0.29) % 1
        const offset = (k & 1 ? 1 : -1) * ((k >> 1) + 1) * 0.074
        const start = point(x + dx * p - dy * offset, y + dy * p + dx * offset)
        const len = Math.max(2, px * (0.038 + 0.076 * flow))
        const stroke = Math.max(1, px / 105)
        c.globalAlpha = alpha * (k > 0 ? flow : 0.8) * 4 * p * (1 - p) * unit((px - 6) / 16)
        c.fillStyle = k % 2 ? '#b2f9e8' : '#effff1'
        c.fillRect(Math.round(start.x), Math.round(start.y), dx ? dx * len : stroke, dy ? dy * len : stroke)
      }
    }
    if (px >= 24) {
      const s = Math.max(1, px / 135)
      for (let y = field.top; y <= field.bottom; y++) for (let x = field.left; x <= field.right; x++) {
        const i = x + y * W, tile = tiles[i]
        if (tile < 3 || tile > 7 || w.flow?.resources[i]) continue
        const n = random(i ^ salt), sample = frame.at(x, y)
        if (tile < 6 && (sample.bloom > 0.003 || sample.amber > 0.003)) {
          const bloom = sample.bloom > 0.003
          const intensity = bloom ? sample.bloom : sample.amber
          const color = bloom ? (n < 0.5 ? '#ffd8d4' : '#fff4bb') : (n < 0.5 ? '#e57037' : '#f6b445')
          // Growth starts at the stem. Leaves tumble down from the canopy
          // and settle, with each cluster responding at its own threshold.
          for (let k = 0; k < (px < 70 ? 2 : 9); k++) {
            const a = random((i ^ salt) + 37 * k), b = random((i ^ salt) + 271 * k + 1)
            const amount = unit(intensity * 1.8 - 0.8 * b)
            if (amount < 0.005) continue
            const fall = bloom ? 0 : (time * 0.23 + a * 27) % 1
            const p = point(x + (a - 0.5) * 0.74 + (bloom ? 0 : Math.sin(time + k) * 0.036),
              y + (b - 0.5) * 0.68 - (bloom ? 0 : 0.3 * Math.max(0, 1 - fall * 1.8)))
            const u = Math.round(p.x), v = Math.round(p.y)
            c.globalAlpha = alpha * unit((px - 24) / 48) * amount *
              (bloom ? 1 : Math.min(1, 10 * fall, 7 * (1 - fall)))
            if (bloom && tile !== 4) {
              c.fillStyle = '#437440'
              c.fillRect(u, v - 4 * amount * s, s, 5 * s * amount)
              c.fillRect(u - 2 * s, v - s, 3 * s, s)
            }
            c.fillStyle = color
            c.fillRect(u - s, v - 5 * amount * s, s * 3, s * 1.5)
            if (bloom) {
              c.fillRect(u, v - 6 * amount * s, s, 3 * s)
              c.fillStyle = '#f39849'
              c.fillRect(u, v - 5 * amount * s, s, s)
            }
          }
        }
      }
    }
    c.restore()
  }

  // A nested lattice avoids screen-anchored rain that moves with a tracked
  // person. Close zoom adds finer layers but never relocates older flakes.
  function sky(c: C, w: World, point: Project, px: number, width: number, height: number, frame: SeasonFrame, still: boolean) {
    if (px < 10) return
    const origin = point(0, 0), field = visible(origin, px, width, height, w.map)
    const seed = hash(w.seed + 'wind')
    const front = weatherFront(frame.season)
    const time = still ? 0 : frame.season * 15.6
    const alpha = c.globalAlpha
    c.save()
    const outer = unit((px - 10) / 24)
    for (let y = field.top; y <= field.bottom; y++) for (let x = field.left; x <= field.right; x++) {
      const i = x + y * w.map.width, tile = w.map.tiles[i]
      if (tile === 0) continue
      const key = mix(i ^ seed)
      if (px < 28 && key % 5) continue
      let distance = 16 * 16, town: World['towns'][number] | undefined
      for (const t of w.towns) {
        const d = (x - t.x) ** 2 + (y - t.y) ** 2
        if (d < distance) {
          distance = d
          town = t
        }
      }
      const sample = frame.at(x, y, town)
      const weather = town?.weather
      const storm = weather === '暴雨', dry = weather === '干旱', frost = weather === '严寒'
      const local = front * unit((256 - distance) / 145)
      const flurry = unit((3 - sample.temperature) / 5)
      const cloud = unit(0.27 + 0.58 * Math.sin(0.32 * x + 0.54 * y - time * 0.53))
      const cold = flurry * (0.24 + 0.7 * cloud + (frost ? 0.58 * local : 0))
      const rain = (1 - flurry) * Math.max(storm ? local : 0, cloud * sample.rain * 0.38)
      const dust = dry ? 0.65 * local : 0
      const petals = tile >= 3 && tile <= 5 ? Math.max(sample.bloom, sample.amber) * 0.75 : 0
      if (Math.max(cold, rain, dust, petals) < 0.03) continue
      const s = Math.max(1, Math.min(2.4, px / 142))
      const count = Math.min(180, 1 + Math.ceil((px * px) / 1440))
      for (let k = 0; k < count; k++) {
        const v = random(key + 311 * k + 61), u = random(key + 677 * k)
        const kind = random(key + k * 97 + 5)
        const intensity = kind < 0.4 ? cold : kind < 0.75 ? rain : kind < 0.84 ? dust : petals
        if (intensity < 0.025) continue
        const drop = kind >= 0.4 && kind < 0.75
        const speck = kind >= 0.75 && kind < 0.84
        const p = (v + time * (drop ? 1.3 : speck ? 0.53 : 0.19 + 0.11 * u)) % 1
        const wind = drop ? -p * 0.22 : speck ? p * 0.68 : Math.sin(time * 1.7 + v * 34) * 0.043
        const a = Math.round(origin.x + (x + u - 0.5 + wind) * px)
        const b = Math.round(origin.y + (y + (speck ? v : p) - 0.5) * px)
        const detail = k ? unit(px * px / 1440 - k + 1) : 1
        c.globalAlpha = alpha * outer * detail * (key % 5 ? unit((px - 28) / 18) : 1) *
          unit(intensity) * Math.min(1, 7 * p, 7 * (1 - p))
        if (drop) {
          c.fillStyle = '#c3eeff'
          c.fillRect(a, b, s, 3 * s)
          c.fillRect(a - s, b + 3 * s, s, 3 * s)
          if (p > 0.8) c.fillRect(a - 3 * s, b + 6 * s, 6 * s, s)
        } else {
          c.fillStyle = kind < 0.4 ? '#fffefa' : speck ? '#efc171' : sample.bloom ? '#ffe2dc' : '#ffbb59'
          c.fillRect(a, b, speck ? 4 * s : 2 * s, speck ? s : 2 * s)
          if (kind < 0.08) c.fillRect(a - s, b + s, s * 4, s)
        }
      }
    }
    c.restore()
  }
  return { surface, sky, clear }
}
