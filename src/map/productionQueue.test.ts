import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { advancePhase, replay } from '../core'
import { encode } from '../core/rules'
import { cityPlan } from './cityPlan'
import { citizenScene } from './citizenScene'

it('云汀首茬沿实路走到仓门，在原料搬运者身后站定，依次补位，卸毕才收粮', () => {
  const file = new URL('../../scenarios/2.9/04-云汀梯田首茬.json', import.meta.url)
  const w = replay(JSON.parse(readFileSync(file, 'utf8')))
  const town = w.towns[0], line = town.eco.lines!.find(l => l.kind === '梯田')!
  expect(line.person).toBe(160)
  const plan = cityPlan(w, town)
  const scene = citizenScene(() => plan)
  const pose = (u:number, id = 160) => {
    const at = scene.at(w, id, u)
    if (!at) throw Error('跟人图层没有居民 #'+id)
    return at
  }
  const gap = (a: {x:number;y:number}, b: {x:number;y:number}) => Math.hypot(a.x-b.x,a.y-b.y)

  advancePhase(w, 11)
  expect(line.stage).toBe('送仓')
  expect(line.cargo).toEqual({粮食:13})
  expect(gap(pose(11),pose(11.5))).toBeGreaterThan(0.01)
  advancePhase(w, 13)
  let edge = pose(14)
  const held: {x:number;y:number}[] = []
  for (const phase of [14, 15, 16]) {
    advancePhase(w,phase)
    expect(gap(edge,pose(phase))).toBeLessThan(0.0001)
    expect(line.rank).toBe(16-phase)
    expect(line.lastDelivered).toBeUndefined()
    expect(line.cargo.粮食).toBe(13)
    const settled = pose(phase+0.6)
    expect(gap(pose(phase+0.12),settled)).toBeGreaterThan(0.01)
    expect(gap(settled,pose(phase+0.92))).toBeLessThan(0.0001)
    const stamp = encode(w).digest
    expect(pose(phase+0.6)).toEqual(settled)
    expect(encode(w).digest).toBe(stamp)
    if (line.rank) {
      const earlier = w.landUse!.filter(r=>r.town===town.id).flatMap(r=>r.crew??[])
        .filter(m=>m.status==='在途' && m.traffic?.rank!==undefined && m.traffic.rank<line.rank!)
      expect(earlier.length).toBe(line.rank)
      for(const other of earlier) expect(gap(settled,pose(phase+0.6,other.person))).toBeGreaterThan(0.09)
    }
    held.push(settled)
    edge = pose(phase+1)
  }
  expect(gap(held[0],held[1])).toBeGreaterThan(0.1)
  expect(gap(held[1],held[2])).toBeGreaterThan(0.1)
  const delayed = replay(encode(w))
  const heldShipment = delayed.towns[0].eco.lines!.find(l=>l.kind==='梯田')!
  heldShipment.until++ // Otherwise identical economy, this one hand stays loaded for an extra beat.
  advancePhase(w,17)
  advancePhase(delayed,17)
  expect(gap(edge,pose(17))).toBeLessThan(0.0001)
  expect(line.stage).toBe('回家')
  expect(line.cargo).toEqual({})
  expect(heldShipment.cargo.粮食).toBe(13)
  expect(town.food - delayed.towns[0].food).toBe(13)
})

