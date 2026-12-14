import { useState } from 'react'
import { StreetHistory } from './StreetHistory'
import { Anchor, Boxes, House, MapPinned, Route, Sprout, Store, Truck, X, type LucideIcon } from 'lucide-react'
import type { Town } from './core/types'
import type { City } from './core/industry'
import { cartStop, freightRoute, interrupted } from './core/urban'
import { streetName } from './core/streetPlan'
import type { mount, StreetState } from './map'
import './streets.css'

export function StreetLoad({ city: c, details = false }: { city: City; details?: boolean }) {
  const u = c.urban!, f = u.flow, o = c.orders.at(-1)
  if (!f) return null
  const volume = f.people + 2 * f.loads, cut = interrupted(c)
  const status = cut ? '中断' : f.waits === 2 ? '拥堵' : f.waits ? '繁忙' : '畅通'
  const halted = cartStop(c) ?? (f.stop === '道路中断' || f.stop === '通路待修' ? undefined : f.stop)
  const now = o?.escrow ? (f.cart === o.id ? halted ?? (o.cell === u.trunk.at(-1) ? '待验收' : '在途') : '刚发车') : ''
  return <div className="streetLoad">
    <div className="streetLine">
      <span title="本季出行需求 / 道路通行能力">通行量 {volume} / {f.capacity}</span>
      <strong className={cut || f.waits === 2 ? 'red' : f.waits ? 'amber' : ''}>{status}</strong>
    </div>
    <div className="streetMeter" aria-hidden="true"><i style={{ width: Math.min(100, volume / f.capacity * 100) + '%' }}
      className={cut || f.waits === 2 ? 'red' : f.waits ? 'amber' : ''} /></div>
    <div className="streetSub">出门 {f.people} 人 · 搬运 {f.loads} 趟</div>
    {o?.escrow ? <div className="streetTruck"><Truck size={15} /> #{o.id}　{now} · 地块 {o.cell}</div>
      : <div className="streetSub">公仓工料 {c.supplies} 份 · 累计领用 {c.used}</div>}
    {details && <details>
      <summary>货车为什么要让行</summary>
      <p>每季按出门人数加两倍搬运趟数计算。基础通行量为 34，每段可用支路加 4，每座货栈加 14。</p>
      <p>货车在第 6、12、18 刻各走一段。超过通行量先让行一次，超过两倍先让行两次。修路会立即改变下一步的可选路线。</p>
      <p>本季预留 {f.waits} 次让行。历季实际让行共 {u.delayed} 次。工料到仓验收后，才能给后续的制造和运输提供加成。</p>
      <p>人口达到 90、仓巷已通且累计让行至少 16 次后，若主街还没有可绕行的中段，城镇会在空地上寻找短联络巷。局部封路时货车可绕行，工地仍要等修路。</p>
    </details>}
  </div>
}

export function StreetAtlas({ city: c, town: t, local, map, dock, ledger }: {
  city: City; town: Town; local: StreetState; map: ReturnType<typeof mount>; dock: boolean; ledger?: () => void
}) {
  const [archive, openArchive] = useState(false)
  const u = c.urban!
  const primary = c.road.filter(i => u.trunk.includes(i))
  const o = c.orders.at(-1)
  const path = freightRoute(c, o?.escrow ? o.cell : undefined)
  const canShip = c.warehouse >= 0 && c.workshop >= 0
  const visible = local.atlas
  const mode = visible === '货路'
  const normal = c.block < 0 ? path : freightRoute({ ...c, block: -1 }, o?.escrow ? o.cell : undefined)
  const detour = c.block >= 0 && normal.includes(c.block) && path.length > 0
  const added = Math.max(0, path.length - normal.length)
  const p = c.project
  if (local.driver !== undefined || local.focus) return null
  if (!visible) return <button className="streetEntry" aria-label="主街" onClick={() => map.streets(t.id, '街景')} title="放大主街，查看街巷和运输">
    <MapPinned size={15} /><b>主街</b><span>{c.road.length ? '共 ' + c.road.length + ' 段路' : '筹建中'}</span>
  </button>
  if (archive && c.sites.length) return <StreetHistory town={t} city={c} back={() => openArchive(false)} />
  const visit = (site: number, tile?: number) => map.enter(t.id, { site }, tile)
  const place = (Icon: LucideIcon, name: string, site: number, tile?: number) =>
    <button onClick={() => visit(site, tile)}><Icon size={14} />{name}</button>
  const recent = c.sites.slice().reverse().find(s => s.type === '住宅')
  const latest = c.projects?.at(-1)
  const move = !!o?.escrow
  const spot = c.project?.sites[0]
  return <section className="streetAtlas" aria-label="主街与街巷">
    <div className="streetLine">
      <b>{t.name} · 街巷</b>
      <button className="atlasClose" onClick={() => map.streets(t.id)} title="收起街巷" aria-label="收起街巷"><X size={17} /></button>
    </div>
    <div className="streetFacts">
      <span>主街<b>{primary.length}{primary.length < u.trunk.length && '/' + u.trunk.length}</b>段</span>
      <span>支路<b>{c.road.length - primary.length}</b>段</span>
      <span>街宅<b>{c.houses}</b>栋</span>
    </div>
    <div className="streetDetail">
      {p ? <><b>{p.title} · {p.pause ? '停工' : p.stage}</b><span>{p.done}/{p.total} 工</span>
        <progress value={p.done} max={p.total} aria-label="当前街区工程" />
        {p.pause && <div className="streetSub">{p.pause}</div>}</>
        : <>{latest ? <b>最近落成 · {latest.title}</b> : <b>勘察中</b>}
          {latest?.log.length && <span>第 {latest.log.at(-1)?.tick} 季</span>}</>}
    </div>
    {canShip ? <StreetLoad city={c} /> : <div className="streetSub">工坊与公仓完工后，工料沿主街运送。</div>}
    {mode && <div className="streetRoute">
      <b>{!path.length ? '货路中断' : detour ? '绕开 #' + c.block + (added ? ' · 多走 ' + added + ' 段' : '') : c.block >= 0 ? '局部封路 #' + c.block : '运货路线'}</b>
      {path.length ? <div className="routeSteps">{path.map(i => '#' + i).join(' → ')} → 公仓</div> : <div>检查阻断的路段 #{c.block}</div>}
      {path.length > 0 && <div className="routeLeft">{move ? '还需' : '全程'} {path.length - 1} 段 · 仓存 {c.supplies} 份</div>}
    </div>}
    <div className="streetPlaces">
      {place(Store, '集市', 3)}
      {canShip ? place(Boxes, '公仓', 10, c.warehouse) : spot ? place(Boxes, '工地', 5, spot.tile) : place(Boxes, '广场', 5)}
      {place(Sprout, '田庄', 0)}
      {dock && place(Anchor, '码头', 15)}
      {recent && place(House, '街宅', 6, recent.tile)}
      {move && <button onClick={() => visit(5, o.cell)} title={streetName(c, o.cell) + ' #' + o.cell}><Truck size={14} />货车</button>}
    </div>
    <div className="streetActions">
      {canShip && <button aria-pressed={mode} onClick={() => map.streets(t.id, mode ? '街景' : '货路')}><Route size={15} />{mode ? '隐藏货路' : '显示货路'}</button>}
      {!!c.sites.length && <button className="deeds" title="按验收时间查看街区沿革" onClick={() => openArchive(true)}>沿革</button>}
      <button onClick={ledger}>街区账本</button>
    </div>
  </section>
}
