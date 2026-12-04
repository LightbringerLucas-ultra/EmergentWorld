import Engine from './simulation.worker?worker&inline'
import type { Biography } from './core/biography'
import type { Preview, Command, Reply } from './protocol'
import type { World } from './core'
import { unpackSeason } from './delta'
import type { Poll } from './core/referendum'
import { recipe } from './core/rules'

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
  if (data.type === 'progress') {
    window.dispatchEvent(new CustomEvent('progress', { detail: data.percent }))
    return
  }
  waiting.delete(data.id)
  if (data.type === 'error') job.reject(new Error(data.message))
  else if (data.type === 'ballots' || data.type === 'life') job.reject(new Error('模拟线程返回了非世界数据'))
  else {
    try {
      latest =
        data.type === 'world'
          ? data.world
          : data.type === 'season'
            ? unpackSeason(latest, data.delta)
            : { ...latest, ...data.state }
      job.resolve(latest)
    } catch (err) {
      job.reject(err instanceof Error ? err : new Error('无法读取季节数据'))
    }
  }
}

// The same inline worker code is launched in an isolated, disposable instance.
// The live world's queue, snapshot and simulation state are never replaced.
function reconstruct(command: Preview, signal: AbortSignal, progress: (n: number) => void) {
  return new Promise<Poll | Biography>((resolve, reject) => {
    if (signal.aborted) return reject(new Error('已取消'))
    const preview = new Engine()
    const stop = () => {
      signal.removeEventListener('abort', cancel)
      preview.terminate()
    }
    const cancel = () => {
      stop()
      reject(new Error('已取消'))
    }
    signal.addEventListener('abort', cancel, { once: true })
    preview.onerror = preview.onmessageerror = () => {
      stop()
      reject(new Error('历史重演失败'))
    }
    preview.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === 'progress') {
        progress(data.percent)
        return
      }
      stop()
      if (command.type === 'life' && data.type === 'life') resolve(data.bio)
      else if (command.type === 'ballots' && data.type === 'ballots') resolve(data.poll)
      else reject(new Error(data.type === 'error' ? data.message : '无法读取历史'))
    }
    try {
      preview.postMessage({ id: 0, command })
    } catch (e) {
      stop()
      reject(e)
    }
  })
}
export function previewBallots(w: World, poll: Poll, signal: AbortSignal, progress: (n: number) => void) {
  return reconstruct({ type: 'ballots', data: recipe(w), poll }, signal, progress) as Promise<Poll>
}
export function previewLife(w: World, person: number, signal: AbortSignal, progress: (n: number) => void) {
  return reconstruct({ type: 'life', data: recipe(w), person }, signal, progress) as Promise<Biography>
}
export function run(command: Command) {
  return new Promise<World>((resolve, reject) => {
    if (failed) return reject(new Error('模拟线程不可用，请刷新页面'))
    const id = ++seq
    waiting.set(id, { resolve, reject })
    worker.postMessage({ id, command, seasonDelta: true })
  })
}
