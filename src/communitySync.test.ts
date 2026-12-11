import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { advancePhase, create, intervene, replay, type World } from './core'
import { defaults, encode } from './core/rules'
import type { Command, Reply, Request } from './protocol'
import { worldFromReply } from './worldFromReply'

const directory = new URL('../scenarios/2.10/', import.meta.url)
const scenes = readdirSync(directory).filter(name => name.endsWith('.json')).sort()

describe('城防、学艺与采运的存档和画面同步', () => {
  it('旧世界在备份后从下一季切换，季中重演保留原规则', () => {
    const world = create('新旧交接', { ...defaults, flow: true, transitions: true })
    advancePhase(world, 8)
    const old = encode(world)
    intervene(world, { town: 0, power: '启用城防与师徒采运' })
    expect(world.flow?.community).toBeUndefined()
    expect(world.flow?.nextCommunity).toBe(true)
    expect(encode(replay(encode(world)))).toEqual(encode(world))
    advancePhase(world, 24)
    advancePhase(world, 0)
    expect(world.flow?.community).toBe(true)
    expect(world.flow?.nextCommunity).toBeUndefined()
    expect(encode(replay(old))).toEqual(old)
    expect(() => intervene(world, { town: 0, power: '启用城防与师徒采运' })).toThrow()
  })
  it('发布现场覆盖三类活动', () => {
    expect(scenes.some(n => n.startsWith('01-'))).toBe(true)
    expect(scenes.some(n => n.startsWith('03-'))).toBe(true)
    expect(scenes.some(n => n.startsWith('05-'))).toBe(true)
  })
  it('从每个季中现场开始，逐刻比较真实 Worker 传回的画面世界与独立内核', async () => {
    let reply: Reply | undefined
    let sequence = 0
    const host = {
      onmessage(_message: { data: Request }) {},
      postMessage(r: Reply) { if (r.type !== 'progress') reply = structuredClone(r) },
    }
    function command(c: Command) {
      reply = undefined
      host.onmessage({ data: { id: ++sequence, command: c, seasonDelta: true } })
      if (!reply) throw Error('模拟线程没有返回结果')
      const r: Reply = reply as Reply
      if (r.type === 'error') throw Error(r.message)
      return r
    }
    vi.stubGlobal('self',host)
    try {
      await import('./simulation.worker')
      for(const name of scenes) {
        const data = JSON.parse(readFileSync(new URL(name,directory),'utf8'))
        const direct = replay(data)
        const restored = command({type:'restore', data})
        if(restored.type !== 'world') throw Error('未收到完整存档')
        let view: World = restored.world
        for(let n=0;n<32;n++) {
          const phase = direct.flow!.phase
          advancePhase(direct, phase === 24 ? 0 : phase+1)
          if(direct.flow!.phase===24) advancePhase(direct,0)
          const patch=command({type:'pulse'})
          view=worldFromReply(view,patch)
          expect(encode(view).digest, name + ' 第' + direct.tick + '季' + direct.flow!.phase + '刻 · '+patch.type).toBe(encode(direct).digest)
        }
      }
      const source = create('AURORA-01', {...defaults, flow:true, community:true, start:1000})
      const created = command({type:'create', seed:source.seed, setup:source.setup})
      if (created.type !== 'world') throw Error('未收到开局世界')
      advancePhase(source,0)
      let view = created.world, sparsePayments = 0
      for (let phase=1; phase<=23; phase++) {
        advancePhase(source,phase)
        const patch = command({type:'pulse'})
        if (patch.type === 'residentBeat' && patch.edits?.some((rows, town) => rows?.length && !patch.state.towns[town].people?.alive)) sparsePayments++
        view=worldFromReply(view,patch)
        expect(encode(view).digest).toBe(encode(source).digest)
      }
      expect(sparsePayments).toBeGreaterThan(0)
    } finally {vi.unstubAllGlobals()}
  },120000)
})
