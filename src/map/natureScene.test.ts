import { expect, it, vi } from 'vitest'
import { create, step } from '../core'
import { defaults } from '../core/rules'
import { natureScene } from './natureScene'
import { active, motion } from './natureTrace'
import { location } from './travel'
import type { C } from './draw'

vi.mock('./resident', () => ({ personSprite: () => {} }))
const c = new Proxy({} as C, { get: () => () => {} })
function world() {
  const w = create('AURORA-01', { ...defaults, living: true })
  step(w)
  return w
}

it('真实第一季的作业轨迹都能重播，终点是账本地块，回程交付原城，全程只读', () => {
  const w = world(),
    scene = natureScene(),
    snap = JSON.stringify(w)
  const list = active(w)
  for (const kind of ['采矿', '伐木', '捕鱼']) {
    const a = list.find((entry) => entry.log.kind === kind)!
    const { id, amount, unit, tile, town } = a.log
    const t = w.towns[town]
    expect(scene.center(w, id, 0.51)).toEqual(location(tile, w.map.width))
    expect(scene.center(w, id, 0.96)).toEqual({ x: t.x, y: t.y })
    const at = (p: number) => {
      const q = scene.center(w, id, p)!
      scene.draw(
        c,
        w,
        (x, y) => ({ x: 320 + (x - q.x) * 125, y: 240 + (y - q.y) * 125 }),
        125,
        640,
        480,
        p,
        id,
      )
      return scene.hit(320, 240)
    }
    for (const p of [0.5, 0.8, 0.5, 1]) {
      expect(at(p)?.title).toContain(amount + ' ' + unit)
      expect(at(p)?.target).toBe(id)
    }
    const actor = a.representative!
    expect(scene.away(w, 0.45).has(actor.id)).toBe(true)
    expect(scene.away(w, 0.45, new Set([actor.id])).has(actor.id)).toBe(false)
  }
  expect(scene.away(w, 1).size).toBe(0)
  expect(JSON.stringify(w)).toBe(snap)
})

it('船在岸外下水，载鱼原路靠岸，海贸继续交付彼岸而非返城', () => {
  const w = world()
  const a = active(w).find((v) => v.log.kind === '捕鱼')!
  const n = a.points.length - 1,
    quay = a.dockIndex,
    midpoint = (quay + 1) / n
  expect(a.water[quay]).toBe(false)
  expect(motion(a, 0.28 * midpoint).sailing).toBe(true)
  expect(motion(a, 0.68 + 0.28 * (1 - midpoint))).toMatchObject({ sailing: true, loaded: true })
  expect(motion(a, 0.68 + 0.28 * (1 - quay / n)).sailing).toBe(false)
  const trade = { ...a, log: { ...a.log, kind: '海贸' as const } }
  expect(motion(trade, 0.81).step).toBeGreaterThan(motion(trade, 0.43).step)
  expect(motion(trade, 1).q).toEqual(trade.points.at(-1))
})

it('旅团、重复代表、离世者不产生分身。旧季或无记录时清除活动', () => {
  const w = world(),
    a = w.landUse!.find((e) => e.person != null)!
  const scene = natureScene()
  w.landUse = [a, { ...a, id: 'copy' }, { ...a, id: 'trip', trip: 8, route: [a.tile] }]
  expect(active(w).filter((v) => v.representative)).toHaveLength(1)
  expect(scene.away(w, 0.4)).toEqual(new Set([a.person!]))
  const town = w.towns[a.town]
  town.people.alive = town.people.alive.filter((p) => p.id !== a.person)
  w.landUse = w.landUse.slice()
  expect(scene.away(w, 0.4)).toEqual(new Set())
  expect(scene.center(w, 'trip', 0.12)).toEqual(location(a.tile, w.map.width))
  w.tick++
  expect(scene.center(w, a.id, 0.4)).toBeUndefined()
  delete w.landUse
  expect(active(w)).toEqual([])
})

it('总览只画稀疏的现场图标，避开已有标签；点按命中原始收据', () => {
  const w = world(),
    scene = natureScene()
  const a = w.landUse![0]
  w.landUse = [a]
  const project = () => ({ x: 200, y: 200 })
  scene.draw(c, w, project, 3, 400, 400, 1, null, [{ x: 185, y: 185, w: 40, h: 40 }])
  expect(scene.hit(200, 200)).toBeUndefined()
  scene.draw(c, w, project, 3, 400, 400, 1)
  expect(scene.hit(200, 200)?.target).toBe(a.id)
  w.tick++
  scene.draw(c, w, project, 3, 400, 400, 1)
  expect(scene.hit(200, 200)).toBeUndefined()
})
