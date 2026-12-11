import { aspirations, customs } from './core/social'
import { LifeBook } from './LifeBook'
import { stride } from './core/types'
import { useEffect, useState } from 'react'
import type { Action, Job, Town, World } from './core/types'
import {
  choices,
  effort,
  goals,
  jobs,
  route,
  temperament,
  lineage,
  type Person,
  type Ancestor,
} from './core/people'
import { avatar } from './map/resident'
import './people.css'

type RecordPerson = Person | Ancestor
type Tab = '传记' | '居民' | '故人' | '机械生命' | '家族'
type Apply = (a: Action) => void
const date = (tick: number) => '第 ' + (1 + Math.floor(tick / 4)) + ' 年' + '春夏秋冬'[tick % 4]
const status = (k: RecordPerson) => ('cause' in k ? '已故' : k.age < 64 ? '幼年' : k.job)
const year = (k: RecordPerson) => Math.floor(k.age / 4) + ' 岁'

function Portrait({ k }: { k: RecordPerson }) {
  return <span className="pp-face">{'job' in k ? <img alt="" src={avatar(k)} /> : k.name[0]}</span>
}

function Family({ w, t, k, jump }: { w: World; t: Town; k: RecordPerson; jump: (p: RecordPerson) => void }) {
  const all = w.towns.flatMap((v) => [...v.people.alive, ...v.people.dead])
  const base = w.orbit.colony
  if (base) all.push(...base.people.alive, ...base.people.dead)
  for (const r of [...w.trips, ...w.orbit.flights]) all.push(...r.people)
  const c = lineage(w, t, k)
  const social = 'job' in k ? [k.coParent, k.friend] : []
  const home = (p: RecordPerson) =>
    (base ? w.towns.concat(base) : w.towns).find((v) =>
      'job' in p ? v.people.alive.includes(p) : v.people.dead.includes(p),
    )!
  const children = all.filter((p) => p.mother === k.id || p.father === k.id)
  const card = (p: RecordPerson) => (
    <button key={p.id} onClick={() => jump(p)}>
      <Portrait k={p} />
      <span>
        {p.name}
        <small>
          {home(p)?.name ?? '在途'} · {status(p)} · {year(p)}
        </small>
      </span>
    </button>
  )
  return (
    <>
      <p>
        {date(c.founded)}，{c.founder} 在{w.towns[k.clan % stride].name}开创家系。共记录 {c.total}{' '}
        人，最远传至第 {c.generation} 代。{c.firstMaster}
        {c.record}
      </p>
      <div className="pp-family">
        {['母亲', '父亲'].map((label, i) => {
          const id = i ? k.father : k.mother
          const parent = all.find((p) => p.id === id)
          return (
            <div key={label}>
              <h4>{label}</h4>
              {parent ? card(parent) : <small>{id ? '#' + id + ' 档案已过期' : '定居前家系未知'}</small>}
            </div>
          )
        })}
      </div>
      <h4>子女 · 现存档案 {children.length} 份</h4>
      <div className="pp-family">{children.map(card)}</div>
      <div className="pp-family">
        {social.map((id, i) => {
          const p = all.find((n) => n.id === id)
          return p ? (
            <div key={i}>
              <h4>{i ? '好友' : '最近共同育儿者'}</h4>
              {card(p)}
            </div>
          ) : null
        })}
      </div>
      <p>点击亲属可追溯上下代。家系与姓氏继承自父母其中一方，远代故人会逐步退出名册。</p>
    </>
  )
}

