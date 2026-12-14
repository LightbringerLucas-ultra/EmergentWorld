import { initOrbit, orbit, orbitPower, offworld } from './orbit'
import { initWild, wild, wildPower, rezone } from './wild'
import { initSociety, social, socialPower } from './social'
import { initIndustry, industry, industryPower, planShifts, buildBeat } from './industry'
import { openAddresses } from './address'
import { adoptStreets, scheduleCarts, driveCarts } from './urban'
import { housingBeat, planHousing } from './housing'
import { replay as replay13 } from '../v13'
import { encode as encode13 } from '../v13/rules'
import { initNature, ecoPower } from './ecology'
import { initialCouncil } from './council'
import { upgradePeople } from './people'
import { replay as oldReplay } from '../frozen/v11'
import { encode as oldEncode } from '../frozen/v11/rules'
import { maxTowns } from './types'
import { succession } from './nations'
import { replay as replay12 } from '../v12'
import { encode as encode12 } from '../v12/rules'
import { migrate, travel, supplyTrip, advanceParties } from './migration'
import { planLines, advanceLines } from './productionLines'
import { fieldBeat } from './fieldCampaign'
import { callWatch } from './streetSiege'
import { advanceEnvoys } from './diplomacy'
import { encounter } from './encounter'
import { hash } from './random'
import { continent, siteAt } from './continent'
import { planStreetExits } from './streetExits'
import { newFlow } from './flow'
import { beginMacro, newMacro, mirror, reviewTrade, finishIndustry } from './macro'
import { newProvision, openProvision, planProvision, closeProvision, settleRations, manualProvision } from './provision'
import { advanceCargo } from './freight'
import { carryOverTraffic } from './traffic'
import { advanceCarriers } from './extraction'
import { initEco, produce, trade, develop, gift, collect, deliver } from './economy'
import { initPeople, labor, live, influence, processBatches } from './people'
import { initPolity, found, politics } from './polity'
import { beginLife } from './lifeEvents'
import { terraform } from './earth'
import { settlePlans } from './plans'
import { defaults, costs, names, maxTick, maxActions, encode, type RecordFile } from './rules'
import type { Setup, World, Log, Town, Emit, Action } from './types'
export type { Terrain } from './terrain'
export * from './types'

