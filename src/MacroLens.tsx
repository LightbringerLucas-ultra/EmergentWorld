import { useEffect, useState, type CSSProperties } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Compass,
  Factory,
  Globe2,
  Handshake,
  History,
  ListVideo,
  Pickaxe,
  Wheat,
  Map,
  PanelRight,
  Play,
  Pause,
  StepForward,
  Store,
  Tent,
  X,
  ZoomIn,
} from 'lucide-react'
import { goods, type Good } from './core/economy'
import type { World, Town } from './core/types'
import { maxTowns } from './core/types'
import { generators, macroTopics, tradeBook, type Milestone } from './core/macro'
import { keyFor } from './flows'
import { siteTarget } from './map/lineSite'
import { campWait, musterTarget } from './core/migration'
import { allScenes as macroCases, everyStory as stories } from './supplySamples'
import {
  recentChange,
  headline,
  colors,
  pct,
  atNote,
  industry,
  expedition,
  important,
  disputeAt,
  disputes,
  partners,
  tensions,
  matches,
  type MacroChoice,
  type MacroWatch,
} from './macroView'
import './macro.css'
import { SupplyDesk } from './SupplyDesk'
import { SupplyChain } from './SupplyChain'
import { grainView, isSupply, oreView, supplyStops, type StopName } from './provisionView'

type Props = {
  w: World
  choice: MacroChoice
  choose: (choice?: MacroChoice) => void
  jump: (watch?: MacroWatch) => void
  follow: (key: string) => void
  cargo: (id: number) => void
  samples: () => void
  scene?: number
  visit: (i: number,continuous?:boolean) => void
  blocked:boolean
  rolling:boolean
  roll:(on:boolean)=>void
  recall: (event: Milestone) => void
  review: (at: import('./macroRecall').SupplyMoment) => void
  pause: () => void
  decelerate: () => void
  back?: () => void
  busy: boolean
  playing: boolean
  limit: boolean
}
type Detail = Props & { t: Town }
const visibleTopics = (w:World) => w.macro?.provision
  ? (['粮情','矿源','工业','拓殖','商路','邦交'] as const)
  : macroTopics.filter(t=>!isSupply(t))
const icons = { 总览: Globe2, 工业: Factory, 拓殖: Tent, 商路: Store, 邦交: Handshake, 粮情:Wheat, 矿源:Pickaxe }
const shortcuts = {
  总览: '重大转折',
  工业: '停摆与复苏',
  拓殖: '集结到建村',
  商路: '商埠或货源',
  邦交: '争端或和解',
  粮情: '粮情转折',
  矿源: '矿源转折',
}
const fmt = (n: number) => (n > 0 ? '+' : '') + n
const notes = {
  总览: '点城名查看当地近况，切换主题比较各城',
  工业: '亮窗随开机率变化，暗窗代表停机',
  拓殖: '营帐逐步扩建，虚线表示远征路线',
  商路: '亮线为近 32 季交货，灰线为前期旧路，粗线货量更大',
  邦交: '青色为互市，橙色为紧张，红色为争端，紫色为调停',
  粮情: '空碗标记最近一次短缺，金线运粮，青线避旱，红叉为退运',
  矿源: '亮火表示正在冶炼，蓝线运矿，红叉为退运，紫色标记星矿',
}
function Progress({ part, total }: { part: number; total: number }) {
  return (
    <div className="mxBar">
      <i style={{ width: pct(part, total) + '%' }} />
    </div>
  )
}
function Overview({ w, choice, choose }: Detail) {
  const m = w.macro!,
    book = tradeBook(w),
    id = choice.town
  const all = id === undefined
  const towns = all ? w.towns : [w.towns[id]]
  const stats = towns.map((t) => industry(w, t))
  const units = stats.reduce((n, x) => n + (x.q?.demand ?? 0), 0)
  const active = stats.reduce((n, x) => n + (x.q?.active ?? 0), 0)
  const camps = towns.filter((t) => m.camps[t.id]?.level).length
  const trips = w.trips.filter((r) => r.tag === '开拓' && (all || r.from === id)).length
  const tensionsHere = all ? tensions(w) : partners(w, id)
  const cases = all ? disputes(w).length : +!!disputeAt(w, id)
  const summary = {
    工业: units ? active + ' / ' + units + ' 台运转' : '尚未装机',
    拓殖: camps + ' 处营地 · ' + trips + ' 支队伍',
    商路: all
      ? m.hub < 0
        ? book.lanes.some((l) => l.amount)
          ? '商埠形成中'
          : '尚无交货'
        : w.towns[m.hub].name + '居首 · ' + book.cities[m.hub].amount + ' 份'
      : '近 32 季进出 ' + book.cities[id].amount + ' 份',
    邦交: tensionsHere.filter((c) => c.fair > w.tick).length + ' 处互市 · ' + cases + ' 起争端',
    粮情: all ? towns.filter(t=>t.pop&&t.drought).length+' 城旱中 · '+
      towns.filter(t=>t.pop&&grainView(w,t).shortage).length+' 城缺粮' : grainView(w,towns[0]).short,
    矿源: all ? towns.filter(t=>t.pop&&!t.eco.ore).length+' 城采空 · '+
      towns.filter(t=>oreView(w,t).wait).length+' 城待矿' : oreView(w,towns[0]).short,
  }
  return (
    <div className="mxTopics">
      {visibleTopics(w).map((topic) => {
        const I = icons[topic]
        return (
          <button key={topic} onClick={() => choose({ topic, town: id })}>
            <I style={{ color: colors[topic] }} />
            <strong>{topic}</strong>
            <span>{summary[topic]}</span>
            <ChevronRight />
          </button>
        )
      })}
      {!m.notes.length && (
        <p>从第 {m.start} 季起记录。可点「下一次变化」等待第一批货物送达，也可打开实景选段。</p>
      )}
    </div>
  )
}

