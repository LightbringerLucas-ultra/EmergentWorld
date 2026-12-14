// Run with node --import tsx bench-civic.ts from the repository root.
// The clock measures whole-season steps. The checks below run outside it.
import { strict as assert } from 'node:assert'
import { cpus, platform, release } from 'node:os'
import { create, replay, step, type World } from './src/core'
import { defaults, encode } from './src/core/rules'
import { sumMoney, sumGold } from './src/core/household'
import { civicLog, received } from './src/core/civic'
import { civicEvents, civicLinks } from './src/civicEvents'

const options = {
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

function inspect(w: World) {
  const mapped = civicEvents(w)
  assert.equal(new Set(mapped.map((e) => e.key)).size, mapped.length, '重复的公事编号')
  let links = 0
  for (const e of mapped) {
    assert(w.towns[e.town] && (e.other === undefined || w.towns[e.other]), '找不到城镇')
    assert(e.tick <= w.tick && e.phase >= 0 && e.phase <= 24)
    if (e.remote) assert.equal(e.town, w.orbit.port)
    if (e.voyage) assert(e.voyage.progress >= 0 && e.voyage.progress <= 1)
    if (e.steps !== undefined) assert(e.steps >= 0 && e.steps <= 4)
    if (e.stores) {
      const [a, b] = e.stores
      assert.equal(a.before + b.before, a.after + b.after, '调拨两端数量不符')
      for (const v of e.stores) assert(Math.min(v.before, v.after) >= 0)
    }
    if (e.options) {
      assert.equal(e.options.length, e.counts!.length)
      assert(e.winner !== undefined && e.winner >= 0 && e.winner < e.options.length)
    }
    for (const item of civicLinks(mapped, e)?.items ?? []) {
      assert.notEqual(item.key, e.key)
      assert.equal(!!item.remote, !!e.remote)
      if (e.kind !== '公投') assert.equal(item.town, e.town)
      links++
    }
  }
  const notes = civicLog(w)
  for (const row of notes) {
    assert(row.tick <= w.tick && row.tick > w.tick - 4)
    if (row.kind !== '口粮' || row.tick !== w.tick) continue
    let persons = 0,
      missed = 0
    for (let j = 0; j < row.roster.length; j += 2) {
      const n = row.roster[j + 1]
      assert(Number.isInteger(n) && n !== 0)
      persons += Math.abs(n)
      if (n < 0) missed -= n
    }
    assert.equal(persons, row.people)
    assert.equal(missed, row.missed)
    if (persons) assert.equal(received(row, row.roster[0]), row.roster[1] > 0)
  }
  return { links, rows: notes.length, bytes: Buffer.byteLength(JSON.stringify(notes)) }
}

console.log(process.version, platform(), release(), cpus()[0].model)
const rows = []
for (const seed of ['AURORA-01', 'RIVER-03', 'SUMMIT-19', 'SHORE-07', '百川入海']) {
  const w = create(seed, options)
  const gold = sumGold(w),
    copper = sumMoney(w)
  let bytes = 0,
    notes = 0,
    links = 0,
    ms = 0
  for (let i = 0; i < 400; i++) {
    const start = performance.now()
    step(w)
    ms += performance.now() - start
    const check = inspect(w)
    notes = Math.max(notes, check.rows)
    bytes = Math.max(bytes, check.bytes)
    links += check.links
    assert.equal(sumGold(w), gold)
    assert.equal(sumMoney(w), copper)
    for (const t of w.towns) assert.equal(t.pop, t.people.alive.length)
  }
  const data = encode(w)
  const next = replay(data)
  assert.deepEqual(civicEvents(next), civicEvents(w))
  assert.deepEqual(civicLog(next), civicLog(w))
  assert.deepEqual(encode(next), data)
  step(w)
  step(next)
  assert.deepEqual(encode(next), encode(w))
  assert.deepEqual(civicLog(next), civicLog(w))
  rows.push({
    seed,
    digest: data.digest,
    maxRows: notes,
    maxBytes: bytes,
    linkChecks: links,
    msPerSeason: +(ms / 400).toFixed(3),
    fileBytes: Buffer.byteLength(JSON.stringify(data)),
  })
  console.log(seed, data.digest)
}
console.table(rows)