type Listener = (event: Readonly<Log>) => void
const listeners = new WeakMap<World, Set<Listener>>()
export function subscribe(w: World, fn: Listener) {
  const set = listeners.get(w) ?? new Set<Listener>()
  listeners.set(w, set)
  set.add(fn)
  return () => set.delete(fn)
}
function flush(w: World, start: number) {
  const set = listeners.get(w)
  if (set?.size)
    for (const e of w.events.filter((e) => e.id >= start)) for (const fn of [...set]) fn(structuredClone(e))
  if (w.events.length > 160) w.events.splice(0, w.events.length - 160)
}
function recorder(w: World): Emit {
  return (t, kind, text, cause, permanent = false, links = []) => {
    const id = w.nextId++
    const parents = [
      ...new Set([...links, t.polity.founder].filter((i) => Number.isInteger(i) && i >= 0 && i < id)),
    ]
    const e: Log = { id, tick: w.tick, town: t.id, kind, text, cause, parents }
    if (
      permanent &&
      ((kind === '建村' && t.id === 3) ||
        ['易帜', '建国', '扩张', '迁都', '分裂', '亡国', '废城', '复居'].includes(kind))
    )
      e.borders = w.towns.map((v) => [v.polity.nation, v.pop, v.era])
    if (permanent) {
      const keep = (key: number) => {
        if (w.sources[key]) return
        const source = w.events.find((log) => log.id === key)
        if (!source || w.history.includes(source)) return
        w.sources[key] = source
        source.parents.forEach(keep)
      }
      parents.forEach(keep)
      w.history.push(e)
    }
    w.events.push(e)
    return id
  }
}
function check(ok: unknown, message = '无效的世界设置或存档数据'): asserts ok {
  if (!ok) throw Error(message)
}
function sample(w: World) {
  const get = (key: 'pop' | 'food' | 'machines') => w.towns.map((t) => t[key])
  w.series.push({
    tick: w.tick,
    offworld: offworld(w),
    inTransit: w.trips.reduce((n, r) => n + r.people.length, 0),
    provisions: w.trips.reduce((n, r) => n + r.food, 0),
    pop: get('pop'),
    food: get('food'),
    machines: get('machines'),
  })
}
export function create(seed = 'AURORA-01', opts: Setup = defaults): World {
  check(typeof seed === 'string' && seed.trim() && seed.length <= 64, '种子需为 1 至 64 个字符')
  const { start, limit, climate, magic, faith } = opts
  check(
    (limit === 1000 || limit === 10000) &&
      Number.isInteger(start) &&
      start % 4 === 0 &&
      start >= 40 &&
      start <= limit,
  )
  check(['温和', '严酷'].includes(climate) && typeof magic === 'boolean' && typeof faith === 'boolean')
  const { species = '混居', pace = 1 } = opts
  check(['混居', '分居', '人类', '森灵'].includes(species) && [1, 20, 80].includes(pace))
  const w: World = {
    seed,
    version: 6,
    orbit: initOrbit(),
    industry: undefined!,
    wild: undefined!,
    society: undefined!,
    trips: [],
    polls: [],
    moves: [],
    tick: 0,
    rng: hash(seed),
    nextId: 0,
    map: continent(seed),
    towns: [],
    events: [],
    history: [],
    setup: { limit, start, climate, magic, faith },
    actions: [],
    series: [],
    devotion: 60,
    catalysts: [-1, -1, -1, -1],
    sources: {},
  }
  check(opts.progressive === undefined || typeof opts.progressive === 'boolean')
  check(opts.living === undefined || typeof opts.living === 'boolean')
  check(opts.flow === undefined || typeof opts.flow === 'boolean')
  if (opts.progressive || opts.living || opts.flow) w.setup.progressive = w.progressive = true
  if (opts.living || opts.flow) w.setup.living = w.living = true
  check(opts.individual === undefined || typeof opts.individual === 'boolean')
  check(opts.macro === undefined || (typeof opts.macro === 'boolean' && (!opts.macro || opts.flow === true)), '全境演变需要连续世界')
  check(opts.provision === undefined || (typeof opts.provision === 'boolean' && (!opts.provision || opts.macro === true)), '粮矿演变需要全境演变')
  check(opts.community === undefined || typeof opts.community === 'boolean')
  check(opts.urban === undefined || (typeof opts.urban === 'boolean' && (!opts.urban || opts.flow === true)), '街巷生长需要连续世界')
  check(opts.seasons === undefined || typeof opts.seasons === 'boolean')
  check(opts.transitions === undefined || typeof opts.transitions === 'boolean')
  check(opts.traffic === undefined || typeof opts.traffic === 'boolean')
  check(opts.personal === undefined || typeof opts.personal === 'boolean')
  if (opts.flow) {
    w.setup.flow = true
    w.flow = newFlow()
    const urban = opts.urban || opts.macro
    const transitions = opts.transitions || opts.community || opts.seasons || urban
    if (opts.individual || opts.personal || opts.traffic || transitions) w.setup.individual = w.flow.individual = true
    if (opts.personal || opts.traffic || transitions) w.setup.personal = w.flow.personal = true
    if (opts.traffic || transitions) w.setup.traffic = w.flow.traffic = true
    if (transitions) w.setup.transitions = w.flow.transitions = true
    if (opts.community || opts.seasons || urban) w.setup.community = w.flow.community = true
    if (opts.seasons || urban) w.setup.seasons = w.flow.seasons = true
    if (urban) w.setup.urban = w.flow.urban = true
    if (opts.macro) {
      w.setup.macro = true
      w.macro = newMacro(1)
      if (opts.provision) {
        w.setup.provision = true
        w.macro.provision = newProvision(1)
      }
    }
  }
  if (opts.drive !== undefined) {
    check(opts.drive === '光帆' || (magic && opts.drive === '灵航'), '星港路线与魔法规则冲突')
    w.setup.drive = opts.drive
  }
  check(opts.rivalry === undefined || typeof opts.rivalry === 'boolean')
  if (opts.rivalry) w.setup.rivalry = true
  if (pace !== 1) w.setup.pace = pace
  if (species !== '混居') w.setup.species = species
  for (let id = 0; id < 4; id++) {
    const t = {
      id,
      name: names[id],
      expedition: 0,
      origin: -1,
      founded: 0,
      settlers: start / 4,
      departures: 0,
      roadDeaths: 0,
      arrivals: 0,
      lastMove: -1000,
      ...siteAt(w.map, id),
      pop: start / 4,
      food: start / 2,
      weather: '天候平稳',
      harvest: 0,
      need: 0,
      delta: 0,
      era: 0,
      machines: 0,
      drought: 0,
      blessing: 0,
    } as Town
    if (pace !== 1) t.effort = pace
    t.polity = initPolity(w, t)
    t.eco = initEco(w, t)
    t.people = initPeople(w, t)
    found(w, t)
    w.towns.push(t)
    t.polity.anchor = t.polity.founder = recorder(w)(
      t,
      '建村',
      t.name + '建村，' + t.pop + ' 人定居',
      '村址位于' +
        t.site +
        '，土地肥力 ' +
        t.fertility +
        '%。居民带来 ' +
        t.food +
        ' 份粮食，推举 ' +
        t.polity.name +
        ' 为首领。',
      true,
    )
  }
  initialize(w)
  sample(w)
  return w
}
function initialize(w: World) {
  w.wild = initWild(w)
  w.industry = initIndustry(w)
  w.society = initSociety(w)
}
function openSeason(w: World) {
  check(w.tick < maxTick, '已到达一万年推演上限，请回溯或创建新世界')
  const begin = w.nextId,
    emit = recorder(w)
  w.tick++
  if (w.macro) beginMacro(w)
  if (w.living) {
    beginLife(w)
    w.landUse = w.flow?.traffic ? carryOverTraffic(w) : []
    terraform(w, emit)
  }
  wild(w, emit)
  if (w.macro?.provision) openProvision(w)
  if (w.flow?.personal) planHousing(w)
  if (w.flow?.transitions) planLines(w)
  const food = w.towns.map((t) => t.food)
  for (const t of w.towns) produce(w, t, labor(w, t), emit)
  if (w.macro?.provision) planProvision(w, emit)
  return { begin, food }
}
// Towns settle in rotated order. The worker uses the same schedule when it
// transmits only the local rosters that could have changed on this beat.
export function settlementPhase(w: World, townIndex: number) {
  const count = w.towns.length
  const offset = count > 4 ? w.tick % count : 0
  return 16 + Math.floor((((townIndex + count - offset) % count) * 5) / count)
}
function settleTowns(w: World, begin: number, food: number[], emit: Emit, phase?: number) {
  const offset = w.towns.length > 4 ? w.tick % w.towns.length : 0
  for (let i = 0; i < w.towns.length; i++) {
    // Preserve the existing rotated town order while spreading settlements over time.
    const t = w.towns[(i + offset) % w.towns.length]
    if (phase !== undefined && phase !== settlementPhase(w, t.id)) continue
    const pop = t.pop
    const balance = t.food - t.need
    const shortage = Math.max(0, -balance),
      waste = Math.max(0, balance - Math.max(pop, t.capacity) * 4)
    t.food = Math.max(0, balance - waste)
    if (w.macro?.provision) settleRations(w, t, balance, waste, emit)
    if (shortage) t.polity.hungry++
    live(w, t, shortage, emit)
    t.delta = t.pop - pop
    const pre = t.food
    if (t.pop) develop(w, t, emit)
    const change = t.delta ? '，人口 ' + (t.delta > 0 ? '+' : '') + t.delta : ''
    const last = t.eco.lastTrade
    emit(
      t,
      '收支',
      t.name + (shortage ? '缺粮 ' + shortage : '存粮 ' + t.food) + change,
      '季初 ' +
        food[t.id] +
        '，收获 ' +
        t.harvest +
        '，需求 ' +
        t.need +
        '，溢仓 ' +
        waste +
        '，研发消耗 ' +
        (pre - t.food) +
        '。' +
        t.eco.foodNote +
        ' 结算后居民 ' +
        t.pop +
        ' 人。',
      false,
      [
        last >= begin ? last : -1,
        w.catalysts[t.id],
        t.polity.anchor,
        t.polity.council.anchor,
        t.eco.nature.anchor,
        t.polity.crisis,
        t.eco.inventions.水车?.id ?? -1,
        t.eco.tech.耕作 ?? -1,
        t.eco.tech.机械生命 ?? -1,
      ],
    )
    t.drought = Math.max(0, t.drought - 1)
    t.blessing = Math.max(0, t.blessing - 1)
  }
}
function institutions(w: World, emit: Emit) {
  if (w.progressive && processBatches(w, emit)) succession(w, emit)
  social(w, emit)
  politics(w, emit)
  travel(w, emit)
  if (w.tick % 4 === 0) migrate(w, emit)
  industry(w, emit)
  orbit(w, emit)
  if (w.progressive) settlePlans(w, emit)
}

