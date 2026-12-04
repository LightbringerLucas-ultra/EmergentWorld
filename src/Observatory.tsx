import { policies } from './core/council'
import { allied } from './core/campaign'
import { ongoing } from './core/plans'
import { embargo } from './core/social'
import { Coins } from 'lucide-react'
import { useState, useMemo } from 'react'
import {
  Clock,
  Users,
  Landmark,
  ScrollText,
  Sparkles,
  FlaskConical,
  House,
  ArrowLeft,
  ChevronRight,
  GitBranch,
  FastForward,
  Trees,
  Pickaxe,
  CloudSun,
  Sun,
  Wheat,
  HeartPulse,
  Gem,
  Shovel,
  PersonStanding,
  Mountain,
  Waves,
  LandPlot,
} from 'lucide-react'
import { eras, type World, type Town, type Action, type Power, type Log, type Setup } from './core/types'
import { costs, brushes, parseOrder, summary, maxTick } from './core/rules'
import { summaryExtra, type Save } from './storage'
import { colors } from './palette'
import { unionName } from './core/names'
import { names } from './core/rules'
export const date = (tick: number) => '第 ' + (Math.floor(tick / 4) + 1) + ' 年 · ' + '春夏秋冬'[tick % 4]
export const sections = {
  village: { label: '小镇', title: '进入小镇', icon: House },
  miracles: { label: '神迹', title: '创世干预', icon: Sparkles },
  economy: { label: '科技', title: '科技与经济', icon: FlaskConical },
  ecology: { label: '生态', title: '生态与收成', icon: Trees },
  households: { label: '民生', title: '家庭账本', icon: Coins },
  people: { label: '人物', title: '居民档案', icon: Users },
  polity: { label: '国家', title: '国家与迁徙', icon: Landmark },
  history: { label: '历史', title: '世界纪事', icon: ScrollText },
  time: { label: '实验', title: '时间与分支', icon: Clock },
}
export type Section = keyof typeof sections
export function SetupPanel({ value: v, change }: { value: Setup; change: (v: Setup) => void }) {
  return (
    <div className="setup">
      <label>
        人口上限
        <select
          value={v.limit}
          onChange={(e) => {
            const limit = Number(e.target.value) as Setup['limit']
            change({ ...v, limit, start: Math.min(v.start, limit) })
          }}
        >
          <option value="1000">1,000 人</option>
          <option value="10000">10,000 人</option>
        </select>
      </label>
      <label>
        初始人口
        <select value={v.start} onChange={(e) => change({ ...v, start: Number(e.target.value) })}>
          {[40, 100, 400, 1000, 4000, 10000]
            .filter((n) => n <= v.limit)
            .map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString()} 人
              </option>
            ))}
        </select>
      </label>
      <label>
        初始物种
        <select
          value={v.species ?? '混居'}
          onChange={(e) => change({ ...v, species: e.target.value as Setup['species'] })}
        >
          <option value="混居">两族混居</option>
          <option value="分居">西人类 · 东森灵</option>
          <option>人类</option>
          <option>森灵</option>
        </select>
      </label>
      <label>
        研究门槛
        <select
          value={v.pace ?? 1}
          onChange={(e) => change({ ...v, pace: Number(e.target.value) as Setup['pace'] })}
        >
          <option value="1">速览 · 标准知识量</option>
          <option value="20">长篇 · 20 倍知识</option>
          <option value="80">史诗 · 80 倍知识</option>
        </select>
      </label>
      <label>
        气候
        <select
          value={v.climate}
          onChange={(e) => change({ ...v, climate: e.target.value as Setup['climate'] })}
        >
          <option>温和</option>
          <option>严酷</option>
        </select>
      </label>
      <label>
        外交环境
        <select
          aria-label="外交环境"
          value={v.rivalry ? '争夺' : '常态'}
          onChange={(e) => change({ ...v, rivalry: e.target.value === '争夺' })}
        >
          <option value="常态">常态 · 贸易与施政</option>
          <option value="争夺">资源争夺 · 邻国竞争</option>
        </select>
      </label>
      <label>
        神迹
        <select value={Number(v.faith)} onChange={(e) => change({ ...v, faith: !!Number(e.target.value) })}>
          <option value="0">不限神力</option>
          <option value="1">信仰供能</option>
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={v.magic}
          onChange={(e) =>
            change({
              ...v,
              magic: e.target.checked,
              drive: !e.target.checked && v.drive === '灵航' ? undefined : v.drive,
            })
          }
        />
        允许魔法研究
      </label>
      <label>
        星港路线
        <select
          value={v.drive ?? ''}
          onChange={(e) => change({ ...v, drive: (e.target.value || undefined) as Setup['drive'] })}
        >
          <option value="">由各城自主选择</option>
          <option>光帆</option>
          <option disabled={!v.magic}>灵航</option>
        </select>
      </label>
    </div>
  )
}
type Props = { w: World; t: Town }
export function Politics({ w, t, inspect }: Props & { inspect: (id: number) => void }) {
  const p = t.polity
  return (
    <div className="observe">
      <h3>
        {t.name} · {p.system} · {unionName(w, t)}
      </h3>
      <div className="cards">
        <section>
          <small>在任首领</small>
          <button className="plain" disabled={p.leader === null} onClick={() => inspect(p.leader!)}>
            {p.name}
            <ChevronRight />
          </button>
          <p>{date(p.since)} 起</p>
        </section>
        <section>
          <small>共同价值</small>
          <b>{p.ideal}</b>
          <p>凝聚力 {p.unity} / 100</p>
        </section>
        <section>
          <small>信仰</small>
          <b>{p.cult}</b>
          <p>信仰强度 {p.zeal} / 100</p>
        </section>
      </div>
      {p.council.leaderVote && <p>首领选票 · {p.council.leaderVote}</p>}
      <h3>居民表决 · {p.council.policy || '待春季集会'}</h3>
      {p.council.tick >= 0 && (
        <>
          <p>
            {date(p.council.tick)}　{p.council.tally.reduce((s, v) => s + v, 0)} 名成年居民投票。
            {p.council.effect}
          </p>
          <div className="cards">
            {policies.map((k, i) => (
              <section key={k}>
                <small>{k}</small>
                <b style={{ color: p.council.policy === k ? 'var(--mint)' : undefined }}>
                  {p.council.tally[i]} 票
                </b>
                <p>{['限猎并减少污染', '提高民生救济', '用纤维换知识', '增加开拓筹备'][i]}</p>
              </section>
            ))}
          </div>
          <details>
            <summary>查看当届选票示例</summary>
            {policies.map(
              (k, i) =>
                p.council.samples[i] && (
                  <p key={k}>
                    {k} · {p.council.samples[i]}
                  </p>
                ),
            )}
          </details>
        </>
      )}
      <p>
        每八年表决。居民结合性格、家族偏好、职业、生计和环境投票。票数并列时优先延续旧政，其次按列出顺序。地方与首都施政不同，效忠目标降低
        5 点。
      </p>
      <p>{p.effect}。每年春季评估政体和外交。缺粮削弱凝聚力，贸易与共同信仰有利于结盟。</p>
      <p>
        疫病压力 {p.risk}/100 · 水分压力 {p.strain}/100 · 自主迁入 {t.arrivals}{' '}
        人。高密度、缺粮、药材短缺增加疫病风险，林木枯竭会加快长期干旱的形成。
      </p>
      {t.era === 4 && (
        <p>
          机械接纳度 {p.coexist} / 100 ·{' '}
          {p.machineLaw < 0 ? '尚无人机共治' : '人机共治已生效，有机体在岗时每春抑制疫病风险并贡献知识。'}
        </p>
      )}
      <h3>外交关系</h3>
      <table>
        <thead>
          <tr>
            <th>邻邦</th>
            <th>制度</th>
            <th>关系值</th>
            <th>状态</th>
            <th>累计交易</th>
          </tr>
        </thead>
        <tbody>
          {w.towns
            .filter((v) => v !== t && v.pop > 0)
            .map((v) => {
              const score = p.relations[v.id]
              return (
                <tr key={v.id}>
                  <td style={{ color: colors[v.id] }}>{v.name}</td>
                  <td>{v.polity.system}</td>
                  <td>{score}</td>
                  <td>
                    {p.nation === v.polity.nation
                      ? '联邦成员'
                      : w.progressive && (embargo(w, t, v) || score < -50)
                        ? '禁运'
                        : (w.progressive ? allied(w, t, v) : score >= 60)
                          ? '学术同盟'
                          : score < -50
                            ? '禁运'
                            : '往来'}
                  </td>
                  <td>{p.contacts[v.id]}</td>
                </tr>
              )
            })}
        </tbody>
      </table>
      <p>
        经历 {p.conflicts} 次冲突。{p.last}
      </p>
    </div>
  )
}
const miracles = [
  ['造陆', LandPlot, '铺设平地'],
  ['造山', Mountain, '隆起山地'],
  ['水域', Waves, '开辟浅水'],
  ['祈雨', CloudSun, '结束旱期并补水'],
  ['放鹿', Trees, '补充本地鹿群'],
  ['引狼', Trees, '引入捕食者'],
  ['净化', Waves, '减少污染并恢复地力'],
  ['赐粮', Wheat, '补充一季口粮'],
  ['繁荣', CloudSun, '八季增产'],
  ['迁入', PersonStanding, '最多迁入十人'],
  ['矿脉', Pickaxe, '增加矿产'],
  ['灵泉', Gem, '增加灵晶'],
  ['植林', Trees, '培育森林'],
  ['开垦', Shovel, '改为草原'],
  ['干旱', Sun, '八季旱灾'],
  ['疫病', HeartPulse, '损失约四分之一人口'],
] as const
export function Miracles({
  w,
  t,
  tile,
  apply,
  busy,
}: Props & { tile: number[] | null; apply: (a: Action) => void; busy: boolean }) {
  const [species, set] = useState('随机'),
    [cmd, input] = useState(''),
    [error, warn] = useState('')
  function use(power: Power) {
    const a: Action = { town: t.id, power }
    if (tile && brushes.includes(power)) {
      a.x = tile[0]
      a.y = tile[1]
    }
    if (power === '迁入' && species !== '随机') a.species = species as Action['species']
    apply(a)
  }
  return (
    <div className="observe">
      <div className="line">
        <b>{w.setup.faith ? '神力 ' + w.devotion + ' / 100 · 每春恢复' : '自由创世 · 不限神力'}</b>
        <div className="spacer" />
        <small>迁入物种</small>
        <select value={species} onChange={(e) => set(e.target.value)}>
          {['随机', '人类', '森灵'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <p>
        地形操作以{tile ? '所选地块 (' + tile.join(', ') + ')' : t.name + '村址'}为中心，半径 4
        格，村址不会被淹没。其他神迹作用于 {t.name}。点击立即生效。
      </p>
      <div className="cards">
        {miracles.map(([power, Icon, desc]) => (
          <button
            disabled={
              busy ||
              (power === '灵泉' && !w.setup.magic) ||
              (w.setup.faith && w.devotion < costs[power]) ||
              (!!w.progressive && (power === '迁入' || power === '疫病') && !!ongoing(w, t.id, power))
            }
            key={power}
            onClick={() => use(power)}
          >
            <Icon />
            {power}
            {w.setup.faith ? ' · ' + costs[power] : ''}
            <small>
              {w.progressive && (power === '迁入' || power === '疫病')
                ? ongoing(w, t.id, power)
                  ? '进行中，见进程'
                  : power === '迁入'
                    ? '下季起，四季分批落户最多十人'
                    : '下季起，四季内约四分之一人口离世'
                : desc}
            </small>
          </button>
        ))}
      </div>
      <h3>离线指令</h3>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault()
          try {
            const a = parseOrder(cmd)
            warn('')
            apply(a)
          } catch (err) {
            warn(String(err))
          }
        }}
      >
        <input
          aria-label="离线指令"
          placeholder="例如「给云汀送粮」或「让望舒丰收」"
          value={cmd}
          onChange={(e) => input(e.target.value)}
        />
        <button disabled={busy || !cmd.trim()}>执行</button>
      </form>
      <p>{error || '仅支持聚落名与上列神迹或常用同义词。文字指令默认使用村址与随机物种。'}</p>
      {w.actions.length > 0 && <small>已记录 {w.actions.length} 次操作，可在历史中查看。</small>}
    </div>
  )
}
export function Archive({
  visit,
  sourceId,
  w,
  initial,
  rewind,
  busy,
}: {
  w: World
  visit: (id: number) => void
  sourceId?: number
  initial: number
  rewind: (tick: number) => void
  busy: boolean
}) {
  const [target, filter] = useState(initial),
    [keyword, set] = useState(''),
    [recent, mode] = useState(0),
    [count, more] = useState(60)
  const [trail, trace] = useState<number[]>(sourceId === undefined ? [] : [sourceId])
  const byId = useMemo(
    () => new Map([...w.history, ...Object.values(w.sources), ...w.events].map((e) => [e.id, e])),
    [w],
  )
  const chosen = byId.get(trail.at(-1) ?? -1)
  const ids = [...byId.values()]
  const related = chosen ? ids.filter((e) => e.parents.includes(chosen.id) && e.id > chosen.id) : []
  const logs = (recent === 1 ? w.events : w.history)
    .filter(
      (e) =>
        (target < 0 || e.town === target || e.text.includes(w.towns[target].name)) &&
        (e.kind + e.text + e.cause + '#' + e.id).includes(keyword),
    )
    .reverse()
  const years = new Map<number, Log[]>()
  if (recent === 3)
    for (const e of logs) {
      const year = 1 + Math.floor(e.tick / 4)
      if (!years.has(year)) years.set(year, [])
      years.get(year)!.push(e)
    }
  function entry(e: Log) {
    return (
      <details key={e.id} open>
        <summary>
          <i style={{ background: colors[e.town] }} />
          <small>
            {date(e.tick)} · {e.kind === 'loss' ? '饥荒' : e.kind} · #{e.id}
          </small>
          {e.text}
        </summary>
        <p>{e.cause}</p>
        {Array.from(
          (e.kind === '停战' ? e.cause : e.kind === '结社' ? e.text : '').matchAll(/#(\d+)/g),
          (m, i) => (
            <button key={i} onClick={() => visit(Number(m[1]))}>
              人物 #{m[1]}
            </button>
          ),
        )}
        {!chosen && (
          <button className="plain investigate" onClick={() => trace([e.id])}>
            追踪后续 · 回溯至此
            <ChevronRight />
          </button>
        )}
        {!!e.parents.length && (
          <div className="links">
            {e.parents.map((id) => (
              <button
                className="plain"
                key={id}
                disabled={!byId.has(id)}
                onClick={() => trace([...trail, id])}
              >
                ↳ #{id} {byId.get(id)?.text ?? '明细已过保留期'}
              </button>
            ))}
          </div>
        )}
      </details>
    )
  }
  return (
    <div className="observe">
      {chosen ? (
        <>
          <button onClick={() => trace(trail.slice(0, -1))}>
            <ArrowLeft />
            返回上一层
          </button>
          <div className="timeline">{entry(chosen)}</div>
          <button disabled={busy || chosen.tick >= w.tick} onClick={() => rewind(chosen.tick)}>
            <GitBranch />
            保存当前世界并回到这一季
          </button>
          <h3>引用此记录的后续事件 · {related.length} 条</h3>
          <div className="links">
            {related
              .slice(-32)
              .reverse()
              .map((e) => (
                <button className="plain" key={e.id} onClick={() => trace([...trail, e.id])}>
                  #{e.id} {e.text}
                  <ChevronRight />
                </button>
              ))}
          </div>
          {related.length > 32 && <p>仅显示末尾 32 条。</p>}
        </>
      ) : (
        <>
          <div className="line">
            <select
              aria-label="纪事范围"
              value={Number(recent)}
              onChange={(e) => mode(Number(e.target.value))}
            >
              <option value="0">永久里程碑</option>
              <option value="2">文明年鉴</option>
              <option value="3">逐年大事</option>
              <option value="1">最近 160 条明细</option>
            </select>
            <select aria-label="聚落筛选" value={target} onChange={(e) => filter(Number(e.target.value))}>
              <option value={-1}>全部聚落</option>
              {w.towns.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <input
              hidden={recent === 2}
              placeholder="搜索事件、原因或 #编号"
              value={keyword}
              onChange={(e) => set(e.target.value)}
            />
          </div>
          {recent === 3 ? (
            <div className="timeline">
              <p>按年归并永久里程碑，仅列有记录的年份。</p>
              {Array.from(years)
                .slice(0, count)
                .map(([y, rows]) => (
                  <details key={y}>
                    <summary>
                      第 {y} 年 · {rows.length} 件 · {Array.from(new Set(rows.map((e) => e.kind))).join('、')}
                    </summary>
                    {rows.map(entry)}
                  </details>
                ))}
              {years.size > count && <button onClick={() => more(count + 60)}>更多年份</button>}
            </div>
          ) : recent === 2 ? (
            <Almanac w={w} target={target} trace={(id) => trace([id])} />
          ) : (
            <>
              <p>{logs.length} 条记录 · 点击关联编号追溯前置技术、村址或历史背景。</p>
              <div className="timeline" key={target + '-' + recent + '-' + keyword}>
                {logs.slice(0, count).map(entry)}
                {logs.length > count && <button onClick={() => more(count + 60)}>更多</button>}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

function Almanac({ w, target, trace }: { w: World; target: number; trace: (id: number) => void }) {
  const towns = w.towns.filter((t) => target < 0 || t.id === target)
  return (
    <div className="almanac">
      {towns.map((t) => {
        const events = w.history.filter((e) => e.town === t.id || e.text.includes(t.name))
        const count = (kind: string) => events.filter((e) => e.kind === kind).length
        const milestones = events.filter(
          (e) =>
            (e.kind === '科技' && e.text.includes('进入')) ||
            ['建国', '拓殖', '扩张', '迁都'].includes(e.kind) ||
            e.kind === '分裂' ||
            e.kind === '制度',
        )
        const hero = events.find((e) => e.kind === '人物')
        const heritage = Object.values(t.people.clans).sort((a, b) => b.generation - a.generation)[0]
        const trades = t.polity.contacts.reduce((a, b) => a + b, 0)
        return (
          <article key={t.id}>
            <small>
              {date(w.tick)} · {t.site} · {eras[t.era]}
            </small>
            <h3 style={{ color: colors[t.id] }}>
              {t.name} · {t.polity.system}
            </h3>
            <p>
              {date(t.founded)}，{t.origin >= 0 ? w.towns[t.origin].name + '迁出的 ' : ''}
              {t.settlers} 位先民在此定居。迄今当地有 {t.people.births.toLocaleString()} 人出生，
              {t.people.losses.toLocaleString()} 人离世，现居 {t.pop} 人。
              {heritage &&
                '本地创始家系中，' + heritage.founder + ' 一支已传至第 ' + heritage.generation + ' 代。'}
            </p>
            <p>
              经历 {count('灾害')} 起长期旱灾或疫情，{count('政体')} 次政体变更，{trades.toLocaleString()}{' '}
              次村际交易和 {t.eco.defaults} 次借款违约。
              {t.eco.assembled > 0
                ? '累计制造 ' + t.eco.assembled + ' 台机械生命，现存 ' + t.machines + ' 台。'
                : ''}
            </p>
            {[...milestones.slice(0, 9), ...(hero ? [hero] : [])].map((e) => (
              <button className="plain" key={e.id} onClick={() => trace(e.id)}>
                <small>{date(e.tick)}</small>
                {e.text}
                <ChevronRight />
              </button>
            ))}
          </article>
        )
      })}
    </div>
  )
}
function Trend({ w }: { w: World }) {
  const [key, set] = useState<'pop' | 'food' | 'machines'>('pop')
  const data = [
    ...w.series.filter((s) => s.tick < w.tick),
    {
      tick: w.tick,
      pop: w.towns.map((t) => t.pop),
      food: w.towns.map((t) => t.food),
      machines: w.towns.map((t) => t.machines),
    },
  ]
  const max = Math.max(1, ...data.flatMap((s) => s[key]))
  return (
    <>
      <div className="line">
        <select value={key} onChange={(e) => set(e.target.value as typeof key)}>
          <option value="pop">人口</option>
          <option value="food">存粮</option>
          <option value="machines">机械生命</option>
        </select>
        {w.towns.map((t) => (
          <small key={t.id} style={{ color: colors[t.id] }}>
            {t.name} {t[key]}
          </small>
        ))}
        <div className="spacer" />
        <small>每五年采样</small>
      </div>
      <svg viewBox="0 0 720 132" style={{ width: '100%' }} role="img" aria-label="聚落历史趋势">
        {[0, 1, 2].map((j) => (
          <g key={j}>
            <path d={'M48 ' + (15 + 45 * j) + 'h660'} stroke="#39505e" />
            <text x="1" y={19 + 45 * j}>
              {Math.round(max * (1 - j / 2))}
            </text>
          </g>
        ))}
        {w.towns.map((t) => (
          <polyline
            key={t.id}
            fill="none"
            strokeWidth="2"
            stroke={colors[t.id]}
            points={data
              .filter((s) => t.id < s[key].length)
              .map((s) => [48 + (s.tick / (w.tick || 1)) * 660, 105 - (s[key][t.id] / max) * 90].join(','))
              .join(' ')}
          />
        ))}
        <text x="48" y="126">
          第 1 年
        </text>
        <text x="708" textAnchor="end" y="126">
          {date(w.tick)}
        </text>
      </svg>
    </>
  )
}
export function Lab({
  link,
  load,
  w,
  files,
  busy,
  advance,
  rewind,
  save,
}: {
  w: World
  link?: Save['link']
  load: (s: Save) => void
  files: Save[]
  busy: boolean
  advance: (n: number) => void
  rewind: (n: number) => void
  save: () => void
}) {
  const [target, set] = useState(Math.max(0, w.tick - 40)),
    [which, choose] = useState<number>()
  const [metrics, changeMetrics] = useState(0)
  const groups = [
    ['人口', '存粮', '机械生命'],
    ['迁入', '迁出', '效忠'],
    ['水分', '污染', '公账铜币'],
  ]
  const metricsKeys = [
    ['pop', 'food', 'machines'],
    ['arrivals', 'departures', 'loyalty'],
    ['water', 'pollution', 'bank'],
  ] as const
  const parents = new Set(files.map((s) => s.id))
  const groupsByParent = new Map<number, Save[]>()
  for (const f of files) {
    const p = f.link?.parent
    const parent = p && p < f.id && parents.has(p) ? p : -1
    if (!groupsByParent.has(parent)) groupsByParent.set(parent, [])
    groupsByParent.get(parent)!.push(f)
  }
  const rows: [Save, number][] = []
  const stack: [Save, number][] = (groupsByParent.get(-1) ?? [])
    .slice()
    .reverse()
    .map((s) => [s, 0])
  while (stack.length) {
    const [f, n] = stack.pop()!
    rows.push([f, n])
    for (const child of (groupsByParent.get(f.id) ?? []).slice().reverse()) stack.push([child, n + 1])
  }
  const present = summary(w)
  const compare = files.find((s) => s.id === which) ?? files[0]
  return (
    <div className="observe">
      <small>
        初始 {w.setup.start} 人 · {w.setup.species ?? '混居'} · 上限 {w.setup.limit} · {w.setup.climate}气候 ·{' '}
        {w.setup.magic ? '有' : '无'}魔法 · {w.setup.pace ?? 1} 倍研发知识 · {w.actions.length} 次操作
      </small>
      <Trend w={w} />
      <h3>快速推演</h3>
      <div className="line">
        {[10, 100, 1000].map((y) => (
          <button key={y} disabled={busy || w.tick + 4 * y > maxTick} onClick={() => advance(y * 4)}>
            <FastForward />
            推进 {y} 年
          </button>
        ))}
      </div>
      <h3>回溯并创建分支</h3>
      <p>先自动保存当前世界，再回到目标季末。该季的干预会保留，之后的操作只留在原存档里。</p>
      <div className="line">
        <input
          type="range"
          aria-label="回溯时间"
          min={0}
          max={w.tick}
          value={target}
          onChange={(e) => set(+e.target.value)}
        />
        <input
          style={{ maxWidth: 100 }}
          aria-label="已过季数"
          type="number"
          min={0}
          max={w.tick}
          value={target}
          onChange={(e) => set(Math.max(0, Math.min(w.tick, Math.floor(+e.target.value))))}
        />
        <small>{date(target)}</small>
        <button disabled={busy || target === w.tick} onClick={() => rewind(target)}>
          <GitBranch />
          从此季分支
        </button>
      </div>
      <details>
        <summary>本机分支树 · {files.length} 个节点</summary>
        <p>
          {link ? '当前从 #' + link.parent + ' 的 ' + date(link.fork) + ' 继续' : '当前是新起点'}
          。选择节点查看对照。读取前请保存当前进度。JSON 只带单条历史。
        </p>
        <div className="branches">
          {rows.map(([f, n]) => (
            <div key={f.id} style={{ marginLeft: Math.min(n, 6) * 11 }}>
              {n > 0 ? '└ ' : ''}
              <button aria-pressed={f.id === compare?.id} onClick={() => choose(f.id)}>
                #{f.id} {f.world.seed} · {date(f.world.tick)}
                {f.world.phase != null ? ' · 第 ' + f.world.phase + ' 刻' : ''}
              </button>
              {f.link && (
                <small>
                  来自 #{f.link.parent} {parents.has(f.link.parent) ? date(f.link.fork) : '（已删除）'}
                </small>
              )}
              <button disabled={busy} onClick={() => load(f)}>
                读取 #{f.id}
              </button>
            </div>
          ))}
        </div>
      </details>
      <h3>存档对照</h3>
      {compare?.extra && (
        <details>
          <summary>双星、产业与生态 · 当前 / 存档</summary>
          <dl>
            {Object.entries(summaryExtra(w)).map(([k, n]) => (
              <div key={k}>
                {k}　{n} / {compare.extra![k as keyof NonNullable<Save['extra']>]}
              </div>
            ))}
          </dl>
        </details>
      )}
      {compare && (
        <select aria-label="比较指标" value={metrics} onChange={(e) => changeMetrics(Number(e.target.value))}>
          <option value={0}>人口与资源</option>
          <option value={1}>迁徙与效忠</option>
          <option value={2}>生态与民生</option>
        </select>
      )}
      <div className="line">
        <button disabled={busy} onClick={save}>
          保存对照点
        </button>
        {compare && (
          <select aria-label="对照存档" value={compare.id} onChange={(e) => choose(+e.target.value)}>
            {files.map((s) => (
              <option key={s.id} value={s.id}>
                #{s.id} · {s.world.seed} · {date(s.world.tick)}
                {s.world.phase != null ? ' · 第 ' + s.world.phase + ' 刻' : ''}
              </option>
            ))}
          </select>
        )}
      </div>
      {compare && (
        <>
          <p>
            左侧为当前世界，右侧为对照存档。「—」表示该分支尚无此城，「异址」表示同名城的位置不同。
            {w.tick !== compare.world.tick ? '两者时间不同。' : ''}
            {w.seed !== compare.world.seed ? '两者种子不同。' : ''}
            {JSON.stringify(w.setup) !== JSON.stringify(compare.world.setup) ? '世界规则不同。' : ''}
          </p>
          <table>
            <thead>
              <tr>
                {['聚落', '首都', '时代', ...groups[metrics]].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {names.slice(0, Math.max(w.towns.length, compare.world.summary.length)).map((name, i) => {
                const t = present[i]
                const b = compare.world.summary[i]
                return (
                  <tr key={i}>
                    <td>
                      {name}
                      {t && b && (t.x !== b.x || t.y !== b.y) ? '（异址）' : ''}
                    </td>
                    <td>
                      {t?.pop ? names[t.nation] : '—'} / {b?.pop ? names[b.nation] : '—'}
                    </td>
                    <td>
                      {t ? eras[t.era] : '—'} / {b ? eras[b.era] : '—'}
                    </td>
                    {metricsKeys[metrics].map((k) => (
                      <td key={k}>
                        {t?.[k] ?? '—'} / {b?.[k] ?? '—'}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
