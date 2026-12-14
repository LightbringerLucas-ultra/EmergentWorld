import { it, expect, vi } from 'vitest'
import { advancePhase, create, intervene, replay, step, type World } from './core'
import { civicLog, localSnapshot, mealOf, received, unpackLocal } from './core/civic'
import { defaults, encode } from './core/rules'
import {
  civicEvents,
  civicLinks,
  concerns,
  followCivic,
  inTopic,
  localLabel,
  resolveCivicStep,
  type CivicKind,
} from './civicEvents'
import type { Request, Command, Reply } from './protocol'
import { worldFromReply } from './worldFromReply'

const setup = {
  ...defaults,
  progressive: true,
  living: true,
  flow: true,
  individual: true,
  personal: true,
  traffic: true,
  transitions: true,
  community: true,
  seasons: true,
  urban: true,
}
const start = () => create('AURORA-01', setup)
function run(w: World, tick: number) {
  if (w.flow!.phase < 24) step(w)
  while (w.tick < tick) step(w)
  return w
}
const at = (w: World, town: number, kind: CivicKind) =>
  civicEvents(w).find((a) => a.town === town && a.kind === kind)
it('季初预演不公布结果，按各城结算刻分粮，第 22 刻才议政、开课、存粮', () => {
  const w = run(start(), 3)
  advancePhase(w, 0)
  expect(civicLog(w).some((a) => a.tick === 4)).toBe(false)
  advancePhase(w, 17)
  expect(at(w, 2, '口粮')!.tick).toBe(3)
  advancePhase(w, 18)
  expect(at(w, 2, '口粮')).toMatchObject({ tick: 4, counts: [25, 0], phase: 18 })
  advancePhase(w, 21)
  expect(at(w, 2, '议政')).toBeUndefined()
  expect(at(w, 3, '义仓')).toBeUndefined()
  const prefix = civicLog(w)
  advancePhase(w, 22)
  expect(at(w, 2, '议政')).toMatchObject({ counts: [3, 6, 7, 4], winner: 2 })
  expect(at(w, 2, '公学')).toMatchObject({ delta: 1, state: 'done' })
  expect(at(w, 3, '义仓')).toMatchObject({ delta: 2, counts: [0, 2] })
  expect(prefix.some((a) => a.kind === '义仓')).toBe(false)
  const file = encode(w)
  expect(civicEvents(replay(file))).toEqual(civicEvents(w))
  expect(JSON.stringify(file)).not.toContain('mapNotes')
  expect(civicEvents(create('Classic'))).toEqual([])
})
it('同季有表决、停课、分社、两城粮援，先缺粮再开仓、下季重新配给', () => {
  const w = run(start(), 100)
  expect(encode(w).digest).toBe('f102cb7')
  run(w, 152)
  const aid = at(w, 4, '粮援')!
  expect(aid).toMatchObject({ other: 2, delta: 7 })
  expect(aid.stores?.map((s) => s.before - s.after)).toEqual([7, -7])
  expect(concerns(aid, 2)).toBe(true)
  expect(localLabel(aid, 2)).toBe('拨粮 7 份')
  expect(localLabel(aid, 4)).toBe('获援 7 份')
  expect(at(w, 4, '结社')!.title).toContain('树灵分会')
  expect(at(w, 4, '议政')).toMatchObject({ winner: 2, counts: [0, 2, 3, 3] })
  expect(at(w, 4, '公学')).toMatchObject({ state: 'idle', delta: 0 })
  expect(civicLinks(civicEvents(w), at(w, 4, '议政')!)?.items.map((a) => a.label)).toEqual(['公学停课'])
  expect(civicLinks(civicEvents(w), at(w, 4, '公学')!)?.items.map((a) => a.town)).toEqual([4])
  run(w, 180)
  expect(at(w, 2, '义仓')).toMatchObject({ delta: 4, counts: [103, 107] })
  run(w, 183)
  advancePhase(w, 19)
  expect(at(w, 2, '口粮')).toMatchObject({ counts: [105, 11] })
  const record = mealOf(w, 2)!
  expect(received(record, 2434)).toBe(false)
  expect(received(record, 2754)).toBe(false)
  expect(received(record, 2435)).toBeUndefined()
  expect(w.towns[2].people.alive.filter((p) => received(record, p.id) === false)).toHaveLength(11)
  expect(civicEvents(w).some((a) => a.kind === '义仓' && a.tick === 184)).toBe(false)
  expect(civicLinks(civicEvents(w), at(w, 2, '口粮')!)).toBeUndefined()
  advancePhase(w, 22)
  expect(at(w, 2, '义仓')).toMatchObject({ delta: -107, counts: [107, 0] })
  expect(at(w, 2, '义仓')!.stores).toEqual([
    { name: '义仓', before: 107, after: 0 },
    { name: '公仓', before: 6, after: 113 },
  ])
  expect(civicEvents(w)[0].label).toBe('开仓 107 份')
  run(w, 185)
  expect(at(w, 2, '口粮')).toMatchObject({ tick: 185, counts: [116, 0], label: '口粮补足' })
  expect(received(mealOf(w, 2)!, 2434)).toBe(true)
  expect(civicEvents(w).find((a) => a.kind === '口粮' && a.town === 2 && a.tick === 184)).toBeDefined()
  expect(civicLinks(civicEvents(w), at(w, 2, '口粮')!)?.items.map((a) => a.kind)).toEqual(['口粮', '义仓'])
  run(w, 187)
  expect(civicLinks(civicEvents(w), at(w, 2, '义仓')!)?.items.map((a) => a.label)).toEqual([
    '11 人缺粮',
    '口粮补足',
  ])
  run(w, 188)
  expect(civicLog(w).every((a) => a.tick > 184)).toBe(true)
})
it('星港建造、断电、充能与发射分离，复核失败不提前换旗，疫病按事实累计', () => {
  const w = run(start(), 206)
  expect(at(w, 2, '机器议会')).toMatchObject({ winner: 2, counts: [0, 1, 3] })
  run(w, 216)
  expect(at(w, 2, '星港')).toMatchObject({ state: 'active', steps: 0 })
  run(w, 219)
  advancePhase(w, 21)
  expect(at(w, 2, '星港')).toMatchObject({ state: 'active', steps: 3 })
  advancePhase(w, 22)
  expect(at(w, 2, '星港')).toMatchObject({ state: 'done', delta: 9 })
  const copy = structuredClone(w)
  intervene(copy, { town: 2, power: '磁暴' })
  expect(at(copy, 2, '星港')).toMatchObject({ state: 'idle', label: '磁暴断电' })
  run(w, 226)
  expect(at(w, 2, '星港')!.delta).toBe(60)
  expect(at(w, 2, '启航')).toBeUndefined()
  run(w, 228)
  expect(at(w, 2, '启航')!.total).toBe(20)
  run(w, 260)
  expect(at(w, 3, '合并')).toMatchObject({ state: 'active', other: 1 })
  run(w, 264)
  expect(at(w, 3, '合并')!.state).toBe('withdrawn')
  run(w, 280)
  expect(at(w, 3, '合并')!.state).toBe('done')
  run(w, 364)
  expect(at(w, 0, '疫病')).toMatchObject({ steps: 0, delta: 0 })
  run(w, 368)
  expect(at(w, 0, '疫病')).toMatchObject({ state: 'done', steps: 4, delta: 57 })
  run(w, 400)
  expect(inTopic(civicEvents(w), '星际').every((a) => a.town < w.towns.length)).toBe(true)
  expect(encode(w).digest).toBe('5522848d')
})
it('本机快照验证附加记录，移除附加记录后与原世界逐字段相同', () => {
  const w = run(start(), 4),
    file = encode(w),
    snap = structuredClone(localSnapshot(w, file.digest))
  const got = unpackLocal(snap, file.digest)!
  expect(civicLog(got)).toEqual(civicLog(w))
  expect(got).toEqual(w)
  expect(unpackLocal(snap, 'wrong')).toBeUndefined()
  snap.mapNotes!.rows[0].tick++
  expect(unpackLocal(snap, file.digest)).toBeUndefined()
  expect(unpackLocal(w, file.digest)).toBe(w)
})
it('真实 Worker 的逐刻回复、跨季预取回退、干预和回溯不会混淆公事', async () => {
  let id = 0,
    last!: Reply
  const host = {
    onmessage(_ev: { data: Request }) {},
    postMessage(data: Reply) {
      if (data.type !== 'progress') last = structuredClone(data)
    },
  }
  function command(command: Command, displayed?: World) {
    host.onmessage({
      data: structuredClone({
        id: ++id,
        command,
        displayed,
        displayedNotes: displayed && civicLog(displayed),
        seasonDelta: true,
      }),
    })
    expect(last.id).toBe(id)
    if (last.type === 'error') throw Error(last.message)
    return last
  }
  vi.stubGlobal('self', host)
  try {
    await import('./simulation.worker')
    const direct = run(start(), 3)
    let view = worldFromReply(direct, command({ type: 'restore', data: encode(direct) }))
    for (let phase = 0; phase <= 22; phase++) {
      advancePhase(direct, phase)
      view = worldFromReply(view, command({ type: 'pulse' }))
      expect(civicLog(view)).toEqual(civicLog(direct))
    }
    const file = encode(view),
      visible = view
    for (let i = 0; i < 24; i++) command({ type: 'pulse' })
    const action = { power: '迁入', town: 0 } as const
    intervene(direct, action)
    view = worldFromReply(view, command({ type: 'act', action }, visible))
    expect(civicEvents(view)).toEqual(civicEvents(direct))
    expect(at(view, 0, '迁入')).toMatchObject({ steps: 0, delta: 0 })
    view = worldFromReply(view, command({ type: 'advance', count: 5 }))
    run(direct, 8)
    expect(civicEvents(view)).toEqual(civicEvents(direct))
    expect(encode(view)).toEqual(encode(direct))
    view = worldFromReply(view, command({ type: 'rewind', tick: 3 }))
    expect(at(view, 0, '迁入')).toBeUndefined()
    expect(at(view, 0, '议政')).toBeUndefined()
    view = worldFromReply(
      view,
      command({ type: 'restore', data: file, snapshot: localSnapshot(visible, file.digest) }),
    )
    expect(civicLog(view)).toEqual(civicLog(visible))
    view = worldFromReply(view, command({ type: 'restore', data: file, snapshot: structuredClone(visible) }))
    expect(civicLog(view)).toEqual(civicLog(visible))
    expect(encode(view)).toEqual(file)
  } finally {
    vi.unstubAllGlobals()
  }
})