export function step(w: World) {
  if (w.flow) {
    advancePhase(w, 24)
    return
  }
  const { begin, food } = openSeason(w),
    emit = recorder(w)
  trade(w, emit)
  settleTowns(w, begin, food, emit)
  institutions(w, emit)
  if (w.tick % 20 === 0) sample(w)
  flush(w, begin)
}

function toPhase(w: World, target: number) {
  const f = w.flow!,
    { begin, food } = f.opening!,
    emit = recorder(w)
  while (f.phase < target) {
    const p = ++f.phase
    if (f.individual && p >= 2 && p <= 18) {
      advanceParties(w, emit, p)
      advanceEnvoys(w, p)
    }
    if (f.transitions) fieldBeat(w, p, emit)
    advanceCargo(w, emit)
    if (f.personal) advanceCarriers(w, p, emit)
    if (p === 8) collect(w, emit)
    if (p === 12) {
      deliver(w, emit)
      trade(w, emit)
    }
    if (f.individual) buildBeat(w, p, emit)
    if (f.personal) housingBeat(w, p, emit)
    if (f.transitions) advanceLines(w, p, emit)
    if (f.urban && (p === 6 || p === 12 || p === 18)) driveCarts(w, p)
    if (p >= 16 && p <= 20) settleTowns(w, begin, food, emit, p)
    if (p === 22) institutions(w, emit)
    if (p === 24) {
      if (w.macro) {
        finishIndustry(w,emit)
        reviewTrade(w, emit)
        if (w.macro.provision) closeProvision(w, emit)
      }
      if (w.tick % 20 === 0) sample(w)
      delete f.opening
      delete f.plan
      flush(w, begin)
    }
  }
}

