import Engine from './simulation.worker?worker&inline'
import type { Command, Reply } from './protocol'
import type { World } from './core'

const worker = new Engine()
let seq = 0
let latest: World
const waiting = new Map<number, { resolve: (w: World) => void; reject: (e: Error) => void }>()
let failed = false
worker.onerror = worker.onmessageerror = () => {
  failed = true
  for (const job of waiting.values()) job.reject(new Error('模拟线程中断，请刷新页面'))
  waiting.clear()
}
worker.onmessage = ({ data }: MessageEvent<Reply>) => {
  const job = waiting.get(data.id)
  if (!job) return
  waiting.delete(data.id)
  if (data.type === 'error') job.reject(new Error(data.message))
  else {
    latest = data.type === 'world' ? data.world : { ...latest, ...data.state }
    job.resolve(latest)
  }
}
export function run(command: Command) {
  return new Promise<World>((resolve, reject) => {
    if (failed) return reject(new Error('模拟线程不可用，请刷新页面'))
    const id = ++seq
    waiting.set(id, { resolve, reject })
    worker.postMessage({ id, command })
  })
}
