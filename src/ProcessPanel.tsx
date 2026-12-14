import { useState } from 'react'
import {
  Swords,
  Footprints,
  Hammer,
  Flag,
  FlaskConical,
  Factory,
  Landmark,
  Orbit,
  ChevronRight,
  ArrowLeft,
  Compass,
  ScrollText,
  MapPin,
  Handshake,
  HeartPulse,
} from 'lucide-react'
import type { Action, World, Town } from './core/types'
import { expeditionGoal } from './core/migration'
import { unionName } from './core/names'
import { colors } from './palette'
import { allied, checkMission } from './core/campaign'
import { canDispute } from './core/social'
import { stamp, type Flow, type Kind } from './flows'
import { LineDetails } from './LineDetails'
import './process.css'

const icons = {
  战事: Swords,
  外交: Flag,
  建筑: Hammer,
  迁徙: Footprints,
  研究: FlaskConical,
  工艺: Factory,
  政事: Landmark,
  星际: Orbit,
  疫病: HeartPulse,
}
type Props = {
  w: World
  items: Flow[]
  item?: Flow
  town: Town | null
  busy: boolean
  choose: (f?: Flow) => void
  supply?: (topic:'粮情'|'矿源',town:number) => void
  seek: () => void
  enter: () => void
  clear: () => void
  apply: (a: Action) => void
  inspect: (id: number) => void
  expand: (f: Flow) => void
  history: (id?: number) => void
  follow: (id: number) => void
  flowMode?: boolean
  family?: (id: number) => void
  communityMode?: boolean
  seasonsMode?: boolean
  urbanMode?: boolean
  transitionsMode?: boolean
  trafficMode?: boolean
  personalMode?: boolean
  liveMode?: boolean
  enable: () => void
}
function Diplomacy({ w, apply, busy, town }: Props) {
  const [from, setFrom] = useState(town?.id ?? 0),
    [to, setTo] = useState(2)
  const towns = w.towns.filter((t) => t.pop),
    a = towns.find((t) => t.id === from) ?? towns[0]
  const others = towns.filter((t) => t.polity.nation !== a?.polity.nation)
  const b = others.find((t) => t.id === to) ?? others[0]
  if (!b) return <p>目前没有两个不同的国家可以交涉。</p>
  const goal = allied(w, a, b) ? '解盟' : '结盟'
  const reason = checkMission(w, a, b, goal)
  const peace = !canDispute(w, a) || !canDispute(w, b)
  const options = (list: Town[]) =>
    list.map((x) => (
      <option key={x.id} value={x.id}>
        {unionName(w, x)} · {x.name}
      </option>
    ))
  return (
    <div className="diplomatic">
      <label>
        本方{' '}
        <select value={a.id} onChange={(e) => setFrom(+e.target.value)}>
          {options(towns)}
        </select>
      </label>
      <label>
        对方{' '}
        <select value={b.id} onChange={(e) => setTo(+e.target.value)}>
          {options(others)}
        </select>
      </label>
      <small>
        两城关系 {a.polity.relations[b.id]} · {goal === '解盟' ? '盟国' : '未结盟'}
      </small>
      <button disabled={busy || !!reason} onClick={() => apply({ town: a.id, target: b.id, power: goal })}>
        <Handshake />
        派使团{goal}
      </button>
      {reason && <small>{reason}</small>}
      <button disabled={busy || peace} onClick={() => apply({ town: a.id, target: b.id, power: '争端' })}>
        <Swords />
        引发边境争端
      </button>
      <small>
        {peace ? '已有争端或仍在停战期。' : '先交涉四季。若断交且未和解，双方将动员，可能有人伤亡。'}
      </small>
    </div>
  )
}
function Fight({ item: f, w, busy, apply, follow }: Props & { item: Flow }) {
  const c = w.society.cases.find((c) => c.id === f.id)!
  const g = c.campaign
  const active = ['交涉', '战事'].includes(c.stage)
  return (
    <>
      {g && g.route.length > 0 && (
        <div className="fronts">
          {g.sides.map((unit, i) => {
            const side = c.sides[i]
            return (
              <div key={i} style={{ borderColor: colors[side.nation] }}>
                <b style={{ color: colors[side.nation] }}>
                  {w.towns[side.town].name} · {side.score} 分
                </b>
                <small>
                  在队 {unit.ids.length} · 士气 {unit.morale}
                  <br />
                  耗粮 {side.food} · 物资 {unit.supplies}
                  <br />伤 {side.hurt.length} 人 · 亡 {side.lost.length} 人
                </small>
              </div>
            )
          })}
        </div>
      )}
      {g?.field?.street && <details>
        <summary>{w.towns[g.field.street.town].name} · {g.field.street.stage}</summary>
        <p>现场来军 {g.field.street.contact?.attack.length??0} 人 · 接战守军 {g.field.street.contact?.defend.length??0} 人 · 已召后备 {g.field.street.reserve} 人 · 拨粮 {g.field.street.meals} 份</p>
        {g.field.street.closed===undefined && g.field.street.reserveAlarm===undefined && <button disabled={busy} onClick={()=>apply({power:'召集城防',town:g.field!.street!.town})}>召集城防</button>}
        {g.field.street.actors.filter(a=>a.role==='避难'||a.role==='后备').map(a=>{
          const p=w.towns[g.field!.street!.town].people.alive.find(v=>v.id===a.id)
          return p && <button key={a.id} onClick={()=>follow(a.id)}>{a.role} · {p.name} #{p.id}</button>
        })}
        {g.field.street.strikes.slice(-6).map(h=><p key={h.clock}>第 {Math.floor((h.clock-1)/24)+1} 季 · {(h.clock-1)%24+1} 刻，#{h.ids.join('、#')} 抵达 #{h.tile} 地块，建筑受损。</p>)}
      </details>}
      {g?.field && <details>
        <summary>交战地与参战居民</summary>
        <p>会合地块 #{g.route[g.field.battle]}{g.field.site && ' · ' + w.towns[g.field.site.town].name + g.field.site.kind + ' #' + g.field.site.tile}。</p>
        {g.field.site && <p>{(() => {
          const target = g.field.site!
          const current = w.industry.cities[target.town]?.warSites?.find(s=>s.tile === target.tile)
          return '建筑当前损伤 ' + (current?.damage ?? 0) + '/' + target.max + (current?.ruined ? ' · 已停用' : '')
        })()}</p>}
        {g.sides.map((unit,i) => {
          const t = w.towns[c.sides[i].town]
          if (!unit.ids.length) return null
          return <div className="participants" key={t.id}>{unit.ids.map(id => {
            const p = t.people.alive.find(p=>p.id===id)
            return p && <button key={id} onClick={()=>follow(id)}>跟随{p.name} #{id}</button>
          })}</div>
        })}
      </details>}
      {c.flag >= 0 && <p className="alertFlow">停战易帜 · {w.history.find((e) => e.id === c.flag)?.text}</p>}
      {active && !c.peace && (
        <div className="flow-actions">
          {(['和谈', '接济', ...(c.stage === '交涉' && !c.cut ? (['断交'] as const) : [])] as const).map(
            (power) => (
              <button
                key={power}
                disabled={busy}
                onClick={() => apply({ town: f.town, target: f.other, power })}
              >
                {power}
              </button>
            ),
          )}
        </div>
      )}
      {c.stage === '交涉' && (
        <small>
          已交涉 {w.tick - c.since}/4 季。
          {g && !c.cut && !c.peace && '和解条件已满足 ' + g.concord + '/3 季。'}
          {c.peace
            ? '双方已接受和谈。'
            : c.cut
              ? '已断交，可和谈或接济。'
              : '断交会停止贸易，交涉失败后进入战事。'}
        </small>
      )}
    </>
  )
}
function Detail(props: Props & { item: Flow }) {
  const { w, item: f, expand, inspect, choose, apply, busy } = props
  const Icon = icons[f.kind],
    last = f.notes.at(-1)
  const [roster, showRoster] = useState(false)
  return (
    <>
      <button className="plain allFlows" onClick={() => choose()}>
        <ArrowLeft />
        全部进程
      </button>
      <div className="flow-heading" data-kind={f.kind}>
        <span className="glyph">
          <Icon />
        </span>
        <div>
          <small>
            {f.kind} · {stamp(f.start)}开始
          </small>
          <h3>{f.title}</h3>
        </div>
      </div>
      <div className="phases">
        {f.stages.map((s) => (
          <span key={s} aria-current={s === f.stage ? 'step' : undefined}>
            {s}
          </span>
        ))}
      </div>
      <div className="flow-focus">
        <b>{f.stage}</b> · {f.brief}
        {f.progress && (
          <div className="flow-meter">
            <progress max={Math.max(1, f.progress[1])} value={f.progress[0]} />
            <small>
              {f.progress[0]} / {f.progress[1]} {f.progress[2]}
            </small>
          </div>
        )}
      </div>
      {f.kind === '工艺' && f.map && <LineDetails world={w} target={f.map} follow={props.follow} family={props.family} supply={props.supply} />}
      {f.kind === '战事' && <Fight {...props} />}
      {f.trip != null &&
        w.trips
          .filter((r) => r.id === f.id)
          .map((r) => (
            <div key={r.id}>
              {r.food < r.people.length && (
                <p className="alertFlow">
                  口粮不足一季 · 每季需 {r.people.length} 份。
                  {!r.returning && '连续缺粮 ' + r.hunger + '/3 季，满三季返程。'}
                </p>
              )}
              <button
                className="plain"
                onClick={() => props.follow(r.people.find((p) => p.id === r.lead)?.id ?? r.people[0].id)}
              >
                跟随旅人
              </button>
              <button disabled={busy} onClick={() => apply({ town: f.town, power: '援粮', target: f.id })}>
                为旅队援粮 · {r.people.length * 2} 份
              </button>
            </div>
          ))}
      {last && (
        <p className="lastTick">
          <small>{stamp(last.until ?? last.tick)}</small>
          {last.text}
        </p>
      )}
      {f.notes.length > 1 && (
        <details className="flow-notes">
          <summary>经过 · {f.notes.length} 条</summary>
          <ol>
            {f.notes.map((n, i) => (
              <li key={i}>
                <small>
                  {stamp(n.tick)}
                  {n.until != null && n.until > n.tick ? ' 至 ' + stamp(n.until) : ''}
                </small>
                {n.text}
              </li>
            ))}
          </ol>
        </details>
      )}
      {!!f.people?.length && (
        <details onToggle={(e) => showRoster(e.currentTarget.open)}>
          <summary>参与者 · {f.people.length} 人</summary>
          {roster && (
            <div className="participants">
              {f.people.map((id) => {
                const p = w.towns
                  .flatMap((t) => [t.people.alive, t.people.dead])
                  .concat(w.trips.map((r) => r.people))
                  .map((a) => a.find((x) => x.id === id))
                  .find(Boolean)
                return (
                  <button key={id} onClick={() => inspect(id)}>
                    {p?.name} #{id}
                  </button>
                )
              })}
            </div>
          )}
        </details>
      )}
      <div className="flow-actions">
        <button onClick={() => choose(f)}>
          <MapPin />
          定位
        </button>
        <button onClick={() => expand(f)}>
          <ScrollText />
          详细资料
        </button>
      </div>
    </>
  )
}

export function ProcessPanel(props: Props) {
  const { w, item, items, choose, town, busy } = props
  const [archive, past] = useState(false),
    [category, filter] = useState<Kind | ''>(''),
    [all, more] = useState(false)
  const active = items.filter((f) => !f.done).length
  let list = items.filter((f) => f.done === archive && (!category || category === f.kind))
  if (archive) list.sort((a, b) => (b.notes.at(-1)?.tick ?? b.start) - (a.notes.at(-1)?.tick ?? a.start))
  else if (town)
    list.sort(
      (a, b) =>
        Number(b.town === town.id || b.other === town.id) - Number(a.town === town.id || a.other === town.id),
    )
  return (
    <section className="panel flow-panel">
      {item ? (
        <Detail {...props} item={item} key={item.key} />
      ) : (
        <>
          <h2>
            <Compass />
            世界进程 <span className="spacer" />
            <small>{active} 项进行中</small>
          </h2>
          {town && (
            <div className="focus-town">
              <b>{town.name}</b> · {town.pop} 人{' '}
              <button className="plain" onClick={props.enter}>
                近看
              </button>
              <button className="plain" onClick={props.clear}>
                取消
              </button>
            </div>
          )}
          {((props.urbanMode && !w.flow?.urban && !w.flow?.nextUrban) || (props.seasonsMode && !w.flow?.seasons && !w.flow?.nextSeasons) || (props.communityMode && !w.flow?.community && !w.flow?.nextCommunity) || (props.transitionsMode && !w.flow?.transitions && !w.flow?.nextTransitions) || (props.trafficMode && !w.flow?.traffic && !w.flow?.nextTraffic) || (props.personalMode && !w.flow?.personal && !w.flow?.nextPersonal) || (props.flowMode && !w.flow?.individual && !w.flow?.nextIndividual) ||
            !w.progressive ||
            (props.liveMode && !w.living)) && (
            <details>
              <summary>此世界沿用旧规则</summary>
              <p>启用前会自动保存，旧进度可在存档中读取。</p>
              <button disabled={busy} onClick={props.enable}>
                {props.urbanMode ? '保存并启用街巷生长' : props.seasonsMode ? '保存并启用四季与舟运生产' : props.communityMode ? '保存并启用城防与师徒采运' : props.transitionsMode ? '保存并启用战役与工艺转型' : props.trafficMode ? '保存并启用排队与补运' : props.personalMode && w.flow?.individual ? '保存并启用个人交货与建村' : props.flowMode
                  ? w.flow
                    ? '保存并启用居民行动'
                    : '保存并启用连续世界'
                  : props.liveMode
                    ? '保存并启用现场'
                    : '保存并启用进程'}
              </button>
            </details>
          )}
          <div className="flow-tabs">
            <button
              aria-pressed={!archive}
              onClick={() => {
                past(false)
                more(false)
              }}
            >
              进行中
            </button>
            <button
              aria-pressed={archive}
              onClick={() => {
                past(true)
                more(false)
              }}
            >
              已结束
            </button>
            <select
              aria-label="进程分类"
              value={category}
              onChange={(e) => {
                more(false)
                filter(e.target.value as Kind)
              }}
            >
              <option value="">全部</option>
              {Object.keys(icons).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
          {w.progressive && !archive && (
            <details className="diplomenu">
              <summary>
                <Flag />
                外交与战事
              </summary>
              <Diplomacy {...props} />
            </details>
          )}
          <div className="flow-list">
            {list.slice(0, all ? list.length : 5).map((f) => {
              const Icon = icons[f.kind]
              return (
                <button className="flow-row" data-kind={f.kind} key={f.key} onClick={() => choose(f)}>
                  <span className="glyph">
                    <Icon />
                  </span>
                  <span>
                    <b>{f.title}</b>
                    <small>
                      {f.kind} · {f.stage}
                      {f.progress && f.progress[1] > 0
                        ? '　' + f.progress[0] + '/' + f.progress[1] + f.progress[2]
                        : ''}
                    </small>
                  </span>
                  <ChevronRight />
                </button>
              )
            })}
          </div>
          {!list.length && <p>{archive ? '暂无已结束的进程。' : '当前没有这类进程。推进一季看看。'}</p>}
          {list.length > 5 && (
            <button className="plain" onClick={() => more(!all)}>
              {all ? '收起列表' : '展开其余 ' + (list.length - 5) + ' 项'}
            </button>
          )}
          <SeasonLog w={w} history={props.history} />
          {archive ? (
            <button onClick={() => props.history()}>
              <ScrollText />
              完整年鉴
            </button>
          ) : (
            <details>
              <summary>
                <Footprints />
                等一队人出发
              </summary>
              <small>开拓筹备每年春天更新。即使备齐物资，也要有人愿意出发，并找到可定居的土地。</small>
              {w.towns
                .filter((t) => t.pop > 0)
                .map((t) => {
                  const goal = expeditionGoal(w, t)
                  return (
                    <div className="flow-meter" key={t.id}>
                      <small>{t.name}</small>
                      <progress value={t.expedition} max={goal} />
                      <small>{Math.min(100, Math.floor((100 * t.expedition) / goal))}%</small>
                    </div>
                  )
                })}
              <small>最多推进全世界 1,000 年，遇到旅队出发即暂停。可先保存。</small>
              <button disabled={busy} onClick={props.seek}>
                等到出发
              </button>
            </details>
          )}
        </>
      )}
    </section>
  )
}

function SeasonLog({ w, history }: Pick<Props, 'w' | 'history'>) {
  const [active, show] = useState(false)
  const season = w.events.filter((e) => e.tick === w.tick)
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget === e.target) show(e.currentTarget.open)
      }}
    >
      <summary>
        <ScrollText />
        本季经过 · {season.length} 条
      </summary>
      {active && (
        <div className="seasonNotes">
          <small>按发生顺序排列。点开查看原因和已记录的后续。</small>
          {season.map((e) => (
            <button key={e.id} onClick={() => history(e.id)}>
              <small>#{e.id}</small>
              {e.text}
            </button>
          ))}
          <button onClick={() => history()}>查看历史年鉴</button>
        </div>
      )}
    </details>
  )
}