function Clans({ w, t, jump }: { w: World; t: Town; jump: (p: Person) => void }) {
  const [q, setQ] = useState('')
  const [offset, setOffset] = useState(0)
  const live = new Map<number, { count: number; first: Person }>()
  for (const pool of [
    ...w.towns.map((t) => t.people.alive),
    ...w.trips.map((r) => r.people),
    ...(w.orbit.colony ? [w.orbit.colony.people.alive] : []),
    ...w.orbit.flights.map((r) => r.people),
  ])
    for (const r of pool) {
      const row = live.get(r.clan)
      if (row) row.count++
      else live.set(r.clan, { count: 1, first: r })
    }
  const list = Object.entries(t.people.clans)
    .filter(([id, c]) => id.includes(q) || c.founder.includes(q))
    .sort(([a], [b]) => (live.get(+b)?.count ?? 0) - (live.get(+a)?.count ?? 0))
  return (
    <>
      <p>源自{t.name}的家系，按全世界在世人数排序。开创者、首位熟练者与交付纪录长期保存。</p>
      <div className="pp-bar">
        <input
          aria-label="查找家系"
          placeholder="开创者姓名或家系编号"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setOffset(0)
          }}
        />
        <button disabled={!offset} onClick={() => setOffset(offset - 6)}>
          上页
        </button>
        <button disabled={offset + 6 >= list.length} onClick={() => setOffset(offset + 6)}>
          下页
        </button>
      </div>
      {!list.length && <p>没有匹配的家系。</p>}
      <div className="pp-clans">
        {list.slice(offset, offset + 6).map(([id, c]) => {
          const living = live.get(+id)
          return (
            <div key={id}>
              <b>
                {c.founder} 家系 #{id}
              </b>
              <small>　{date(c.founded)}起</small>
              <h4>
                历经 {c.generation} 代 · 在世 {living?.count ?? 0} / 累计 {c.total} 人
              </h4>
              <p>
                {c.firstMaster}
                {c.record}
              </p>
              {living && <button onClick={() => jump(living.first)}>查看 {living.first.name}</button>}
            </div>
          )
        })}
      </div>
    </>
  )
}

