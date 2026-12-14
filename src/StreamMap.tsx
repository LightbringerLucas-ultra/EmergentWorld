import { useEffect, useState, useRef } from 'react'
import { Crosshair, Eye, Landmark, Globe2, X } from 'lucide-react'
import { atNote, allWorld, colors, headline, recentChange, type MacroChoice } from './macroView'
import type { World, Action } from './core'
import { SupplyGate } from './SupplyGate'
import type { Flow } from './flows'
import type { Account } from './core/lifeEvents'
import type { Shipment } from './core/freight'
import { tileResources } from './core/resources'
import { watch } from './core/watch'
import { warehouseStage } from './warehouseReport'
import { caption, category, due, episodes, lifePosition, type Episode } from './episodes'
import type { mount } from './map'
import './stream.css'
type MapView = ReturnType<typeof mount>
type Props = {
  apply: (action: Action) => void
  w: World
  map: MapView | null
  processes: Flow[]
  currentProcess?: Flow
  revealProcess: () => void
  clearProcess: () => void
  observeProcess: (flow: Flow) => void
  current?: Episode
  choose: (e?: Episode) => void
  inspect: (id: number) => void
  follow: (id: number) => void
  tile: [number, number] | null
  clearTile: () => void
  browsing: (open: boolean) => void
  subject: string
  watching: (s: string) => void
  playing: boolean
  decelerate: () => void
  civic: () => void
  macro: (choice:MacroChoice) => void
  returnMacro?: MacroChoice
}
function gateRecord(m: import('./core/landUse').Carrier, origin:number, tick:number, phase:number) {
  const f=m.traffic!, time=(tick-origin)*24+phase
  const moment=(at:number) => {
    const season=Math.floor(at/24), mark=Number((at%24).toFixed(2))
    return (season ? '第'+(origin+season)+'季 ' : '')+mark+' 刻'
  }
  if(f.lost) return ' · 搬运人离场，货未进仓'
  if(m.status === '取消' && !f.empty) return ' · 取货前已离场'
  if(f.empty) return ' · 空手返回'
  if(f.done!==undefined) return ' · '+moment(f.gate)+' 到门，'+moment(f.done)+' 卸毕'
  if(f.start!==undefined) return ' · 卸货中，'+moment(f.start+1)+' 交付'
  if(f.joined!==undefined) return ' · '+moment(f.gate)+' 到门，前有 '+f.rank+' 人'
  if(time >= f.out[0] && time < f.out[1] || time>=f.back[0] && time<f.back[1]) return ' · 窄路让行'
  return ' · 预计 '+moment(f.gate)+' 到门'
}
export function StreamMap(p: Props) {
  const { w, current: e } = p
  const box = useRef<HTMLDivElement>(null)
  const [open, toggle] = useState(false),
    [query, search] = useState(''),
    [tag, filter] = useState('全部'),
    [count, more] = useState(12)
  const phase = w.flow!.phase,
    list = episodes(w)
  useEffect(() => {
    if (!p.playing || !p.subject) return
    const target = list.find((x) =>
      p.subject === '海贸'
        ? x.kind === '作业' && x.data.kind === '海贸' && w.flow!.shipments.some((s) => s.id === x.data.event)
        : p.subject === '年老'
          ? x.kind === '离世' && x.data.cause.includes('年老') && (due(x) ?? 0) > phase
          : x.kind === p.subject && (due(x) ?? 0) > phase,
    )
    if (target) {
      p.watching('')
      p.decelerate()
      p.choose(target)
    }
  }, [p.w, p.playing, p.subject])
  const processes = open && w.flow?.transitions ? p.processes.filter(f => !f.done && (f.kind === '工艺' || f.kind === '战事')) : []
  const categories = open ? [...new Set([...list.map(category), ...processes.map(f=>f.kind)])] : []
  const shownProcesses = processes.filter(f=>(tag==='全部'||tag===f.kind) && (!query || [f.title,f.brief,...(f.people??[])].join(' ').includes(query)))
  const rows = open
    ? list.filter(
        (x) =>
          (tag === '全部' || category(x) === tag) &&
          (!query ||
            [w.towns[x.town].name, category(x), x.detail, x.title, ...x.participants]
              .join(' ')
              .includes(query)),
      )
    : []
  const lead =
    list.find((x) => (x.kind === '出生' || x.kind === '离世') && phase < (due(x) ?? 0)) ??
    list.find((x) => category(x) === '海贸' && x.kind === '作业' && x.data.tick === w.tick)
  const tile = p.tile ? p.tile[0] + w.map.width * p.tile[1] : undefined
  const signal=!p.currentProcess&&!p.subject&&!e&&!p.tile&&!open&&recentChange(w)
  const close = () => box.current?.hidePopover()
  return (
    <>
      <div className={'streamMenu' + (w.macro ? ' withMacro' : '')}>
        <button
          aria-expanded={open}
          onClick={() => {
            filter('全部')
            search('')
            more(12)
            box.current?.showPopover()
          }}
        >
          <Eye size={16} />
          正在发生
        </button>
        <button className="civicOpen" onClick={p.civic} title="查看各城的议政、民生、城邦与星际活动">
          <Landmark size={16} />
          城镇公事
        </button>
        {w.macro && <button className="macroOpen" onClick={()=>p.macro(p.returnMacro??allWorld)} title={p.returnMacro?'返回上次的全境演变视角':w.macro.provision?'查看粮情、矿源、工业、拓殖、贸易与邦交':'查看工业、拓殖、贸易与邦交的演变'}>
          <Globe2 size={16} />
          {p.returnMacro?'返回'+p.returnMacro.topic:'全境演变'}
        </button>}
        {p.subject && (
          <button className="signal pending" title="取消自动跟看" onClick={() => p.watching('')}>
            等{p.subject} ×
          </button>
        )}
        {!p.subject && !e && lead && (
          <button className="signal" title="跟随现场，时间照常流动" onClick={() => p.choose(lead)}>
            {w.towns[lead.town].name} ·{' '}
            {lead.kind === '出生' ? '待产' : lead.kind === '离世' ? '临别' : '海贸'}
          </button>
        )}
      </div>
      {signal && <button className="macroSignal" title={signal.cause}
        style={{borderColor:colors[signal.topic]}}
        onClick={()=>{
          p.decelerate()
          p.macro(atNote({...allWorld,close:true},signal))
        }}>
        <b style={{color:colors[signal.topic]}}>{signal.topic}</b>
        <span>{headline(w,signal)}</span>
        <small>查看 ›</small>
      </button>}
      <div
        popover="auto"
        className="livePopup streamPopup"
        ref={box}
        onToggle={(ev) => {
          const show = ev.currentTarget.matches(':popover-open')
          p.browsing(show)
          toggle(show)
        }}
      >
        {open && (
          <>
            <div className="liveHead">
              <strong>本季现场</strong>
              <button aria-label="关闭现场菜单" onClick={close}>
                <X size={16} />
              </button>
            </div>
            <small>挑选时暂停，关闭后恢复原播放状态。自动跟看会在目标出现时减速，不跳过时间。</small>
            <label className="autoFollow">
              自动跟看
              <select
                aria-label="自动跟看"
                value={p.subject}
                onChange={(ev) => {
                  p.watching(ev.target.value)
                  close()
                }}
              >
                <option value="">关</option>
                {['出生', '年老', '收付', '海贸'].map((k) => (
                  <option key={k} value={k}>
                    {k === '年老' ? '年老离世' : k}
                  </option>
                ))}
              </select>
            </label>
            <nav>
              {['全部', ...categories].map((k) => (
                <button
                  key={k}
                  aria-pressed={tag === k}
                  onClick={() => {
                    filter(k)
                    more(12)
                  }}
                >
                  {k}
                </button>
              ))}
            </nav>
            <input
              aria-label="查找现场"
              placeholder="地点、居民、编号或收付事由"
              value={query}
              onChange={(ev) => {
                search(ev.target.value)
                more(12)
              }}
            />
            <div className="liveRows" key={tag + query}>
              {shownProcesses.slice(0,tag==='全部' && !query?2:count).map(f => (
                <button key={f.key} onClick={()=>{close();p.observeProcess(f)}}>
                  <span>{f.kind}</span><b>{f.title}</b><small>{f.stage} · {f.brief}</small>
                </button>
              ))}
              {rows.slice(0, count).map((x) => (
                <button
                  key={x.key}
                  onClick={() => {
                    close()
                    p.choose(x)
                  }}
                >
                  <span>{w.towns[x.town].name}</span>
                  <b>{caption(x, phase)}</b>
                  <small>
                    {status(w, x, p.map)}
                    {x.kind === '收付' ? ' · ' + x.data.from.name + ' → ' + x.data.to.name : ''}
                  </small>
                </button>
              ))}
              {(count < rows.length || tag!=='全部' && count<shownProcesses.length) && <button onClick={() => more(count + 24)}>更多</button>}
              {!rows.length && !shownProcesses.length && <p>本季暂无匹配项。可以继续播放。</p>}
            </div>
          </>
        )}
      </div>
      {e ? (
        <Scene p={p} e={e} key={e.key} />
      ) : p.currentProcess && (p.currentProcess.kind==='工艺' || w.flow?.transitions && p.currentProcess.kind==='战事') ? (
        <section className="livePlayer place" aria-label="跟看进程">
          <div className="liveHead"><b>{p.currentProcess.title}</b><button aria-label="结束跟看进程" onClick={p.clearProcess}><X size={16}/></button></div>
          <p>{p.currentProcess.stage} · {p.currentProcess.brief}</p>
          <button onClick={p.revealProcess}>查看进程详情</button>
        </section>
      ) : tile !== undefined && tileResources(w, tile).length > 0 ? (
        <section className="livePlayer place">
          <div className="liveHead">
            <b>本地资源 · {p.tile!.join(', ')}</b>
            <button aria-label="收起资源" onClick={p.clearTile}>
              <X size={16} />
            </button>
          </div>
          <Stock w={w} tile={tile} />
        </section>
      ) : null}
    </>
  )
}
function Stock({ w, tile }: { w: World; tile: number }) {
  return (
    <div className="tileStock">
      {tileResources(w, tile).map((s) => (
        <div key={s.kind}>
          <b>
            {s.kind} {s.after} / {s.max}
          </b>
          <small>
            季初 {s.before} · 恢复 {s.grew} · 取走 {s.taken}
          </small>
        </div>
      ))}
    </div>
  )
}
function status(w: World, e: Episode, map: MapView | null) {
  const phase = w.flow!.phase
  if (e.kind === '作业') return map?.phase(e.data.id, phase, w) ?? ''
  if (e.kind === '地形') return e.data.step + '/' + e.data.duration + ' 季'
  const u = lifePosition(e, phase),
    committed = (due(e) ?? 0) <= phase
  if (e.kind === '出生') return committed ? '孩子出生' : u > 0 ? '家人相聚' : '待产'
  if (e.kind === '离世') return committed ? '纪念' : u > 0 ? '临别' : '仍在世'
  return committed ? '收讫' : u > 0.22 ? '交付中' : '待付'
}
function balance(w: World, a: Account) {
  const t = w.towns[a.town]
  if (a.kind === '居民') return t.people.alive.find((x) => x.id === a.id)?.wealth
  if (a.kind === '公账') return t.people.bank
  if (a.kind === '国库') return t.eco.cash
  return undefined
}
function Scene({ p, e }: { p: Props; e: Episode }) {
  const [detail, show] = useState(false)
  const w = p.w,
    phase = w.flow!.phase,
    t = w.towns[e.town]
  const projected = (due(e) ?? 0) > phase
  const shipping = e.kind === '作业' && 'shipment' in e.data ? (e.data.shipment as Shipment) : undefined
  const info =
    e.kind === '出生' && projected
      ? e.data.mother.name + '与' + e.data.father.name + '正在等待孩子。'
      : e.kind === '收付' && projected
        ? e.data.from.name + ' → ' + e.data.to.name + '，待付 ' + e.data.amount + ' ' + e.data.unit + '。'
        : e.kind === '离世' && projected
          ? e.data.person.name + '仍在世 · ' + e.data.cause
          : e.detail
  return (
    <section className="livePlayer observe" aria-label="跟看现场">
      <div className="liveHead">
        <b>
          {t.name} · {caption(e, phase)}
        </b>
        <button onClick={() => p.choose(e)} aria-label="重新跟随">
          <Crosshair size={15} />
        </button>
        <button aria-expanded={detail} onClick={() => show(!detail)}>
          详情
        </button>
        <button aria-label="收起现场" onClick={() => p.choose()}>
          <X size={16} />
        </button>
      </div>
      <small>
        {status(w, e, p.map)}
        {shipping ? ' · ' + t.name + ' → ' + w.towns[shipping.to].name : ''}
      </small>
      {detail && (
        <div className="liveDetails">
          <p>{info}</p>
          {projected && <small>预计本季第 {due(e)} 刻生效，干预可能改变结果。</small>}
          {(e.kind === '出生' || e.kind === '离世') && (
            <p>
              {t.name}现有 {t.pop} 人
            </p>
          )}
          {e.kind === '作业' && !shipping && (
            <>
              <Stock w={w} tile={e.data.tile} />
              {w.flow?.community && (e.data.kind === '采药' || e.data.kind === '割麻') &&
                <SupplyGate world={w} town={t} good={e.data.kind === '采药' ? '草药' : '纤维'} apply={p.apply} />}
              {e.data.crew?.some((m) => m.schedule) && (
                <div aria-label="逐人交仓记录">
                  {e.data.crew
                    .slice()
                    .sort((a, b) => a.schedule!.arrive - b.schedule!.arrive || a.person - b.person)
                    .map((m) => {
                      const local = t.people.alive.find((person) => person.id === m.person)
                      const resident = local ? { name: local.name, alive: true } : watch(w, m.person)
                      const label = resident.name + ' #' + m.person
                      return (
                        <div className="carrierReceipt" key={m.person}>
                          <button onClick={() => p.inspect(m.person)} title={'查看' + label + '的人物档案'}>
                            {label}
                          </button>
                          {resident.alive && (
                            <button aria-label={'跟随 ' + label} onClick={() => p.follow(m.person)}>跟随</button>
                          )}
                          <small>
                            {m.traffic ? warehouseStage(m) : m.status}
                            {(e.data.kind === '采药' || e.data.kind === '割麻') && m.cargo.length > 0 &&
                              (m.status === '已交' ? ' · 已交' : m.status === '待采' ? ' · 计划' : m.status === '取消' ? ' · 失去' : ' · 手持')}
                            {m.cargo.map((c) => ' · ' + c.good + ' ×' + c.amount).join('')}
                            {m.paid !== undefined && ' · 公账实付 ' + m.paid + ' 铜'}
                            {m.traffic ? gateRecord(m, e.data.tick, w.tick, phase) : m.status !== '取消' &&
                              ` · 第 ${m.schedule!.arrive} 刻${m.status === '已交' ? '到仓' : '预计到仓'}`}
                          </small>
                        </div>
                      )
                    })}
                </div>
              )}
              {!e.data.trip && (
                <p>
                  {t.name}库存 · 粮 {t.food} · 木材 {t.eco.stock.木材} · 矿石 {t.eco.stock.矿石}
                </p>
              )}
            </>
          )}
          {shipping?.purpose==='济粮' ? (
            <p>无偿济粮 · {t.name}自担运力<br />
              {w.towns[shipping.to].name}公仓实存粮食 {w.towns[shipping.to].food} 份
            </p>
          ) : shipping && (
            <p>
              货价 {shipping.price} 金 · 托管 {shipping.escrow} 金<br />
              卖方国库 {t.eco.cash} 金 · 买方国库 {w.towns[shipping.to].eco.cash} 金
            </p>
          )}
          {e.kind === '收付' &&
            [e.data.from, e.data.to].map((a, i) => {
              const n = balance(w, a)
              return n === undefined ? null : (
                <div key={i}>
                  {a.name} 当前 {n} {e.data.unit}
                </div>
              )
            })}
          {!(e.kind === '作业' && e.data.crew?.[0]?.schedule) && (
            <nav>
              {e.participants
                .slice(0, 6)
                .filter((id) => !projected || w.towns.some((t) => t.people.alive.some((q) => q.id === id)))
                .map((id) => (
                  <button key={id} onClick={() => p.inspect(id)}>
                    人物 #{id}
                  </button>
                ))}
            </nav>
          )}
        </div>
      )}
    </section>
  )
}
