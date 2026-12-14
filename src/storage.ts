import type { World } from './core'
import { encode, type RecordFile } from './core/rules'
import { localSnapshot, type LocalSnapshot } from './core/civic'
export function summaryExtra(w: World) {
  const o = w.orbit
  const voyagers = o.flights.reduce((s, r) => s + r.people.length, 0)
  const travellers = w.trips.reduce((s, r) => s + r.people.length, 0)
  const colony = o.colony?.pop ?? 0
  return {
    总人口: w.towns.reduce((s, t) => s + t.pop, 0) + colony + voyagers + travellers,
    途中居民: voyagers + travellers,
    晨星人口: colony,
    星贸金币: o.trade,
    社团: w.society.guilds.length,
    草蛾谱系: w.wild.species.length,
    工坊: w.industry.cities.filter((c) => c.firm).length,
    在途工料: w.industry.cities.reduce(
      (s, c) => s + c.orders.reduce((a, b) => a + (b.end < 0 ? b.quantity : 0), 0),
      0,
    ),
  }
}
export interface Save {
  beforeRewind?: boolean
  extra?: ReturnType<typeof summaryExtra>
  id: number
  link?: { parent: number; fork: number }
  time: number
  world: RecordFile
}
async function access<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('emergent-world-v6', 2)
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('worlds'))
        req.result.createObjectStore('worlds', { keyPath: 'id', autoIncrement: true })
      req.result.createObjectStore('snapshots')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['worlds', 'snapshots'], mode)
      tx.onabort = () => reject(tx.error ?? new Error('存档事务中断'))
      const request = work(tx.objectStore('worlds'))
      tx.oncomplete = () => resolve(request.result)
    })
  } finally {
    db.close()
  }
}
const cache = (s: IDBObjectStore) => s.transaction.objectStore('snapshots')
export async function save(world: World, link?: Save['link'], beforeRewind = false) {
  const record = { link, beforeRewind, extra: summaryExtra(world), world: encode(world), time: Date.now() }
  let synchronousError: unknown
  try {
    return await access('readwrite', (s) => {
      const req = s.add(record)
      req.onsuccess = () => {
        try {
          cache(s).put(localSnapshot(world, record.world.digest), req.result)
        } catch (e) {
          synchronousError = e
          s.transaction.abort()
        }
      }
      return req
    })
  } catch (asyncError) {
    const error = synchronousError ?? asyncError
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      // The aborted transaction is atomic. Save the replay alone if the full cache cannot fit.
      return await access('readwrite', (s) => s.add(record))
    }
    throw error
  }
}
export const snapshot = (id: number) => access<LocalSnapshot | undefined>('readonly', (s) => cache(s).get(id))
export const list = () => access<Save[]>('readonly', (s) => s.getAll())
export const remove = (id: number) =>
  access('readwrite', (s) => {
    cache(s).delete(id)
    return s.delete(id)
  })
export function backup(world: World) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(encode(world))], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = '文明涌现-' + world.tick + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
