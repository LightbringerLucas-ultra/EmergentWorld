import { create, step, replay, intervene } from './src/core'
import { encode, defaults } from './src/core/rules'
import { sumMoney, sumGold } from './src/core/household'
import { writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { deepStrictEqual, strictEqual } from 'node:assert'
import { cpus } from 'node:os'

const fresh = (rivalry = false) => create('AURORA-01', { ...defaults, progressive: true, rivalry })
const path = process.argv[2]
function output(name: string, w: ReturnType<typeof fresh>) {
  const record = encode(w)
  const bytes = JSON.stringify(record)
  deepStrictEqual(encode(replay(JSON.parse(bytes))), record)
  if (path && existsSync(path)) writeFileSync(join(path, name + '.json'), bytes)
  console.log(name, w.tick, record.digest)
}
function until(w: ReturnType<typeof fresh>, ready: () => boolean) {
  while (!ready() && w.tick < 4000) step(w)
  if (!ready()) throw Error('未出现目标')
}
if (path === '--bench') {
  console.log(process.version, cpus()[0].model, 'AURORA-01 10000 progressive rivalry')
  const w = create('AURORA-01', { ...defaults, start: 10000, limit: 10000, progressive: true, rivalry: true })
  const gold = sumGold(w),
    copper = sumMoney(w)
  const start = performance.now()
  for (let i = 0; i < 4000; i++) step(w)
  const ms = Math.round(performance.now() - start)
  strictEqual(sumGold(w), gold)
  strictEqual(sumMoney(w), copper)
  const record = encode(w)
  deepStrictEqual(encode(replay(record)), record)
  console.log(
    JSON.stringify({
      ms,
      tick: w.tick,
      digest: record.digest,
      rounds: w.history.filter((e) => e.kind === '交锋').length,
      gold,
      copper,
      verified: true,
    }),
  )
} else {
  const w = fresh()
  until(w, () => w.industry.cities[0].project?.stage === '施工')
  output('云汀主街施工', w)
  until(w, () => w.trips.some((r) => r.mode === '渡海' && r.food < r.people.length))
  output('海上缺粮', w)
  until(w, () => !!w.plans?.some((p) => p.kind === '公投' && p.end === undefined))
  output('独立公示', w)
  const v = fresh()
  intervene(v, { town: 0, power: '结盟', target: 2 })
  until(v, () => v.society.missions?.[0].phase === '磋商')
  output('两国磋商', v)
  const z = fresh(true)
  until(z, () => z.society.cases.some((c) => c.campaign?.phase === '交锋'))
  output('资源争夺交锋前', z)
}
