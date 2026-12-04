import { useEffect, useMemo, useRef, useState } from 'react'
import { previewBallots } from './client'
import {
  maxBallots,
  maxDetailedPolls,
  sharedLabels,
  voterLabels,
  type Vote,
  type Poll,
} from './core/referendum'
import type { Town, World } from './core/types'
import './referendum.css'

type Visit = (town: number, id: number) => void
const date = (tick: number) => '第 ' + (1 + Math.floor(tick / 4)) + ' 年' + '春夏秋冬'[tick % 4]
const signed = (n: number) => (n > 0 ? '+' : '') + n
const result = (v: Poll) => (v.passed ? '通过' : v.yes === v.no ? '平票留国' : '否决')

function reasons(p: Poll, family: Vote[]) {
  const names = [...sharedLabels, ...voterLabels.slice(0, p.individual.length)]
  const positive = [
    '对原国效忠较低',
    '新首都更近',
    '国内援助',
    '粮食或报酬短缺',
    '与原首都政策不同',
    '更愿意冒险',
    '职业倾向改变',
    '饥饿或积蓄少',
    '亲友和家族联系',
    '抚养负担',
    '信仰或战事经历倾向脱离',
  ]
  const negative = [
    '对原国仍有效忠',
    '新首都更远',
    '受惠于原国援助',
    '生计压力',
    '更认同原首都的政策',
    '更倾向维持关系',
    '职业依赖既有合作',
    '有一定积蓄',
    '亲友和家族联系',
    '照顾未成年人',
    '信仰或战事经历倾向留国',
  ]
  return [true, false]
    .map((yes) => {
      const group = family.filter((v) => v.score > 0 === yes)
      if (!group.length) return ''
      const values = names.map((_, i) =>
        i < p.common.length
          ? p.common[i]
          : group.reduce((n, r) => n + r.factors[i - p.common.length], 0) / group.length,
      )
      const largest = (yes ? Math.max : Math.min)(...values)
      if (!largest) return '留国者没有明显偏向，按零分留国。'
      const why = values
        .map((v, i) => (v === largest ? (yes ? positive : negative)[i] : ''))
        .filter(Boolean)
        .join('、')
      return (
        (yes ? '赞成' : '留国') +
        '者最主要的理由是' +
        why +
        '（每人平均 ' +
        signed(Math.round(largest * 10) / 10) +
        ' 分）。'
      )
    })
    .join('')
}
function Ballots({ w, p, inspect }: { w: World; p: Poll; inspect?: Visit }) {
  const [query, setQuery] = useState('')
  const [side, setSide] = useState('全部')
  const [page, setPage] = useState(0)
  const grouped = useMemo(() => {
    const byHouse = new Map<number, Vote[]>()
    for (const voter of p.votes ?? []) {
      const family = byHouse.get(voter.household)
      if (family) family.push(voter)
      else byHouse.set(voter.household, [voter])
    }
    return [...byHouse.values()]
  }, [p])
  const locations = useMemo(() => {
    const m = new Map<number, number>()
    for (const t of w.towns) for (const r of t.people.alive) m.set(r.id, t.id)
    return m
  }, [w])
  const q = query.trim().replace(/^#/, '')
  const families = grouped.filter((f) => {
    if (q && String(f[0].household) !== q && !f.some((v) => v.name.includes(q) || String(v.id) === q))
      return false
    const agreed = f.filter((v) => v.score > 0).length
    return (
      side === '全部' ||
      (side === '含赞成票' && agreed > 0) ||
      (side === '含留国票' && agreed < f.length) ||
      (side === '户内分歧' && agreed > 0 && agreed < f.length)
    )
  })
  const perPage = 6,
    count = Math.ceil(families.length / perPage),
    offset = page * perPage
  const shared = p.common.reduce((a, b) => a + b, 0)
  return (
    <>
      <h4>逐户票据</h4>
      <div className="ref-tools">
        <input
          aria-label="查找公投选民"
          value={query}
          placeholder="姓名、居民编号或户号"
          onChange={(e) => {
            setQuery(e.target.value)
            setPage(0)
          }}
        />
        <select
          aria-label="按户筛选票据"
          value={side}
          onChange={(e) => {
            setSide(e.target.value)
            setPage(0)
          }}
        >
          {['全部', '含赞成票', '含留国票', '户内分歧'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button disabled={!page} onClick={() => setPage(page - 1)}>
          上页
        </button>
        <small>
          {count ? page + 1 : 0} / {count}
        </small>
        <button disabled={page + 1 >= count} onClick={() => setPage(page + 1)}>
          下页
        </button>
      </div>
      <p>显示投票当时的家庭和理由。筛选命中一人会保留整户。{families.length} 户符合条件。</p>
      {families.slice(offset, offset + perPage).map((family, i) => {
        const yes = family.filter((v) => v.score > 0).length
        return (
          <details className="ref-house" key={family[0].household} open={!!q || i === 0}>
            <summary>
              户 #{family[0].household}　{family[0].name}
              {family.length > 1 ? ' 等 ' + family.length + ' 人' : ''}
              <span>
                {yes} 赞成 · {family.length - yes} 留国
              </span>
            </summary>
            <div className="ref-list">
              <p className="ref-summary">{reasons(p, family)}</p>
              {family.map((v) => (
                <div className="ref-vote" key={v.id}>
                  <div>
                    <b>{v.name}</b> #{v.id} · {Math.floor(v.age / 4)} 岁 · {v.job}
                    <b className={v.score > 0 ? 'ref-yes' : 'ref-no'}>
                      {v.score > 0 ? '赞成' : '留国'} {signed(v.score)}
                    </b>
                  </div>
                  <p>
                    本城 {signed(shared)}　
                    {v.community && (
                      <>
                        {v.community}
                        <br />
                      </>
                    )}
                    {v.factors.map((n, j) => voterLabels[j] + ' ' + signed(n)).join('　')}
                  </p>
                  <small>
                    勇敢 {v.courage}、合群 {v.social}，存款 {v.wealth} 铜币，饥饿 {v.hunger}。同户有{' '}
                    {v.children} 位未成年人。外城亲友中，{v.joined} 人在拟议首都，{v.left}{' '}
                    人在原国其他城。家系归属贡献 {signed(v.roots)}。
                  </small>
                  {inspect && (
                    <button onClick={() => inspect(locations.get(v.id) ?? p.town, v.id)}>
                      {locations.has(v.id) ? '查看现今档案' : '追查故人或旅人'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </details>
        )
      })}
    </>
  )
}

function Archive({ w, p, inspect }: { w: World; p: Poll; inspect?: Visit }) {
  const current = useRef<AbortController | undefined>(undefined)
  const [restored, setRestored] = useState<Poll>()
  const [percent, setPercent] = useState<number>()
  const [error, setError] = useState('')
  useEffect(() => () => current.current?.abort(), [])
  async function run() {
    if (current.current) return
    const job = (current.current = new AbortController())
    setPercent(0)
    setError('')
    try {
      const poll = await previewBallots(w, p, job.signal, setPercent)
      if (!job.signal.aborted) setRestored(poll)
    } catch (e) {
      if (!job.signal.aborted) setError(e instanceof Error ? e.message : '无法载入明细')
    } finally {
      if (!job.signal.aborted) {
        setPercent(undefined)
        current.current = undefined
      }
    }
  }
  if (restored)
    return (
      <>
        <p>已按当时的世界记录临时还原选票，当前进度未改变。</p>
        <Ballots w={w} p={restored} inspect={inspect} />
      </>
    )
  return (
    <>
      <p>
        逐户票据通常只保留最近 {maxDetailedPolls} 场，合计不超过 {maxBallots}{' '}
        张。这场的汇总长期保留，可从世界记录临时重演。无需回溯或另建分支。
      </p>
      {typeof percent === 'number' ? (
        <div className="ref-tools">
          <small role="status">正在重演 {percent}%</small>
          <button
            onClick={() => {
              current.current?.abort()
              current.current = undefined
              setPercent(undefined)
            }}
          >
            取消重演
          </button>
        </div>
      ) : (
        <button onClick={run}>重演查看逐户票据</button>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  )
}

export function ReferendumPanel({
  w,
  t,
  inspect,
  pollId,
}: {
  w: World
  t: Town
  inspect?: Visit
  pollId?: number
}) {
  const [scope, setScope] = useState(-1)
  const [selected, setSelected] = useState(pollId)
  const options = w.polls.filter((p) => scope < 0 || p.town === scope).reverse()
  const p =
    options.find((item) => item.id === selected) ??
    options.find((item) => scope < 0 && item.town === t.id) ??
    options[0]
  const common = p?.common.reduce((a, b) => a + b, 0)
  return (
    <div className="ref">
      <h3>独立公投</h3>
      <p>
        入国 18 年后，效忠不高于 36
        的成员城可发起公投。议案先在本城表决，邻城再决定是否一同脱离。每位在住成年人一票，赞成过半才能改变归属。
      </p>
      {!w.polls.length ? (
        <p>世界还没有公投记录。</p>
      ) : (
        <>
          <div className="ref-tools">
            <select
              aria-label="投票城市"
              value={scope}
              onChange={(e) => {
                setScope(+e.target.value)
                setSelected(undefined)
              }}
            >
              <option value={-1}>全部城市</option>
              {w.towns.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
            {!!p && (
              <select
                className="ref-picker"
                aria-label="公投记录"
                value={p.id}
                onChange={(e) => setSelected(+e.target.value)}
              >
                {options.map((o) => (
                  <option key={o.id} value={o.id}>
                    {date(o.tick)} · {w.towns[o.town].name} · {result(o)} · #{o.id}
                  </option>
                ))}
              </select>
            )}
          </div>
          {!p ? (
            <p>此城还没有公投记录。</p>
          ) : (
            <>
              <div className="ref-card">
                <b>
                  {w.towns[p.town].name}
                  {p.head === p.town ? '独立' : '随' + w.towns[p.head].name + '脱离'}议案 · {result(p)}
                </b>
                <small>
                  原首都{w.towns[p.seat].name} · {p.families} 户 · {p.yes + p.no} 人
                </small>
                <div className="ref-tally">
                  <b className="ref-yes">赞成 {p.yes}</b>
                  <div aria-hidden className="ref-bar">
                    <div style={{ width: (100 * p.yes) / (p.yes + p.no) + '%' }} />
                  </div>
                  <b className="ref-no">留国 {p.no}</b>
                </div>
                {!p.passed && <small>若国家归属不变，本城最早在{date(p.next)}再次投票。</small>}
              </div>
              <h4>本城共同评分 {signed(common!)}</h4>
              <div className="ref-factors">
                {p.common.map((value, i) => (
                  <div key={i}>
                    {sharedLabels[i]} <b>{signed(value)}</b>
                  </div>
                ))}
              </div>
              <p>
                效忠 {p.loyalty}，拟议首都近 {p.closer} 格，粮援信任 {p.trust}，收到拨款 {p.grant} 铜币。
                {p.hardship ? '存粮不足一季。' : '存粮能支撑一季。'}
                {p.shortPay ? '交付报酬到账不到一半。' : ''}共同评分加上个人评分大于 0 投赞成，否则留国。
              </p>
              <details>
                <summary>个人评分如何影响投票</summary>
                <p>
                  勇敢倾向冒险，合群倾向维持关系。贸易、守护与研究岗位更看重现有合作。饥饿与存款不足提升改变意愿。亲友所在城市和家系来源会影响选择，有孩子的家庭更谨慎。
                </p>
                <small>
                  本场个人评分均值　
                  {p.individual
                    .map((s, i) => voterLabels[i] + ' ' + (s / (p.yes + p.no)).toFixed(1))
                    .join('　')}
                </small>
              </details>
              {p.votes ? (
                <Ballots key={p.id} p={p} w={w} inspect={inspect} />
              ) : (
                <Archive key={p.id} w={w} p={p} inspect={inspect} />
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