it('航班按真实编号追踪到港，交割与下一次启航在同一刻仍能分辨', () => {
  const w = run(start(), 219)
  advancePhase(w, 21)
  expect(at(w, 2, '星港')!.chargeFrom).toBeUndefined()
  advancePhase(w, 22)
  expect(at(w, 2, '星港')).toMatchObject({ chargeFrom: 0, delta: 9, noReplay: false })
  run(w, 228)
  const launch = at(w, 2, '启航')!,
    id = launch.voyage!.id
  const half = followCivic(w, launch)!
  expect(half.tick).toBe(234)
  run(w, half.tick)
  const flight = resolveCivicStep(w, half)!
  expect(flight).toMatchObject({ kind: '航行', voyage: { progress: 0.5, incoming: false, id } })
  expect(flight.detail).toContain('余粮 160 份')
  const arrival = followCivic(w, flight)!
  expect(arrival.tick).toBe(240)
  run(w, 239)
  advancePhase(w, 21)
  expect(at(w, 2, '到港')).toBeUndefined()
  expect(w.orbit.colony).toBeUndefined()
  advancePhase(w, 22)
  const landed = resolveCivicStep(w, arrival)!
  expect(landed).toMatchObject({ kind: '到港', voyage: { progress: 1, id }, total: 20 })
  expect(landed.detail).toContain('建成曙港')
  expect(at(w, 2, '启航')!.voyage!.id).not.toBe(id)
  expect(w.orbit.colony?.pop).toBe(20)
  run(w, 256)
  expect(at(w, 2, '航行')!.voyage!.incoming).toBe(true)
  expect(at(w, 2, '航行')!.value).toContain('晨星 → 青岚')
  expect(civicEvents(replay(encode(w)))).toEqual(civicEvents(w))
})
it('独立公投与邻城投票分城计数，公示时不显示胜负', () => {
  const w = run(start(), 675)
  advancePhase(w, 21)
  expect(at(w, 5, '公投')).toMatchObject({ state: 'active', steps: 3 })
  expect(at(w, 1, '公投')).toBeUndefined()
  advancePhase(w, 22)
  expect(at(w, 5, '公投')).toMatchObject({ other: 3, counts: [103, 17], winner: 0, state: 'done' })
  expect(at(w, 1, '公投')).toMatchObject({ other: 5, counts: [2, 97], winner: 1, state: 'done' })
  expect(w.towns[1].polity.nation).toBe(3)
  expect(w.towns[5].polity.nation).toBe(5)
  const rows = civicEvents(w)
  expect(civicLinks(rows, at(w, 5, '公投')!)?.items.map((e) => e.town)).toContain(1)
  expect(civicLinks(rows, at(w, 1, '公投')!)?.items.map((e) => e.town)).toContain(5)
  expect(new Set(rows.map((e) => e.key)).size).toBe(rows.length)
})
it('季中登记显示真实时刻，按进度读下一次变动', () => {
  const w = run(start(), 39)
  advancePhase(w, 5)
  intervene(w, { power: '迁入', town: 0 })
  const event = at(w, 0, '迁入')!
  expect(event).toMatchObject({ tick: 40, phase: 5, delta: 0, steps: 0 })
  advancePhase(w, 22)
  const next = followCivic(w, event)!
  run(w, next.tick)
  expect(resolveCivicStep(w, next)).toMatchObject({ kind: '迁入', steps: 1, delta: 2, phase: 22 })
})

