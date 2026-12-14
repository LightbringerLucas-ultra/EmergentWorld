import type { Town as Base, Terrain } from './legacy'
import type { Economy } from './economy'
import type { People } from './people'
import type { Polity } from './polity'
export const stride = 32
export const maxTowns = 16
export interface Move {
  notes?: { tick: number; text: string }[]
  departed?: number
  seaSteps?: number
  departure?: number
  returned?: boolean
  ate?: number
  supply?: number
  from: number
  to: number
  tick: number
  count: number
  id: number
  found: boolean
  route?: number[]
  cohort?: { id: number; name: string; age: number; clan: number }[]
  lead?: number
  leaderName?: string
  reason?: string
}
export interface Town extends Base {
  streetExits?: number[][]
  housing?: import('./housing').Housing
  expedition: number
  origin: number
  founded: number
  settlers: number
  arrivals: number
  departures: number
  roadDeaths: number
  lastMove: number
  effort?: number
  era: number // 0..4
  eco: Economy
  people: People
  polity: Polity
  machines: number
  drought: number
  blessing: number
}
export type Job = '采集' | '生产' | '研究' | '贸易' | '守护'
export type Labor = Record<Job, number> // effective worker counts
export type Power =
  | '启用粮矿演变'
  | '启用全境演变'
  | '启用进程'
  | '启用城防与师徒采运'
  | '启用街巷生长'
  | '启用四季与舟运生产'
  | '启用战役与工艺转型'
  | '启用排队与补运'
  | '启用个人交货与建村'
  | '启用居民行动'
  | '启用连续世界'
  | '启用现场'
  | '结盟'
  | '解盟'
  | '暂缓收货'
  | '恢复收货'
  | '阻路'
  | '修路'
  | '断源'
  | '复育'
  | '隔离'
  | '连通'
  | '争端'
  | '接济'
  | '召集城防'
  | '断交'
  | '和谈'
  | '磁暴'
  | '复电'
  | '封航'
  | '通航'
  | '援粮'
  | '放鹿'
  | '祈雨'
  | '引狼'
  | '净化'
  | '赐粮'
  | '干旱'
  | '繁荣'
  | '迁入'
  | '疫病'
  | '矿脉'
  | '灵泉'
  | '植林'
  | '开垦'
  | '造陆'
  | '造山'
  | '水域'
  | '相助'
  | '结友'
  | '切磋'
  | '指派'
export type Action = {
  town: number
  power: Power
  person?: number
  target?: number
  job?: Job
  x?: number
  y?: number
  species?: '人类' | '森灵'
}
export type Setup = {
  provision?: boolean
  macro?: boolean
  individual?: boolean
  community?: boolean
  seasons?: boolean
  urban?: boolean
  transitions?: boolean
  traffic?: boolean
  personal?: boolean
  flow?: boolean
  living?: boolean
  progressive?: boolean
  rivalry?: boolean
  drive?: '灵航' | '光帆'
  limit: 1000 | 10000
  climate: '温和' | '严酷'
  magic: boolean
  faith: boolean
  start: number
  species?: '混居' | '分居' | '人类' | '森灵'
  pace?: 1 | 20 | 80
}
export interface Log {
  borders?: [nation: number, pop: number, era: number][]
  altered?: [cell: number, before: number][]
  id: number
  tick: number
  town: number
  kind: string
  text: string
  cause: string
  parents: number[]
}
export interface World {
  macro?: import('./macro').MacroState
  flow?: import('./flow').FlowState
  living?: true
  landUse?: import('./landUse').LandUse[]
  life?: import('./lifeEvents').LifeEvents
  earth?: import('./earth').Earth
  progressive?: true
  plans?: import('./plans').Plan[]
  version: 6
  orbit: import('./orbit').Orbit
  industry: import('./industry').Industry
  wild: import('./wild').Wild
  society: import('./social').Society
  trips: import('./migration').Trip[]
  polls: import('./referendum').Poll[]
  source?:
    | import('../frozen/v11/rules').RecordFile
    | import('../v12/rules').RecordFile
    | import('../v13/rules').RecordFile
  moves: Move[]
  seed: string
  tick: number
  rng: number
  nextId: number
  map: Terrain
  towns: Town[]
  events: Log[]
  history: Log[]
  setup: Setup
  actions: (Action & { tick: number; phase?: number })[]
  devotion: number
  series: {
    tick: number
    offworld?: number
    inTransit?: number
    provisions?: number
    pop: number[]
    food: number[]
    machines: number[]
  }[]
  catalysts: number[]
  sources: Record<number, Log>
}
export type Emit = (
  t: Town,
  kind: string,
  text: string,
  cause: string,
  permanent?: boolean,
  parents?: number[],
) => number
export const eras = ['原始', '农业', '中世纪', '工业', '未来 AI']
