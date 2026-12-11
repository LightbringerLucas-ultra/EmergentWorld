import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { advancePhase, create, intervene, replay, step, type World } from './src/core'
import { defaults, encode } from './src/core/rules'

const path = resolve('docs/observations/橡林-本地守军守住.json')
const world = create('橡林', { ...defaults, start: 100, flow: true, transitions: true, community: true })
for (let season = 0; season < 12; season++) step(world)
for (const power of ['争端', '断交'] as const) intervene(world, { power, town: 0, target: 2 })

function next(w: World) {
  const phase = w.flow!.phase
  advancePhase(w, phase === 24 ? 0 : phase + 1)
}
const conflict = world.society.cases.at(-1)!
for (let beat = 0; beat < 500 && !conflict.campaign?.field?.street; beat++) next(world)
assert.ok(conflict.campaign?.field?.street, '未抵达城门')
assert.deepEqual([world.tick, world.flow!.phase], [19, 2])
assert.equal(conflict.campaign.field.street.strikes.length, 0)
const opening = encode(world)
assert.deepEqual(opening.actions.map(a => a.power), ['争端', '断交'])

function finish(w: World) {
  const dispute = w.society.cases.at(-1)!
  const field = dispute.campaign!.field!
  const street = field.street!
  const town = w.towns[street.town]
  const nation = town.polity.nation
  for (let beat = 0; beat < 240 && street.closed === undefined; beat++) next(w)
  assert.deepEqual([street.stage, field.stage, w.tick, w.flow!.phase], ['守住', '撤回', 20, 15])
  assert.deepEqual([street.reserve, street.meals, dispute.transfer, dispute.flag], [0, 0, 0, -1])
  assert.equal(town.polity.nation, nation)
  assert.deepEqual(street.contact, { clock: 471, attack: [768], defend: [258, 354, 642] })
  const ruins = w.industry.cities[town.id].warSites?.filter(site => site.ruined)
  assert.deepEqual(ruins?.map(site => [site.kind, site.tile, site.damage]), [['工坊', 20, 3], ['仓库', 24, 3]])
  return encode(w)
}

const expected = finish(world)
const restored = replay(opening)
assert.deepEqual(encode(restored), opening)
assert.deepEqual(finish(restored), expected)

mkdirSync(resolve('docs/observations'), { recursive: true })
writeFileSync(path, JSON.stringify(opening, null, 2) + '\n', 'utf8')
const imported = replay(JSON.parse(readFileSync(path, 'utf8')))
assert.deepEqual(encode(imported), opening)
assert.deepEqual(finish(imported), expected)
console.log('橡林抵城', opening.tick, opening.phase, opening.digest, '→ 守住', expected.tick, expected.phase, expected.digest)

