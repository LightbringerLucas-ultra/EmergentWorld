import Engine from './simulation.worker?worker&inline'
import type { Biography } from './core/biography'
import type { Payment } from './core/lifeEvents'
import type { Career } from './core/people'
import type { Preview, Command, Reply } from './protocol'
import type { World } from './core'
import { unpackSeason } from './delta'
import type { Poll } from './core/referendum'
import { recipe } from './core/rules'

let worker = new Engine()
let seq = 0
let latest: World
const waiting = new Map<number, { resolve: (w: World) => void; reject: (e: Error) => void }>()
let failed = false
function bind() {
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
    else if (
      data.type === 'ballots' ||
      data.type === 'life' ||
      data.type === 'career' ||
      data.type === 'payments'
    )
      job.reject(new Error('模拟线程返回了非世界数据'))
    else {
      try {
        latest =
          data.type === 'world'
            ? data.world
            : data.type === 'beat'
              ? {
                  ...latest,
                  ...(data.trips
                    ? {
                        trips: data.trips,
                        society: data.missions
                          ? { ...latest.society, missions: data.missions }
                          : latest.society,
                      }
                    : {}),
                  flow: { ...latest.flow!, phase: data.phase, shipments: data.shipments },
                }
              : data.type === 'season'
                ? unpackSeason(latest, data.delta)
                : { ...latest, ...data.state }
        job.resolve(latest)
      } catch (err) {
        job.reject(err instanceof Error ? err : new Error('无法读取季节数据'))
      }
    }
  }
}
bind()

// Build a candidate on its own thread. Cancellation or validation failure
// never sends a message to the live simulation. Saving a rewind checkpoint
// must succeed before the candidate can become the live thread.
export function replaceTimeline(
  command: Extract<Command, { type: 'restore' | 'rewind' }>,
  signal: AbortSignal,
  ready: () => Promise<void>,
) {
  return new Promise<World>((resolve, reject) => {
    if (waiting.size) return reject(new Error('模拟正在进行，请稍后再试'))
    const candidate = new Engine()
    let settled = false
    const clean = () => {
      signal.removeEventListener('abort', cancel)
      settled = true
    }
    const stop = (err: unknown) => {
      if (settled) return
      clean()
      candidate.terminate()
      reject(err)
    }
    const cancel = () => stop(new Error('已取消重演，原进度未变。'))
    if (signal.aborted) {
      cancel()
      return
    }
    signal.addEventListener('abort', cancel, { once: true })
    candidate.onerror = candidate.onmessageerror = () =>
      stop(new Error('重演中断，原进度未变。可重试或导入备份。'))
    candidate.onmessage = async ({ data }: MessageEvent<Reply>) => {
      if (settled) return
      if (data.type === 'progress') {
        window.dispatchEvent(new CustomEvent('progress', { detail: data.percent }))
        return
      }
      if (data.type !== 'world') {
        stop(
          new Error(
            (data.type === 'error' ? data.message : '重演未返回世界') +
              '。原进度未变，请检查文件或使用备份。',
          ),
        )
        return
      }
      try {
        // The potentially long replay is now complete. The UI disables
        // cancellation during the short, atomic checkpoint commit.
        signal.removeEventListener('abort', cancel)
        await ready()
        if (settled) return
        clean()
        worker.onmessage = worker.onerror = worker.onmessageerror = null
        worker.terminate()
        worker = candidate
        failed = false
        latest = data.world
        bind()
        resolve(latest)
      } catch (e) {
        stop(e)
      }
    }
    try {
      candidate.postMessage({
        id: ++seq,
        command: command.type === 'rewind' ? { ...command, data: recipe(latest) } : command,
      })
    } catch (e) {
      stop(e)
    }
  })
}

// The same inline worker code is launched in an isolated, disposable instance.
// The live world's queue, snapshot and simulation state are never replaced.
function reconstruct(command: Preview, signal: AbortSignal, progress: (n: number) => void) {
  return new Promise<Poll | Biography | Career | Payment[]>((resolve, reject) => {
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
      else if (command.type === 'career' && data.type === 'career') resolve(data.career)
      else if (command.type === 'ballots' && data.type === 'ballots') resolve(data.poll)
      else if (command.type === 'payments' && data.type === 'payments') resolve(data.payments)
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
export function previewPayments(w: World, signal: AbortSignal, progress: (n: number) => void) {
  return reconstruct({ type: 'payments', data: recipe(w) }, signal, progress) as Promise<Payment[]>
}
export function previewLife(w: World, person: number, signal: AbortSignal, progress: (n: number) => void) {
  return reconstruct({ type: 'life', data: recipe(w), person }, signal, progress) as Promise<Biography>
}
export function previewCareer(w: World, person: number, signal: AbortSignal, progress: (n: number) => void) {
  return reconstruct({ type: 'career', data: recipe(w), person }, signal, progress) as Promise<Career>
}
export function run(command: Command) {
  return new Promise<World>((resolve, reject) => {
    if (failed) return reject(new Error('模拟线程不可用，请刷新页面'))
    const id = ++seq
    waiting.set(id, { resolve, reject })
    worker.postMessage({ id, command, seasonDelta: true })
  })
}
