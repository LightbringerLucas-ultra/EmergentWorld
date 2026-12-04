import { it, expect, vi } from 'vitest'
import { create } from '../core'
import type { Dispute } from '../core/social'
import type { Mission } from '../core/campaign'
import type { Project } from '../core/industry'
import { units, travelClock } from './processData'
import { processScene } from './processScene'
import { cityScene } from './cityScene'
import { cityPlan } from './cityPlan'
import { connection } from './diplomacy'
import { roundClock, scoreLine } from './roundArt'
import { colors } from './draw'
import type { C } from './draw'

vi.mock('./resident', () => ({ personSprite: () => {} }))
const ctx = new Proxy({} as C, { get: () => () => {} })
function setup() {
  const w = create()
  w.progressive = true
  const [a, b] = w.towns
  const k = a.x + a.y * w.map.width,
    route = [k, k + 1, k + w.map.width + 1, k + w.map.width + 2]
  const ids = [a, b].map((t) => t.people.alive.find((p) => p.age >= 64)!.id)
  const parties = ids.map((id, i) => ({ ids: [id], cursor: i + 1, morale: 98, supplies: 0 }))
  const clash = {
    id: 80,
    stage: '战事',
    sides: [
      { town: a.id, nation: 2, score: 41, hurt: [] },
      { town: b.id, nation: b.id, score: 31, hurt: [] },
    ],
    campaign: { phase: '交锋', sides: parties, route, round: 2 },
  } as unknown as Dispute
  const envoy = a.people.alive.find((p) => p.age >= 64 && p.id !== ids[0])!.id
  const mission = {
    id: 82,
    from: a.id,
    to: b.id,
    cursor: 0,
    envoy,
    phase: '出访',
    route,
    goal: '结盟',
  } as Mission
  return { w, a, b, ids, mission, clash }
}

it('只为相邻季的新回合冲锋一次。攻守和战果依真实回合，关闭动态不重复交手', () => {
  const { w, clash } = setup()
  w.society.cases = [clash]
  const clock = roundClock(),
    cm = clash.campaign!
  const at = (time: number, i = 0) => clock(w, time)(units(w)[i])
  expect(at(1)).toBeUndefined()
  expect(units(w)[0].hue).toBe(colors[2])
  expect(scoreLine(units(w)[0])).toBe('第2轮守 · 战果 41')
  w.tick++
  cm.round++
  clash.sides[0].score = 59
  expect(at(2)?.stride).toBe(0)
  expect(at(2.15)?.stride).toBeGreaterThan(0)
  expect(at(2.15, 1)?.stride).toBe(0)
  expect(at(2.7)?.stride).toBe(1)
  expect(at(3.3)!.stride).toBeLessThan(0.25)
  expect(at(4)).toBeUndefined()
  expect(scoreLine(units(w)[0])).toBe('第3轮攻 · 战果 59')
  w.tick++
  cm.round++
  expect(at(0)).toBeUndefined()
  expect(at(4.2)).toBeUndefined()
  w.tick++
  cm.round++
  cm.phase = '重建'
  expect(at(5)?.stride).toBe(0)
  expect(at(5.7)?.stride).toBe(1)
  expect(scoreLine(units(w)[0])).toBe('停战 · 战果 59')
  w.tick--
  cm.round--
  expect(at(6)).toBeUndefined()
})

it('交锋焦点在双方之间，近景和远景都能点两军；回乡前不在本城重复露脸', () => {
  const { w, clash, a, b, ids } = setup()
  w.society.cases = [clash]
  const scene = processScene(),
    city = cityScene()
  const [left, right] = units(w)
  const frozen = JSON.stringify(w)
  expect(scene.center(w, left.target, 0)?.q).toEqual({ x: a.x + 1, y: a.y + 0.5 })
  for (const px of [190, 2]) {
    const project = (x: number, y: number) => ({ x: 200 + (x - a.x - 1) * px, y: 230 + (y - a.y - 0.5) * px })
    scene.draw(ctx, w, project, px, 400, 450, 0, left.target, [])
    const hit = new Set<number>()
    for (let x = 0; x < 400; x += 5)
      for (let y = 0; y < 450; y += 5) {
        const u = scene.hit(x, y)
        if (u) hit.add(u.target.town)
      }
    expect(hit).toEqual(new Set([a.id, b.id]))
  }
  city.sync(w)
  expect(city.position(a, { person: ids[0] })).toBeUndefined()
  expect(JSON.stringify(w)).toBe(frozen)
  clash.campaign!.phase = '重建'
  clash.campaign!.sides[0].ids = []
  w.tick++
  city.sync(w)
  expect(city.position(a, { person: ids[0] })).toBeDefined()
  expect(city.position(b, { person: ids[1] })).toBeUndefined()
  expect(scene.center(w, left.target, 0)).toBeUndefined()
  expect(scene.center(w, right.target, 0)?.u.phase).toBe('返乡')
})

