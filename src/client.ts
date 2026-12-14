import Engine from './simulation.worker?worker&inline'
import type { Biography } from './core/biography'
import type { Payment } from './core/lifeEvents'
import type { Career } from './core/people'
import type { Preview, Command, Reply } from './protocol'
import type { World } from './core'
import { worldFromReply } from './worldFromReply'
import { civicLog, withCivicLog } from './core/civic'
import type { Poll } from './core/referendum'
import { recipe, maxTick } from './core/rules'

let worker = new Engine()
let seq = 0
let latest: World
const waiting = new Map<number, { resolve: (w: Reply) => void; reject: (e: Error) => void }>()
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
    else job.resolve(data)
  }
}

bind()

// Build a candidate on its own thread. Cancellation or validation failure
// never sends a message to the live simulation. Saving a rewind checkpoint
// must succeed before the candidate can become the live thread.
export function replaceTimeline(
  command: Extract<Command, { type: 'restore' | 'rewind' | 'recall' }>,
  signal: AbortSignal,
  ready: () => Promise<void>,
) {
  return new Promise<World>((resolve, reject) => {
    if (commands) return reject(new Error('模拟正在进行，请稍后再试'))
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
        clearForecast()
        for (const job of waiting.values()) job.reject(new Error('时间线已切换'))
        waiting.clear()
        worker.onmessage = worker.onerror = worker.onmessageerror = null
        worker.terminate()
        worker = candidate
        failed = false
        latest = withCivicLog(data.world, data.civic)
        bind()
        resolve(latest)
      } catch (e) {
        stop(e)
      }
    }
    try {
      // Built-in scenes may continue the displayed simulation in the
      // candidate Worker. User imports always take the full reader path.
      const start = command.type === 'restore' && command.sample && latest?.macro &&
        !latest.actions.length && latest.seed === (command.data as {seed?:string})?.seed ? latest : undefined
      candidate.postMessage({
        id: ++seq,
        command: command.type === 'rewind' ? { ...command, data: recipe(latest) } : command,
        ...(start ? {displayed:start, displayedNotes:civicLog(start)} : {}),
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
function request(command: Command, displayed?: World) {
  return new Promise<Reply>((resolve, reject) => {
    if (failed) return reject(new Error('模拟线程不可用，请刷新页面'))
    const id = ++seq
    waiting.set(id, { resolve, reject })
    try {
      worker.postMessage({ id, command, seasonDelta: true, displayed, displayedNotes: displayed && civicLog(displayed) })
    } catch (err) {
      waiting.delete(id)
      reject(err)
    }
  })
}

type Prediction = { data: Reply } | { error: unknown }
const forecast: Promise<Prediction>[] = []
let windowSize = 0, inFlight = 0, generation = 0, commands = 0, restoreDisplayed = false, pauseEpoch = 0
let order = Promise.resolve()

function clearForecast() {
  generation++
  inFlight = 0
  forecast.length = 0
  restoreDisplayed = false
}

// This is a read-ahead cursor, like the decode cursor of a video. Only run()
// commits a result. The UI, saves and branches always use the displayed world.
function prepareNext() {
  if (commands || failed || restoreDisplayed || forecast.length >= windowSize) return
  const f = latest?.flow
  if (!f?.personal || latest.towns.reduce((n,t) => n+t.pop,0) < 1000) return
  const available = maxTick * 24 - ((latest.tick - 1) * 24 + f.phase)
  const epoch = generation
  // Keep the worker busy between animation frames. FIFO on a single worker
  // preserves order; never enqueue beyond the end of the world.
  while (inFlight < 3 && forecast.length < Math.min(windowSize, available)) {
    inFlight++
    const result = request({ type: 'pulse' }).then(
      (data): Prediction => ({ data }),
      (error): Prediction => ({ error }),
    )
    forecast.push(result)
    void result.then(value => {
      if (epoch !== generation) return
      inFlight--
      if ('data' in value) prepareNext()
    })
  }
}

export function aheadForPlayback(rate: number) {
  if (rate === 0 && windowSize) pauseEpoch++
  windowSize = rate >= 8 ? 24 : rate > 0 ? 2 : 0
  prepareNext()
}

export function run(command: Command): Promise<World> {
  commands++
  const issued = pauseEpoch
  const task = order.then(async () => {
    const prepared = command.type === 'pulse' && !restoreDisplayed ? forecast.shift() : undefined
    let response: Reply
    if (prepared) {
      const prediction = await prepared
      if ('error' in prediction) {
        clearForecast()
        restoreDisplayed = true
        throw prediction.error
      }
      response = prediction.data
    } else {
      // Commands entering the worker are FIFO. Even an in-flight prediction
      // runs before this reset; it cannot overwrite the player's intervention.
      const displayed = forecast.length || restoreDisplayed ? latest : undefined
      clearForecast()
      response = await request(command, displayed)
    }
    if (command.type === 'pulse' && pauseEpoch !== issued) {
      // Pausing while the next computation is in flight keeps the
      // currently displayed beat, including its exact stock and queue.
      clearForecast()
      restoreDisplayed = true
      return latest
    }
    latest = worldFromReply(latest, response)
    return latest
  })
  const finished = () => { commands--; prepareNext() }
  order = task.then(finished, finished)
  return task
}
