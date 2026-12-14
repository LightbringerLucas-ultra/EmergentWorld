import { expect, it, vi } from 'vitest'
import { advancePhase, create, intervene, replay, step, type World } from '../core'
import { defaults, encode } from '../core/rules'
import { crossingAt, isWater } from '../core/waterTravel'
import { fieldClock, fieldCrossing } from '../core/fieldCampaign'
import { processScene } from './processScene'
import { procession } from './procession'
import type { C } from './draw'
import type { XY } from './travel'

vi.mock('./resident', () => ({ personSprite: () => {}, pigment: {} }))
const canvas = new Proxy({} as C, {get: () => () => {}})
const time = (w: World, fraction = 0) => 1 + ((w.tick - 1) * 24 + w.flow!.phase + fraction) * 0.65
const next = (w: World) => advancePhase(w, w.flow!.phase === 24 ? 0 : w.flow!.phase + 1)
const project = (center: XY) => (x: number, y: number) => ({x: 400 + (x - center.x) * 340, y: 300 + (y - center.y) * 340})
const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)
function start() {
  return create('AURORA-01', { ...defaults, flow: true, seasons: true })
}

it('同船多户依次上船，乘客坐标、点选、跟拍和读档一致，换季与下船无断帧', () => {
  const w = start(), scene = procession()
  const crew = () => w.trips.find(t => t.boat && t.people.length > 1 && t.route.some(k => w.map.tiles[k] < 2))
  while (w.tick < 350 && !crew()) step(w)
  const party = crew()!
  expect(party).toBeDefined()
  const people = party.people.map(p => p.id), seen = new Set<string>()
  let worst = 0, tested = false, stored = false, checked = 0
  const point = (id: number, u = 0) => scene.follow(w, id, time(w, u))
  for (let i = 0; i < 480 && w.trips.includes(party); i++) {
    const before = people.map(id => point(id, w.flow!.phase === 24 ? 0 : 0.999999))
    next(w)
    if (!w.trips.includes(party)) break
    const crossing = crossingAt(w, party)
    for (const [j, p] of before.entries()) {
      const q = point(people[j])
      if (p && q) {
        worst = Math.max(worst, distance(p, q))
        checked++
      }
    }
    if (!crossing) continue
    seen.add(crossing.stage)
    const actor = point(people[0])!
    const same = scene.follow(w, people[0], time(w))
    expect(actor).toEqual(same)
    scene.draw(canvas, w, project(actor), 340, 800, 600, time(w), party.id, people[0])
    if (crossing.stage === '登船' && !stored) {
      stored = true
      const saved = replay(encode(w))
      expect(scene.follow(saved, people[0], time(saved))).toEqual(actor)
    }
    if (crossing.stage === '航行' && !tested) {
      for (const p of party.people) {
        const q = point(p.id)!
        scene.draw(canvas, w, project(q), 340, 800, 600, time(w), null, p.id)
        expect(scene.hit(400, 300)?.person).toBe(p.id)
      }
      tested = true
    }
  }
  expect(checked).toBeGreaterThan(100)
  expect(worst).toBeLessThan(0.00005)
  expect(tested && stored).toBe(true)
  for (const name of ['备船', '登船', '离岸', '航行', '靠岸', '下船', '收船']) expect(seen.has(name)).toBe(true)
  expect(w.moves.some(m => m.departure === party.id)).toBe(true)
}, 30000)

it('出征中接到和谈，正在上船的具名成员完成当前渡口动作后折返，不跳到岸上', () => {
  const w = start(), scene = processScene()
  for (let i = 0; i < 12; i++) step(w)
  for (const power of ['争端','断交'] as const) intervene(w, {town: 0, target: 2, power})
  const c = w.society.cases.at(-1)!, cm = c.campaign!
  const phase = () => fieldClock(w, w.flow!.phase)
  const boarding = () => cm.field && ([0,1] as const).find(i => fieldCrossing(w, cm, i, phase())?.stage === '登船')
  for (let i = 0; i < 360 && boarding() === undefined; i++) next(w)
  const side = boarding()!
  expect(side).toBeDefined()
  expect(isWater(w.map, cm.route[cm.field!.battle])).toBe(false)
  const members = cm.sides[side].ids
  expect(members.length).toBeGreaterThan(0)
  const who = members[0]
  const at = (delta = 0) => scene.personAt(w, who, time(w, delta))
  const before = at()!
  intervene(w, { town: 0, target: 2, power: '和谈' })
  expect(at()).toEqual(before)
  let largest = 0, clear = false
  for (let i = 0; i < 400 && cm.field!.stage !== '已归'; i++) {
    const q = at(w.flow!.phase === 24 ? 0 : 0.999999)
    next(w)
    const p = at()
    if (q && p) largest = Math.max(largest, distance(p,q))
    if (!p) continue
    scene.draw(canvas, w, project(p), 340, 800, 600, time(w), null, [], false)
    if (cm.field!.stage === '撤回') clear = true
  }
  expect(largest).toBeLessThan(0.00005)
  expect(clear).toBe(true)
  expect(cm.field!.stage).toBe('已归')
  expect(c.flag).toBe(-1)
  expect(cm.sides.every(s => !s.ids.length)).toBe(true)
}, 30000)
