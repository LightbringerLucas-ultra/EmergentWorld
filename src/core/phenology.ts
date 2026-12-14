import type { Terrain } from './terrain'
import type { Setup } from './types'

/** A season occupies [tick, tick+1]. Spring is 0, summer 1, fall 2, winter 3.
 * Phase 24 and the next phase 0 are the very same instant, including in a
 * save restored halfway through a storm. No browser clock or new RNG draws. */
export function seasonTime(tick: number, phase: number) {
  return tick + Math.min(24, Math.max(0, phase)) / 24
}

function ease(lo: number, hi: number, value: number) {
  const a = Math.max(0, Math.min(1, (value - lo) / (hi - lo)))
  return a * a * (3 - 2 * a)
}
// Cubic annual wave. The peak falls in midsummer. Avoid platform-dependent
// trigonometric rounding in values that also feed quantised simulation rules.
function warmth(season: number) {
  const year = (season + 4) % 4
  const distance = Math.abs(year - 1.5)
  return 1 - 2 * ease(0, 2, Math.min(distance, 4 - distance))
}
export function weatherFront(season: number) {
  const u = season - Math.floor(season)
  return ease(0, 0.25, u) * (1 - ease(0.75, 1, u))
}

export function phenology(
  map: Terrain, x: number, y: number, season: number, climate: Setup['climate'], weather = '',
) {
  const tile = map.tiles[Math.round(y) * map.width + Math.round(x)]
  return localSeason(map.height, y, tile, season, climate, weather)
}

// Low-resolution overlays can represent a mixed latitude strip. Sample the
// appropriate habitat directly instead of picking an arbitrary (often sea) tile.
export function localSeason(
  height: number, y: number, tile: number, season: number, climate: Setup['climate'], weather = '',
) {
  const north = 0.5 - y / Math.max(1, height - 1)
  const elevation = tile === 7 ? 22 : tile === 6 ? 11 : tile === 5 ? 4 : 0
  const harsh = climate === '严酷'
  const base = 11 - north * 17 - elevation - Number(harsh)
  const swing = (tile <= 1 ? 8 : tile === 2 ? 11 : 14) + (harsh ? 4 : 0)
  const front = weatherFront(season)
  const drought = weather === '干旱' ? front : 0
  const storm = weather === '暴雨' ? front : 0
  const anomaly = drought * 4 - storm * 3 - (weather === '严寒' ? 9 * front : 0)
  const temperature = base + swing * warmth(season) + anomaly
  // Snowpack lags air temperature. The thaw first reaches low and southern
  // ground. River and ocean tiles remain open water for the navigation model.
  const soil = base + swing * warmth(season - 0.16) + anomaly * 0.62
  const pack = 1 - ease(-4, 7, soil)
  const snow = tile < 2 || tile === 8 ? 0 : pack
  const melt = pack * ease(-1, 6, temperature)
  const growth = ease(0, 18, soil) * (1 - ease(30, 41, temperature)) * (1 - drought * 0.6)
  const year = season % 4
  const bloom = ease(3, 16, temperature) * (1 - ease(0.73, 1.33, year)) *
    ease(0, 0.3, year) * (1 - drought) * (1 - snow)
  const amber = ease(1.78, 2.63, year + north * 0.47 + elevation * 0.017) *
    (1 - ease(2.68, 3.46, year)) * (1 - snow)
  const humidity = 0.25 + 0.12 * warmth(season + 0.25) + (tile === 4 || tile === 8 ? 0.08 : 0)
  const rain = Math.min(1, humidity * (1 - drought) + storm * 0.92 + (weather === '风调雨顺' ? 0.15 * front : 0))
  return { temperature, growth, snow, melt, bloom, amber, rain }
}

export type Phenology = ReturnType<typeof phenology>