it('使团沿原路线过弯和返程，减弱动态到实际格，使命结束停止追踪', () => {
  const { a, w, mission } = setup()
  w.society.missions = [mission]
  const clock = travelClock(),
    scene = processScene(),
    target = units(w)[0].target
  const q = (now: number) => clock(w, now)(units(w)[0]).q
  expect(q(1)).toEqual({ x: a.x, y: a.y })
  w.tick++
  mission.cursor = 2
  q(2)
  expect(q(2.09).y).toBe(a.y)
  expect(q(2.27).x).toBe(a.x + 1)
  expect(q(0)).toEqual({ x: a.x + 1, y: a.y + 1 })
  mission.phase = '返程'
  mission.cursor = 0
  w.tick++
  q(3)
  expect(q(3.09).x).toBe(a.x + 1)
  expect(q(3.27).y).toBe(a.y)
  expect(scene.center(w, target, 0)?.q).toEqual(q(0))
  mission.phase = '结束'
  w.tick++
  expect(scene.center(w, target, 0)).toBeUndefined()
})

it('未验收的仓库与道路只有工地，不可穿行。验收后自动定位下一块', () => {
  const { w, a } = setup(),
    scene = processScene()
  const c = w.industry.cities[a.id]
  c.warehouse = -1
  c.sites = []
  c.road = []
  c.project = {
    sites: [
      { tile: 22, type: '仓库', cost: 2, work: 3, need: 6 },
      { tile: 31, type: '道路', cost: 1, work: 0, need: 2 },
    ],
    stage: '施工',
    pause: '',
  } as Project
  const plan = cityPlan(w, a),
    unit = units(w)[0]
  expect(unit.fraction).toBe(0.5)
  expect(plan.lots.filter((v) => v.site === 10)).toMatchObject([{ pending: true, parcel: 22 }])
  expect(plan.open.some((i) => Math.abs(plan.pts[i].x) < 0.2 && Math.abs(plan.pts[i].y) < 0.18)).toBe(false)
  expect(scene.center(w, unit.target, 0)?.q).toEqual({ x: a.x, y: a.y - 0.5 })
  scene.draw(
    ctx,
    w,
    (x, y) => ({ x: 200 + (x - a.x) * 140, y: 200 + (y - a.y) * 140 }),
    140,
    400,
    400,
    0,
    null,
    [],
  )
  expect(scene.hit(200, 200)?.target.id).toBe(31)
  expect(scene.hit(200, 130)?.target.id).toBe(22)
  c.warehouse = 22
  c.project.sites.shift()
  c.sites.push({ type: '仓库', tile: 22, builder: 1, cost: 2, tick: ++w.tick })
  expect(cityPlan(w, a).lots.filter((v) => v.site === 10)).toMatchObject([{ pending: false, parcel: 22 }])
  expect(scene.center(w, unit.target, 0)?.u.target.id).toBe(31)
  delete c.project
  w.tick++
  expect(scene.center(w, unit.target, 0)).toBeUndefined()
})

it('新世界正式缔盟后才画盟线；旧规则仍按好感判定且无队伍', () => {
  const { w, a, b, mission } = setup()
  a.polity.relations[b.id] = 90
  w.society.allies = []
  expect(connection(a, b, 0, w)?.kind).not.toBe('allied')
  w.society.allies.push({ since: 1, nations: [a.id, b.id], id: 21 })
  expect(connection(a, b, 0, w)?.kind).toBe('allied')
  w.society.allies = []
  w.society.missions = [mission]
  delete w.progressive
  expect(units(w)).toHaveLength(0)
  expect(connection(a, b, 0, w)?.kind).toBe('allied')
})
