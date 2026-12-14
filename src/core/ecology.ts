import { phenology } from './phenology'
import type { World, Town, Emit, Labor } from './types'
import { local } from './wild'

// Town stocks use a smaller catchment inside the annual regional watershed.
export function habitat(w: World, t: Town) {
  const counts = Array<number>(9).fill(0)
  for (let y = Math.max(0, t.y - 5); y <= Math.min(w.map.height - 1, t.y + 5); y++) {
    for (let x = Math.max(0, t.x - 5); x <= Math.min(w.map.width - 1, t.x + 5); x++)
      counts[w.map.tiles[y * w.map.width + x]]++
  }
  const herdMax = 18 + counts[4] + Math.floor(counts[3] / 2)
  return {
    forestMax: 24 + 4 * counts[4],
    herdMax,
    grassMax: herdMax * 4,
    wolfMax: 2 + Math.floor(herdMax / 7),
    rocks: counts[5] + counts[6],
    river: counts[8],
    meadow: counts[3],
    woods: counts[4],
  }
}
type Sample = {
  tick: number
  trees: number
  grass: number
  deer: number
  wolves: number
  water: number
  soil: number
  pollution: number
}
const flow = () => ({
  tick: -1,
  conserved: false,
  rain: 0,
  spring: 0,
  drain: 0,
  basinWater: 0,
  basinSoil: 0,
  drift: 0,
  runoff: 0,
  erosion: 0,
  soilGain: 0,
  soilTarget: 0,
  lostTrees: 0,
  lostGrass: 0,
  lostDeer: 0,
  lostWolves: 0,
  treeGrowth: 0,
  grassGrowth: 0,
  wood: 0,
  grazed: 0,
  browsed: 0,
  predation: 0,
  hunt: 0,
  deerBorn: 0,
  deerDied: 0,
  deerStarved: 0,
  wolfBorn: 0,
  wolfDied: 0,
  wolfStarved: 0,
  coal: 0,
  foundry: 0,
  extraction: 0,
  smog: 0,
  dispersed: 0,
  filtered: 0,
  protected: 0,
  spill: 0,
  study: 0,
  wolfMoves: 0,
  deerMoves: 0,
})
const risks = ['枯水', '污染', '林木衰退', '鹿群消失', '狼群消失'] as const
type Risk = (typeof risks)[number]
type Alert = { active: boolean; onset: number; recovery: number }
export interface Nature {
  grass: number
  grassMax: number
  wolves: number
  wolfMax: number
  water: number
  soil: number
  pollution: number
  multiplier: number
  river: number
  meadow: number
  woods: number
  wet: number
  deerBirth: number
  deerDeath: number
  wolfBirth: number
  wolfDeath: number
  treatment: number
  anchor: number
  alerts: Partial<Record<Risk, Alert>>
  flow: ReturnType<typeof flow>
  open: Sample
  trend: Sample[]
}
const bound = (n: number, low = 0, high = 100) => Math.min(high, Math.max(low, n))
export function initNature(w: World, t: Town): Nature {
  const { forestMax, herdMax, grassMax, wolfMax, river, meadow, woods } = habitat(w, t)
  // An upgraded saved city keeps its actual timber and wildlife stocks.
  const trees = t.eco?.trees ?? forestMax,
    deer = t.eco?.animals ?? herdMax
  const water = (w.setup.climate === '严酷' ? 56 : 72) + (river ? 9 : 0)
  const soil = bound(78 + t.fertility - 100, 60, 88)
  const wolves = deer < 4 ? 0 : Math.min(wolfMax, 2 + Math.floor(woods / 18))
  const grass = Math.floor(grassMax * 0.75)
  const open = { tick: w.tick, trees, grass, deer, wolves, water, soil, pollution: 0 }
  return {
    grass,
    grassMax,
    wolves,
    wolfMax,
    water,
    soil,
    pollution: 0,
    multiplier: 100,
    river,
    meadow,
    woods,
    wet: 0,
    deerBirth: 0,
    deerDeath: 0,
    wolfBirth: 0,
    wolfDeath: 0,
    treatment: -1,
    anchor: -1,
    alerts: {},
    flow: flow(),
    open,
    trend: [open],
  }
}

