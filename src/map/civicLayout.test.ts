import { expect, it } from 'vitest'
import { maxTowns, type Town } from '../core/types'
import {
  boardSize,
  civicLayout,
  civicSpace,
  intersects,
  linkControl,
  localBoards,
  onLink,
  type CivicBox,
} from './civicLayout'
import { highlighted, type CivicEvent } from '../civicEvents'

const event = (town: number, site: CivicEvent['site'] = 10): CivicEvent => ({
  town,
  site,
  kind: '储备',
  topic: '民生',
  tick: 1,
  phase: 0,
  rank: 0,
  key: 'stores/' + town,
  label: '公仓 500 份',
  title: '城镇储粮',
  value: '',
  detail: '',
})
function inside(cards: CivicBox[], area: CivicBox) {
  for (const [i, b] of cards.entries()) {
    expect(b.x).toBeGreaterThanOrEqual(area.x)
    expect(b.y).toBeGreaterThanOrEqual(area.y)
    expect(b.x + b.w).toBeLessThanOrEqual(area.x + area.w)
    expect(b.y + b.h).toBeLessThanOrEqual(area.y + area.h)
    for (const s of cards.slice(i + 1)) expect(intersects(b, s)).toBe(false)
  }
}
it('密集聚落优先标出粮援的两端，标签避让控制区及其他城镇', () => {
  const towns = Array.from({ length: maxTowns }, (_, id) => ({ id }) as Town)
  const aid = { ...event(9), kind: '粮援' as const, label: '获援 12 份', key: '援助', other: 14, delta: 12 }
  const rows = [...towns.map((t) => event(t.id)), aid]
  for (const [width, height] of [
    [306, 497],
    [360, 680],
    [516, 422],
    [809, 575],
    [810, 421],
    [1262, 620],
    [1600, 910],
  ]) {
    const area = civicSpace(width, height)
    const offset = (id: number) => ({
      x: Math.round(area.x + area.w * (0.35 + (id % 4) * 0.1)),
      y: Math.round(area.y + area.h * (0.35 + Math.floor(id / 4) * 0.1)),
    })
    const result = civicLayout(towns, rows, aid, (t) => offset(t.id), width, height, 4)
    expect(result.length).toBe(towns.length)
    expect(result.slice(0, 2).map((m) => m.town)).toEqual([9, 14])
    expect(result.slice(0, 2).every((m) => m.box && m.linked)).toBe(true)
    expect(result[1].label).toBe('拨粮 12 份')
    const cards = result.flatMap((m) => (m.box ? [m.box] : []))
    inside(cards, area)
    for (const rect of cards)
      for (const m of result) {
        expect(intersects(rect, { x: m.anchor.x - 8, y: m.anchor.y - 8, w: 16, h: 16 })).toBe(false)
      }
  }
})
it('同城广场同季多件事不重叠，选中的活动优先，点了空城时不跳去另一城', () => {
  const site = event(2, 5)
  const rows = [1, 2, 3, 4].map((n) => ({ ...site, kind: '议政' as const, key: '议政/' + n, label: '表决 ' + n }))
  const nearby = { ...event(2, 2), kind: '公学' as const, label: '公学开课' }
  const area = civicSpace(1150, 627)
  const focus = rows[3]
  const sites = localBoards([...rows, nearby], 2, focus, (s) => ({ x: s === 2 ? 340 : 314, y: 266 }), area, 65)
  expect(sites).toHaveLength(2)
  expect(sites[0].events[0]).toBe(focus)
  expect(sites[0].events).toHaveLength(3)
  expect(sites[1].events).toEqual([nearby])
  expect(boardSize(sites, sites[0], 65) + boardSize(sites, sites[1], 65)).toBeLessThan(52)
  const cards = sites.flatMap((b) => (b.bounds ? [b.bounds] : []))
  expect(cards).toHaveLength(2)
  inside(cards, area)
  expect(highlighted(rows, { town: 4, topic: '全部', level: '城内' })).toBeUndefined()
})

it('城名给粮援的弧线和箭头让出空间，连线完整抵达栖霞', () => {
  const points = [
    { x: 365, y: 382 },
    { x: 539, y: 601 },
  ]
  const towns = points.map((p, id) => ({ id, ...p }) as Town)
  const aid = { ...event(1), kind: '粮援' as const, label: '获援 7 份', other: 0, delta: 7 }
  const marks = civicLayout(towns, [aid], aid, (t) => t, 1480, 746, 11)
  const control = linkControl(points[0], points[1])
  for (let i = 0; i <= 64; i++) {
    const p = onLink(points[0], control, points[1], i / 64)
    for (const m of marks) {
      expect(intersects(m.box!, { x: p.x - 3, y: p.y - 3, w: 6, h: 6 }, 2)).toBe(false)
    }
  }
})
