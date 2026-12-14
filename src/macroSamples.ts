import type { World } from './core/types'
import type { MacroChoice } from './macroView'

export type Sample = MacroChoice & {
  title: string
  tick: number
  phase: number
  town: number
  seed?: string
  climate?: World['setup']['climate']
  stage?: string
}
export const storyTitles = [
  '望舒工业区 · 从停摆到复苏',
  '从望舒到栖霞 · 八人的远征',
  '四座商埠 · 货源变化与老市集的兴衰',
  '云汀与青岚 · 交涉破裂',
  '云汀与青岚 · 商埠调停',
  '从云汀到星野 · 二十四人渡海建村',
]
// These bookmarks are camera hints only. Each scene is an ordinary,
// verifiable replay with an empty action list, never a staged outcome.
const mills = { topic: '工业', town: 1, close: true, phase: 8 } as const
const camp = { topic: '拓殖', town: 1, close: true, phase: 13 } as const
const trade = { topic: '商路', town: 0, phase: 24 } as const
const border = { topic: '邦交', town: 0, phase: 22 } as const
const fleet = { topic: '拓殖', seed: 'XIANG', town: 0, close: true } as const
export const stories: Sample[][] = [
  [
    { ...mills, title: '满负荷运转', tick: 319 },
    { ...mills, title: '全城停摆', tick: 324, stage: '停摆' },
    { ...mills, title: '补付工钱', tick: 328, phase: 19, stage: '补付工钱' },
    { ...mills, title: '能量抵达', tick: 328, phase: 22, close: false, stage: '电力到货' },
    { ...mills, title: '部分复工', tick: 329, stage: '复工' },
    { ...mills, title: '持续复苏', tick: 349, phase: 24, stage: '持续复苏' },
  ],
  [
    { ...camp, title: '城外立棚', tick: 24, phase: 22, stage: '立棚' },
    { ...camp, title: '木石入营', tick: 68, phase: 22, stage: '备料' },
    { ...camp, title: '物资装箱', tick: 100, phase: 22, stage: '装箱' },
    { ...camp, title: '整装待发', tick: 116, phase: 22, stage: '待发' },
    { ...camp, title: '分批到营', tick: 121, phase: 8, stage: '集结' },
    { ...camp, title: '八人集结', tick: 121, phase: 16, stage: '集结' },
    { ...camp, title: '远征途中', tick: 124, phase: 12, close: false, stage: '启程' },
    { ...camp, title: '栖霞建村', tick: 129, phase: 22, town: 4, close: false, stage: '建村' },
  ],
  [
    { ...trade, title: '云汀兴市', tick: 36, stage: '商埠兴起' },
    { ...trade, title: '青岚供货', tick: 60, good: '纤维', stage: '货源转移' },
    { ...trade, title: '青岚居首', tick: 68, town: 2, stage: '商埠易位' },
    { ...trade, title: '改向望舒', tick: 96, good: '纤维', stage: '货源转移' },
    { ...trade, title: '望舒兴起', tick: 104, town: 1, stage: '商埠易位' },
    { ...trade, title: '望舒街市', tick: 105, phase: 8, town: 1, close: true, stage: '商埠易位' },
    { ...trade, title: '转向鹿鸣', tick: 136, town: 3, stage: '商埠易位' },
    { ...trade, title: '望舒转冷', tick: 204, town: 1, close: true, stage: '旧市转冷' },
  ],
  [
    { ...border, title: '边境交涉', tick: 148, stage: '边境交涉' },
    { ...border, title: '两城动员', tick: 152, stage: '交涉破裂' },
    { ...border, title: '停战重建', tick: 160, stage: '停战重建' },
  ],
  [
    { ...border, seed: 'XIANG', title: '望舒调停', tick: 72, stage: '商埠调停' },
    { ...border, seed: 'XIANG', title: '达成和解', tick: 76, stage: '达成和解' },
  ],
  [
    { ...fleet, title: '云汀出城', tick: 441, phase: 8, stage: '集结' },
    { ...fleet, title: '二十四人到营', tick: 441, phase: 16, stage: '集结' },
    { ...fleet, title: '四艇渡海', tick: 445, phase: 12, stage: '启程' },
    { ...fleet, title: '星野建村', tick: 447, phase: 22, town: 8, close: false, stage: '建村' },
  ],
]
export const macroCases = stories.flat()
export function sampleView(s: Sample, w: World): MacroChoice {
  const { topic, town, close, good, stage } = s
  const note =
    stage &&
    w.macro?.notes
      .slice()
      .reverse()
      .find((e) => e.town === town && e.topic === topic && e.stage === stage)
  return { topic, town, close, good, ...(s.point ? {point:s.point}:{}), key: note ? note.id : undefined }
}