export type EcoPower = '祈雨' | '放鹿' | '引狼' | '净化'
export function ecoPower(_w: World, t: Town, power: EcoPower): string {
  const e = t.eco,
    n = e.nature
  switch (power) {
    case '祈雨': {
      const add = Math.min(28, 100 - n.water)
      n.water += add
      n.wet = 4
      t.drought = 0
      return '结束当前旱期，水分增加 ' + add + '。未来 4 季每季额外降水 12 点。'
    }
    case '放鹿': {
      const add = Math.min(12, e.herdMax - e.animals)
      if (!add) throw Error('鹿群已达到栖息地上限')
      e.animals += add
      return '放归 ' + add + ' 只鹿，将与原有鹿群共同消耗草料。'
    }
    case '引狼': {
      const add = Math.min(3, n.wolfMax - n.wolves)
      if (!add) throw Error('狼群已达到栖息地上限')
      n.wolves += add
      return '引入 ' + add + ' 匹狼。狼群捕鹿，猎物不足时会饿死。'
    }
    case '净化': {
      const drop = Math.min(n.pollution, 48),
        gain = Math.min(100 - n.soil, 12)
      if (!drop && !gain) throw Error('地力已满，当前也没有污染')
      n.pollution -= drop
      n.soil += gain
      return '清除污染 ' + drop + ' 点，地力恢复 ' + gain + ' 点。'
    }
  }
}
function sample(t: Town, tick: number): Sample {
  const {
    trees,
    animals: deer,
    nature: { grass, wolves, water, soil, pollution },
  } = t.eco
  return { tick, trees, grass, deer, wolves, water, soil, pollution }
}
function accrue(n: Nature, key: 'deerBirth' | 'deerDeath' | 'wolfBirth' | 'wolfDeath', amount: number) {
  const credit = n[key] + amount
  n[key] = credit % 1000
  return Math.floor(credit / 1000)
}
function wildlife(t: Town, gather: number, season: number, defer: boolean) {
  const e = t.eco,
    n = e.nature,
    f = n.flow
  // Adults eat first. Each missing unit of grass can be replaced by browsing
  // one sapling, up to a quarter of the herd. Newborns start feeding next turn.
  f.grazed = Math.min(e.animals, n.grass)
  n.grass -= f.grazed
  f.browsed = Math.min(e.animals - f.grazed, Math.ceil(e.animals / 4), e.trees)
  e.trees -= f.browsed
  const unfed = e.animals - f.grazed - f.browsed
  f.deerStarved = Math.ceil(unfed / 3)
  const fed = e.animals - unfed
  f.deerDied = accrue(n, 'deerDeath', fed * (19 + Math.floor(n.pollution / 4)))
  e.animals -= f.deerStarved + f.deerDied
  f.predation = Math.min(Math.ceil(n.wolves / 3), Math.floor(e.animals / 5))
  e.animals -= f.predation
  // Each prey can support three wolves. Death by lack of food is separate
  // from ordinary mortality. Both species need a breeding pair.
  f.wolfStarved = Math.ceil(Math.max(0, n.wolves - 3 * f.predation) / 3)
  n.wolves -= f.wolfStarved
  f.wolfDied = accrue(n, 'wolfDeath', n.wolves * 25)
  n.wolves -= f.wolfDied
  if (n.wolves >= 2 && e.animals >= 5 * n.wolves) {
    f.wolfBorn = Math.min(n.wolfMax - n.wolves, accrue(n, 'wolfBirth', n.wolves * [120, 80, 35, 10][season]))
    n.wolves += f.wolfBorn
  }
  const keep = f.conserved ? Math.ceil(e.herdMax / 2) : 2
  f.hunt =
    t.food >= 2 * t.pop
      ? 0
      : Math.min(Math.max(0, e.animals - keep), Math.ceil(gather / 6), Math.ceil(e.animals / 8))
  if (!defer) e.animals -= f.hunt
  if (e.animals >= 2 && !unfed && n.water >= 12) {
    const rate = [205, 135, 76, 25][season] + (e.tech.驯养 === undefined ? 0 : 45)
    const density = 100 - Math.floor((40 * e.animals) / e.herdMax)
    const add = Math.floor((e.animals * rate * density) / 100)
    f.deerBorn = Math.min(e.herdMax - e.animals, accrue(n, 'deerBirth', add))
    e.animals += f.deerBorn
  }
  if (!e.animals) n.deerBirth = n.deerDeath = 0
  if (!n.wolves) n.wolfBirth = n.wolfDeath = 0
}

