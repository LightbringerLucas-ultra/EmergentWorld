import type { World, Setup, Action } from './core'
import type { SeasonDelta } from './delta'
export type Command =
  | { type: 'rewind'; tick: number }
  | { type: 'act'; action: Action }
  | { type: 'create'; seed: string; setup?: Setup }
  | { type: 'restore'; data: unknown; snapshot?: World }
  | { type: 'advance'; count: number; until?: 'era' | 'milestone' | 'frontier' | 'nation' | 'split' | 'move' }
// Older clients can omit the capability and keep receiving full updates.
export type Request = { id: number; command: Command; seasonDelta?: boolean }
export type Reply = { id: number } & (
  | { type: 'progress'; percent: number }
  | { type: 'world'; world: World }
  | { type: 'update'; state: Omit<World, 'map'> }
  | { type: 'season'; delta: SeasonDelta }
  | { type: 'error'; message: string }
)
