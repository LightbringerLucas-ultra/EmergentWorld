import { create, step } from './src/core'
import { designs } from './src/core/productionLines'
import { defaults, maxTick } from './src/core/rules'
import { eras } from './src/core/types'

type Milestone = { season: number; townId: number; town: string }

function integer(value: string, name: string, min: number, max: number) {
  const number = Number(value)
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(number) || number < min || number > max) {
    throw Error(name + '须为 ' + min + ' 至 ' + max + ' 之间的整数')
  }
  return number
}

function run(args: string[]) {
  const community = args[3] === '--community'
  if (args.length !== (community ? 4 : 3)) throw Error('用法：npx tsx bench-transition-history.ts <seed> <start> <seasons> [--community]')
  const [seed, population, duration] = args
  if (!seed.trim() || seed.length > 64) throw Error('种子需为 1 至 64 个字符，且不能仅含空格')
  const start = integer(population, '初始人口', 40, 10000)
  if (start % 4) throw Error('初始人口须为 4 的倍数，以便分配到四个起始聚落')
  const seasons = integer(duration, '季数', 1, maxTick)
  const limit = start <= defaults.limit ? defaults.limit : 10000
  const world = create(seed, { ...defaults, start, limit, flow: true, transitions: true, community })
  const firstEra: Record<string, Milestone | null> = Object.fromEntries(eras.map(era => [era, null]))
  const firstDelivery: Record<string, Milestone | null> =
    Object.fromEntries(designs.map(design => [design.kind, null]))
  let firstAssembly: Milestone | null = null
  let firstActiveMachine: Milestone | null = null

  // Read the opening world at season zero, then each season after all 24 beats.
  for (let season = 0; season <= seasons; season++) {
    if (season) step(world)
    for (const town of world.towns) {
      if (!town.pop) continue
      const at = { season: world.tick, townId: town.id, town: town.name }
      firstEra[eras[town.era]] ??= at
      if (town.eco.assembled > 0) firstAssembly ??= at
      if (town.eco.active > 0) firstActiveMachine ??= at
      for (const line of town.eco.lines ?? []) {
        if (line.delivered > 0) firstDelivery[line.kind] ??= at
      }
    }
  }

  return {
    seed, start, limit, seasons,
    firstEra, firstDelivery, firstAssembly, firstActiveMachine,
    ...(community ? { rules: '2.10', studies: world.towns.flatMap(t => (t.eco.lines ?? []).filter(l => l.school).map(l => ({
      town: t.name, line: l.kind, learner: l.school!.student, mentor: l.school!.teacher,
      qualified: l.school!.qualified, firstReceipt: l.school!.firstReceipt, stage: l.school!.stage, status: l.school!.result,
    }))) } : {}),
    towns: world.towns.map(t => ({
      id: t.id, name: t.name, population: t.pop, era: eras[t.era],
      deliveredBatches: Object.fromEntries((t.eco.lines ?? []).map(l => [l.kind, l.delivered])),
      assembledTotal: t.eco.assembled, machines: t.machines, activeMachines: t.eco.active,
    })),
  }
}

try {
  console.log(JSON.stringify(run(process.argv.slice(2)), null, 2))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