export function grow(w: World, t: Town, labor: Labor) {
  const e = t.eco,
    n = e.nature,
    season = w.tick % 4
  const f = (n.flow = flow())
  n.open = sample(t, w.tick)
  f.tick = w.tick
  f.conserved = t.polity.council?.policy === '休养山林'
  const h = habitat(w, t)
  e.forestMax = h.forestMax
  e.herdMax = h.herdMax
  n.grassMax = h.grassMax
  n.wolfMax = h.wolfMax
  n.river = h.river
  n.meadow = h.meadow
  n.woods = h.woods
  // Explicitly book the surplus that leaves the catchment after a terrain edit.
  e.trees -= f.lostTrees = Math.max(0, e.trees - e.forestMax)
  e.animals -= f.lostDeer = Math.max(0, e.animals - e.herdMax)
  n.grass -= f.lostGrass = Math.max(0, n.grass - n.grassMax)
  n.wolves -= f.lostWolves = Math.max(0, n.wolves - n.wolfMax)
  const climate = w.setup.climate === '严酷' ? 2 : 0
  const sky = t.weather
  const flora = w.flow?.seasons ? phenology(w.map, t.x, t.y, w.tick + 0.5, w.setup.climate, sky) : undefined
  f.rain =
    (sky === '干旱'
      ? 0
      : sky === '暴雨'
        ? 38
        : sky === '严寒'
          ? 4
          : [20, 24, 17, 11][season] + (sky === '风调雨顺' ? 4 : 0)) + (n.wet ? 12 : 0)
  if (flora) f.rain = Math.max(0, Math.round(f.rain * (1 - flora.snow * 0.35) + flora.melt * 4))
  if (n.wet) n.wet--
  const region = local(w, t)
  if (region?.land) {
    f.basinWater = region.water < 26 ? -6 : region.source === 1 ? 3 : region.flow < -14 ? -2 : 0
    f.basinSoil = region.soil < 51 ? -7 : region.source === 1 ? 4 : 0
    f.drift = Math.floor(region.pollution / 40)
  }
  f.spring = (h.river ? 3 : 0) + (e.inventions.水车 ? 1 : 0) + Math.max(0, f.basinWater)
  const drain =
    [13, 18, 11, 7][season] + Math.floor(n.water / 14) + climate + (labor.采集 > e.herdMax ? 2 : 0)
  f.drain = Math.min(n.water + f.rain + f.spring, drain + Math.max(0, -f.basinWater))
  n.water += f.rain + f.spring - f.drain
  n.water -= f.runoff = Math.max(0, n.water - 100)
  const vigor = ((30 + n.water) * (40 + n.soil) * (125 - n.pollution)) / 1_440_000
  const cover = e.trees / e.forestMax
  f.treeGrowth = Math.min(
    e.forestMax - e.trees,
    Math.ceil(e.forestMax * (0.014 + 0.035 * cover) * vigor * (flora ? 0.68 + 0.5 * flora.growth : 1) * [1.2, 1.45, 0.88, 0.42][season]),
  )
  f.grassGrowth = Math.min(
    n.grassMax - n.grass,
    Math.ceil(e.herdMax * (0.6 + (0.46 * n.grass) / n.grassMax) * vigor * (flora ? 0.68 + 0.5 * flora.growth : 1) * [1.35, 1.66, 1.06, 0.4][season]),
  )
  e.trees += f.treeGrowth
  n.grass += f.grassGrowth
  const defer = !!w.flow && t.id !== 16
  wildlife(t, labor.采集, season, defer)
  const keep = f.conserved ? Math.ceil(e.forestMax / 2) : 0
  f.wood = Math.min(Math.max(0, e.trees - keep), Math.ceil(labor.采集 / 3), 120 - e.stock.木材)
  if (defer) return // planGather reserves quotas. Actual collection debits the site at pickup.
  e.trees -= f.wood
  e.stock.木材 += f.wood
}

