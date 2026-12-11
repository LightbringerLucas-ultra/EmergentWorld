import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { advancePhase, create, replay } from './index'
import { defaults, encode } from './rules'
import { advanceCarriers, hasCarrierWork } from './extraction'
import { busyCarriers, narrowEdge, planHaulTraffic } from './traffic'
import { cityPlan } from '../map/cityPlan'
import { citizenMotion } from '../map/citizenMotion'

const start = () =>
  create('AURORA-01', {
    ...defaults,
    flow: true,
    traffic: true,
  })

describe('窄路、队位与实际货款交接', () => {
  it('同一条资源通道的去回程互斥，行人实际停步', () => {
    const w = start()
    advancePhase(w, 0)
    const task = w.landUse!.find((t) => t.town === 0 && t.kind === '伐木')!
    const passes = task.crew!.flatMap((m) => [m.traffic!.out, m.traffic!.back]).sort((a, b) => a[1] - b[1])
    expect(task.route.length).toBeGreaterThan(narrowEdge(task) + 1)
    for (let i = 1; i < passes.length; i++)
      expect(passes[i][1] + 1e-9).toBeGreaterThanOrEqual(passes[i - 1][2])
    const m = task.crew!.find((c) => c.person === 736)!,
      [ready, enter] = m.traffic!.back
    expect(enter - ready).toBeGreaterThan(0.5)
    advancePhase(w, Math.floor(ready))
    const town = w.towns[0],
      plan = cityPlan(w, town),
      p = town.people.alive.find((p) => p.id === m.person)!
    const a = citizenMotion(w, town, plan, p, ready + 0.05),
      b = citizenMotion(w, town, plan, p, enter - 0.05)
    expect([a.x, a.y, a.label, a.moving, a.clearance]).toEqual([b.x, b.y, '窄路让行', false, 0])
    expect(a.cargo?.[0].good).toBe('木材')
  })

  it('无人占用的林道和空仓不产生额外等候', () => {
    const w=start()
    advancePhase(w,0)
    const town=w.towns[0], task=w.landUse!.find(t=>t.town===0 && t.kind==='伐木')!
    const m=task.crew!.find(c=>c.person===736)!
    // Use this resident's real recorded route, with all competing movements removed.
    const original={depart:1,site:4,pickup:5,arrive:9,home:12}
    m.schedule={...original}; delete m.traffic
    task.crew=[m]; w.landUse=[task]
    planHaulTraffic(w,[task])
    const f=m.traffic!
    expect(f.out[0]).toBe(f.out[1])
    expect(f.back[0]).toBe(f.back[1])
    expect([m.schedule.pickup,f.gate]).toEqual([original.pickup,original.arrive])
    const stock=town.eco.stock.木材
    for(let phase=1;phase<=10;phase++) {
      w.flow!.phase=phase;advanceCarriers(w,phase)
      expect(town.eco.stock.木材).toBe(stock+Number(phase===10))
    }
    expect([f.joined,f.start,f.done]).toEqual([9,9,10])
  })

  it('先到先卸，等候期间后到的人仍带货，实际完成才入仓', () => {
    const w = start()
    advancePhase(w, 0)
    const town = w.towns[0]
    const all = w.landUse!.filter((t) => t.town === 0).flatMap((t) => t.crew ?? [])
    const m = all.find((c) => c.person === 768)!,
      early = all.find((c) => c.person === 32)!
    expect(early.traffic!.gate).toBeLessThan(m.traffic!.gate)
    // Isolate personal transfers from other producers and from market withdrawal.
    const startStock = town.eco.stock.木材,
      receipts: number[] = []
    for (let beat = 1; beat <= 23; beat++) {
      w.flow!.phase = beat
      const before = town.eco.stock.木材
      const updating = hasCarrierWork(w, beat)
      advanceCarriers(w, beat)
      const done = all.filter((m) => m.traffic!.done === beat)
      expect(done.length).toBeLessThanOrEqual(1)
      expect(town.eco.stock.木材 - before).toBe(
        done.reduce(
          (a, m) => a + m.cargo.filter((c) => c.good === '木材').reduce((n, c) => n + c.amount, 0),
          0,
        ),
      )
      if (done.length) {
        expect(updating).toBe(true)
        receipts.push(done[0].person)
      }
      if (beat === 12) {
        expect(early.traffic!.start).toBe(12)
        expect(m.traffic!.joined).toBe(12)
        expect(m.traffic!.rank).toBe(1)
        expect(m.status).toBe('在途')
        const p = town.people.alive.find((p) => p.id === m.person)!,
          plan = cityPlan(w, town)
        const a = citizenMotion(w, town, plan, p, beat + 0.55),
          b = citizenMotion(w, town, plan, p, beat + 0.9)
        expect([a.x, a.y, a.moving]).toEqual([b.x, b.y, false])
        expect(a.label).toContain('仓门排队')
        expect(a.cargo).toEqual(m.cargo)
      }
    }
    expect(receipts).toEqual(
      [...all].sort((a, b) => a.traffic!.gate - b.traffic!.gate || a.person - b.person).map((m) => m.person),
    )
    expect(m.traffic!.done).toBe(14)
    expect(town.eco.stock.木材 - startStock).toBe(4)
  })

  it('排头缺席或空手的搬运人不占卸货位', () => {
    const w = start()
    advancePhase(w, 11)
    const town = w.towns[0],
      all = w.landUse!.filter((t) => t.town === 0).flatMap((t) => t.crew ?? [])
    const first = all.find((m) => m.person === 32)!,
      next = all.find((m) => m.person === 768)!
    town.people.alive = town.people.alive.filter((p) => p.id !== first.person)
    advancePhase(w, 12)
    expect(first.traffic!.lost).toBe(true)
    expect(first.status).toBe('取消')
    expect(next.traffic!.start).toBe(12)
    const spare = all.find((m) => m.person === 224)!
    spare.cargo = []
    spare.traffic!.empty = true
    advancePhase(w, 13)
    expect(spare.status).toBe('取消')
    expect(spare.traffic!.start).toBeUndefined()
    // The occupant leaves during unloading; the next physically present load
    // receives the door immediately, without transferring the departed load.
    const head=all.find(m=>m.traffic?.start===13)!, amount=town.eco.stock.木材
    town.people.alive=town.people.alive.filter(p=>p.id!==head.person)
    w.flow!.phase=14; advanceCarriers(w,14)
    expect(head.traffic!.lost).toBe(true)
    expect(head.traffic!.done).toBeUndefined()
    expect(town.eco.stock.木材).toBe(amount)
    expect(all.some(m=>m.traffic?.start===14)).toBe(true)
  })

  it('万人旧货不会在换季时丢失或重派，队列位置和读档一致', () => {
    const fixture = new URL('../../scenarios/2.8/03-万人仓门跨季-79968.json', import.meta.url)
    const w = replay(JSON.parse(readFileSync(fixture, 'utf8')))
    const town = w.towns[0],
      person = town.people.alive.find((p) => p.id === 79968)!,
      plan = cityPlan(w, town)
    const task = w.landUse!.find((t) => t.crew?.some((c) => c.person === person.id))!
    const m = task.crew!.find((c) => c.person === person.id)!
    const slot = m.traffic!.rank!
    expect(slot).toBeGreaterThan(0)
    const line=w.landUse!.filter(t=>t.town===0).flatMap(t=>t.crew??[])
      .filter(m=>m.status==='在途' && m.traffic?.rank!==undefined).sort((a,b)=>a.traffic!.rank!-b.traffic!.rank!)
    const spots=line.map(m=>citizenMotion(w,town,plan,town.people.alive.find(p=>p.id===m.person)!,23.85))
    expect(spots.length).toBeGreaterThan(5)
    for(let i=1;i<spots.length;i++) expect(Math.hypot(spots[i].x-spots[i-1].x,spots[i].y-spots[i-1].y)).toBeGreaterThan(0.10)
    advancePhase(w, 24)
    const a = citizenMotion(w, town, plan, person, 24)
    advancePhase(w, 0)
    const b = citizenMotion(w, town, cityPlan(w, town), person, 0)
    expect([a.x, a.y]).toEqual([b.x, b.y])
    expect(w.landUse!.filter((t) => t.crew?.some((c) => c.person === person.id))).toHaveLength(1)
    expect(busyCarriers(w, town.id, 0).has(person.id)).toBe(true)
    const saved = encode(w),
      copy = replay(saved)
    advancePhase(w, 6)
    advancePhase(copy, 6)
    expect(encode(copy).digest).toBe(encode(w).digest)
    expect(m.traffic!.start).toBe(29)
    expect(m.traffic!.done).toBe(30)
    expect(m.status).toBe('已交')
    const once=encode(w).digest
    advanceCarriers(w,6)
    expect(encode(w).digest).toBe(once)
    const layout = cityPlan(w, town)
    const returned = m.schedule!.home - 24
    advancePhase(w, Math.floor(returned))
    const approaching = citizenMotion(w, town, layout, person, returned - 0.00001)
    const atHome = citizenMotion(w, town, layout, person, returned)
    expect(approaching.label).toBe('交货后回家')
    expect(Math.hypot(approaching.x - atHome.x, approaching.y - atHome.y)).toBeLessThan(0.001)
    for (let phase = Math.ceil(returned); phase <= 23; phase++) {
      advancePhase(w, phase)
      const pose = citizenMotion(w, town, layout, person, phase)
      expect([pose.x, pose.y, pose.label]).toEqual([atHome.home.x, atHome.home.y, '在家'])
    }
  }, 20000)
})