function Mind({ w, t, p, apply }: { w: World; t: Town; p: Person; apply: Apply }) {
  const [job, setJob] = useState(p.job)
  const adult = p.age >= 64
  return (
    <>
      <div className="pp-values">
        {temperament.map((n, i) => (
          <span key={n}>
            {n}
            <b>{p.traits[i]}</b>
          </span>
        ))}
      </div>
      {adult ? (
        <>
          <h4>当前职业评分</h4>
          <div className="pp-scroll">
            <table>
              <thead>
                <tr>
                  {['职业', '缺口', '性格', '物种', '动机', '经验', '合计'].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {choices(w, t, p).map((s) => (
                  <tr key={s.job} className={s.job === p.job ? 'pp-active' : ''}>
                    <th>{s.job}</th>
                    {[s.gap, s.trait, s.species, s.desire, s.skill, s.score].map((x, i) => (
                      <td key={i}>{x}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            每轮工作结束时选择得分最高的职业。缺口依据聚落需要和其他居民的分工计算。转职会清空当前经验。动机包括生计、社团习俗、长期志向、战事记忆和工坊招工（本城{' '}
            {w.industry.cities[t.id]?.hiring ?? 0}）。
          </p>
          <div className="pp-bar">
            <select value={job} aria-label="指派职业" onChange={(e) => setJob(e.target.value as Job)}>
              {jobs.map((j) => (
                <option key={j}>{j}</option>
              ))}
            </select>
            <button onClick={() => apply({ power: '指派', town: t.id, person: p.id, job })}>指派 6 年</button>
            <small>{p.order > w.tick ? '尚余 ' + (p.order - w.tick) + ' 季' : '当前自主择业'}</small>
          </div>
        </>
      ) : (
        <p>满 16 岁后开始工作，可在此指派职业。</p>
      )}
    </>
  )
}

function Daily({ p, w, t, jump }: { p: Person; w: World; t: Town; jump: (p: Person) => void }) {
  const measures = [
    ['健康', p.health],
    ['饱食', 100 - p.hunger],
    ['铜币', p.wealth],
    ['专注', p.focus],
  ] as const
  const plan = route(p)
  const kin = p.helper ? t.people.alive.find((x) => x.id === p.helper) : undefined
  return (
    <>
      <div className="pp-values">
        {measures.map(([n, v]) => (
          <span key={n} title={n === '铜币' ? '个人存款，明细见账目。' : n}>
            {n}
            <b>{v}</b>
            {n !== '铜币' && (
              <i>
                <em style={{ width: v + '%' }} />
              </i>
            )}
          </span>
        ))}
      </div>
      {p.age < 64 ? (
        <p>成长中 · 距成年还有 {64 - p.age} 季</p>
      ) : (
        <>
          <h4>
            {goals[jobs.indexOf(p.job)]}
            <small>
              下季劳力 {(effort(p) / 100).toFixed(2)} · {p.order > w.tick ? '受指派' : '自主'}
            </small>
          </h4>
          <div className="pp-steps">
            {plan.path.map(({ name, cost }, i) => (
              <span key={name} className={!i ? 'pp-active' : ''}>
                {name}
                <small>费力 {cost}</small>
              </span>
            ))}
          </div>
          <details>
            <summary>
              计划依据 · 费力合计 {plan.cost} · 技能 {p.skill}/48 · 已交付 {p.completed} 次
            </summary>
            <p>
              每季执行一步，重算完成目标最省力的路线。专注低于 30 时，作业前需恢复。休整费力 4，动用 4
              铜币有偿休整费力 3，接受亲友照料费力 2。技能达到 24 可跳过备工。每次交付增加 2
              点技能，向亲友学艺增加 3 点。
            </p>
            {kin ? (
              <button onClick={() => jump(kin)}>
                可互助 · {kin.name} #{kin.id}
              </button>
            ) : (
              <p>本季未安排亲友互助。</p>
            )}
          </details>
        </>
      )}
      <h4>
        近期记忆
        <small>
          自然寿命 {Math.floor(p.life / 4)} 岁 · 耐饥 {p.tolerance}/99
        </small>
      </h4>
      {p.memories
        .slice()
        .reverse()
        .map(([tick, line], i) => (
          <div className="pp-note" key={i}>
            <small>{date(tick)}</small>
            {line}
          </div>
        ))}
      <h4>志向与信仰</h4>
      <p>
        {p.creed < 0
          ? '未入社'
          : w.society.guilds[p.creed].name +
            ' · ' +
            customs[w.society.guilds[p.creed].rite] +
            '（' +
            jobs[w.society.guilds[p.creed].rite] +
            ' +2）'}
      </p>
      {p.calling >= 0 ? (
        <p>
          {date(p.vowed)} {p.sponsor ? '向 #' + p.sponsor + ' 承诺' : '自愿'}
          {aspirations[p.calling]}。{jobs[p.calling]}交付 {p.progress}/6，生涯已践约 {p.kept} 次。
          {p.progress < 6 ? '当前志向 +' + (7 + Math.min(3, p.kept)) + ' 分。' : '本期已践约。'}
        </p>
      ) : (
        <p>成年后的春季决定志向。</p>
      )}
      {p.trauma > w.tick && (
        <p>
          受与{w.towns[p.victimized].name}的战事影响，守护 +8，余 {p.trauma - w.tick} 季。
        </p>
      )}
      {p.fearsUntil > w.tick && <p>缺粮经历使采集评分增加 9 分，还将持续 {p.fearsUntil - w.tick} 季。</p>}
    </>
  )
}

export function PeoplePanel({
  w,
  t,
  apply,
  person,
  wallet,
  remember,
  locate,
  openLog,
  visit,
}: {
  w: World
  t: Town
  apply: Apply
  person?: number
  openLog?: (id: number) => void
  locate?: (id: number) => void
  remember?: (id: number, wallet: boolean) => void
  wallet?: boolean
  visit?: (town: number, id: number) => void
}) {
  const [tab, setTab] = useState<Tab>('居民')
  const [view, setView] = useState('日常')
  const [query, setQuery] = useState('')
  const [id, setId] = useState(person)
  const [page, setPage] = useState(0)
  const size = 8
  const { alive, dead } = t.people
  const tabs: Tab[] = ['居民', '故人', '机械生命', '家族']
  const units = t.eco.units,
    clanCount = Object.keys(t.people.clans).length
  function changeTab(value: Tab) {
    setTab(value)
    setPage(0)
    setQuery('')
    setId(undefined)
    setView('日常')
  }
  function jump(k: RecordPerson) {
    const owner = w.towns.find((v) => ('job' in k ? v.people.alive.includes(k) : v.people.dead.includes(k)))
    if (!owner) {
      setTab('传记')
      setId(k.id)
      return
    }
    if (owner && owner.id !== t.id) {
      visit?.(owner.id, k.id)
      return
    }
    setTab('job' in k ? '居民' : '故人')
    setQuery('')
    setPage(Math.floor(('job' in k ? alive.indexOf(k) : dead.length - dead.indexOf(k) - 1) / size))
    setId(k.id)
  }
  useEffect(() => {
    changeTab('居民')
    const p = alive.find((k) => k.id === person) ?? dead.find((k) => k.id === person)
    if (p) jump(p)
    else if (person) {
      setTab('传记')
      setId(person)
    }
    if (wallet && p) setView('账目')
  }, [t.id, person, wallet])
  const list: RecordPerson[] = tab === '居民' ? alive : tab === '故人' ? dead.slice().reverse() : []
  const q = query.trim()
  const matches = q
    ? list.filter(
        (k) => [k.name, k.species, status(k), '#' + k.id].some((x) => x.includes(q)) || q === '家系' + k.clan,
      )
    : list
  const last = Math.max(0, Math.ceil(matches.length / size) - 1)
  const start = Math.min(page, last) * size
  const batch = matches.slice(start, start + size)
  const k = batch.find((p) => p.id === id) ?? batch[0]
  useEffect(() => {
    if (k) remember?.(k.id, view === '账目')
  }, [k?.id, view])
  return (
    <div className="pp">
      <div className="pp-bar">
        {tabs.map((key, i) => (
          <button key={key} aria-pressed={tab === key} onClick={() => changeTab(key)}>
            {key} {[alive.length, dead.length, units.length, clanCount][i]}
          </button>
        ))}
        <button
          aria-pressed={tab === '传记'}
          onClick={() => {
            if (k) setId(k.id)
            setTab('传记')
          }}
        >
          传记
        </button>
      </div>
      {tab === '传记' ? (
        <LifeBook openLog={openLog} w={w} id={id} key={id} />
      ) : tab === '家族' ? (
        <Clans
          w={w}
          t={t}
          jump={(p) => {
            jump(p)
            setView('家谱')
          }}
        />
      ) : tab === '机械生命' ? (
        <>
          <p>按制造顺序编号。工作需要能源，休眠时不贡献劳力。</p>
          {units.length ? (
            <div className="pp-units">
              {units.map((x) => (
                <div key={x.id}>
                  <b>
                    {t.name} {String(x.id).padStart(2, '0')} 号
                  </b>
                  <span>{x.task}</span>
                  <small>
                    {date(x.born)}造 · 通电 {x.wear}/320 季
                  </small>
                </div>
              ))}
            </div>
          ) : (
            <p>此地当前没有机械生命。</p>
          )}
        </>
      ) : (
        <div className="pp-grid">
          <div className="pp-list">
            <input
              placeholder="姓名、编号、物种或职业"
              aria-label="查找居民"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(0)
              }}
            />
            <div className="pp-batch">
              {batch.map((p) => (
                <button key={p.id} aria-pressed={k?.id === p.id} onClick={() => setId(p.id)}>
                  <Portrait k={p} />
                  <b>{p.name}</b>
                  <small>
                    {year(p)} · {status(p)}
                  </small>
                </button>
              ))}
            </div>
            {last > 0 && (
              <div className="pp-bar pp-pages">
                <button onClick={() => setPage(Math.min(page, last) - 1)} disabled={!page}>
                  上页
                </button>
                <small>
                  {Math.min(page, last) + 1} / {last + 1}
                </small>
                <button disabled={page >= last} onClick={() => setPage(page + 1)}>
                  下页
                </button>
              </div>
            )}
          </div>
          {!k ? (
            <p>
              {q ? '没有匹配的档案。' : tab === '故人' ? '尚无故人。' : '此地无人居住，可通过迁入重新定居。'}
            </p>
          ) : (
            <div className="pp-detail">
              <div className="pp-head">
                <Portrait k={k} />
                <div>
                  <b>{k.name}</b>{' '}
                  <small>
                    #{k.id}
                    {k.id === t.polity.leader && ' · 首领'}
                  </small>
                  <div>
                    {k.species} · {k.sex} · {year(k)} · {status(k)}
                  </div>
                </div>
                <button
                  title="在当前名册查找同一家系"
                  onClick={() => {
                    setQuery('家系' + k.clan)
                    setPage(0)
                  }}
                >
                  家系 {k.clan}
                  <small>第 {k.generation} 代</small>
                </button>
              </div>
              {'job' in k ? (
                <>
                  <div className="pp-bar pp-sub">
                    {locate && <button onClick={() => locate(k.id)}>地图定位</button>}
                    {['日常', '择业与指派', '账目', '家谱'].map((v) => (
                      <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
                        {v}
                      </button>
                    ))}
                  </div>
                  {view === '日常' ? (
                    <Daily w={w} t={t} p={k} jump={jump} />
                  ) : view === '家谱' ? (
                    <Family w={w} t={t} k={k} jump={jump} />
                  ) : view === '账目' ? (
                    <Wallet w={w} t={t} p={k} jump={jump} follow={locate} />
                  ) : (
                    <Mind key={k.id} t={t} p={k} w={w} apply={apply} />
                  )}
                </>
              ) : (
                <>
                  <p>
                    {date(k.tick)}因{k.cause}离世。
                  </p>
                  <Family
                    w={w}
                    t={t}
                    k={k}
                    jump={(p) => {
                      jump(p)
                      setView('家谱')
                    }}
                  />
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
import { Wallet } from './HouseholdPanel'
