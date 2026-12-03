import type { World } from './core'
import { encode, type RecordFile } from './core/rules'
export interface Save {
  id: number
  time: number
  world: RecordFile
}
async function access<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('emergent-civilization', 2)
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
export async function save(world: World) {
  const record = { world: encode(world), time: Date.now() }
  try {
    return await access('readwrite', (s) => {
      const req = s.add(record)
      req.onsuccess = () => cache(s).put(world, req.result)
      return req
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'QuotaExceededError') {
      // The aborted transaction is atomic. Save the replay alone if the full cache cannot fit.
      return await access('readwrite', (s) => s.add(record))
    }
    throw error
  }
}
export const snapshot = (id: number) => access<World | undefined>('readonly', (s) => cache(s).get(id))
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
