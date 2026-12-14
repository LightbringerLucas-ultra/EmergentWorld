import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { advancePhase, create, replay, step, type World } from './core'
import { encode, defaults } from './core/rules'
import { civicLog } from './core/civic'
import { nextMacro, type MacroWatch } from './macroView'
import { worldFromReply } from './worldFromReply'
import { stepSupply } from './supplyWatch'
import type { Request, Reply, Command } from './protocol'

const sample = (name: string) =>
  JSON.parse(readFileSync(new URL('../scenarios/2.14/' + name + '.json', import.meta.url), 'utf8'))

it('推进、条件等待与连续播放共用同一条时间线，续播实景须核对完整存档', async () => {
  let id = 0
  const replies: Reply[] = []
  const host = {
    onmessage(_ev: { data: Request }) {},
    postMessage(data: Reply) {
      if (data.type !== 'progress') replies.push(structuredClone(data))
    },
  }
  function command(c: Command, displayed?: World) {
    host.onmessage({
      data: structuredClone({
        id: ++id,
        command: c,
        seasonDelta: true,
        displayed,
        displayedNotes: displayed && civicLog(displayed),
      }),
    })
    const response = replies.shift()
    if (!response || response.id !== id) throw Error('线程回复丢失')
    if (response.type === 'error') throw Error(response.message)
    return response
  }
  const load = (data: unknown, w?: World) => {
    const r = command({ type: 'restore', data, sample: !!w }, w)
    if (r.type !== 'world') throw Error('未收到完整存档')
    return worldFromReply(w!, r)
  }
  vi.stubGlobal('self', host)
  try {
    await import('./simulation.worker')
    let direct = create('AURORA-01', { ...defaults, flow: true, macro: true })
    advancePhase(direct, 0)
    const newWorld = command({ type: 'create', seed: direct.seed, setup: direct.setup })
    if (newWorld.type !== 'world') throw Error('创建失败')
    let shown = newWorld.world
    const match = (why: string) => {
      const label = why + ' · ' + direct.tick + ' / ' + direct.flow!.phase
      expect(encode(shown).digest, label).toBe(encode(direct).digest)
      expect(shown.macro, label).toEqual(direct.macro)
    }
    function pulse(n: number) {
      for (let i = 0; i < n; i++) {
        advancePhase(direct, direct.flow!.phase === 24 ? 0 : direct.flow!.phase + 1)
        if (direct.flow!.phase === 24) advancePhase(direct, 0)
        const r = command({ type: 'pulse' })
        shown = worldFromReply(shown, r)
        match(r.type)
      }
    }
    function seek(watch: MacroWatch, stage: string) {
      const start = direct.tick,
        phase = direct.flow!.phase
      for (let i = 0; i < 380; i++) {
        step(direct)
        if (nextMacro(direct, watch, start, phase)) break
      }
      shown = worldFromReply(shown, command({ type: 'advance', count: 380, until: 'macro', macro: watch }))
      match('跳转')
      expect(nextMacro(shown, watch, start, phase)?.stage).toBe(stage)
    }
    function arrive(tick: number) {
      const n = tick - direct.tick + Number(direct.flow!.phase < 24)
      for (let i = 0; i < n; i++) step(direct)
      shown = worldFromReply(shown, command({ type: 'advance', count: n }))
      match('整季')
    }
    seek({ topic: '商路' }, '开市')
    seek({ topic: '商路', focus: true }, '商埠兴起')
    seek({ topic: '商路', town: 0, good: '纤维' }, '货源转移')
    pulse(4)
    arrive(95)
    pulse(26)
    arrive(119)
    pulse(53)
    arrive(128)
    pulse(25)
    seek({ topic: '邦交', focus: true }, '边境交涉')
    pulse(12)
    seek({ topic: '邦交', focus: true }, '交涉破裂')
    seek({ topic: '工业', town: 1, focus: true }, '停摆')
    arrive(327)
    pulse(26)
    const full = sample('05-部分复工')
    expect(encode(load(full, shown))).toEqual(full)
    expect(encode(load(sample('26-望舒调停'), shown))).toEqual(sample('26-望舒调停'))
    expect(() => load({ ...full, digest: '0' }, shown)).toThrow()
    const first = sample('12-八人集结')
    const one = load(first)
    const second = sample('13-远征途中')
    const next = load(second, one)
    expect(encode(next)).toEqual(second)
    expect(encode(one)).toEqual(first)
    expect(civicLog(next)).toEqual(civicLog(replay(second)))

    function supply(name:string) {
      const data=JSON.parse(readFileSync(new URL('../scenarios/2.15/'+name+'.json',import.meta.url),'utf8'))
      direct=replay(data)
      shown=load(data,shown)
      match(name)
    }
    function stop(watch:MacroWatch,stage:string) {
      const start=direct.tick,phase=direct.flow!.phase
      for(let i=0;i<24;i++) if(stepSupply(direct,watch)) break
      const r=command({type:'advance',count:24,until:'macro',macro:watch})
      shown=worldFromReply(shown,r)
      match(stage)
      const event=nextMacro(shown,watch,start,phase)
      expect(event?.stage).toBe(stage)
      expect([shown.tick,shown.flow!.phase]).toEqual([event?.tick,event?.phase])
    }
    supply('20-最后一层')
    stop({topic:'矿源',town:0,stop:'矿点采空'},'本地采空')
    pulse(16)
    supply('25-改向青岚')
    stop({topic:'矿源',town:0,stop:'炭炉待矿'},'炭炉待矿')
    stop({topic:'矿源',town:0,stop:'复炉过程'},'重新投料')
    pulse(18)
    supply('04-配给短缺')
    stop({topic:'粮情',town:0,stop:'开仓调粮'},'义仓开仓')
    pulse(20)
    stop({topic:'粮情',town:0,stop:'邻城济粮'},'邻城发粮')
    stop({topic:'粮情',town:0,stop:'邻城济粮'},'济粮入仓')
    pulse(9)
    supply('39-抵港封存')
    stop({topic:'矿源',town:3,stop:'星矿转运'},'星矿转仓')
    pulse(26)
    supply('44-炉工出门')
    stop({topic:'矿源',town:3,stop:'炉工换料'},'鼓风缺能')
    stop({topic:'矿源',town:3,stop:'炉工换料'},'改用木材')
    pulse(22)
  } finally {
    vi.unstubAllGlobals()
  }
}, 180000)