it('默认世界四百季与原活动清单一致，晨星通讯与星港本地分开，投票及配给无重复', () => {
  const w = start()
  const totals = {
    served: 0,
    missed: 0,
    votes: 0,
    open: 0,
    closed: 0,
    gifts: 0,
    releases: 0,
    aid: 0,
    join: 0,
    leave: 0,
    transfer: 0,
    robot: 0,
    charge: 0,
  }
  for (let i = 1; i <= 400; i++) {
    step(w)
    const notes = civicLog(w)
    for (const r of notes) {
      if (r.tick < w.tick - 3) throw Error('季外收据未释放')
      if (r.tick !== i) continue
      switch (r.kind) {
        case '口粮':
          totals.served += r.people - r.missed
          totals.missed += r.missed
          break
        case '议政':
          totals.votes++
          break
        case '公学':
          totals[r.fibre ? 'open' : 'closed']++
          break
        case '义仓':
          totals[r.change > 0 ? 'gifts' : 'releases']++
          break
        case '粮援':
          totals.aid++
          break
        case '机器议会':
          totals.robot++
          break
        case '充能':
          totals.charge++
          break
        case '社员变动':
          for (const [from, to, n] of r.moves) totals[from < 0 ? 'join' : to < 0 ? 'leave' : 'transfer'] += n
          break
      }
    }
    const rows = civicEvents(w)
    expect(new Set(rows.map((v) => v.key)).size).toBe(rows.length)
    if (i === 320) {
      const remote = rows.find((a) => a.kind === '公投' && a.remote)
      expect(remote).toMatchObject({ topic: '星际', town: 2, counts: [16, 8] })
      expect(rows.some((a) => a.kind === '口粮' && a.town === 2 && a.remote)).toBe(true)
      expect(rows.some((a) => a.kind === '口粮' && a.town === 2 && !a.remote)).toBe(true)
    }
  }
  expect(totals).toEqual({
    served: 242390,
    missed: 410,
    votes: 83,
    open: 150,
    closed: 1,
    gifts: 319,
    releases: 10,
    aid: 10,
    join: 78,
    leave: 55,
    transfer: 21,
    robot: 39,
    charge: 92,
  })
  expect(encode(w).digest).toBe('5522848d')
}, 90000)
