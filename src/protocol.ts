import type { World, Setup, Action } from './core'
import type { SeasonDelta } from './delta'
import type { Poll } from './core/referendum'
import type { recipe } from './core/rules'
import type { Biography } from './core/biography'
import type { Career } from './core/people'
import type { Payment } from './core/lifeEvents'
export type Preview =
  | { type: 'payments'; data: ReturnType<typeof recipe> }
  | { type: 'career'; data: ReturnType<typeof recipe>; person: number }
  | { type: 'life'; data: ReturnType<typeof recipe>; person: number }
  | { type: 'ballots'; data: ReturnType<typeof recipe>; poll: Poll }
export type Command =
  | { type: 'pulse' }
  | { type: 'rewind'; tick: number; data?: ReturnType<typeof recipe> }
  | { type: 'act'; action: Action }
  | { type: 'create'; seed: string; setup?: Setup }
  | { type: 'restore'; data: unknown; snapshot?: World }
  | {
      type: 'advance'
      count: number
      person?: number
      family?: boolean
      until?:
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
export type Request = { id: number; command: Command | Preview; seasonDelta?: boolean; displayed?: World }
export type Reply = { id: number } & (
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
