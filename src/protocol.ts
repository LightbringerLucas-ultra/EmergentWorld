import type { World } from './core'
export type Command =
  { type: 'create'; seed: string } | { type: 'restore'; data: unknown } | { type: 'advance'; count: number }
export type Request = { id: number; command: Command }
export type Reply = { id: number } & (
  | { type: 'world'; world: World }
  | { type: 'update'; state: Omit<World, 'map'> }
  | { type: 'error'; message: string }
)
