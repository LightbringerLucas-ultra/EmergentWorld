import type { World } from './core'
export interface Save {
  id: number
  time: number
  world: World
}
async function access<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('emergent-world', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('worlds', { keyPath: 'id', autoIncrement: true })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('worlds', mode)
      tx.onabort = () => reject(tx.error ?? new Error('存档事务中断'))
      const request = work(tx.objectStore('worlds'))
      tx.oncomplete = () => resolve(request.result)
    })
  } finally {
    db.close()
  }
}
export const save = (world: World) => access('readwrite', (s) => s.add({ world, time: Date.now() }))
export const list = () => access<Save[]>('readonly', (s) => s.getAll())
export const remove = (id: number) => access('readwrite', (s) => s.delete(id))
export function backup(world: World) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(world)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = '文明涌现-' + world.tick + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
