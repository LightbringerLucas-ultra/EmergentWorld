import type { LifeEvents } from './lifeEvents'
import type { Resources } from './resources'
import type { Shipment } from './freight'

/** tick is the open season; phase 24 is its completed boundary. */
export type FlowState = {
  nextProvision?: boolean
  nextMacro?: boolean
  individual?: boolean
  traffic?: boolean
  nextTraffic?: boolean
  transitions?: boolean
  nextTransitions?: boolean
  community?: boolean
  nextCommunity?: boolean
  seasons?: boolean
  nextSeasons?: boolean
  urban?: boolean
  nextUrban?: boolean
  personal?: boolean
  nextPersonal?: boolean
  nextIndividual?: boolean
  phase: number
  resources: Resources
  shipments: Shipment[]
  depot: { town: number; good: import('./economy').Good; quantity: number }[]
  receipts: Shipment[]
  opening?: { begin: number; food: number[] }
  plan?: LifeEvents
}
export const newFlow = (): FlowState => ({ phase: 24, resources: {}, shipments: [], receipts: [], depot: [] })
