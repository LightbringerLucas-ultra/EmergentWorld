import type { Action, Town, World } from './core/types'
import { sampleRecipe } from './core/apprenticeship'
import { lineRequirements } from './core/productionLines'

export function SupplyGate({ world, town, good, apply }: {
  world: World; town: Town; good?: '草药' | '纤维'; apply: (action: Action) => void
}) {
  const pending = (town.eco.lines ?? []).filter(line => line.stage === '候料' &&
    (!good || lineRequirements(world, town, line)[good]))
  const now = (world.tick - 1) * 24 + (world.flow?.phase ?? 0)
  const learners = (town.eco.lines ?? []).filter(line => {
    const school = line.school
    if (school?.stage !== '领样' || !school.studentLeg || school.studentLeg.end > now) return false
    const recipe = sampleRecipe(line.kind)
    return (good ? [good] : ['草药', '纤维'] as const)
      .some(g => (recipe[g] ?? 0) > town.eco.stock[g])
  })
  const toggle = town.eco.receivingPaused ? '恢复收货' : '暂缓收货'
  const raw = (world.landUse ?? []).filter(a => a.town === town.id)
    .flatMap(a => a.crew ?? []).filter(m => m.status === '在途' && m.traffic?.joined !== undefined)
  return <div className="supply-gate">
    <p>{town.name}公仓 · {town.eco.receivingPaused ? '暂缓收货' : '收货中'} · {raw.length} 名原料搬运者在门前</p>
    {good && <p>{good}实存 {town.eco.stock[good]} 份</p>}
    {pending.map(line => <p key={line.kind}>{line.kind} · 居民 #{line.person} · {line.reason}</p>)}
    {learners.map(line => <p key={line.kind + '-学徒'}>{line.kind} · 学徒 #{line.school!.student} · {line.school!.result}</p>)}
    <button type="button" onClick={() => apply({ town: town.id, power: toggle })}>{toggle}</button>
  </div>
}
