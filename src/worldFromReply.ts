import type { World } from './core/types'
import { civicLog, withCivicLog } from './core/civic'
import type { Reply } from './protocol'
import { unpackResidentBeat } from './residentBeat'
import { unpackSeason } from './delta'

export function worldFromReply(latest: World, data: Reply) {
  const notes = data.civic ?? (data.type === 'world' ? undefined : civicLog(latest))
  return withCivicLog(unpack(latest, data), notes)
}

function unpack(latest: World, data: Reply) {
  switch (data.type) {
    case 'world': return data.world
    case 'beat':
      return {
        ...latest,
        ...(data.trips ? {
          trips: data.trips,
          society: data.missions ? { ...latest.society, missions: data.missions } : latest.society,
        } : {}),
        flow: { ...latest.flow!, phase: data.phase, shipments: data.shipments },
      }
    case 'residentBeat': return unpackResidentBeat(latest, data.state, data.edits, data.incrementalClans)
    case 'season': return unpackSeason(latest, data.delta)
    case 'update': return { ...latest, ...data.state }
    default: throw new Error('模拟线程返回了非世界数据')
  }
}
