// Reproduce the town and pedestrian checks without a browser or a save file.
// Run with "node --import tsx bench-streets.ts" from the repository root.
import { strict as assert } from 'node:assert'
import { advancePhase, create, replay, step, type World } from './src/core'
import { defaults, encode } from './src/core/rules'
import { homeAt } from './src/core/homeGeometry'
import { exitTurns } from './src/core/streetExits'
import { sumGold, sumMoney } from './src/core/household'
import { adjacent, freightRoute, streetRoute } from './src/core/streetNetwork'
import { cityPlan, water } from './src/map/cityPlan'
import { citizenMotion } from './src/map/citizenMotion'

const options = { ...defaults, flow: true, urban: true }
const seeds = ['AURORA-01', 'RIVER-02', 'G003', 'G004', 'G005', 'G006', 'G007', 'G008', 'G009', 'G010']
const layouts = new Set<string>()
const totals = { towns: 0, detours: 0, roads: 0, houses: 0, renewals: 0, docks: 0, trips: 0, samples: 0, near: 0 }

function verify(w: World, copper: number, gold: number) {
  assert.equal(sumMoney(w), copper)
  assert.equal(sumGold(w), gold)
  for (const t of w.towns) {
    assert.equal(t.pop, t.people.alive.length)
    const c = w.industry.cities[t.id], u = c?.urban
    if (!u) continue
    const plots = [...c.sites.map(s => s.tile), u.yard, u.square].filter(i => i >= 0)
    assert.equal(plots.length, new Set(plots).size)
    for (const s of c.sites) {
      assert(s.tile >= 0 && s.tile < 63)
      if (s.type !== '道路') assert(c.road.some(k => adjacent(k).includes(s.tile)))
    }
    const housed = u.rooms.flatMap(r => r.occupants)
    assert.equal(housed.length, new Set(housed).size)
    if (c.project) assert(c.project.paid <= c.project.cost)
    if (c.warehouse < 0 || c.block >= 0) continue
    assert(freightRoute(c).length)
    if (w.tick % 10 === 0) {
      for (const start of c.road) {
        assert.deepEqual(freightRoute(c, start), streetRoute(c.road, start, u.trunk.at(-1)))
      }
    }
  }
}

function sample(w: World) {
  for (const t of w.towns.slice(0, 4)) {
    const g = cityPlan(w, t), turns = exitTurns(t, w.tick)
    const buildings = g.lots.filter(l => !l.tree && l.kind !== '道路' && l.use !== '装卸' && l.use !== '码头')
    const dock = g.lots.find(l => l.use === '码头')
    if (dock) {
      if (w.tick === 400) totals.docks++
      assert(!g.lots.some(l => l !== dock && !l.tree &&
        Math.abs(l.x - dock.x) < l.hx + dock.hx + .02 && Math.abs(l.y - dock.y) < l.hy + dock.hy + .02))
    }
    const field = g.field(g.nearest(g.hubs[10]))
    assert(!g.open.some(k => field[k] === 65535))
    for (const p of t.people.alive) {
      if (!turns.has(p.id)) continue
      totals.trips++
      const home = homeAt(w, t, p)
      for (let phase = 0; phase <= 16; phase += .25) {
        const a = citizenMotion(w, t, g, p, phase)
        assert(Number.isFinite(a.x + a.y))
        assert(a.home.x === home.x && a.home.y === home.y)
        if (Math.hypot(a.x - home.x, a.y - home.y) < .26) continue
        if (water(g.terrain(a.x, a.y)) && !g.paved(a.x, a.y))
          throw Error([w.seed, w.tick, t.name, p.id, phase, '进入未铺路水面'].join(' / '))
        if (buildings.some(l => Math.abs(a.x - l.x) < l.hx - .032 && Math.abs(a.y - l.y) < l.hy - .032))
          throw Error([w.seed, w.tick, t.name, p.id, phase, '进入建筑内部'].join(' / '))
        if (!a.moving) continue
        totals.samples++
        if (g.lanes![g.nearest(a)] <= 3) totals.near++
      }
    }
  }
}

for (const seed of seeds) {
  const w = create(seed, options), copper = sumMoney(w), gold = sumGold(w)
  for (const c of w.industry.cities) layouts.add(c.urban!.trunk.join(','))
  for (let i = 1; i <= 400; i++) {
    if ([16, 100, 200, 400].includes(i)) {
      advancePhase(w, 1)
      sample(w)
    }
    step(w)
    verify(w, copper, gold)
  }
  for (const c of w.industry.cities.slice(0, 4)) {
    const u = c.urban!
    totals.towns++
    totals.roads += c.road.length
    totals.houses += c.houses
    totals.renewals += u.rebuilt.length
    if (u.trunk.slice(1, -1).some(block => freightRoute({ ...c, block }).length)) totals.detours++
  }
  console.log(seed, encode(w).digest)
}
console.table({ ...totals, layouts: layouts.size, nearPercent: +(100 * totals.near / totals.samples).toFixed(2) })

if (process.argv.includes('--long')) {
  for (const [start, limit, end] of [[100, 1000, 2000], [10000, 10000, 128]] as const) {
    const w = create('AURORA-01', { ...options, start, limit })
    const copper = sumMoney(w), gold = sumGold(w)
    const advance = (target: number) => {
      while (w.tick < target) {
        step(w)
        verify(w, copper, gold)
      }
    }
    advance(end / 2)
    const restored = replay(JSON.parse(JSON.stringify(encode(w))))
    advance(end)
    while (restored.tick < end) step(restored)
    assert.deepEqual(encode(w), encode(restored))
    console.log({ start, limit, end, towns: w.towns.length, copper, gold, digest: encode(w).digest })
  }
}
