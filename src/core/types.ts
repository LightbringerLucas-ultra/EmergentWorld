import type { Town as Base, Terrain } from './legacy'
import type { Economy } from './economy'
import type { People } from './people'
import type { Polity } from './polity'
export interface Town extends Base {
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
  limit: 1000 | 10000
  climate: '温和' | '严酷'
  magic: boolean
  faith: boolean
  start: number
  species?: '混居' | '分居' | '人类' | '森灵'
  pace?: 1 | 20 | 80
}
export interface Log {
  id: number
  tick: number
  town: number
  kind: string
  text: string
  cause: string
  parents: number[]
}
export interface World {
  version: 2
  seed: string
  tick: number
  rng: number
  nextId: number
  map: Terrain
  towns: Town[]
  events: Log[]
  history: Log[]
  setup: Setup
  actions: (Action & { tick: number })[]
  devotion: number
  series: { tick: number; pop: number[]; food: number[]; machines: number[] }[]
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
