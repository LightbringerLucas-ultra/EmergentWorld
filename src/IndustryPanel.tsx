import { useState } from 'react'
import type { Action, Town, World } from './core/types'
import { materials, type Building, type City, type Order } from './core/industry'
import { costs } from './core/rules'
import { adjacent, front, streetName, streetEra } from './core/streetPlan'
import { interrupted } from './core/urban'
import { StreetLoad } from './StreetAtlas'
import './industry.css'

const date = (tick: number) => '第' + (1 + Math.floor(tick / 4)) + '年' + '春夏秋冬'[tick % 4]
const landscape = ['深海', '浅海', '沙地', '草地', '林地', '丘陵', '山地', '雪峰', '沿河']
const reserved = (c:City,i:number) => c.urban?.yard===i ? '装卸场' : c.urban?.square===i ? '街心广场' : undefined
function Links({c,i,type}:{c:City;i:number;type?:Building}) {
  const u=c.urban!
  const main=u.trunk.includes(i)
  const conn = type==='道路' ? adjacent(i).filter(j=>c.road.includes(j) ||
    (c.sites.some(s=>s.tile===j) && front(c,j)===i) || !!reserved(c,j))
    : reserved(c,i) ? adjacent(i).filter(j=>c.road.includes(j)) : [front(c,i)]
  return <>
    {conn.map(j=>{
      if(j===undefined) return null
      const road=type==='道路' && c.road.includes(j)
      const end=j===i-9?'16 0':j===i+9?'16 32':j===i+1?'32 16':'0 16'
      const width=road && main && u.trunk.includes(j)?13:road?9:6
      return <g key={j} fill="none" strokeLinecap="round">
        <path stroke="#745940" strokeWidth={width+2} d={'M16 16L'+end}/>
        <path stroke={width===13?'#e9d498':width===9?'#c9b291':'#d9b97b'} strokeWidth={width} d={'M16 16L'+end}/>
      </g>
    })}
    {type==='道路' && <circle cx="16" cy="16" r={main?6.5:4.5} fill={main?'#e9d498':'#c9b291'}/>}
    {reserved(c,i) && <rect x="4" y="4" width="24" height="24" rx="4" fill="#d6bb84"/>}
    {u.yard===i && <path d="M6 6h9v8H6zM17 13h9v9h-9zM7 16h8v9H7z" stroke="#835335" fill="#ec9c4c"/>}
    {u.square===i && <><circle cx="16" cy="16" r="9" fill="#706357"/><circle cx="16" cy="16" r="7" fill="#59b7be"/>
      <path d="M13 15h6v4h-6zM15 9h2v8h-2z" fill="#f9e6a8"/></>}
    {c.block===i && <><path stroke="#4e301f" strokeWidth="6" d="M6 6L26 26M26 6L6 26"/>
      <path stroke="#ff7656" strokeWidth="3" d="M6 6L26 26M26 6L6 26"/></>}
  </>
}
const paints = ['#c59655', '#b66045', '#554d80', '#496172', '#247d83']
function Tile({
  c,
  i,
  type,
  era,
  cart,
}: {
  c: City
  i: number
  type?: Building
  era: number
  cart: boolean
}) {
  const g = c.ground[i],
    forest = g === 4,
    water = g < 2 || g === 8,
    hill = g >= 5 && g <= 7,
    rock = hill ? '#a8ab81' : '#a3b370'
  const ground = [
    '#4995a3',
    '#66afac',
    '#dbbf80',
    '#9caf61',
    '#719653',
    '#85945b',
    '#828767',
    '#919888',
    '#65aeac',
  ][g]
  const door = c.road.includes(i - 9)
  const work = c.project?.sites.find((s) => s.tile === i)
  if (c.urban) {
    const s = c.sites.find(s=>s.tile===i)
    if(s) era=streetEra(c,s,era)
  }
  const roof = type === '仓库' ? '#398b8a' : type === '住宅' ? paints[era] : '#974c3a'
  return (
    <svg viewBox="0 0 32 32" aria-hidden>
      <path fill={ground} d="M0 0H32V32H0Z" />
      <path
        fill={water ? '#bae7da' : '#f2e284'}
        opacity=".42"
        transform={'translate(' + (i % 4) + ' 0)'}
        d="M2 6h5v1H2zM14 13h2v2h-2zM21 26h5v1h-5zM12 30h2v1h-2z"
      />
      {c.urban && (type || reserved(c,i)) && <Links c={c} i={i} type={type}/>}
      {work ? (
        <g>
          <path fill="#83624c" stroke="#ffd66b" strokeDasharray="3 2" d="M3 9H29V24H3Z" />
          {work.work > 0 ? (
            <path
              stroke="#fbc485"
              strokeWidth="2"
              d="M7 22V6H25V22M7 21L25 6M7 6L25 21M6 14H26"
              fill="none"
            />
          ) : (
            <>
              <path fill="#f1cf85" d="M12 7h2v16h-2Z" />
              <path fill={c.project?.pause ? '#ce7056' : '#ffcb4e'} d="M14 7h11l-4 4 4 4h-11Z" />
            </>
          )}
          <rect x="4" y="26" width="24" height="3" fill="#344248" />
          <rect x="4" y="26" width={(24 * work.work) / work.need} height="3" fill="#5cf0ba" />
        </g>
      ) : c.urban && (type==='道路' || reserved(c,i)) ? null : type === '道路' ? (
        <>
          <path fill="#977c52" d="M0 8H32V25H0Z" />
          <path fill={era < 3 ? '#dec487' : '#707377'} d="M0 9H32V23H0Z" />
          {era >= 3 ? (
            <path fill="#e0bd77" d="M2 16h9v1H2zM18 16h9v1h-9z" />
          ) : (
            <path fill="#bba172" d="M2 13h4v1H2zM19 21h8v1h-8zM8 18h4v1H8zM26 11h3v1h-3z" />
          )}
          {[-9, 9].map(
            (x, n) =>
              c.sites.some((b) => b.tile === i + x) && (
                <rect key={x} x="12" y={n ? 22 : 0} width="8" height="10" fill="#d5ba81" />
              ),
          )}
          {c.block === i && (
            <>
              <path stroke="#5b251b" strokeWidth="6" d="M6 6L26 26M26 6L6 26" />
              <path stroke="#ff7357" strokeWidth="3" d="M6 6L26 26M26 6L6 26" />
            </>
          )}
        </>
      ) : type ? (
        <g>
          {!c.urban && <path fill="#d5ba81" d={door ? 'M12 0h8v11h-8z' : 'M12 22h8v10h-8z'} />}
          <path fill="#354238" opacity=".55" d="M5 13h24v14H5z" />
          <path fill={era === 4 ? '#99dbcd' : '#f3dea0'} stroke="#453642" d="M5 12h22v14H5z" />
          <path fill={roof} stroke="#473345" d={era < 3 ? 'M2 16L7 6H25L30 16Z' : 'M3 7H29V16H3Z'} />
          <path stroke="#fff" opacity=".36" d="M7 8H25M6 11H23" />
          {type === '工坊' ? (
            <>
              <path fill="#665064" stroke="#483542" d="M21 3h4v8h-4z" />
              <path fill="#fffadb" d="M20 0h4v2h-4z" />
              <path fill="#473542" d="M13 18h7v8h-7zM7 19h4v4H7zM22 19h3v4h-3z" />
              <path fill="#ffaf49" d="M14 21h4v4h-4z" />
            </>
          ) : type === '仓库' ? (
            <>
              <path fill="#845732" d="M8 17h16v9H8z" />
              <path stroke="#e7c574" d="M10 18l12 7m0-7L10 25m6-8v9" />
              <path fill="#c3884d" stroke="#73412d" d="M24 22h6v6h-6zM21 25h5v4h-5z" />
            </>
          ) : (
            <>
              <path fill="#514151" d="M14 20h4v6h-4zM8 18h4v5H8zM20 18h4v5h-4z" />
              <path fill={era >= 3 ? '#85dfea' : '#fcaf4d'} d="M9 19h2v3H9zM21 19h2v3h-2z" />
            </>
          )}
          {type==='铺面' && <><path fill="#fbefbd" d="M4 14H28V20H4z"/><path fill="#d95e48" d="M4 14h4v6H4zM12 14h4v6h-4zM20 14h4v6h-4z"/></>}
          {type==='货栈' && <path stroke="#96522f" fill="#f9b963" d="M7 18h8v8H7zM16 18h8v8h-8z"/>}
          {era === 4 && <path fill="#80fdfe" d="M6 13h19v2H6z" />}
        </g>
      ) : water ? (
        <path fill="#b4dcbb" d="M4 19h9v1H4zM18 11h7v1h-7z" />
      ) : forest || i % 7 === 0 ? (
        <g transform={'translate(' + ((i % 7) - 3) + ' ' + ((i % 5) - 2) + ')'}>
          <path fill="#514836" d="M12 21h4v6h-4z" />
          <path fill="#37654b" d="M14 4l9 12h-3l6 8H4l5-8H6z" />
          <path fill="#5e8e4a" d="M14 4v11H7zM11 13l4 9H6z" />
        </g>
      ) : hill ? (
        <>
          <path fill={rock} d="M3 23L15 8l10 15Z" />
          <path fill="#69785f" d="M15 8l12 15H17z" />
        </>
      ) : (
        <path fill="#75994e" d="M7 25v-3h2v2h2v1zM20 14v-4h2v3h3v1z" />
      )}
      {cart && (
        <g transform={c.block === i ? 'translate(0 7)' : ''}>
          <path fill="#412838" d="M4 13h23v7H4zM8 20h4v3H8zM20 20h4v3h-4z" />
          <path fill="#ac633a" d="M5 15h21v4H5z" />
          <path fill="#fbbb48" stroke="#57322c" d="M6 8h8v8H6zM15 8h8v8h-8z" />
          <path fill="none" stroke="#fff6a1" d="M10 9v6M19 9v6" />
        </g>
      )}
    </svg>
  )
}
type Props = { w: World; t: Town; apply: (a: Action) => void; busy: boolean; inspect: (id: number) => void }
export function IndustryPanel(props: Props) {
  return <Street key={props.t.id} {...props} />
}
function Street({ w, t, apply, busy, inspect }: Props) {
  const [tile, pick] = useState(-1),
    [order, open] = useState(-1)
  const c = w.industry.cities[t.id]
  if (!c) return <p>当前街区尚未完成勘察。</p>
  const f = c.firm,
    o = c.orders.at(-1)
  const selected =
    tile < 0
      ? c.block >= 0
        ? c.block
        : (c.project?.sites[0].tile ?? c.road[Math.floor(c.road.length / 2)] ?? 31)
      : tile
  const site = c.sites.find((s) => s.tile === selected)
  const planned = c.project?.sites.find((s) => s.tile === selected)
  const renovation = c.urban?.rebuilt.filter(a=>a.tile===selected).at(-1)
  const room=c.urban?.rooms.find(r=>r.tile===selected)
  const project =
    (planned ? c.project : undefined) ??
    (renovation ? c.projects?.find(p=>p.id===renovation.project) : undefined) ??
    (site?.project !== undefined ? c.projects?.find((p) => p.id === site.project) : undefined) ??
    c.project ??
    c.projects?.at(-1)
  const change = c.block < 0 ? '阻路' : '修路',
    cost = w.setup.faith ? costs[change] : 0
  const chosen = c.orders.find((x) => x.id === order) ?? o
  const person = (id: number, name = '') =>
    id ? (
      <button className="ip-link" onClick={() => inspect(id)}>
        {name} #{id}
      </button>
    ) : (
      '公库'
    )
  function bill(a: Order) {
    return (
      <>
        <b>
          工坊 #{a.firm} → {t.name}议会
        </b>
        <p>
          {date(a.tick)} 发货 · 工料 {a.quantity} 份 · 批号 #{a.batch} · {a.status}{' '}
          {a.end < 0 ? ' · 地块 ' + a.cell : ' · ' + date(a.end)}
        </p>
        <div className="ip-detail">
          加工工人 {person(a.worker.id, a.worker.name)}
          {a.input ? (
            <p>
              工坊向公库购纤维 {a.input} 份，付 {a.input} 铜。工人实收 {a.wages} 铜。
            </p>
          ) : (
            <p>退货重新装运，沿用原批号，不重复支付料钱和工资。</p>
          )}
          <p>
            公库预存 {a.price} 铜。
            {a.escrow
              ? '货归工坊，托管 ' + a.escrow + ' 铜待验收。'
              : a.status === '入库'
                ? '货归公库，工坊实收 ' + a.price + ' 铜。'
                : '货退工坊，公库收回 ' + a.price + ' 铜。'}
          </p>
        </div>
      </>
    )
  }
  return (
    <section className="ip">
      <header>
        <b>{t.name}主街</b>
        <span>{c.urban && o?.escrow && c.block<0 && c.urban.flow?.cart===o.id
          ? c.urban.flow.stop ?? (o.cell===c.urban.trunk.at(-1)?'货车已到仓门，等待验收':'工料运往公仓') : c.status}</span>
        {c.project && (
          <button onClick={() => pick(-1)}>
            {c.project.title} · {c.project.pause ? '停工' : c.project.stage} {c.project.done}/
            {c.project.total}
          </button>
        )}
      </header>
      <div className="ip-cols">
        <section>
          <div className="ip-map" role="group" aria-label="地块图，可用方向键选地块">
            {c.value.map((_, i) => {
              const type = c.sites.find((b) => b.tile === i)?.type,
                cart = !!o?.escrow && o.cell === i
              const build = c.project?.sites.find((s) => s.tile === i)
              const label =
                '地块 ' +
                i +
                ' · ' +
                (c.block === i ? '阻断' : (type ?? (build ? '在建' + build.type : reserved(c,i) ?? '空地'))) +
                (cart ? ' · 货车' : '')
              return (
                <button
                  key={i}
                  title={label}
                  aria-label={label}
                  aria-pressed={selected === i}
                  tabIndex={selected === i ? 0 : -1}
                  onClick={() => pick(i)}
                  onKeyDown={(e) => {
                    const move = (
                      { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 } as Record<string, number>
                    )[e.key]
                    if (move) {
                      e.preventDefault()
                      const k = (i + move + 63) % 63
                      pick(k)
                      ;(e.currentTarget.parentElement!.children[k] as HTMLElement).focus()
                    }
                  }}
                >
                  <Tile c={c} i={i} type={type} era={t.era} cart={cart} />
                </button>
              )
            })}
          </div>
          <div className="ip-legend">
            <span>砖红工坊</span>
            <span>青顶仓库</span>
            <span>金箱货车</span>
            <span>× 断路</span>
            {w.progressive && <span>黄旗工地</span>}
          </div>
          <h3>
            地块 {selected} · {site?.type==='道路' && c.urban ? streetName(c,selected)+' · 道路' : site?.type ?? (planned ? '在建' + planned.type : reserved(c,selected) ?? '空地')}
          </h3>
          <p>
            原貌 {landscape[c.ground[selected]]} · 地价 {c.value[selected]} 铜
            {site ? ' · ' + date(site.tick) + ' 建成' : ''}
            {renovation && ' · '+date(renovation.tick)+' 翻修'}
            {room && ' · '+room.occupants.filter(id=>t.people.alive.some(p=>p.id===id)).length+' 人居住'}
          </p>
          {planned && (
            <p>
              本地块 {planned.work}/{planned.need} 工 · 验收后付 {planned.cost} 铜
            </p>
          )}
          {project && (
            <section className="ip-detail">
              <b>
                {project.title}工程 · {project.pause ? '停工' : project.stage} · {project.done}/
                {project.total} 工
              </b>
              <progress
                style={{ width: '100%' }}
                value={project.done}
                max={project.total}
                aria-label="工程总进度"
              />
              <p>
                领用木材 {project.wood}/{materials(project).wood}，石料 {project.stone}/
                {materials(project).stone}。实付 {project.paid}/{project.cost} 铜。
                {project.builder > 0 && <>领工 {person(project.builder)}</>}
              </p>
              <p>{project.log.at(-1)?.text}</p>
              <details>
                <summary>逐季施工记录 · {date(project.id)}选址</summary>
                {project.log.map((l, i) => (
                  <p key={i}>
                    {date(l.tick)}
                    {l.until > l.tick ? ' 至 ' + date(l.until) : ''}　{l.text}
                  </p>
                ))}
              </details>
            </section>
          )}
          {site && (
            <p>
              公有 · 建造者 {person(site.builder)} 已收 {site.cost} 铜
            </p>
          )}
          {c.urban ? <p>{c.urban.trunk.length} 段主街{c.warehouse<0?'规划连接':'连通'}工坊和仓库。新路依出门人数、商路方向和货运需求扩建。街宅验收后，下季起分配住户，每栋最多 6 人。</p>
          : site?.type === '住宅' ? (
            <p>一栋按 20 人的居住需求筹建。每年优先选择沿街地价最低的空地。</p>
          ) : (
            <p>主街选线比较地价总和与路程，工坊临林、仓库近河各减 5 分，选预算内最低分。</p>
          )}
          <div className="ip-actions">
            {site?.type === '道路' && (c.block < 0 || selected === c.block) && (
              <button
                onClick={() => apply({ town: t.id, power: change, target: selected })}
                disabled={busy || w.devotion < cost}
                className="ip-change"
              >
                {change}
                {cost ? ' · ' + cost + ' 神力' : ''}
              </button>
            )}
            {c.block >= 0 && c.block !== selected && <button onClick={() => pick(c.block)}>查看断路</button>}
            {o?.escrow ? (
              <button
                onClick={() => {
                  pick(o.cell)
                  open(o.id)
                }}
              >
                定位货车
              </button>
            ) : null}
          </div>
          <p>
            {c.block < 0
              ? (c.urban ? '选中已建路段可以封路。若有其他通路，货车会绕行。' : '选择道路可阻断运输。若货车已驶过该处，仍可入库。')
              : '第 ' +
                (w.tick - c.broken + 1) +
                (interrupted(c) ? ' 季封路，城际交易暂停。' : ' 季局部封路，货车仍可通行。') +
                '满 28 季后，议会可用石料 2 和 4 铜修复。'}
          </p>
        </section>
        <section className="ip-card">
          {c.urban && <><h3>街区通行</h3><StreetLoad city={c} details/></>}
          <h3>{f ? '社员工坊 #' + f.id : '公有厂址'}</h3>
          <p>
            居民需有 8 铜储蓄，创造、合群和储蓄（最多计 24）合计达到 84
            才愿入股。离城或去世后，下次分配时席位归公。
          </p>
          {f && (
            <>
              <p>{date(f.opened)} 开业 · 每席持股一半</p>
              <div className="ip-actions">
                {f.holders.map((h, i) => (
                  <span key={i}>{person(h.id, h.name)}</span>
                ))}
              </div>
              <p>
                现款 {f.cash} · 租权 {f.lease} · 已分配 {f.paid} 铜
              </p>
              <p>
                累计经营损益 {f.profit} 铜 · 加工 {f.batches} 批
              </p>
            </>
          )}
          <h3>最近订单</h3>
          <div className="ip-actions">
            {c.orders
              .slice()
              .reverse()
              .map((x) => (
                <button
                  key={x.id}
                  onClick={() => open(x.id === o?.id ? -1 : x.id)}
                  aria-pressed={chosen?.id === x.id}
                >
                  #{x.id}
                </button>
              ))}
          </div>
          {chosen ? bill(chosen) : <p>需一名生产或贸易工人、纤维 2、工坊周转金 7 铜、公库预付 11 铜。</p>}
        </section>
      </div>
      <section className="ip-card">
        <h3>工料收支</h3>
        <p className="ip-strong">
          加工 {c.made} ＝ 厂存 {c.stock} ＋ 在途 {o?.escrow ? o.quantity : 0} ＋ 仓存 {c.supplies} ＋ 已用{' '}
          {c.used}
        </p>
        <p>
          有人居住时每季领用一份，增加 2 人份制造力和 2 点基础运力。工坊招工评分 {c.hiring}，住宅 {c.houses}{' '}
          栋，两者影响迁居选择。
        </p>
      </section>
      <section className="ip-card">
        <h3>街区银行</h3>
        <p>
          铜币用于公库和家庭支出，与城际金币不兑换。公库定存 12 铜，银行借给工坊 10 铜，五年单利
          10%，有坏账史则为 20%。先归还本金，利息归存户。
        </p>
        <p className="ip-strong">
          公库活钱 {t.people.bank} · 定存 {c.deposit} · 银行现款 {c.bank} · 托管 {o?.escrow ?? 0} · 累计核销{' '}
          {c.bad}
        </p>
        {c.notes
          .slice()
          .reverse()
          .map((n) => (
            <p key={n.id} className="ip-detail">
              借据 #{n.id} → 工坊 #{n.firm} ·{' '}
              {n.end < 0 ? (w.tick >= n.due ? '逾期' : '未到期') : n.writeoff ? '违约' : '结清'}
              <br />
              {date(n.tick)} 借，{date(n.due)} 到期。应收 {n.principal}+{n.interest} 铜，已还 {n.paid} 铜
              {n.end < 0 ? '。逾期 4 季清算。' : '，核销 ' + n.writeoff + ' 铜。'}
              <br />
              {n.payments.map(([time, amount]) => date(time) + ' 偿付 ' + amount + ' 铜').join(' · ')}
            </p>
          ))}
      </section>
      <section className="ip-card">
        <h3>最近街区流水</h3>
        {c.ledger
          .slice()
          .reverse()
          .map((l, i) => (
            <p key={i}>
              <b>{date(l.tick)}</b>　{l.text}
            </p>
          ))}
      </section>
    </section>
  )
}
