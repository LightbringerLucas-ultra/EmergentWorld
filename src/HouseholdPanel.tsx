import { Fragment, useState } from 'react'
import { FamilyWork, familyStudies } from './FamilyWork'
import { issuance, dose, sumMoney, reasons, pay } from './core/household'
import { households } from './core/migration'
import type { Person } from './core/people'
import type { Town, World } from './core/types'
import './household.css'

const fmt = (n: number) => n.toLocaleString('zh-CN')
const stamp = (tick: number) => '第' + (1 + Math.floor(tick / 4)) + '年' + '春夏秋冬'[tick % 4]
type AccountGroup = ReturnType<typeof group>
function group(residents: Person[]) {
  let saved = 0,
    earned = 0,
    spent = 0
  for (const p of residents) {
    saved += p.wealth
    earned += p.earned
    spent += p.spent
  }
  return { residents, saved, earned, spent, average: saved / residents.length }
}
function Stat({ data }: { data: [string, number | string][] }) {
  return (
    <div className="hh-stats">
      {data.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <b>{typeof value === 'number' ? fmt(value) : value}</b>
        </div>
      ))}
    </div>
  )
}
function Group({ g, visit }: { g: AccountGroup; visit: (p: Person) => void }) {
  return (
    <div className="hh-family">
      <div className="hh-line">
        <b>
          {g.residents.length} 人 · 存款 {fmt(g.saved)}
        </b>
        <small>
          本期入 {fmt(g.earned)} · 出 {fmt(g.spent)} · 净额 {g.earned - g.spent >= 0 ? '+' : ''}
          {fmt(g.earned - g.spent)}
        </small>
      </div>
      <div className="hh-chips">
        {g.residents.map((p) => (
          <button
            key={p.id}
            onClick={() => visit(p)}
            title={'#' + p.id + ' · ' + Math.floor(p.age / 4) + '岁'}
          >
            {p.name}
            <span>{fmt(p.wealth)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
const budgetNote =
  '本期从夏季起算。家庭按同村未成年子女与父母合并，其余居民单列。合计包含户内转账，净额抵消户内往来。'
export function Wallet({ w, t, p, jump, follow }: { w: World; t: Town; p: Person; jump: (r: Person) => void; follow?: (id: number) => void }) {
  const family = households(t).find(g => g.includes(p)) ?? [p]
  const entries = []
  const j = p.journal
  let balance = p.wealth
  for (let i = j.length - 4; i >= 0; i -= 4) {
    const other = j[i + 2]
    const name = other < 0 ? w.towns[-other - 1].name + '民生公账' : '居民 #' + other
    entries.push(
      <div className="hh-row" key={i}>
        <small>{stamp(j[i])}</small>
        <div>
          {reasons[j[i + 3]]}
          <small>{name}</small>
        </div>
        <b className={j[i + 1] > 0 ? 'hh-income' : 'hh-expense'}>
          {j[i + 1] > 0 ? '+' : ''}
          {fmt(j[i + 1])}
        </b>
        <small>余 {fmt(balance)}</small>
      </div>,
    )
    balance -= j[i + 1]
  }
  return (
    <div className="hh">
      <Stat
        data={[
          ['存款 · 铜币', p.wealth],
          ['本期入账', p.earned],
          ['本期支出', p.spent],
          ['待结参考额', p.claim],
        ]}
      />
      {p.age >= 64 && (
        <p>
          {p.job}每次交付参考 {pay[p.job]} 铜币，技能达 24 另加 1。每春按公账余额结算。
          {p.wealth < 18 ? '存款低于 18，贸易意愿增加 8 分。' : ''}
        </p>
      )}
      <h4>
        最近 {entries.length} 笔流水 <small>此前余额 {fmt(balance)}</small>
      </h4>
      {entries.length ? entries : <p>尚无铜币收支。</p>}
      <h4>同户预算</h4>
      <Group g={group(family)} visit={jump} />
      <FamilyWork members={family} studies={familyStudies(w)} width={w.map.width} follow={follow} />
      <p>{budgetNote}</p>
    </div>
  )
}

export function HouseholdPanel({ w, t, inspect, follow }: { w: World; t: Town; inspect: (id: number) => void; follow: (id: number) => void }) {
  const studies = familyStudies(w)
  const [studying, onlyStudying] = useState(false)
  const [query, setQuery] = useState('')
  const [poor, setPoor] = useState(true)
  const [page, setPage] = useState(0)
  const all = t.people.alive,
    b = t.people.budget,
    amounts = all.map((p) => p.wealth).sort((a, b) => a - b)
  const n = all.length,
    sum = amounts.reduce((s, v) => s + v, 0)
  const gini = sum ? amounts.reduce((s, v, i) => s + v * (2 * i + 1 - n), 0) / (sum * n) : 0
  const median = n ? (amounts[Math.floor(n / 2)] + amounts[Math.floor((n - 1) / 2)]) / 2 : 0
  const low = amounts.filter((v) => v < 4).length
  const q = query.trim().replace(/^#/, '')
  const groups = households(t)
    .filter(g => !studying || g.some(p => studies.some(s => s.student === p.id)))
    .filter((g) => !q || g.some((p) => p.name.includes(q) || String(p.id) === q))
    .map(group)
    .sort((a, b) => (poor ? a.average - b.average : b.average - a.average))
  const pages = Math.ceil(groups.length / 6),
    here = Math.max(0, Math.min(pages - 1, page))
  return (
    <div className="hh hh-all">
      <h3>{t.name}铜币账户</h3>
      <Stat
        data={[
          ['个人存款合计', sum],
          ['民生公账', t.people.bank],
          ['个人中位数', n ? fmt(median) : '—'],
          ['存款基尼系数', n ? gini.toFixed(3) : '—'],
        ]}
      />
      <p>
        {low} 人的存款不足 4 铜币，暂时买不起休整服务，仍可休息或求助。基尼系数越接近
        1，个人存款越集中。全球个人、公库、工坊、银行及托管现款合计 {fmt(sumMoney(w))} 铜币（含在途与星际），初始发行{' '}
        {fmt(issuance * w.setup.start)} 枚。城际贸易另用金币结算。
      </p>
      <h4>春季收支 {b.tick >= 0 && <small>{stamp(b.tick)}</small>}</h4>
      {b.tick < 0 ? (
        <p>等待首次春季结算。</p>
      ) : (
        <>
          <div className="hh-note">
            <b>本城结算</b>　结算前 {fmt(b.before)} ＋ 公共分摊 {fmt(b.dues)} ＋ 购药款 {fmt(b.bought)}{' '}
            {b.grant > 0 ? '＋ ' + w.towns[b.donor].name + '拨款 ' + fmt(b.grant) : ''} − 报酬 {fmt(b.paid)} −
            互济补贴 {fmt(b.relief)} ＝ 结算余款 {fmt(b.after)}
          </div>
          {w.towns
            .filter((v) => v.people.budget.donor === t.id && v.people.budget.tick === b.tick)
            .map((v) => (
              <small key={v.id}>
                同季在{v.name}结算时，本城向其拨付 {fmt(v.people.budget.grant)} 铜币。{' '}
              </small>
            ))}
          <p>
            交付参考总额 {fmt(b.due)}，实际支付 {fmt(b.paid)}。
            {w.macro?.grids[t.id]?.wages?.tick===b.tick && <>其中含为恢复本地供能补付的工钱 {w.macro.grids[t.id].wages!.amount} 铜。</>}
            {w.macro?.grids[t.id]?.retained?.tick===b.tick && <>发放常规报酬时公账留存 {w.macro.grids[t.id].retained!.amount} 铜周转，仍可用于救济和工钱。</>}
            居民购买 {b.bought / dose} 份草药。亲友支援{' '}
            {fmt(b.supported)}、学费 {fmt(b.tuition)} 在居民间转账。日常休整、迁徙和继承可能继续改变公账余额。
          </p>
        </>
      )}
      <details>
        <summary>钱花到哪里</summary>
        <p>
          每春对超出 12 铜币的存款收取一成公共分摊，向下取整。公账不足时按参考报酬比例分配，不留欠条。草药每份
          3 铜币，有偿休整每次 4 铜币，向熟练同行学艺每次 3 铜币。基本口粮与紧急救治免费。
        </p>
      </details>
      <h4>同户预算 {groups.length} 户</h4>
      <p>{budgetNote} 点击姓名查看个人账目。</p>
      <div className="hh-tools">
        {w.flow?.community && studies.length > 0 && <button aria-pressed={studying} onClick={() => { onlyStudying(!studying); setPage(0) }}>有学艺记录的家庭</button>}
        <input
          placeholder="姓名或居民编号"
          aria-label="查找家庭"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setPage(0)
          }}
        />
        <button
          onClick={() => {
            setPoor(!poor)
            setPage(0)
          }}
        >
          人均存款 {poor ? '低 → 高' : '高 → 低'}
        </button>
        <button disabled={!here} onClick={() => setPage(here - 1)}>
          上页
        </button>
        <small>
          {pages ? here + 1 : 0} / {pages}
        </small>
        <button disabled={here + 1 >= pages} onClick={() => setPage(here + 1)}>
          下页
        </button>
      </div>
      {!groups.length && <p>没有可显示的居民。</p>}
      {groups.slice(here * 6, (here + 1) * 6).map((g) => (
        <Fragment key={g.residents[0].id}>
          <Group g={g} visit={p => inspect(p.id)} />
          <FamilyWork members={g.residents} studies={studies} width={w.map.width} follow={follow} />
        </Fragment>
      ))}
    </div>
  )
}