function warn(w: World, t: Town, emit: Emit, move = -1) {
  const e = t.eco,
    n = e.nature,
    f = n.flow
  const severe = [
    n.water <= 12,
    n.pollution >= 60,
    e.trees * 10 < e.forestMax,
    e.animals === 0,
    n.wolves === 0,
  ]
  const restored = [
    n.water >= 55,
    n.pollution <= 25,
    e.trees * 2 >= e.forestMax,
    e.animals >= 4,
    n.wolves >= 2,
  ]
  for (let i = 0; i < risks.length; i++) {
    const risk = risks[i]
    let alert = n.alerts[risk]
    if (alert?.active ? !restored[i] : !severe[i]) continue
    alert ??= n.alerts[risk] = { active: false, onset: -1, recovery: -1 }
    const field = alert.active ? 'recovery' : 'onset'
    const text = alert.active
      ? ['水分回升', '污染缓解', '林木恢复', '鹿群恢复', '狼群恢复'][i]
      : ['水土干涸', '污染严重', '林木衰退', '鹿群消失', '狼群消失'][i]
    const cause = [
      `水分 ${n.water}，降水 ${f.rain}，补水 ${f.spring}，蒸散及用水 ${f.drain}。`,
      `污染 ${n.pollution}，排放 ${f.smog}，净化 ${f.filtered + f.dispersed + f.protected}。`,
      `林木 ${e.trees}，生长 ${f.treeGrowth}，采伐 ${f.wood}，鹿群啃食 ${f.browsed}。`,
      `鹿 ${e.animals} 只，出生 ${f.deerBorn}，饿死 ${f.deerStarved}，其他死亡 ${f.deerDied}，狼捕 ${f.predation}，居民猎取 ${f.hunt}。`,
      `狼 ${n.wolves} 匹，捕鹿 ${f.predation} 只，出生 ${f.wolfBorn}，饿死 ${f.wolfStarved}，其他死亡 ${f.wolfDied}。`,
    ][i]
    const permanent = alert[field] < 0
    const id = emit(
      t,
      '生态',
      t.name + text,
      cause +
        (move >= 0 ? '邻近栖息地补充了种群。' : '') +
        (f.conserved ? '正在休养山林。' : '') +
        '当季农田生态系数 ' +
        n.multiplier +
        '%。',
      permanent,
      [
        n.anchor,
        alert.onset,
        w.catalysts[t.id],
        t.polity.crisis,
        t.polity.anchor,
        t.polity.council?.anchor ?? -1,
        n.treatment,
        move,
      ],
    )
    if (permanent) n.anchor = alert[field] = id
    alert.active = !alert.active
  }
}

