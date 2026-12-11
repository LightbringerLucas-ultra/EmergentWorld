import type { Carrier, LandUse } from './core/landUse'

export function warehouseStage(m: Carrier) {
  if (m.traffic?.lost) return '取消'
  if (m.traffic?.empty) return '空返'
  if (m.status === '取消') return '取消'
  if (m.status === '已交') return '已卸'
  if (m.status !== '在途') return '待采'
  if (m.traffic?.start !== undefined) return '卸货中'
  if (m.traffic?.joined !== undefined) return '仓门等候'
  return '运回途中'
}

export function warehouseReport(log: LandUse) {
  const crew = log.crew
  if (!crew?.[0]?.traffic) return
  const counts = { 待采: 0, 运回途中: 0, 仓门等候: 0, 卸货中: 0, 已卸: 0, 空返: 0, 取消: 0 }
  for (const m of crew) counts[warehouseStage(m)]++
  const detail = Object.entries(counts)
    .filter(([, count]) => count)
    .map(([stage, count]) => stage + ' ' + count + ' 人')
    .join('，') + '。'
  return { label: '已卸 ' + counts.已卸 + '/' + crew.length + ' 人', detail }
}
