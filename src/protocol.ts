import type { World, Setup, Action } from './core'
import type { SeasonDelta } from './delta'
import type { Poll } from './core/referendum'
import type { recipe } from './core/rules'
import type { Biography } from './core/biography'
import type { Career } from './core/people'
import type { Payment } from './core/lifeEvents'
import type { CivicLog, LocalSnapshot } from './core/civic'
export type Preview =
  | { type: 'payments'; data: ReturnType<typeof recipe> }
  | { type: 'career'; data: ReturnType<typeof recipe>; person: number }
  | { type: 'life'; data: ReturnType<typeof recipe>; person: number }
  | { type: 'ballots'; data: ReturnType<typeof recipe>; poll: Poll }
export type Command =
  | { type: 'pulse' }
  | { type: 'rewind'; tick: number; data?: ReturnType<typeof recipe> }
  | { type: 'recall'; data: ReturnType<typeof recipe>; event: import('./core/macro').Milestone }
  | { type: 'recall'; data: ReturnType<typeof recipe>; supply: import('./macroRecall').SupplyMoment }
  | { type: 'act'; action: Action }
  | { type: 'create'; seed: string; setup?: Setup }
  | { type: 'restore'; data: unknown; snapshot?: LocalSnapshot; sample?: boolean }
  | {
      type: 'advance'
      count: number
      civicTopic?: import('./civicEvents').CivicTopic
      macro?: import('./macroView').MacroWatch
      person?: number
      family?: boolean
      until?:
        | 'civic'
        | 'macro'
        | 'birth'
        | 'ocean'
        | 'elder'
        | 'person'
        | 'starship'
        | 'startrade'
        | 'starvote'
        | 'dawn'
        | 'era'
        | 'milestone'
        | 'frontier'
        | 'nation'
        | 'split'
        | 'move'
        | 'trip'
        | 'sea'
        | 'vote'
    }
// Older clients can omit the capability and keep receiving full updates.
export type Request = {
  id: number; command: Command | Preview; seasonDelta?: boolean; displayed?: World; displayedNotes?: CivicLog
}
export type Reply = { id: number; civic?: CivicLog } & (
  | {
      type: 'beat'
      trips?: World['trips']
      missions?: World['society']['missions']
      phase: number
      shipments: NonNullable<World['flow']>['shipments']
    }
  | { type: 'residentBeat'; state: import('./residentBeat').ResidentBeat; edits?: import('./residentBeat').RosterEdit[][]; incrementalClans?: boolean }
  | { type: 'progress'; percent: number }
  | { type: 'world'; world: World }
  | { type: 'update'; state: Omit<World, 'map'> }
  | { type: 'season'; delta: SeasonDelta }
  | { type: 'life'; bio: Biography }
  | { type: 'career'; career: Career }
  | { type: 'ballots'; poll: Poll }
  | { type: 'payments'; payments: Payment[] }
  | { type: 'error'; message: string }
)