export function settleNature(w: World, t: Town, labor: Labor, emit: Emit, coal: number) {
  const e = t.eco,
    n = e.nature,
    f = n.flow
  f.coal = coal
  f.smog = f.coal * 3 + Math.ceil(f.extraction / 10) + Math.ceil(f.foundry / 3) + f.drift
  n.pollution += f.smog
  if (t.pop && n.pollution >= 35 && t.era >= 3 && e.knowledge >= 16 && n.treatment < 0) {
    e.knowledge -= 16
    n.treatment = n.anchor = emit(
      t,
      '生态',
      t.name + '建成净化设施',
      '工业排放使污染达到 ' +
        n.pollution +
        '，投入知识 16。每季污染不少于 10 且有能量时，耗能 1 清除污染 7。',
      true,
      [n.anchor, e.tech.蒸汽动力 ?? e.tech.灵能机 ?? -1, w.catalysts[t.id]],
    )
  }
  f.dispersed = Math.min(n.pollution, 1 + (n.river ? 1 : 0) + Math.floor((2 * e.trees) / e.forestMax))
  n.pollution -= f.dispersed
  if (f.conserved) {
    f.protected = Math.min(3, n.pollution)
    n.pollution -= f.protected
  }
  if (n.pollution >= 10 && n.treatment >= 0 && e.stock.能量 > 0) {
    e.stock.能量--
    f.filtered = 7
    n.pollution -= f.filtered
  }
  n.pollution -= f.spill = Math.max(0, n.pollution - 100)
  const forest = Math.floor((12 * e.trees) / e.forestMax)
  const pasture = Math.floor((10 * n.grass) / n.grassMax)
  const use = Math.min(12, Math.ceil((12 * labor.采集) / ((t.capacity * w.setup.limit) / 500)))
  f.soilTarget = bound(
    65 +
      forest +
      pasture +
      f.basinSoil +
      (n.water >= 45 ? 5 : 0) +
      (f.conserved ? 6 : 0) -
      use -
      Math.floor(n.pollution / 3) -
      (n.water < 30 ? 10 : 0) -
      (n.grass === 0 ? 8 : 0),
  )
  f.soilGain = bound(f.soilTarget - n.soil, 0, 2)
  f.erosion = bound(n.soil - f.soilTarget, 0, 3)
  n.soil += f.soilGain - f.erosion
  n.multiplier = bound(
    100 +
      Math.floor((n.soil - 78) / 3) -
      Math.ceil(Math.max(0, 45 - n.water) / 1.5) -
      Math.floor(n.pollution / 5),
    40,
    110,
  )
  // One annual research benefit from observing a functioning food web.
  if (
    w.tick % 4 === 0 &&
    labor.研究 > 0 &&
    n.wolves >= 2 &&
    e.animals >= 4 &&
    n.grass > 0 &&
    n.pollution < 35
  )
    f.study = 1
  warn(w, t, emit)
  n.trend.push(sample(t, w.tick))
  if (n.trend.length > 16) n.trend.shift()
}

function passable(w: World, a: Town, b: Town) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const length = Math.max(Math.abs(dx), Math.abs(dy))
  for (let i = 1; i < length; i++) {
    const x = a.x + Math.round((dx * i) / length),
      y = a.y + Math.round((dy * i) / length)
    const tile = w.map.tiles[y * w.map.width + x]
    if (tile < 2 || tile === 7) return false
  }
  return true
}

// Dispersal happens after every city has finished production, including
// abandoned sites. Both ledgers and both end-of-season samples are adjusted.
export function disperse(w: World, emit: Emit) {
  if (w.tick % 4) return
  for (let i = 0; i < w.towns.length; i++) {
    const to = w.towns[(i + w.tick / 4) % w.towns.length]
    const e = to.eco,
      n = e.nature
    if (n.flow.tick !== w.tick || n.water < 40 || n.pollution >= 35) continue
    const deer = e.animals < 2 && n.open.deer < 2 && n.grass > e.herdMax
    const wolves = n.wolves < 2 && n.open.wolves < 2 && e.animals >= Math.max(16, Math.ceil(e.herdMax * 0.5))
    if (!deer && !wolves) continue
    let from: Town | undefined,
      nearest = 85 ** 2 + 1
    for (const v of w.towns) {
      if (v === to || v.eco.nature.flow.tick !== w.tick) continue
      const distance = (to.x - v.x) ** 2 + (to.y - v.y) ** 2
      if (distance >= nearest) continue
      if (deer ? v.eco.animals < 12 : v.eco.nature.wolves < 5) continue
      if (!passable(w, to, v)) continue
      from = v
      nearest = distance
    }
    if (!from) continue
    const count = deer ? 4 : 2
    for (const t of [from, to]) {
      const pool = t.eco,
        loc = pool.nature
      const change = t === to ? count : -count
      if (deer) {
        pool.animals += change
        loc.flow.deerMoves += change
      } else {
        loc.wolves += change
        loc.flow.wolfMoves += change
      }
      loc.trend[loc.trend.length - 1] = sample(t, w.tick)
    }
    const description = count + (deer ? ' 只鹿' : ' 匹狼') + '从' + from.name + '迁入' + to.name
    const id = emit(
      to,
      '生态',
      description,
      '迁入地区恢复了水源和' +
        (deer ? '草料' : '猎物') +
        '。两地直线距离 ' +
        Math.round(Math.sqrt(nearest)) +
        ' 格，迁出地仍保留繁殖种群。',
      false,
      [n.anchor, from.eco.nature.anchor],
    )
    warn(w, to, emit, id)
  }
}