function Mills({ w, t, follow, cargo }: Detail) {
  const { q, ratio, stage } = industry(w, t)
  const shipments = w.flow!.shipments.filter((s) => s.good === '能量' && s.to === t.id)
  const tally = (name: string) => t.eco.units.filter((x) => x.task === name).length
  if (!q?.demand)
    return (
      <>
        <div className="mxHead">
          <b>{stage}</b>
          <span>库存能量 {t.eco.stock.能量}</span>
        </div>
        <p>
          {t.eco.units.length
            ? '新组装的机械将在下季参与调度。'
            : '这座城市尚无机械居民。研制机械生命并完成组装后，才会有开机记录。'}
        </p>
      </>
    )
  const { lines, owed } = generators(t)
  const days = Math.min(4, q.steps.length)
  const local = (w.flow!.phase === 24 ? q.generated : [...q.generated, t.eco.generated])
    .slice(-days)
    .reduce((n, x) => n + x, 0)
  const imported = w
    .macro!.receipts.filter((r) => r.to === t.id && r.good === '能量' && r.tick > w.tick - days)
    .reduce((n, r) => n + r.n, 0)
  const paid = q.wages && w.tick - q.wages.tick < 4 ? q.wages : undefined
  const revived = q.recovered && w.tick - q.recovered < 4 && !q.disrupted && !!q.active
  return (
    <>
      <div className="mxHead">
        <b>
          {stage} · {ratio}%
        </b>
        <span>
          开机 {q.active} / {q.demand} 台
        </span>
      </div>
      <div className="mxGraph" aria-label="最近开机率">
        {q.steps.map((v, i) => {
          const power = pct(Math.floor(v / 100), v % 100)
          return (
            <div key={i} title={'第 ' + (w.tick - q.steps.length + i + 1) + ' 季 · ' + power + '%'}>
              <i style={{ height: power + '%' }} />
            </div>
          )
        })}
      </div>
      <div className="mxLine">
        <small>近 {q.steps.length} 季开机率</small>
        <small>
          {q.lost
            ? '连续停机 ' + q.lost + ' 季'
            : revived
              ? '持续复苏'
              : q.disrupted
                ? '复工观察中'
                : '本季 ' + ratio + '%'}
        </small>
      </div>
      <div className="mxLine">
        <span>
          制造 {tally('制造')}　演算 {tally('演算')}　农务 {tally('农务')}
        </span>
      </div>
      <div className="mxLine mxPower">
        <small>近 {days} 季能量</small>
        <strong>
          本地 {local}　运抵 {imported}
        </strong>
      </div>
      {owed > 0 && (
        <div className="mxWarning">
          供能班组欠薪 {owed} 铜 · 公账 {t.people.bank} 铜
        </div>
      )}
      {paid && (
        <div className="mxRelief">
          第 {paid.tick} 季补付工钱 {paid.amount} 铜
          {q.retained?.tick === paid.tick ? '，公账留存 ' + q.retained.amount + ' 铜周转' : ''}
        </div>
      )}
      <p>
        {q.outage ? '磁暴令电网断供。' : '季初可调度能量 ' + q.supply + '，每台消耗 1。'}现存{' '}
        {t.eco.stock.能量}。
        {t.eco.units.length > q.demand
          ? '新装 ' + (t.eco.units.length - q.demand) + ' 台，等待下季调度。'
          : ''}
        {q.delivery >= 0 && w.tick - q.delivery <= 8
          ? '第 ' + q.delivery + ' 季收到' + w.towns[q.source].name + '送来的 ' + q.delivered + ' 份能量。'
          : ''}
      </p>
      {shipments.map((s) => (
        <button className="mxFreight" key={s.id} onClick={() => cargo(s.id)}>
          <div className="mxLine">
            <span>
              {w.towns[s.from].name}送出能量 {s.n}
            </span>
            <small>
              跟看在途 {s.cursor}/{s.route.length - 1} 格 ›
            </small>
          </div>
          <Progress part={s.cursor} total={s.route.length - 1} />
        </button>
      ))}
      {lines.length > 0 && (
        <details className="mxGenerators">
          <summary>
            查看 {lines.length} 处供能设施 · 本季已交付 {t.eco.generated}
          </summary>
          {lines.map((l) => (
            <button className="mxRank" key={l.kind} onClick={() => follow(keyFor(w, siteTarget(t.id, l)))}>
              <b>{l.kind}</b>
              <small>
                {l.wage && l.wage.paid < l.wage.due
                  ? '欠薪 ' + (l.wage.due - l.wage.paid) + ' 铜'
                  : l.reason && l.reason !== '前班工钱未清'
                    ? l.reason
                    : l.stage}{' '}
                ›
              </small>
            </button>
          ))}
          <p>连续四季有机械运转，开机台次不少于一半，且至少三季有本地供能，才会记为持续复苏。</p>
        </details>
      )}
    </>
  )
}

