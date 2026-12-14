import { localSeason, phenology, seasonTime, type Phenology } from '../core/phenology'
import type { Town, World } from '../core/types'
import { surface, type C } from './draw'

export type SeasonArt = { spring: HTMLCanvasElement; autumn: HTMLCanvasElement; winter: HTMLCanvasElement }
export type SeasonFrame = NonNullable<ReturnType<typeof seasonFrame>>

/** A latitude strip, a mountain, and a frost-struck town can all be at
 * different points of thaw on the same date. Sampled once per visible band. */
export function seasonFrame(w: World, phase: number) {
  if (!w.flow?.seasons) return
  const season = seasonTime(w.tick, phase)
  const bands = new Map<number, Phenology>()
  function land(y: number) {
    let result = bands.get(y)
    if (!result) {
      result = localSeason(w.map.height, y, 3, season, w.setup.climate)
      bands.set(y, result)
    }
    return result
  }
  function at(x: number, y: number, town?: Town) {
    return phenology(w.map, x, y, season, w.setup.climate, town?.weather)
  }
  return { season, land, at }
}

// Compiled once per piece of scenery. Never read pixels from the live game
// canvas. Seawater, roads, masonry and flags keep their original colours.
// Preserve source highlights: sunlit leaves yellow first, while shaded
// conifers keep their needles and catch snow only on their upper faces.
function seasons(c: C, natural: boolean, ground?: ImageData) {
  const { width, height } = c.canvas
  const a = surface(width, height), b = surface(width, height), s = surface(width, height)
  const data = c.getImageData(0, 0, width, height).data
  const gold = a.createImageData(width, height), snow = ground ?? b.createImageData(width, height)
  const bud = s.createImageData(width, height)
  const warm = gold.data, cold = snow.data, sprout = bud.data
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], blue = data[i + 2], alpha = data[i + 3]
    if (!alpha || blue >= g || g < 52) continue
    if (g > r + 5 && (g - blue > 0.22 * g || (blue < 120 && g > blue + 9))) {
      const pine = r + 36 < g && blue > r + 15
      warm[i] = r * 0.41 + g * 0.85 + 17
      warm[i + 1] = g * 0.99 - 26
      warm[i + 2] = blue * 0.46 + 8
      warm[i + 3] = alpha * (pine ? 0.21 : r < 120 ? 0.97 : 0.89)
      // Use palette differences rather than brightness: the noise on meadow
      // soil changes all three channels together and must not bloom as static.
      const blossom = g >= 160 && !pine &&
        ((r < 123 && g - r > 65 && g - blue > 64) || (g - blue > 107 && g - r < 32 && blue < 76))
      sprout[i] = blossom ? 255 : r * 0.83 + 4
      sprout[i + 1] = blossom ? 198 : g * 1.05 + 2
      sprout[i + 2] = blossom ? 207 : blue * 0.96 + 30
      sprout[i + 3] = alpha * (blossom ? 0.9 : 0.82)
    }
  }
  // In close scenery start the winter pass from the bare soil, before trees
  // were planted. Its sparse branches use exactly the same trunk locations.
  const base = ground ? ground.data : data
  for (let i = 0; i < base.length; i += 4) {
    const r = base[i], g = base[i + 1], blue = base[i + 2], alpha = base[i + 3]
    if (!alpha || blue >= g || g < 52) continue
    const grass = g > r + 5 && (g - blue > 0.22 * g || (blue < 120 && g > blue + 9))
    const ochre = natural && r > g + 33 && blue < 0.57 * g && g > 82 && g < 209
    if (grass || ochre) {
      const light = g * 0.94 + Math.max(0, g - 86) * 0.24
      cold[i] = light + 5
      cold[i + 1] = light + 27
      cold[i + 2] = light + 39
      if (!ground) cold[i + 3] = alpha * (r + 36 < g && blue > r + 15 && g < 98 ? 0.47 : 0.985)
    } else if (!natural && r > 245 && g > 198 && blue > 138 && blue < 188) {
      // Cream-lit roof edges and eaves. Keep the warm windows and paths.
      cold[i] = 230
      cold[i + 1] = 244
      cold[i + 2] = 250
      cold[i + 3] = alpha * 0.95
    } else if (natural && r >= g && r - g < 53 && g - blue < 54 && g > 83) {
      // Winter cap on bare rock and heather, excluding yellow sand.
      cold[i] = g * 1.3 + 15
      cold[i + 1] = g * 1.26 + 24
      cold[i + 2] = g * 1.16 + 41
      if (!ground) cold[i + 3] = alpha * Math.min(0.92, (g - 83) / 67)
    }
  }
  a.putImageData(gold, 0, 0)
  b.putImageData(snow, 0, 0)
  s.putImageData(bud, 0, 0)
  return { spring: s.canvas, autumn: a.canvas, winter: b.canvas }
}

/** Downsample before reading the city and continent. Regional and close
 * terrain chunks already use the native 192-pixel brush resolution. */
export function seasonArt(img: HTMLCanvasElement, natural = false, max = 448, ground?: ImageData) {
  const scale = Math.min(1, max / Math.max(img.width, img.height))
  if (scale === 1) return seasons(img.getContext('2d')!, natural, ground)
  const c = surface(Math.ceil(img.width * scale), Math.ceil(img.height * scale))
  c.drawImage(img, 0, 0, c.canvas.width, c.canvas.height)
  const result = seasons(c, natural)
  c.canvas.width = c.canvas.height = 1
  return result
}

export function releaseSeason(art?: SeasonArt) {
  if (art) for (const img of [art.spring, art.autumn, art.winter]) img.width = img.height = 1
}

export function cover(
  c: C, art: SeasonArt, sample: Phenology, x: number, y: number, width: number, height: number,
  from = 0, span = art.autumn.height,
) {
  const alpha = c.globalAlpha
  const { amber, snow, bloom } = sample
  if (bloom > 0.002) {
    c.globalAlpha = alpha * bloom
    c.drawImage(art.spring, 0, from, art.spring.width, span, x, y, width, height)
  }
  if (amber > 0.002) {
    c.globalAlpha = alpha * amber
    c.drawImage(art.autumn, 0, from, art.autumn.width, span, x, y, width, height)
  }
  if (snow > 0.002) {
    c.globalAlpha = alpha * snow
    c.drawImage(art.winter, 0, from, art.winter.width, span, x, y, width, height)
  }
  c.globalAlpha = alpha
}

export function continentCover(
  c: C, art: SeasonArt, frame: SeasonFrame, width: number, height: number, tile: number,
) {
  const h = art.autumn.height
  const step = Math.max(1, Math.round((2 * h) / height))
  for (let i = 0; i < h; i += step) {
    const span = Math.min(h - i, step)
    const middle = ((i + span / 2) * height) / h - 0.5
    const sample = frame.land(middle)
    cover(c, art, sample, 0, (i * height * tile) / h, width * tile, (span * height * tile) / h, i, span)
  }
}
