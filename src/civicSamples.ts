import { civicEvents, type CivicChoice, type CivicKind } from './civicEvents'
import type { World } from './core'

type Case = {
  title: string
  tick: number
  phase?: number
  large?: boolean
  topic?: CivicChoice['topic']
  town: number
  kind: CivicKind
  level: CivicChoice['level']
}
// The selections only place the camera. All quantities must come from
// replaying a portable save, including the date and outcome of each vote.
export const civicCases: Case[] = [
  { title: '青岚议政与公学', tick: 4, town: 2, kind: '议政', level: '城内' },
  { title: '鹿鸣义仓初存粮', tick: 4, town: 3, kind: '义仓', level: '现场' },
  { title: '青岚分批落户', tick: 122, town: 2, kind: '迁入', level: '现场' },
  { title: '青岚拨粮给栖霞', tick: 152, town: 4, kind: '粮援', level: '全境' },
  { title: '栖霞公学缺料停课', tick: 152, town: 4, kind: '公学', level: '城内' },
  { title: '青岚配给不足', tick: 184, phase: 19, town: 2, kind: '口粮', level: '现场' },
  { title: '青岚开仓济急', tick: 184, town: 2, kind: '义仓', level: '现场' },
  { title: '青岚恢复配给', tick: 185, town: 2, kind: '口粮', level: '现场' },
  { title: '机器议会选择远航', tick: 206, town: 2, kind: '机器议会', level: '现场' },
  { title: '光帆星港施工', tick: 218, town: 2, kind: '星港', level: '现场' },
  { title: '光帆星港充能', tick: 223, town: 2, kind: '星港', level: '现场' },
  { title: '二十人启航', tick: 228, town: 2, kind: '启航', level: '现场' },
  { title: '鹿鸣与望舒合并公示', tick: 262, town: 3, kind: '合并', level: '全境' },
  { title: '鹿鸣撤回合并提议', tick: 264, town: 3, kind: '合并', level: '现场' },
  { title: '鹿鸣与望舒完成合并', tick: 280, town: 3, kind: '合并', level: '全境' },
  { title: '云汀疫病流行', tick: 366, town: 0, kind: '疫病', level: '现场' },
  { title: '松风与望舒分别表决', tick: 676, town: 5, kind: '公投', level: '全境' },
  { title: '望舒居民入社', tick: 4, town: 1, kind: '社员变动', level: '现场' },
  { title: '云汀居民退社', tick: 92, town: 0, kind: '社员变动', level: '现场' },
  { title: '栖霞居民转社', tick: 180, town: 4, kind: '社员变动', level: '现场' },
  { title: '曙港工厂施工', tick: 246, town: 2, kind: '晨星', level: '现场' },
  { title: '晨星独立公投', tick: 320, town: 2, kind: '公投', level: '现场' },
  { title: '四城万人领粮', tick: 4, town: 3, kind: '口粮', level: '现场', large: true, topic: '民生' },
]

export function civicView(label: string, w: World): CivicChoice | undefined {
  const sample = civicCases.find((s) => s.title === label)
  if (!sample || !w.flow) return
  const { kind, town, level } = sample
  const e = civicEvents(w).find((a) => a.town === town && a.kind === kind)
  if (!e) return
  return {
    topic: sample.topic ?? (e.remote ? '星际' : kind === '公投' || kind === '合并' ? '城邦' : '全部'),
    town,
    level,
    key: e.key,
  }
}
