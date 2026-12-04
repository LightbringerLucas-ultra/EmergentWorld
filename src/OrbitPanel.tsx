import { useEffect, useState } from 'react'
import { StarResidents } from './StarResidents'
import type { Action, Power, Town, World } from './core'
import { programs, survey } from './core/orbit'
import { costs, maxTick } from './core/rules'
import { date } from './Observatory'
import { space, settlement } from './spaceArt'
import './worlds.css'
type Props = {
  w: World
  t: Town
  busy: boolean
  targetId?: number
  apply: (a: Action) => void
  inspect: (id: number) => void
  fast: (event: 'starship' | 'dawn' | 'starvote' | 'startrade') => void
}
export function OrbitPanel({ w, t, busy, apply, inspect, fast, targetId }: Props) {
  const [page, select] = useState('航线'),
    [cell, pick] = useState(-1)
  const o = w.orbit,
    port = w.towns[o.port],
    base = o.colony,
    c = o.seat[t.id]
  const f = o.flights[0],
    parcel = cell >= 0 ? survey(w, cell) : undefined,
    building = o.blocks.find((b) => b.cell === cell)
  const power = (key: Power, city = t) => (
    <button
      disabled={busy || (w.setup.faith && w.devotion < costs[key])}
      onClick={() => apply({ town: city.id, power: key })}
    >
      {key}
      {w.setup.faith ? ' · ' + costs[key] : ''}
    </button>
  )
  const skip = busy || w.tick === maxTick
  const destination =
    targetId === undefined
      ? undefined
      : base?.people.alive.some((p) => p.id === targetId)
        ? '晨星'
        : f?.people.some((p) => p.id === targetId)
          ? '航线'
          : undefined
  useEffect(() => {
    if (destination) select(destination)
  }, [targetId, destination])
  return (
    <div className="observe stars">
      <div className="booktabs">
        {['航线', '机器议会', '晨星'].map((v) => (
          <button key={v} aria-pressed={page === v} onClick={() => select(v)}>
            {v}
          </button>
        ))}
      </div>
      {targetId !== undefined && !destination && (
        <button onClick={() => inspect(targetId)}>#{targetId} 已不在星际名册，查看传记</button>
      )}
      {page === '航线' && (
        <>
          <div className="skyStrip">
            <canvas
              width={448}
              height={108}
              aria-label="母星到晨星的航线"
              ref={(can) => {
                if (can) space(can.getContext('2d')!, w)
              }}
            />
            <div>
              {port ? port.name + '星港' : '母星'}{' '}
              <span>
                {f
                  ? f.purpose + ' · 还有 ' + (f.due - w.tick) + ' 季'
                  : port
                    ? o.mode + ' · ' + o.charge + '/60'
                    : '等待星港'}
              </span>
              {base ? '曙港' : '晨星'}
            </div>
          </div>
          <div className="line">
            {!base && !f && (
              <button className="accent" disabled={skip || o.paused} onClick={() => fast('starship')}>
                推演至起飞
              </button>
            )}
            {f && (
              <button className="accent" disabled={skip} onClick={() => fast('dawn')}>
                推演至抵达
              </button>
            )}
            {base && !f && (
              <button disabled={skip || o.paused} onClick={() => fast('startrade')}>
                下一笔星贸
              </button>
            )}
            {base && !o.independent && (
              <button
                disabled={skip}
                onClick={() => {
                  select('晨星')
                  fast('starvote')
                }}
              >
                下一场星球公投
              </button>
            )}
            {port && power(o.paused ? '通航' : '封航', port)}
          </div>
          <p>
            {o.routeNote ||
              '要有未来 AI 城市、至少 40 名居民与 4 台在岗机体，才能建星港。自动推演最多 1,000 年。'}
            {port && ' 飞行 12 季，暂停新发射不影响在途航班。'}
          </p>
          {f && (
            <>
              <h3>
                航班 #{f.id} · {f.from === 16 ? '晨星 → 母星' : '母星 → 晨星'}
              </h3>
              <progress value={w.tick - f.departed} max={f.due - f.departed} />
              <p>
                {Object.entries(f.cargo)
                  .map(([k, v]) => k + ' ' + v)
                  .join(' · ')}
                　随船粮 {f.food}　{f.people.length ? '公库' : '托管'}金币 {f.cash}　公账铜币 {f.bank}
              </p>
              <StarResidents people={f.people} flight inspect={inspect} targetId={targetId} />
              {f.people.length > 0 && (
                <details>
                  <summary>航班名册 · {f.people.length} 人</summary>
                  {f.people.map((p) => (
                    <button key={p.id} onClick={() => inspect(p.id)}>
                      {p.name} #{p.id}
                    </button>
                  ))}
                </details>
              )}
            </>
          )}
          <p>
            运抵母星 {o.sold * 4} 份矿石，星港待入库 {o.customs.reduce((a, b) => a + b, 0)} 份。运抵晨星{' '}
            {o.imports * 2} 套机件。已交割 {o.trade} 金币。
          </p>
          <details open={!port}>
            <summary>两种推进方式</summary>
            <p>
              航行限制为{w.setup.drive ?? '自主选择'}。建港用知识 100、机件 4、芯片 1。已掌握灵能机且可付 6
              灵晶的城市造灵航港，断晶后可接入电网。否则需风电和 8 纤维造光帆港。每次发射消耗 60
              点充能。母星上先备齐条件的城市承接航线。
            </p>
          </details>
          <details>
            <summary>最近 32 条航务与建设记录</summary>
            {o.recent
              .slice()
              .reverse()
              .map((x, i) => (
                <p key={i}>
                  {date(x.tick)}　{x.text}
                </p>
              ))}
          </details>
        </>
      )}
      {page === '机器议会' && (
        <>
          <h3>
            {t.name} · {c.active ? c.policy + '议案' : '议会休会'}
          </h3>
          <p>
            本季在岗 {t.eco.active} 台，总机体 {t.machines} 台。
            {c.outage ? '电网中断，余 ' + c.outage + ' 季。' : '已接通电网。'} 当季发电 {t.eco.generated}
            ，存能 {t.eco.stock.能量}。
          </p>
          <div className="line">
            {power('磁暴')}
            {power('复电')}
          </div>
          <p>
            至少 4
            台在岗才能组织议会。每四年或恢复法定人数后表决，硬件专长、磨损、缺电、粮食和居民政策影响每台机体。磁暴停电
            12 季，可提前复电。
          </p>
          {c.anchor >= 0 && (
            <>
              <p>
                {date(c.tick)}　{c.note} 当选代表为机体 #{c.delegate}。
              </p>
              <div className="cards">
                {programs.map((k, i) => (
                  <section key={k}>
                    <small>{k}</small>
                    <b>{c.seats[i]} 票</b>
                    <p>{['优先农务', '优先制造', '加快充能'][i]}</p>
                  </section>
                ))}
              </div>
              <details>
                <summary>机体逐票评分</summary>
                {c.votes.map(([id, v, s]) => (
                  <p key={id}>
                    #{id} · {programs[v]}　{s}
                  </p>
                ))}
              </details>
            </>
          )}
        </>
      )}
      {page === '晨星' && (
        <>
          <div className="planet">
            <canvas
              tabIndex={0}
              aria-label="晨星地块，方向键移动"
              width={240}
              height={128}
              ref={(can) => {
                if (can) settlement(can.getContext('2d')!, w, cell)
              }}
              onKeyDown={(e) => {
                const n = (
                  { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 12, ArrowUp: -12 } as Record<string, number>
                )[e.key]
                if (n) {
                  e.preventDefault()
                  pick(Math.min(95, Math.max(0, cell + n)))
                }
              }}
              onClick={(e) => {
                const b = e.currentTarget.getBoundingClientRect()
                pick(
                  Math.floor((12 * (e.clientX - b.x)) / b.width) +
                    12 * Math.floor((8 * (e.clientY - b.y)) / b.height),
                )
              }}
            />
            <div>
              <h3>{o.independent ? '晨星共和国' : base ? '晨星 · 曙港' : '晨星盆地'}</h3>
              <p>
                {base
                  ? '定居 ' + base.pop + ' 人 · 生于晨星 ' + base.people.births + ' 人'
                  : '尚无人类或森灵抵达。'}
              </p>
              {parcel ? (
                <p>
                  地块 #{cell} · {building?.type ?? (parcel.rock ? '岩壁' : '空地')}{' '}
                  {building && date(building.tick)}
                  <br />
                  水源 {parcel.water} · 光照 {parcel.light} · 矿丰度 {parcel.ore}
                </p>
              ) : (
                <p>点一格查看条件与建筑。连线表示设施与穹顶的连接。</p>
              )}
              {base && (
                <p>
                  温室容量 {o.garden}，存粮 {base.food}，机件 {base.eco.stock.机件}，在库矿石{' '}
                  {base.eco.stock.矿石}。累计开采 {o.mined}，矿场余量 {o.deposits}。
                </p>
              )}
            </div>
          </div>
          {base && (
            <>
              <StarResidents
                people={base.people.alive}
                flight={false}
                inspect={inspect}
                targetId={targetId}
              />
              <p>{o.log}</p>
              <p>
                地方施政 {base.polity.council.policy || '未定'}　金币 {base.eco.cash}　公账铜币{' '}
                {base.people.bank}。
              </p>
              <details>
                <summary>居民传记 · {base.pop} 人</summary>
                {base.people.alive.map((p) => (
                  <button key={p.id} onClick={() => inspect(p.id)}>
                    {p.name} #{p.id}
                  </button>
                ))}
              </details>
              {o.poll ? (
                <>
                  <h3>
                    {date(o.poll.tick)} · 独立 {o.poll.yes} 票 / 留国 {o.poll.no} 票
                  </h3>
                  <p>{o.poll.reasons}。加上个人评分后大于零支持独立。独立后提高本地机件储备目标。</p>
                  <details>
                    <summary>晨星逐户选票</summary>
                    {o.poll.votes.map((v) => (
                      <p key={v.id}>
                        户 #{v.family} · {v.name} #{v.id} · {v.yes ? '独立' : '留国'}。{v.text}
                      </p>
                    ))}
                  </details>
                </>
              ) : (
                <p>定居满二十年后，在住成年人将表决是否独立。</p>
              )}
              {!o.independent && (
                <button disabled={skip} onClick={() => fast('starvote')}>
                  下一场星球公投
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