// Derive conditional intentions on an isolated branch. No person, balance,
// RNG or event on that branch is ever installed as the actual world. Replay
// the real transitions only as the clock reaches them, and replan on edits.
function planSeason(w: World) {
  const f = w.flow!
  delete f.plan
  // Clone the dense, regular person/clan tables directly. General structured
  // cloning each nested resident costs more than the season in large worlds.
  const fork = structuredClone({
    ...w,
    towns: w.towns.map(t => ({ ...t, people: { ...t.people, alive: [], clans: {} } })),
    map: undefined,
    source: undefined,
    history: [],
    series: [],
    sources: {},
    actions: [],
  }) as unknown as World
  for (const town of w.towns) {
    const pool = fork.towns[town.id].people
    pool.alive = town.people.alive.map(p => ({
      ...p, traits: p.traits.slice(), journal: p.journal.slice(),
      memories: p.memories.map(([tick, text]) => [tick, text]),
    }))
    for (const key in town.people.clans) pool.clans[key] = { ...town.people.clans[key] }
  }
  fork.actions = w.actions // never appended by intra-season transitions
  fork.history = w.history.slice() // old log records are immutable
  fork.sources = { ...w.sources }
  fork.map = w.map // immutable until next season's terraform
  toPhase(fork, 24)
  f.plan = fork.life
}
export function advancePhase(w: World, target: number) {
  const f = w.flow
  check(f && Number.isInteger(target) && target >= 0 && target <= 24, '无效的季内时刻')
  if (f.phase === 24) {
    check(w.tick < maxTick, '已到达推演上限')
    if (f.nextSeasons) {
      f.seasons = true
      delete f.nextSeasons
    }
    if (f.nextCommunity) {
      f.community = true
      delete f.nextCommunity
    }
    if (f.nextTransitions) {
      f.transitions = true
      delete f.nextTransitions
    }
    if (f.nextTraffic) {
      f.traffic = true
      delete f.nextTraffic
    }
    if (f.nextPersonal) {
      f.personal = true
      delete f.nextPersonal
    }
    if (f.nextIndividual) {
      f.individual = true
      delete f.nextIndividual
    }
    if (f.nextUrban) {
      f.urban = true
      delete f.nextUrban
      adoptStreets(w)
    }
    if (f.nextMacro) {
      w.macro = newMacro(w.tick + 1)
      delete f.nextMacro
    }
    if (f.nextProvision && w.macro) {
      w.macro.provision = newProvision(w.tick + 1)
      delete f.nextProvision
    }
    if (f.urban) openAddresses(w)
    f.phase = 0
    f.opening = openSeason(w)
    if (f.individual) planShifts(w)
    if (f.traffic) planStreetExits(w)
    if (f.urban) scheduleCarts(w)
    if (target !== 24) planSeason(w)
  }
  check(target >= f.phase, '世界时间不能倒退')
  toPhase(w, target)
}

