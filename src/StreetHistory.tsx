import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { Town } from './core/types'
import type { City } from './core/industry'
import { chronology, drawSurvey } from './map/streetHistory'

export function StreetHistory({ town, city, back }: { town: Town; city: City; back: () => void }) {
  const chart = useRef<HTMLCanvasElement>(null)
  const history = chronology(city)
  const [cursor, jump] = useState(history.length - 1)
  const index = Math.max(0, Math.min(cursor, history.length - 1))
  const row = history[index]
  useEffect(() => {
    const ctx = chart.current?.getContext('2d')
    if (ctx && row) drawSurvey(ctx, town, city, row.tick)
  }, [town, city, row?.tick])
  if (!row) return null
  return <section className="deedPanel" aria-label="街区沿革" onKeyDown={e => {
    if (e.key === 'Escape') { e.stopPropagation(); back() }
  }}>
    <div className="deedHead">
      <b>{town.name} · 街区沿革</b>
      <button aria-label="返回街景" title="返回街景" onClick={back}><X size={17} /></button>
    </div>
    <div className="deedBody">
      <canvas ref={chart} width="920" height="720" role="img"
        aria-label={'第 ' + row.tick + ' 季地契图，共 ' + row.roads + ' 段路、' + row.houses + ' 栋住宅'} />
      <div className="deedAside">
        <div className="deedDate">第 {row.tick} 季</div>
        <div aria-live="polite" className="deedChange">{row.changes.join('、')}</div>
        <div className="deedTotals">
          <span>道路 <b>{row.roads}</b> 段</span><span>住宅 <b>{row.houses}</b> 栋</span>
          <span>已建 <b>{row.total}</b> 块</span>
        </div>
        <div className="deedKey"><span>主街</span><span>支路</span><span>当季验收</span></div>
        <small>按地契逐季查看建设与翻修。只显示已验收地块，查阅不改变世界进度。</small>
      </div>
    </div>
    <div className="deedSeek">
      <button aria-label="上一次" title="上一次验收" disabled={index === 0} onClick={() => jump(index - 1)}>
        <ChevronLeft size={16} />
      </button>
      <input type="range" aria-label="街区验收记录" aria-valuetext={'第 ' + row.tick + ' 季'}
        min={0} max={history.length - 1} value={index} disabled={history.length === 1}
        onChange={e => jump(Number(e.target.value))} />
      <span>{index + 1} / {history.length}</span>
      <button aria-label="下一次" title="下一次验收" disabled={index === history.length - 1} onClick={() => jump(index + 1)}>
        <ChevronRight size={16} />
      </button>
    </div>
  </section>
}
