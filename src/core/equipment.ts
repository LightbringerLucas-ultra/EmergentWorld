import type { Job, Town } from './types'
import type { LineKind, ProductionLine } from './productionLines'

type Materials = ProductionLine['cargo']
type Kit = {
  line: LineKind
  requires: string[]
  cost: Materials
  job: Job
  parts: [string, string, string]
  effect: string
}

// A discovery unlocks a drawing only. The kit is physically assembled on an
// existing site; a second overhaul waits for a delivered batch on the first.
export const equipment = {
  铁犁: {
    line: '梯田', requires: ['冶炼'], cost: { 金属: 1, 木材: 2 }, job: '生产',
    parts: ['刨削犁架', '铆合犁铧', '调平犁柄'], effect: '春耕少占 1 份地力，开沟更快',
  },
  灌溉泵: {
    line: '梯田', requires: ['蒸汽动力','灵能机'], cost: { 机件: 2, 金属: 1 }, job: '生产',
    parts: ['铺设引水管', '连接泵体', '安装传动轮'], effect: '有 1 能量时改派机工泵灌，用水上限从 3 降到 2',
  },
  鼓风箱: {
    line: '炭炉', requires: ['蒸汽动力','灵能机'], cost: { 机件: 1, 金属: 1 }, job: '生产',
    parts: ['砌设风道', '铆接风箱', '联接曲柄'], effect: '每炉用 1 能量替代 1 木材，缩短焙烧',
  },
  育苗架: {
    line: '灵圃', requires: ['灵能机'], cost: { 木材: 2, 灵晶: 1 }, job: '采集',
    parts: ['插设架柱', '绑扎苗床', '引泉入槽'], effect: '以 1 份本地水替代 1 份林木，林下育苗',
  },
  热交换器: {
    line: '蒸汽工场', requires: ['电子计算'], cost: { 金属: 2, 芯片: 1 }, job: '研究',
    parts: ['绕制换热管', '包覆隔热层', '接驳温控器'], effect: '每批只需 1 煤，回收余热，熟练工可储 20 能量',
  },
  储晶槽: {
    line: '灵能工场', requires: ['电子计算'], cost: { 金属: 1, 芯片: 1 }, job: '研究',
    parts: ['焊接槽体', '嵌入晶座', '接驳控制板'], effect: '重复利用余晶，每批灵晶从 2 降到 1',
  },
  变桨器: {
    line: '风场', requires: ['电子计算'], cost: { 机件: 1, 芯片: 1 }, job: '研究',
    parts: ['加装偏航轴', '接入风向标', '调整伺服臂'], effect: '随风调整桨距，每批储能增加四分之一，向下取整',
  },
  晶片分选机: {
    line: '芯片工坊', requires: ['机械生命'], cost: { 机件: 2, 芯片: 1 }, job: '研究',
    parts: ['安装导轨', '架设光栅', '校正拾取臂'], effect: '机械在岗时精细分选，同批石料从 2 降到 1',
  },
  装配臂: {
    line: '机体装配线', requires: ['机械生命'], cost: { 机件: 2, 芯片: 1 }, job: '生产',
    parts: ['固定基座', '装配臂节', '连接夹头'], effect: '机械在岗时辅助组装，缩短机架和芯片安装工时',
  },
  余热炉: {
    line: '循环工场', requires: ['机械生命'], cost: { 金属: 1, 机件: 1 }, job: '生产',
    parts: ['修砌夹层', '接通烟道', '安放预热槽'], effect: '利用回炉余热，分选两份弃渣只用 1 能量',
  },
} satisfies Record<string,Kit>

export type Equipment = keyof typeof equipment
export type Retrofit = {
  model: Equipment
  installer: number
  tech: string
  ordered: number
  issued?: number
  started?: number
  testing?: number
  accepted?: number
}

const models = Object.keys(equipment) as Equipment[]
export function upgradeFor(t: Town, l: ProductionLine) {
  if (!l.built || l.crop || l.delivered <= (l.upgrades?.length ?? 0)) return
  const name = models.find(m => equipment[m].line === l.kind && !l.upgrades?.some(a => a.model === m))
  if (!name) return
  const kit = equipment[name]
  const tech = kit.requires.find(n => t.eco.tech[n] !== undefined)
  if (!tech) return
  if (tech === '机械生命' && !t.eco.active) return
  for (const key of Object.keys(kit.cost) as (keyof Town['eco']['stock'])[]) {
    if (t.eco.stock[key] < ((kit.cost as Materials)[key] ?? 0)) return
  }
  return { model: name, tech, kit }
}

// Pin a machine for a batch, so changing reserves while its operator is on
// the road cannot switch an already loaded kit or fuel manifest.
export function availableDrive(t: Town, l: ProductionLine): Equipment | undefined {
  const m = l.upgrades?.at(-1)?.model
  if (m === '灌溉泵' && l.fieldJob !== '夏灌') return '铁犁'
  if (m === '灌溉泵' && (!t.eco.stock.能量 || (l.crop?.moisture ?? 0) >= 76)) return
  if (m === '鼓风箱' && !t.eco.stock.能量) return
  if ((m === '晶片分选机' || m === '装配臂') && !t.eco.active) return
  if (m === '育苗架' && !t.eco.nature.water) return
  return m
}

export function adjustedCost(m: Equipment | undefined, basic: Materials): Materials {
  switch (m) {
    case '鼓风箱': return {...basic, 木材: 1, 能量: 1}
    case '热交换器': return basic.煤炭 ? {...basic, 煤炭: 1} : basic
    case '储晶槽': return {...basic, 灵晶: 1}
    case '晶片分选机': return {...basic, 石料: 1}
    case '余热炉': return {...basic, 能量: 1}
    default: return basic
  }
}

export function machineStep(m: Equipment | undefined, step: number) {
  if (m === '鼓风箱' && step === 1) return '鼓风焙烧'
  if (m === '热交换器' && step === 1) return '换热蓄压'
  if (m === '装配臂' && step < 2) return ['夹持机架', '机械装芯'][step]
  if (m === '晶片分选机' && !step) return '光栅分选'
  if (m === '储晶槽' && step === 1) return '回流余晶'
  if (m === '变桨器' && !step) return '自动变桨'
  if (m === '育苗架' && !step) return '引水润苗'
  if (m === '余热炉' && step === 2) return '余热回熔'
}