export function intervene(w: World, action: Action) {
  const { town, power, person, job, x, y, species } = action
  check(
    Number.isInteger(town) && town >= 0 && town < w.towns.length && Object.hasOwn(costs, power),
    '未知的干预指令',
  )
  check(w.actions.length < maxActions, '已到达一万次干预上限')
  const t = w.towns[town]
  const cost = w.setup.faith ? costs[power] : 0
  check(w.devotion >= cost, '神力不足，推进到来年春季可恢复')
  const a: Action = { town, power }
  const prior = t.pop
  const altered: [number, number][] = []
  let note = ''
  switch (power) {
    case '启用粮矿演变':
    case '启用全境演变':
    case '启用街巷生长':
    case '启用四季与舟运生产':
    case '启用城防与师徒采运':
    case '启用战役与工艺转型':
    case '启用排队与补运':
    case '启用个人交货与建村':
      if (power === '启用粮矿演变') check(!w.macro?.provision && !w.flow?.nextProvision, '已启用粮矿演变')
      else if (power === '启用全境演变') check(!w.macro && !w.flow?.nextMacro, '已启用全境演变')
      else if (power === '启用街巷生长') check(!w.flow?.urban && !w.flow?.nextUrban, '已启用街巷生长')
      else if (power === '启用四季与舟运生产') check(!w.flow?.seasons && !w.flow?.nextSeasons, '已启用四季与舟运生产')
      else if (power === '启用城防与师徒采运') check(!w.flow?.community && !w.flow?.nextCommunity, '已启用城防与师徒采运')
      else if (power === '启用战役与工艺转型') check(!w.flow?.transitions && !w.flow?.nextTransitions, '已启用战役与工艺转型')
      else if (power === '启用排队与补运') check(!w.flow?.traffic && !w.flow?.nextTraffic, '已启用排队与补运')
      else check(!w.flow?.personal && !w.flow?.nextPersonal, '已启用个人交货与建村')
      w.progressive = w.living = true
      if (!w.flow) {
        w.flow = newFlow()
        beginLife(w)
      }
      w.flow.nextIndividual = w.flow.nextPersonal = true
      if (power === '启用四季与舟运生产') w.flow.nextSeasons = true
      if (power === '启用粮矿演变') {
        w.flow.nextTraffic = w.flow.nextTransitions = w.flow.nextCommunity = true
        w.flow.nextSeasons = w.flow.nextProvision = true
        if (!w.flow.urban) w.flow.nextUrban = true
        if (!w.macro) w.flow.nextMacro = true
        note = '下一季起启用粮矿演变与此前各项进程。保留现有公仓，从实际配给和交货开始记账。'
      } else if (power === '启用全境演变') {
        w.flow.nextTraffic = w.flow.nextTransitions = w.flow.nextCommunity = true
        w.flow.nextSeasons = w.flow.nextMacro = true
        if (!w.flow.urban) w.flow.nextUrban = true
        note = '下一季起启用全境演变与此前各项进程，商路由新交割开始累计。'
      } else if (power === '启用街巷生长') {
        w.flow.nextTraffic = w.flow.nextTransitions = w.flow.nextCommunity = true
        w.flow.nextSeasons = w.flow.nextUrban = true
        note = '下一季起启用街巷生长及此前各项进程，保留已有街址与工程。'
      } else if (power === '启用城防与师徒采运' || power === '启用四季与舟运生产') {
        w.flow.nextTraffic = w.flow.nextTransitions = w.flow.nextCommunity = true
        note = power === '启用四季与舟运生产'
          ? '下一季起，草木随气候变化，队伍备船过水，梯田跨季生长，作坊逐步改装设备。'
          : '下一季起，本地居民应对入城来军，家庭学习新工艺，采回的药草与纤维在卸货后入库。'
      } else if (power === '启用战役与工艺转型') {
        w.flow.nextTraffic = w.flow.nextTransitions = true
        note = '下一季起，新动员的队伍按世界刻行动，新工艺需经筹备、建设和实际生产。'
      } else if (power === '启用排队与补运') {
        w.flow.nextTraffic = true
        note = '下一季起仓门依次卸货，工地可在当季再次领料。'
      } else note = '下一季起居民分别交货，新成立的村庄逐栋建宅。'
      break
    case '启用居民行动':
      check(!w.flow?.individual && !w.flow?.nextIndividual, '已经启用居民行动')
      w.progressive = w.living = true
      if (!w.flow) {
        w.flow = newFlow()
        beginLife(w)
      }
      w.flow.nextIndividual = true
      note = '下一季开始逐人行动，保留已发生的历史。'
      break
    case '启用连续世界':
      check(!w.flow, '已经启用连续世界')
      w.progressive = w.living = true
      w.flow = newFlow()
      beginLife(w)
      note = '从下一季开始逐刻结算。此前历史沿用原规则。'
      break
    case '启用现场':
      check(!w.living, '已启用地图现场')
      w.progressive = w.living = true
      beginLife(w)
      note = '从本季起采用现场规则。地形分季改变，沿海可以捕鱼，逐季记录收付款和居民生死。'
      break
    case '启用进程':
      check(!w.progressive, '已启用逐季进程')
      w.progressive = true
      note = '保留已经发生的事情，新战事、盟约和工程按进程规则演化。'
      break
    case '磁暴':
    case '复电':
    case '封航':
    case '通航':
      note = orbitPower(w, t, a)
      break
    case '召集城防':
      note = callWatch(w,t)
      break
    case '结盟':
    case '解盟':
    case '争端':
    case '接济':
    case '断交':
    case '和谈':
      check(Number.isInteger(action.target), '需要指定交涉对象')
      a.target = action.target
      note = socialPower(w, t, a)
      break
    case '断源':
    case '复育':
    case '隔离':
    case '连通':
      check(Number.isInteger(action.target), '需要指定流域格')
      a.target = action.target
      note = wildPower(w, t, a)
      break
    case '暂缓收货':
    case '恢复收货': {
      check(w.flow?.community && t.pop > 0, '请选择已启用城防与师徒采运的本地聚落')
      const closing = power === '暂缓收货'
      check(closing !== !!t.eco.receivingPaused, closing ? '公仓已暂缓收货' : '公仓正常收货')
      if (closing) t.eco.receivingPaused = true
      else delete t.eco.receivingPaused
      note = closing ? '公仓暂停卸货。货物由到门居民持有，保留到达顺序。' : '公仓恢复收货。门前居民依原队列逐人卸货。'
      break
    }
    case '阻路':
    case '修路':
      check(Number.isInteger(action.target), '需要指定街道格')
      a.target = action.target
      note = industryPower(w, t, a)
      break
    case '援粮':
      check(
        w.trips.some((r) => r.from === town && r.id === action.target),
        '未找到这支在途队伍',
      )
      a.target = action.target!
      note = supplyTrip(w, a.target)
      break
    case '祈雨':
    case '净化':
    case '放鹿':
    case '引狼':
      note = ecoPower(w, t, power)
      break
    case '赐粮': {
      const amount = Math.max(15, t.pop)
      t.food += amount
      note = '增加 ' + amount + ' 份粮食。超出仓容的部分会在下季扣除。'
      break
    }
    case '干旱':
      t.drought = 8
      t.blessing = 0
      note = '未来八季干旱，取消繁荣。'
      break
    case '繁荣':
      t.blessing = 8
      t.drought = 0
      note = '未来八季增产，取消干旱。'
      break
    case '矿脉':
    case '灵泉':
      check(power !== '灵泉' || w.setup.magic, '本世界没有魔法')
      note = gift(w, t, power)
      break
    case '造山':
    case '水域':
    case '造陆':
    case '植林':
    case '开垦': {
      const cx = x ?? t.x,
        cy = y ?? t.y
      const map = w.map
      check(
        Number.isInteger(cx) &&
          Number.isInteger(cy) &&
          cx >= 0 &&
          cy >= 0 &&
          cx < map.width &&
          cy < map.height,
      )
      a.x = cx
      a.y = cy
      let changed = 0
      const target = { 植林: 4, 开垦: 3, 造陆: 3, 造山: 6, 水域: 1 }[power]
      for (let j = Math.max(0, cy - 4); j <= Math.min(map.height - 1, cy + 4); j++)
        for (let i = Math.max(0, cx - 4); i <= Math.min(map.width - 1, cx + 4); i++) {
          const idx = j * map.width + i,
            old = map.tiles[idx]
          const editable =
            power === '开垦' || power === '植林'
              ? [3, 4, 5].includes(old)
              : !w.towns.some((v) => v.x === i && v.y === j)
          if ((cx - i) ** 2 + (cy - j) ** 2 <= 16 && editable && old !== target) {
            altered.push([idx, old])
            if (!w.living) map.tiles[idx] = target
            changed++
          }
        }
      check(changed, '这里没有可转换的土地，请选择其他位置')
      if (w.living) {
        check(!w.earth || w.earth.step >= w.earth.duration, '上一处地形尚未完成，请先推进季节')
        check(w.tick + Math.min(3, changed) <= maxTick, '剩余时间不足以完成地形变化')
        const distance = (k: number) => ((k % map.width) - cx) ** 2 + (Math.floor(k / map.width) - cy) ** 2
        w.earth = {
          id: w.nextId,
          power,
          town,
          x: cx,
          y: cy,
          start: w.tick,
          step: 0,
          duration: Math.min(3, changed),
          target,
          done: 0,
          skipped: 0,
          area: altered.splice(0).sort(([i], [j]) => distance(i) - distance(j)),
          recent: [],
        }
        note = '已圈定 ' + changed + ' 格。未来 ' + w.earth.duration + ' 季由内向外改变，保护新城址。'
        break
      }
      for (const v of w.towns) Object.assign(v, siteAt(map, v.id, v.x, v.y))
      note = '以 (' + cx + ', ' + cy + ') 为中心转换 ' + changed + ' 格土地，重新计算村址与肥力。'
      break
    }
    case '相助':
    case '结友':
    case '切磋': {
      a.person = person
      a.target = action.target
      note = encounter(w, t, a)
      break
    }
    case '指派':
    case '迁入':
    case '疫病':
      if (power === '指派') {
        check(Number.isInteger(person) && job && ['采集', '生产', '研究', '贸易', '守护'].includes(job))
        a.person = person
        a.job = job
      }
      if (power === '迁入' && species !== undefined) {
        check(['人类', '森灵'].includes(species))
        a.species = species
      }
      note = influence(w, t, a)
      t.delta += t.pop - prior
      break
  }
  w.devotion -= cost
  w.actions.push({ ...a, tick: w.tick, ...(w.flow && w.flow.phase !== 24 ? { phase: w.flow.phase } : {}) })
  const start = w.nextId
  w.catalysts[town] = recorder(w)(
    t,
    '干预',
    t.name + ' · ' + power,
    note + (cost ? ' 消耗神力 ' + cost + '。' : ''),
    true,
    [w.catalysts[town], power === '援粮' ? a.target! : -1],
  )
  if (w.macro?.provision) manualProvision(w, t, power, w.catalysts[town])
  if(w.macro && ['争端','接济','断交','和谈','结盟','解盟'].includes(power)){
    mirror(w,w.catalysts[town],'邦交',power==='争端'?'手动交涉':'手动'+power,
      {other:a.target,subject:power==='争端'?w.catalysts[town]:undefined})
  }
  if (altered.length) {
    w.history.at(-1)!.altered = altered
    rezone(w)
  }
  if (!w.progressive && (power === '疫病' || power === '迁入')) succession(w, recorder(w))
  flush(w, start)
  if (w.flow && w.flow.phase < 24) planSeason(w)
}

