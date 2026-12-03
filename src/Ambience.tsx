import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import type { World, Town } from './core/types'

type Scene = { season: number; era: number; water: boolean; village: boolean }
const mode = [0, 2, 4, 7, 9, 12, 14, 16, 19]
const note = (i: number) => 293.665 * 2 ** (mode[i] / 12)

// No sampled audio or simulation randomness. All notes and filtered noise
// are synthesized locally. The audio clock stops while the tab is hidden.
function createSound(ctx: AudioContext, scene: () => Scene) {
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  function voice(hz: number, start: number, len: number, attack: number, level: number, to = hz) {
    const src = ctx.createOscillator()
    const env = ctx.createGain()
    src.frequency.setValueAtTime(hz, start)
    if (to !== hz) src.frequency.exponentialRampToValueAtTime(to, start + len * 0.72)
    env.gain.setValueAtTime(0, start)
    env.gain.linearRampToValueAtTime(level, start + attack)
    env.gain.exponentialRampToValueAtTime(0.00001, start + len)
    src.connect(env)
    env.connect(master)
    src.onended = () => {
      src.disconnect()
      env.disconnect()
    }
    src.start(start)
    src.stop(start + len + 0.02)
  }
  const noise = ctx.createBufferSource()
  const buff = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const samples = buff.getChannelData(0)
  let state = 173
  for (let i = 0; i < samples.length; i++) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    samples[i] = state / 2147483648 - 1
  }
  noise.buffer = buff
  noise.loop = true
  function breeze(type: BiquadFilterType, hz: number) {
    const filter = ctx.createBiquadFilter(),
      v = ctx.createGain()
    filter.type = type
    filter.frequency.value = hz
    filter.Q.value = 0.6
    v.gain.value = 0
    noise.connect(filter)
    filter.connect(v)
    v.connect(master)
    return v.gain
  }
  const wind = breeze('lowpass', 320),
    stream = breeze('bandpass', 910)
  noise.start()
  const phrase = [0, 3, 4, 6, 5, 2, 3, 1, 2, 4, 7, 6, 3, 5, 3, 0]
  let beat = 0,
    next = 0,
    lastChime = -Infinity
  function schedule() {
    if (document.hidden || ctx.state !== 'running') return
    const { season, water, era, village } = scene()
    const now = ctx.currentTime
    const gust = 0.72 + 0.2 * Math.sin(now * 0.35) + 0.08 * Math.sin(now * 0.57)
    wind.setTargetAtTime(gust * [0.028, 0.02, 0.039, 0.051][season], now, 1.4)
    stream.setTargetAtTime(
      water ? (0.009 + 0.002 * Math.sin(now * 1.16)) * (village ? 1 : 0.54) : 0,
      now,
      1.4,
    )
    if (now < next) return
    const i = beat++
    next = now + [2.6, 3.9, 3.2, 5.1][i % 4]
    const tonic = note(phrase[i % phrase.length])
    voice(tonic, now, 7, 0.11, 0.025)
    voice(tonic * 2.003, now, 3, 0.05, era >= 3 ? 0.006 : 0.003)
    if (i % 4 === 0) {
      voice(note(0) / 2, now, 14, 1.8, 0.021)
      voice(note(3) / 2, now + 0.6, 13, 2, 0.014)
    }
    if (era === 4 && i % 4 === 3) voice(tonic * 1.998, now + 0.64, 4, 0.26, 0.007)
    if (season < 3 && i % [3, 5, 8, 16][season] === 1) {
      const at = now + 1.3,
        f = 1900 + 120 * (i % 4)
      const amp = era >= 3 ? 0.002 : 0.004
      voice(f, at, 0.24, 0.07, amp, f * 1.36)
      voice(f * 1.19, at + 0.35, 0.31, 0.1, amp, f * 0.96)
    }
  }
  const timer = setInterval(schedule, 460)
  let off = false
  async function sync() {
    if (off) return
    const n = ctx.currentTime
    master.gain.cancelScheduledValues(n)
    master.gain.setValueAtTime(0, n)
    if (document.hidden) {
      await ctx.suspend()
      return
    }
    await ctx.resume()
    if (document.hidden || off) return
    master.gain.linearRampToValueAtTime(0.6, ctx.currentTime + 0.45)
    schedule()
  }
  return {
    sync,
    milestone() {
      const now = ctx.currentTime
      if (document.hidden || ctx.state !== 'running' || now - lastChime < 10) return
      lastChime = now
      for (const [j, i] of [3, 5, 7].entries()) voice(note(i), now + j * 0.26, 3.7, 0.065, 0.016)
    },
    dispose() {
      off = true
      clearInterval(timer)
      noise.stop()
      master.disconnect()
      void ctx.close().catch(() => {})
    },
  }
}

export function Ambience({ w, t, village }: { w: World; t: Town; village: boolean }) {
  const sound = useRef<ReturnType<typeof createSound> | null>(null)
  const scene: Scene = {
    season: w.tick % 4,
    era: village ? t.era : Math.max(...w.towns.map((v) => v.era)),
    village,
    water: !village || t.site === '河谷' || t.site === '海湾',
  }
  const view = useRef(scene)
  view.current = scene
  const prev = useRef({ seed: w.seed, tick: w.tick, eras: w.towns.map((v) => v.era) })
  const [enabled, setEnabled] = useState(false)
  const [failed, setFailed] = useState(false)
  const supported = typeof AudioContext !== 'undefined'
  const stop = () => {
    sound.current?.dispose()
    sound.current = null
    setEnabled(false)
  }
  function sync() {
    const current = sound.current
    current?.sync().catch(() => {
      if (current === sound.current) {
        stop()
        setFailed(true)
      }
    })
  }
  function toggle() {
    if (sound.current) {
      stop()
      return
    }
    let ctx: AudioContext | undefined
    try {
      ctx = new AudioContext()
      sound.current = createSound(ctx, () => view.current)
      setFailed(false)
      setEnabled(true)
      sync()
    } catch {
      void ctx?.close().catch(() => {})
      setFailed(true)
    }
  }
  useEffect(() => {
    document.addEventListener('visibilitychange', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      sound.current?.dispose()
      sound.current = null
    }
  }, [])
  useEffect(() => {
    const old = prev.current
    if (w.seed === old.seed && w.tick > old.tick && w.towns.some((v, i) => v.era > old.eras[i])) {
      sound.current?.milestone()
    }
    prev.current = { seed: w.seed, tick: w.tick, eras: w.towns.map((v) => v.era) }
  }, [w])
  const title = !supported
    ? '浏览器不支持音效'
    : failed
      ? '音效未能播放，点击重试'
      : enabled
        ? '关闭音效'
        : '开启音效'
  return (
    <button
      type="button"
      className="plain"
      onClick={toggle}
      disabled={!supported}
      aria-label={title}
      aria-pressed={enabled}
      title={title}
    >
      {enabled ? <Volume2 style={{ color: 'var(--mint)' }} /> : <VolumeX />}
    </button>
  )
}
