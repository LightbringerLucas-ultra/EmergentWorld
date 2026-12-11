import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { advancePhase, create, intervene, replay, step } from './src/core'
import { defaults, encode } from './src/core/rules'
import samples from './src/samples.json'

const dir = resolve(process.argv[2] ?? 'scenarios/2.9')
mkdirSync(dir, { recursive: true })
function save(name: string, w: ReturnType<typeof create>) {
  const file = encode(w)
  const restored = replay(JSON.parse(JSON.stringify(file)))
  if (encode(restored).digest !== file.digest) throw Error('重演校验不符：' + name)
  writeFileSync(resolve(dir, name + '.json'), JSON.stringify(file, null, 2) + '\n', 'utf8')
  console.log(name, w.tick, w.flow?.phase, file.digest)
}
const farm = create('AURORA-01', { ...defaults, flow: true, transitions: true })
while (farm.tick < 9) step(farm)
advancePhase(farm, 12)
save('03-云汀初学耕作', farm)
while (farm.tick < 11 || farm.flow!.phase < 24) advancePhase(farm, 24)
advancePhase(farm, 2)
const plot = farm.towns[0].eco.lines?.find((l) => l.kind === '梯田')
if (!plot?.built || plot.stage !== '运料') throw Error('梯田首茬场景已变化')
save('04-云汀梯田首茬', farm)

const machines = create('AURORA-01', { ...defaults, flow: true, transitions: true })
while (!machines.towns.some((t) => t.eco.tech.机械生命 !== undefined) && machines.tick < 400) step(machines)
for (let i = 0; i < 50; i++) {
  advancePhase(machines, 2)
  const workshop = machines.towns.find(
    (t) =>
      t.machines === 0 && t.eco.lines?.some((l) => l.kind === '机体装配线' && l.built && l.stage === '运料'),
  )
  if (workshop) {
    save('07-首台机体从装配到验收', machines)
    break
  }
  advancePhase(machines, 24)
  if (i === 49) throw Error('未能定位首台机体的真实装配工单')
}
const town = replay(samples['星际移民'])
intervene(town, { town: 0, power: '启用战役与工艺转型' })
for (let i = 0; i < 12; i++) {
  advancePhase(town, 2)
  const active = town.towns.find((t) =>
    t.eco.lines?.some((l) => l.kind === '循环工场' && l.built && l.stage === '运料'),
  )
  if (active) {
    save('05-工艺转产与弃渣复用', town)
    break
  }
  advancePhase(town, 24)
  if (i === 11) throw Error('没有找到实际弃渣回收班次')
}