function Pioneers({ w, t, follow, recall, busy }: Detail) {
  const { trip: r, yard, stage, ratio, target, village, muster } = expedition(w, t)
  if (village)
    return (
      <>
        <div className="mxHead">
          <b>新村落地 · {village.count} 人</b>
          <span>
            {w.towns[village.from].name} → {t.name}
          </span>
        </div>
        <Progress part={1} total={1} />
        <div className="mxLine">
          <small>
            第 {village.tick} 季建村 · 跋涉 {(village.route?.length ?? 1) - 1} 格
          </small>
          <small>现有 {t.pop} 人</small>
        </div>
        <p>{village.cohort?.map((p) => p.name).join('、')}</p>
      </>
    )
  if (r)
    return (
      <>
        <div className="mxHead">
          <b>
            {stage} · {r.people.length} 人
          </b>
          <span>{r.leaderName}带队</span>
        </div>
        {muster === undefined ? (
          <Progress part={r.cursor} total={r.route.length - 1} />
        ) : (
          <Progress part={Math.min(muster, 15)} total={15} />
        )}
        <div className="mxLine">
          <small>
            {muster !== undefined
              ? muster < 15
                ? '分批前往营地'
                : muster <= 19
                  ? muster < 17
                    ? '全员到营 · 等待出发'
                    : '全员到营 · 收帐装车'
                  : '离营 · 物资车随行'
              : r.mode + ' · ' + r.cursor + '/' + (r.route.length - 1) + ' 格'}
          </small>
          <small>
            余粮 {r.food} · 木 {r.kit?.wood ?? 0} · 石 {r.kit?.stone ?? 0}
          </small>
        </div>
        <div className="mxLine">
          <small>{r.boat ? r.boat.hulls + ' 艘' + r.boat.kind : '陆路行装'}</small>
          <small>
            带粮 {r.stored} · 补给 {r.supply} · 消耗 {r.ate}
          </small>
        </div>
        <p>{r.people.map((p) => p.name).join('、')}</p>
        <button className="mxFollow" onClick={() => follow('m' + r.id)}>
          <Compass />
          跟随远征队
        </button>
      </>
    )
  if (w.towns.length >= maxTowns && !yard?.level) {
    const last = w
      .macro!.notes.slice()
      .reverse()
      .find((n) => n.stage === '建村')
    return (
      <>
        <div className="mxHead">
          <b>城址已满</b>
          <span>
            {maxTowns} / {maxTowns} 城
          </span>
        </div>
        <p>全境已无新增城址。居民仍可迁入已有聚落。</p>
        {last && (
          <button className="mxFollow" disabled={busy} onClick={() => recall(last)}>
            <History />
            回看{w.towns[last.town].name}建村
          </button>
        )}
      </>
    )
  }
  return (
    <>
      <div className="mxHead">
        <b>
          {stage} · {ratio}%
        </b>
        <span>
          筹备 {t.expedition} / {target}
        </span>
      </div>
      <Progress part={t.expedition} total={target} />
      <div className="mxSteps">
        {['选地', '立棚', '备料', '装箱', '待发'].map((s, i) => (
          <span key={s} className={i <= (yard?.level ?? 0) ? 'lit' : ''}>
            {s}
          </span>
        ))}
      </div>
      <div className="mxLine">
        <span>
          营地木材 {yard?.wood ?? 0}/3　石料 {yard?.stone ?? 0}/1
        </span>
        {yard && <small>春季 {fmt(yard.gain)}</small>}
      </div>
      <p>{yard ? campWait(w, t, yard) : '每年春季核算筹备，进度到 10% 后立棚。'}</p>
      {yard && yard.level >= 3 && t.pop >= 270 && (
        <p>
          招募目标 {musterTarget(t, yard)} 名成年人。备齐木石、存粮够两季时，每 30
          人可招募一人。按整户报名，含同行家人最多 24 人，还要看可用船位。
        </p>
      )}
    </>
  )
}

