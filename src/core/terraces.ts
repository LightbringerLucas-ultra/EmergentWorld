import type { Town, World } from './types'
import type { ProductionLine } from './productionLines'
import { trainedShift } from './apprenticeship'
import { localSeason, seasonTime } from './phenology'

export type FieldJob = '春播' | '夏灌' | '秋收'
export type Crop = {
  sown: number
  planter: number
  skilled: boolean
  ploughed: boolean
  soil: number
  heat: number
  moisture: number
  irrigated: number
  stress: number
  last: number
  mature?: number
  watered?: number
  tender?: number
  pump?: boolean
  cut?: number
  reaper?: number
  grain?: number
}
export const ripeness = 48

// Form one growing season from distinct work parties. Between visits the crop
// remains in the plot, and the residents return home for other assignments.
export function fieldJob(tick: number, l: ProductionLine): FieldJob | undefined {
  if (!l.crop) return tick % 4 === 0 ? '春播' : undefined
  if (tick % 4 === 1 && l.crop.watered === undefined) return '夏灌'
  if (tick % 4 === 2) return '秋收'
}
export function fieldOperations(l: ProductionLine) {
  switch (l.fieldJob) {
    case '春播': return l.drive === '铁犁'
      ? [['铁犁开沟', 2], ['沿沟下种', 2], ['覆土镇压', 1]] as const
      : [['翻土开畦', 3], ['沿沟下种', 2], ['覆土镇压', 2]] as const
    case '夏灌': return l.drive === '灌溉泵'
      ? [['接通泵管', 1], ['开泵引水', 2], ['封沟保墒', 1]] as const
      : [['修整水沟', 2], ['提水灌溉', 3], ['锄草保墒', 2]] as const
    case '秋收': return [['逐畦收割', 3], ['捆扎稻穗', 2], ['脱粒装袋', trainedShift(l) ? 2 : 3]] as const
  }
}
export function sow(t: Town, l: ProductionLine, now: number) {
  l.crop = {
    sown: now, planter: l.person!, skilled: trainedShift(l), ploughed: l.drive === '铁犁',
    soil: l.natural!.amount, heat: 0, moisture: Math.round(t.eco.nature.water * 0.62),
    irrigated: 0, stress: 0, last: now,
  }
}
export function drawWater(t: Town) {
  const n = t.eco.nature
  if (n.water < 1) return false
  n.water--
  n.flow.drain++
  return true
}
export function growCrop(w: World, t: Town, l: ProductionLine, now: number) {
  const c = l.crop
  if (!c || now <= c.last) return
  c.last = now
  if (l.fieldJob === '秋收' && l.stage === '加工' && l.work > 0) return
  // The channel wets the root zone only while a real operator is on site.
  // Local catchment water is a separate stock from the plot moisture index.
  const pump = l.drive === '灌溉泵'
  if (l.operation === '疏沟排涝' && l.stage === '加工') {
    if (c.moisture > 70) c.moisture = Math.max(70,c.moisture-5)
  } else if (l.fieldJob === '夏灌' && l.stage === '加工' && l.work === 1 &&
      !l.reason && c.moisture < 76 && c.irrigated < (pump ? 2 : 3) && drawWater(t)) {
    c.irrigated++
    c.moisture = Math.min(100, c.moisture + (pump ? 21 : 12))
  }
  const season = w.tick % 4
  const {temperature, rain, snow} = localSeason(w.map.height, Math.floor(l.tile / w.map.width),
    w.map.tiles[l.tile], seasonTime(w.tick, w.flow!.phase), w.setup.climate, t.weather)
  const moisture = Math.round(rain * 4) - (temperature > 30 ? 3 : temperature > 18 ? 2 : 1)
  c.moisture = Math.max(0, Math.min(100, c.moisture + moisture))
  if (c.moisture < 16 || c.moisture >= 99 || snow >= 0.5 || temperature > 35) c.stress++
  if (season === 3) {
    // Left unharvested, heads shatter in winter. Never credit lost grain.
    c.stress += 3
    if (w.flow!.phase === 24 && l.fieldJob !== '秋收') {
      l.lastCrop = { ...c, grain: 0 }
      delete l.crop
      l.reason = '错过秋收，过冬失收'
    }
    return
  }
  c.heat = Math.min(ripeness, c.heat + (temperature >= 18 ? 2 : temperature >= 6 ? 1 : 0))
  if (c.heat === ripeness && c.mature === undefined) c.mature = now
}

export function reap(l: ProductionLine, now: number) {
  const c = l.crop!
  // The yield is set by the planter, soil actually used, summer husbandry
  // and stress accumulated before the heads were cut. Hauling never creates food.
  const rows = c.soil + Number(c.ploughed) + Number(c.skilled && c.soil + Number(c.ploughed) >= 2)
  const potential = rows * 6 + (c.watered !== undefined ? 3 : 0) + (c.ploughed ? 2 : 0)
  const n = Math.max(1, Math.floor(potential * Math.max(10, 100 - 2 * c.stress) / 100))
  l.lastCrop = { ...c, cut: now, reaper: l.person, grain: n }
  delete l.crop
  return { 粮食: n }
}