/** Only called with a separate snapshot obtained from our own IndexedDB, never JSON uploads. */
export function resumeLocal(data: unknown, w: World): World | undefined {
  if (w.version !== 6 || JSON.stringify(encode(w)) !== JSON.stringify(data)) return undefined
  return w
}
function upgrade(data: unknown, target?: number, progress?: (n: number) => void) {
  let w: World
  const version = (data as { version: number }).version
  if (version === 5) {
    const old = replay13(data, target, progress)
    const source = structuredClone(encode13(old))
    w = old as unknown as World
    w.source = source
  } else if (version === 3) {
    const old = oldReplay(data, target, progress)
    const source = structuredClone(oldEncode(old))
    w = old as unknown as World
    w.source = source
    for (const t of w.towns) {
      t.polity.council = initialCouncil()
      t.eco.nature = initNature(w, t)
      upgradePeople(w, t)
    }
  } else {
    const old = replay12(data, target, progress)
    const source = structuredClone(encode12(old))
    w = old as unknown as World
    w.source = source
  }
  w.version = 6
  w.orbit = initOrbit()
  if (version < 5) {
    w.trips = []
    w.polls = []
    for (const t of w.towns) {
      t.roadDeaths = 0
      t.polity.pollAfter = 0
      t.polity.pollLosses = 0
    }
  }
  initialize(w)
  const begin = w.nextId
  recorder(w)(
    w.towns[0],
    '接续',
    '世界进入 2.0 规则',
    '旧历保留至本季。流域、街区、社会组织与星际航线从本季起结算。',
    true,
  )
  flush(w, begin)
  return w
}
export function replay(
  data: unknown,
  target?: number,
  progress?: (n: number) => void,
  observe?: (world: World) => boolean | void,
): World {
  const f = data as RecordFile
  if ([3, 4, 5].includes((data as { version: number })?.version)) return upgrade(data, target, progress)
  check(f?.version === 6, '存档规则版本不兼容，请用生成它的 1.0 或阶段 1 游戏打开。')
  check(typeof f.seed === 'string' && f.setup && Number.isInteger(f.tick) && f.tick >= 0 && f.tick <= maxTick)
  if (target === undefined) {
    check(
      typeof f.digest === 'string' &&
        /^[0-9a-f]{1,8}$/.test(f.digest) &&
        Array.isArray(f.check) &&
        f.check.length === 2 &&
        f.check.every(Number.isSafeInteger),
    )
    check(
      Array.isArray(f.summary) &&
        f.summary.length >= 4 &&
        f.summary.length <= maxTowns &&
        f.summary.every(
          (s) =>
            s &&
            typeof s.system === 'string' &&
            [s.pop, s.food, s.cash, s.machines, s.era].every(Number.isSafeInteger),
        ),
    )
  }
  const end = target ?? f.tick
  check(
    Number.isInteger(end) &&
      end >= 0 &&
      end <= f.tick &&
      Array.isArray(f.actions) &&
      f.actions.length <= maxActions,
  )
  const validPhase = (p: unknown) =>
    p === undefined || (Number.isInteger(p) && Number(p) >= 0 && Number(p) < 24)
  check(validPhase(f.phase) && (!('phase' in f) || f.tick > 0))
  let previous = 0,
    lastTime = -1
  for (const a of f.actions) {
    check(a && Number.isInteger(a.tick) && a.tick >= previous && a.tick <= f.tick)
    const time = a.tick * 25 + (a.phase ?? 24)
    check(validPhase(a.phase) && time >= lastTime && time <= f.tick * 25 + (f.phase ?? 24))
    previous = a.tick
    lastTime = time
  }
  if (f.source !== undefined) {
    check(
      [3, 4, 5].includes(f.source?.version) &&
        f.tick >= f.source.tick &&
        f.seed === f.source.seed &&
        JSON.stringify(f.setup) === JSON.stringify(f.source.setup) &&
        Array.isArray(f.source.actions) &&
        JSON.stringify(f.actions.slice(0, f.source.actions.length)) === JSON.stringify(f.source.actions),
    )
    check(!f.actions[f.source.actions.length] || f.actions[f.source.actions.length].tick >= f.source.tick)
    if (end < f.source.tick) return upgrade(f.source, end, progress)
  }
  const w = f.source
    ? upgrade(f.source, undefined, (n) => progress?.(Math.floor((n * f.source!.tick) / Math.max(1, end))))
    : create(f.seed, f.setup)
  let i = w.actions.length
  for (;;) {
    // Read-only inspectors can finish early at an explicit rewind target.
    // A full import always runs to completion and validates the digest.
    if (observe?.(w) === false && target !== undefined) return w
    while (f.actions[i]?.tick === w.tick && (f.actions[i].phase ?? 24) === (w.flow?.phase ?? 24)) {
      intervene(w, f.actions[i++])
      if (observe?.(w) === false && target !== undefined) return w
    }
    const goal = w.tick === f.tick ? (f.phase ?? 24) : 24
    if (w.tick === end && (w.flow?.phase ?? 24) === goal) break
    if (w.flow) {
      const season = w.tick + Number(w.flow.phase === 24)
      const next = f.actions[i]
      const at = next?.tick === season ? (next.phase ?? 24) : season === f.tick ? (f.phase ?? 24) : 24
      check(season <= end && (w.tick < season || at > w.flow.phase))
      advancePhase(w, at)
    } else {
      check(w.tick < end && !(f.actions[i]?.tick === w.tick))
      step(w)
    }
    if (w.tick % 80 === 0) progress?.(Math.floor((w.tick / end) * 100))
  }
  if (target === undefined) {
    const result = encode(w)
    check(
      result.summary.length === f.summary.length &&
        result.digest === f.digest &&
        JSON.stringify(result.check) === JSON.stringify(f.check) &&
        result.summary.every((s, i) =>
          Object.entries(s).every(([key, v]) => f.summary[i][key as keyof typeof s] === v),
        ),
      '回放结果不匹配，可能是存档损坏或规则版本不同',
    )
  }
  return w
}
export const validate = (data: unknown) => replay(data)