function Commerce({ w, t, choice, choose, cargo }: Detail) {
  const { good } = choice
  const m = w.macro!,
    { lanes, cities, ranking } = tradeBook(w, good)
  const city = cities[t.id]
  const local = lanes
    .filter((l) => l.from === t.id || l.to === t.id)
    .sort((a, b) => (good ? +(b.to === t.id) - +(a.to === t.id) : 0))
  const arrivals = m.receipts
    .filter((r) => r.tick > w.tick - 32 && (!good || r.good === good) && (r.from === t.id || r.to === t.id))
    .reverse()
  const max = Math.max(1, ...local.map((l) => Math.max(l.amount, l.prior)))
  const old = m.markets[t.id]?.down
  const incoming = w.flow!.shipments.filter(
    (s) => s.purpose !== '济粮' && (!good || s.good === good) && (s.to === t.id || s.from === t.id),
  )
  const hub = w.towns[m.hub]
  const change = (g?: Good) => choose({ ...choice, good: g, key: undefined })
  return (
    <>
      <div className="mxHead">
        <b>{hub ? hub.name + ' · 商埠' : '商埠未定'}</b>
        <select
          aria-label="商路货品"
          value={good ?? ''}
          onChange={(e) => change((e.target.value || undefined) as Good | undefined)}
        >
          <option value="">全部货品</option>
          {['粮食', ...goods].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <div className="mxLine">
        <strong>
          {t.name} · {good ?? '总量'}
        </strong>
        <span>
          {city.amount} 份　{city.orders} 单
        </span>
      </div>
      <div className="mxLine">
        <small>
          进 {city.imports}　出 {city.exports}　往来 {city.peers.size} 城
        </small>
        <small>{city.prior ? '前期 ' + city.prior + ' 份' : '前期无交货'}</small>
      </div>
      {old && !good && (
        <div className="mxWarning">
          旧市转冷 · 第 {old.tick} 季复评 {old.prior} → {old.amount} 份
        </div>
      )}
      {incoming.length > 0 && (
        <details className="mxGenerators">
          <summary>跟看在途货物 · {incoming.length} 单</summary>
          {incoming.map((s) => (
            <button className="mxRank" key={s.id} onClick={() => cargo(s.id)}>
              <span>
                {w.towns[s.from].name} → {w.towns[s.to].name}　{s.good} {s.n}
              </span>
              <small>
                在途 {s.cursor}/{s.route.length - 1} 格 ›
              </small>
            </button>
          ))}
        </details>
      )}
      <div className="mxLine mxSub">
        <small>近 32 季交货 · 对比前 32 季</small>
        <small>前期 → 近期</small>
      </div>
      {local.length === 0 && <p>这座城市在两个时段内没有{good}交货记录。只有送达结算的货物会计入商路。</p>}
      {local.map((l) => {
        const incoming = l.to === t.id && !!good
        const primary = incoming && m.source[l.to + '/' + l.good]?.from === l.from && l.amount > 0
        return (
          <button
            className={'mxLane' + (primary ? ' mxMain' : incoming ? ' mxPast' : '')}
            key={l.from + '/' + l.to + '/' + l.good}
            onClick={() => change(good ? undefined : l.good)}
            title={l.good + ' · 最近交货在第 ' + l.last.tick + ' 季，点击切换货品筛选'}
          >
            <div className="mxLine">
              <span>
                {w.towns[l.from].name} → {w.towns[l.to].name}　{good ? (incoming ? '购入' : '售出') : l.good}
                {primary ? ' · 主供' : ''}
              </span>
              <strong>
                {l.prior} → {l.amount}
              </strong>
            </div>
            <div className="mxPair">
              <i style={{ width: (100 * l.prior) / max + '%' }} />
              <i style={{ width: (100 * l.amount) / max + '%' }} />
            </div>
          </button>
        )
      })}
      {arrivals.length > 0 && (
        <details>
          <summary>查看 {arrivals.length} 笔交货</summary>
          {arrivals.map((r) => (
            <div className="mxReceipt" key={r.id}>
              <div className="mxLine">
                <b>
                  {w.towns[r.from].name} → {w.towns[r.to].name}　{r.good} {r.n}
                </b>
                <small>{r.gold} 金</small>
              </div>
              <small>
                第 {r.tick} 季 · {r.phase} 刻　货运 #{r.order} · {r.sea ? '水陆运输' : '陆运'}
              </small>
            </div>
          ))}
        </details>
      )}
      {ranking.length > 0 && (
        <details>
          <summary>各城{good}进出总量与商埠规则</summary>
          {ranking.map((row) => (
            <button
              key={row.id}
              className="mxRank"
              onClick={() => choose({ ...choice, town: row.id, key: undefined })}
            >
              <span>{w.towns[row.id].name}</span>
              <span>
                {row.amount} 份 · {row.orders} 单
              </span>
            </button>
          ))}
          <p>
            近 32 季与至少 2 城交割 4 单、共 16
            份才有资格。每年复评，挑战者需领先仍合格的商埠两成。商埠按全部货品评定，进出各算一次。
          </p>
        </details>
      )}
    </>
  )
}

function Diplomacy({ w, t, choice, choose, follow }: Detail) {
  const d = disputeAt(w, t.id),
    links = partners(w, t.id)
  const stage = d?.campaign?.field?.stage
  const host = d?.mediation
  return (
    <>
      {d && (
        <div>
          <div className="mxHead">
            <b>{d.sides.map((s) => w.towns[s.town].name).join(' · ')}</b>
            <span>{d.stage === '战事' && stage && stage !== '已归' ? stage : d.stage}</span>
          </div>
          {d.stage === '交涉' && (
            <>
              <Progress part={w.tick - d.start} total={4} />
              <p>
                交涉还剩 {Math.max(0, 4 - w.tick + d.start)} 季。
                {d.cut
                  ? '已断交。'
                  : d.peace
                    ? '正在和谈。'
                    : host
                      ? w.towns[host.town].name + '调停，符合条件 ' + host.count + '/3 季。'
                      : '尚无商埠出面调停。'}
              </p>
            </>
          )}
          {d.outcome && <p>{d.outcome}</p>}
          <button className="mxFollow" onClick={() => follow('a' + d.id)}>
            <Compass />
            跟看争端
          </button>
        </div>
      )}
      {!d && !links.length && (
        <p>尚无跨境往来。各地每年春季权衡人口、资源、拓殖与通商，关系变化会决定互市或交涉。</p>
      )}
      {links.slice(0, 6).map((c) => {
        const other = w.towns[c.a === t.id ? c.b : c.a]
        const bond = t.polity.relations[other.id]
        return (
          <button
            key={other.id}
            className="mxRelation"
            onClick={() => choose({ ...choice, town: other.id, key: undefined })}
          >
            <div className="mxLine">
              <strong>
                {t.name} · {other.name}
              </strong>
              <span>
                {c.fair > w.tick
                  ? '互市余 ' + (c.fair - w.tick) + ' 季'
                  : c.review > w.tick
                    ? '商议互市'
                    : bond < -50
                      ? '禁运'
                      : bond <= -35
                        ? '紧张'
                        : '往来'}
                {'　'}
                {fmt(bond)}
              </span>
            </div>
            <div className="mxLine">
              <small>
                上次评议　竞争 {c.friction ? '−' + c.friction : 0}　通商 +{c.ties}
              </small>
              <small>{c.orders} 单</small>
            </div>
            {c.factors && <small>{c.factors}</small>}
          </button>
        )
      })}
    </>
  )
}

const earlier = (w: World, e: Milestone) =>
  e.tick < w.tick || (e.tick === w.tick && e.phase < (w.flow?.phase ?? 24))

function Timeline({ w, choice, choose, t, recall, busy }: Detail) {
  const local = { topic: choice.topic, town: choice.town, good: choice.good }
  const list = w.macro!.notes.filter((e) => matches(e, local)).reverse()
  const current = list.find((e) => e.id === choice.key) ?? list[0]
  const visit = (e: Milestone) => choose(atNote(choice, e, true))
  const others = list.filter((e) => e !== current)
  const entry = (e: Milestone) => (
    <button className="mxEntry" key={e.topic + e.id} onClick={() => visit(e)}>
      <small>{e.tick} 季</small>
      <span>
        {w.towns[e.town]?.name} · {e.stage}
      </span>
      <ChevronRight />
    </button>
  )
  return (
    <div className="mxTimeline">
      <div className="mxLine">
        <strong>沿革</strong>
        <small>
          {choice.town === undefined ? '全境' : t.name} · 保留 {list.length} 条
        </small>
      </div>
      {current && (
        <div className="mxEvent">
          <div className="mxLine">
            <strong>{current.stage}</strong>
            <small>
              第 {current.tick} 季 · {current.phase} 刻
            </small>
          </div>
          <p>{current.text}</p>
          {current.cause.length < 95 ? (
            <small>{current.cause}</small>
          ) : (
            <details>
              <summary>查看来由</summary>
              <p>{current.cause}</p>
            </details>
          )}
          {earlier(w, current) && (
            <button
              className="mxRecall"
              disabled={busy}
              onClick={() => recall(current)}
              title="在临时副本中回到事发时刻，可继续播放。原世界仅在本页保留，刷新前请先保存。"
            >
              <History />
              回看此刻
            </button>
          )}
        </div>
      )}
      {!current && <small>暂无符合条件的记录。</small>}
      {others.slice(0, 7).map(entry)}
      {others.length > 7 && (
        <details>
          <summary>更早的 {others.length - 7} 条记录</summary>
          {others.slice(7).map(entry)}
        </details>
      )}
    </div>
  )
}

const Details = { 总览: Overview, 工业: Mills, 拓殖: Pioneers, 商路: Commerce, 邦交: Diplomacy, 粮情: SupplyDesk, 矿源: SupplyDesk }

function Scenes({ w, scene, visit, back, busy, playing, blocked, rolling, roll, choice, choose }: Props) {
  const s = scene === undefined ? undefined : macroCases[scene]
  const group = stories.find((g) => s && g.includes(s))
  const guided=!!s && isSupply(s.topic) && !!group
  const exact=!!s && s.seed===w.seed && w.tick===s.tick && w.flow?.phase===s.phase && !w.actions.length
  const end=s===group?.at(-1)
  const canRoll=guided && !end && exact && !playing && !blocked && choice.topic===s!.topic && choice.town===s!.town
  const market=canRoll && choice.topic==='粮情' && !choice.close && w.macro?.hub===choice.town &&
    choice.town!==undefined && !!grainView(w,w.towns[choice.town]).shortage
  useEffect(()=>{
    if (!rolling || busy) return
    if (!canRoll || scene===undefined) { roll(false); return }
    // Each bookmark is a verified, unmodified world. Never replace a scene
    // the user has resumed, edited or left. Background tabs keep their place.
    const next=()=>{
      if (document.hidden) return
      // Show trade and the last ration at exactly the same instant, without
      // reconstructing the world or advancing its clock.
      if (market) {
        choose({...choice,close:true,point:'市集',tracking:false})
        roll(true)
      } else visit(scene+1,true)
    }
    const timer=window.setTimeout(next,4200)
    const pause=()=>{if(document.hidden) roll(false)}
    document.addEventListener('visibilitychange',pause)
    return ()=>{
      clearTimeout(timer)
      document.removeEventListener('visibilitychange',pause)
    }
  },[rolling,scene,busy,canRoll,market])
  if (!back) return null
  return (
    <div className={'mxScenes'+(guided?' spScenes':'')}>
      {!s && <span>临时副本 · 可继续播放</span>}
      {group && s && scene !== undefined && (
        <>
          <button aria-label="上一段实景" disabled={busy || s === group[0]} onClick={() => visit(scene - 1)}>
            <ChevronLeft />
          </button>
          <span title={guided&&!exact?'当前已离开原时间点，上一段和下一段会恢复对应实景':''}>
            {guided&&!exact?'自由推演':s.title}{' '}
            <small>
              {group.indexOf(s) + 1}/{group.length}
            </small>
          </span>
          <button
            aria-label="下一段实景"
            disabled={busy || s === group.at(-1)}
            onClick={() => visit(scene + 1)}
          >
            <ChevronRight />
          </button>
          {guided && !end && exact && <button className="spRoll"
            title={rolling?'暂停连看':'按顺序查看本组实景，每处停留约 4 秒'}
            aria-label={rolling?'暂停连看':'连看本组'} aria-pressed={rolling}
            disabled={busy || !canRoll} onClick={()=>roll(!rolling)}>
            {rolling?<Pause/>:<Play/>}<span>{rolling?'暂停':'连看'}</span>
          </button>}
        </>
      )}
      <button onClick={back} disabled={busy}>
        返回原世界
      </button>
    </div>
  )
}

export function MacroLens(p: Props) {
  const { w, choice, choose, limit, busy, jump, playing } = p
  const { topic, town, good, close, folded } = choice
  const t = w.towns[town ?? important(w, topic)] ?? w.towns[0]
  const [savedScope, waitFor] = useState('all')
  const topics = ['总览',...visibleTopics(w)] as const
  const stops = isSupply(topic) ? Object.keys(supplyStops[topic]) as StopName[] : []
  const scope = ['all','turn','world','worldTurn',...stops].includes(savedScope) ? savedScope : 'all'
  const stop = stops.find(s=>s===scope)
  const event = w.macro!.notes.find((e) => e.id === choice.key && e.topic === topic)
  const focus = scope === 'turn' || scope === 'worldTurn'
  const change = recentChange(w, choice)
  const watchTown = scope === 'world' || scope === 'worldTurn' ? undefined : town
  const name = topic === '总览' && town === undefined ? '全境' : t.name
  const Detail = Details[topic]
  const select = (topic: MacroChoice['topic']) => {
    waitFor('all')
    choose({ topic, folded: false })
  }
  const toggleClose = () =>
    choose({ ...choice, topic: topic === '总览' ? '拓殖' : topic, close: !close, town: t.id })
  const lens = { ...p, t }
  const label = close ? '回全境' : '看现场'
  const Icon = close ? Map : ZoomIn
  return (
    <div className={'macroLens'+(w.macro!.provision?' withSupply':'')} style={{ '--mx': colors[topic] } as CSSProperties}>
      <div className="mxNav" role="group" aria-label="全境演变">
        {topics.map((k) => {
          const I = icons[k]
          return (
            <button key={k} aria-label={k} title={k} aria-pressed={topic === k} onClick={() => select(k)}>
              <I />
              <span>{k}</span>
            </button>
          )
        })}
      </div>
      <div className="mxTools">
        <button title="实景选段" aria-label="实景选段" onClick={p.samples}>
          <ListVideo />
          <span>实景选段</span>
        </button>
        <button
          title={folded ? '展开详情' : '收起详情'}
          aria-label={folded ? '展开详情' : '收起详情'}
          onClick={() => choose({ ...choice, folded: !folded })}
        >
          <PanelRight />
        </button>
        <button title="退出全境演变" aria-label="退出全境演变" onClick={() => choose()}>
          <X />
        </button>
      </div>
      {!folded && (
        <div className="mxPanel">
          <div className="mxTown">
            <select
              aria-label="观察城市"
              value={town ?? ''}
              onChange={(e) => {
                const v = e.target.value
                choose({
                  ...choice,
                  town: v === '' ? undefined : Number(v),
                  close: v !== '' && close,
                  key: undefined,
                  point: undefined,
                  mine: undefined,
                  tracking: undefined,
                })
              }}
            >
              <option value="">{topic === '总览' ? '全境概况' : '全境 · ' + name}</option>
              {w.towns.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {!a.pop ? ' · 空城' : topic==='粮情' ? ' · '+grainView(w,a).short :
                    topic==='矿源' ? ' · '+oreView(w,a).short : ''}
                </option>
              ))}
            </select>
            {topic !== '总览' && topic !== '邦交' && (
              <button onClick={toggleClose}>
                <Icon />
                {label}
              </button>
            )}
            <small>{isSupply(topic) ? w.tick+' 季 '+w.flow?.phase+' 刻' : playing ? '推演中' : '第 ' + w.tick + ' 季'}</small>
          </div>
          <div className="mxScroll" key={[topic, t.id, choice.key, good].join('/')} tabIndex={0}>
            {event &&
              (topic === '商路' || topic === '邦交' || isSupply(topic) || event.stage === '建村' || event.tick < w.tick) && (
                <div className="mxSelected">
                  <small>
                    {earlier(w, event) ? '记录 · ' : ''}第 {event.tick} 季 · {event.phase} 刻
                  </small>
                  <b>{headline(w, event)}</b>
                  {earlier(w, event) && (
                    <button
                      disabled={busy}
                      onClick={() => p.recall(event)}
                      aria-label="回看所选记录"
                      title="回看所选记录的临时副本，原世界仅在本页保留"
                    >
                      <History />
                    </button>
                  )}
                </div>
              )}
            <Detail {...lens} />
            <Timeline {...lens} />
          </div>
          <div className="mxActions">
            <select aria-label="等待的事件" value={scope} onChange={(e) => waitFor(e.target.value)}>
              <option value="all">{town === undefined ? '全境变化' : t.name + '变化'}</option>
              <option value="turn">{shortcuts[topic]}</option>
              {stops.map(s=><option key={s} value={s}>{s}</option>)}
              <option value="world">不限城市</option>
              <option value="worldTurn">全境转折</option>
            </select>
            <button
              title="结算当前未完的季节，或推进一季"
              aria-label="推进一季"
              disabled={busy || limit}
              onClick={() => jump()}
            >
              <StepForward />
            </button>
            <button
              disabled={busy || limit}
              title={
                '实际推进最多 400 季，范围为' +
                (watchTown === undefined ? '全境' : t.name) +
                (good ? '的' + good : '')
              }
              onClick={() => jump({ topic, town: watchTown, good, focus, stop })}
            >
              <ChevronsRight />
              {busy ? '推演中…' : '下一次变化'}
            </button>
          </div>
        </div>
      )}
      {close && !folded && isSupply(topic) &&
        <SupplyChain w={w} t={t} choice={choice} choose={choose}/>}
      {p.back ? (
        <Scenes {...p} />
      ) : change && event?.id !== change.id ? (
        <div className="mxScenes mxLive">
          <button
            title={change.cause}
            onClick={() => {
              p.decelerate()
              choose(atNote({ ...choice, close: true }, change))
            }}
          >
            <b style={{ color: colors[change.topic] }}>{change.topic}</b>
            <span>{headline(w, change)}</span>
            <ChevronRight />
          </button>
        </div>
      ) : (
        <div className="mxKey">
          {close ? '现场 · ' + name + '　' + notes[topic].split('，')[0] : notes[topic]}
        </div>
      )}
    </div>
  )
}
