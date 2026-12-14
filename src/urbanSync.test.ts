import { readFileSync, readdirSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { advancePhase, intervene, replay, step } from './core'
import { encode } from './core/rules'
import type { Request, Reply, Command } from './protocol'
import { worldFromReply } from './worldFromReply'

it('五个街区现场逐刻核对实际线程消息，修路和批量推进后仍与独立内核一致', async () => {
  let id = 0
  const replies: Reply[] = []
  const host = {
    onmessage(_ev: { data: Request }) { },
    postMessage(data: Reply) {
      if (data.type !== 'progress') replies.push(structuredClone(data))
    },
  }
  function command(c: Command) {
    host.onmessage({ data: { id: ++id, command: c, seasonDelta: true } })
    const response = replies.shift()
    if (!response || response.id !== id) throw Error('线程回复丢失')
    if (response.type === 'error') throw Error(response.message)
    return response
  }
  vi.stubGlobal('self', host)
  try {
    await import('./simulation.worker')
    const root = new URL('../scenarios/2.12/', import.meta.url)
    const files = readdirSync(root).filter(s => s.endsWith('.json')).sort()
    expect(files.length).toBe(5)
    for (const file of files) {
      const data = JSON.parse(readFileSync(new URL(file, root), 'utf8'))
      const direct = replay(data)
      const load = command({ type: 'restore', data })
      if (load.type !== 'world') throw Error('未收到完整存档')
      let view = load.world
      expect(encode(view)).toEqual(data)
      for (let i = 0; i < 26; i++) {
        const phase = direct.flow!.phase
        if (file.startsWith('04') && i === 2) {
          const action = { town: 2, power: '修路', target: 41 } as const
          intervene(direct, action)
          view = worldFromReply(view, command({ type: 'act', action }))
          expect(encode(view)).toEqual(encode(direct))
        }
        advancePhase(direct, phase + 1)
        if (direct.flow!.phase === 24) advancePhase(direct, 0)
        const reply = command({ type: 'pulse' })
        view = worldFromReply(view, reply)
        const where = file + ' 第 ' + direct.tick + ' 季第 ' + direct.flow!.phase + ' 刻 ' + reply.type
        expect(view.industry, where).toEqual(direct.industry)
        expect(encode(view).digest, where).toBe(encode(direct).digest)
      }
      for (let i = 0; i < 5; i++) step(direct)
      view = worldFromReply(view, command({ type: 'advance', count: 5 }))
      expect(encode(view)).toEqual(encode(direct))
    }
  } finally {
    vi.unstubAllGlobals()
  }
}, 120000)
