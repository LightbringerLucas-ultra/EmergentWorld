import { expect, it } from 'vitest'
import { advancePhase, create, settlementPhase, step } from './core'
import { observeLineages } from './core/people'
import { defaults, encode } from './core/rules'
import { beforeRosterBeat, comparedRosterBeat, packResidentBeat, unpackResidentBeat } from './residentBeat'

it('季内同步保留外乡家族账目、个人名册和存档摘要', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, personal: true })
  for (let season = 1; season <= 115; season++) {
    if ([1, 16, 113, 115].includes(season)) {
      advancePhase(w, 15)
      let client = structuredClone(w)
      for (let p = 16; p <= 20; p++) {
        const touched = new Set<number>()
        observeLineages(w,touched)
        advancePhase(w, p)
        observeLineages(w)
        const townChanged = (t: (typeof w.towns)[number]) =>
          settlementPhase(w, t.id) === p || !!w.industry.cities[t.id]?.shift?.jobs.some((j) => j.phase === p)
        const wire = structuredClone(packResidentBeat(w, townChanged,touched))
        client = unpackResidentBeat(client, wire,undefined,true)
        expect(encode(client).digest).toBe(encode(w).digest)
      }
    }
    step(w)
  }
}, 20000)


it('开季与制度刻只传变化的居民，迁入迁出和境外家族账都能重建', () => {
  const w = create('AURORA-01', { ...defaults, flow: true, personal: true })
  for(let season=1; season<=116; season++) {
    if ([1,12,80,111,112,113,115].includes(season)) {
      advancePhase(w,21)
      let client = structuredClone(w)
      for (const phase of [22,23,24,0]) {
        const before = beforeRosterBeat(w)
        const touched = new Set<number>()
        observeLineages(w,touched)
        advancePhase(w,phase)
        observeLineages(w)
        const wire = structuredClone(comparedRosterBeat(w,before,touched))
        client = unpackResidentBeat(client,wire.state,wire.edits,true)
        expect(encode(client).digest).toBe(encode(w).digest)
      }
      continue
    }
    step(w)
  }
},20000)
