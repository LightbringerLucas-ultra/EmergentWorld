import { Atlas } from './Atlas'
import { expeditionGoal, expeditionGain } from './core/migration'
import { History, Vote } from 'lucide-react'
import { ReferendumPanel } from './ReferendumPanel'
import { TripTitle } from './TripPanel'
import { useState, useMemo } from 'react'
import { Flag, MapPin, ArrowRight, Crown, Landmark, Footprints, Users, Route } from 'lucide-react'
import { nationInfo, unionName } from './core/names'
import { territory } from './core/territory'
import { eras, maxTowns, type World, type Town } from './core/types'
import { colors } from './palette'
import { date, Politics } from './Observatory'
import './frontier.css'

export type Layer = 'ecology' | 'terrain' | 'territory' | 'migration' | 'diplomacy'
export type Focus = (id: number, layer: Layer, move?: number) => void
export function countries(w: World) {
  return [...new Set(w.towns.filter((t) => t.pop > 0).map((t) => t.polity.nation))]
}
export function MapLayers({ mode, change }: { mode: Layer; change: (l: Layer) => void }) {
  const layers = [
    ['terrain', '地形'],
    ['territory', '疆域'],
    ['migration', '迁徙'],
    ['diplomacy', '外交'],
    ['ecology', '生境'],
  ] as const
  return (
    <div className="mapLayers">
      <div role="group" aria-label="地图图层">
        {layers.map(([m, label]) => (
          <button key={m} aria-pressed={m === mode} onClick={() => change(m)}>
            {label}
          </button>
        ))}
      </div>
      {mode === 'ecology' && <small>各城生态 · 指向辖区查看详情</small>}
      {mode === 'diplomacy' && (
        <small>
          <span>同国</span>
          <span>同盟</span>
          <span>禁运</span>
          <span>往来</span>
        </small>
      )}
      {mode === 'territory' && (
        <small>
          <Crown /> 首都 · 同色属同国
        </small>
      )}
      {mode === 'migration' && (
        <small>
          <Route /> 金色建村 · 青色迁居 · 虚线待行
        </small>
      )}
    </div>
  )
}

export function Frontier({
  w,
  t,
  pick,
  focus,
  visit,
  track,
  pollId,
  initial = 'atlas',
}: {
  w: World
  t: Town
  pick: (id: number) => void
  focus: Focus
  visit: (town: number, id: number) => void
  track?: (id: number) => void
  pollId?: number
  initial?: 'atlas' | 'moves' | 'polls'
}) {
  const [page, set] = useState<string>(initial)
  const [all, scope] = useState(true)
  const ids = countries(w)
  const area = useMemo(() => {
    const res = w.towns.map(() => 0)
    for (const i of territory(w)) if (i >= 0) res[i]++
    return res
  }, [w])
  const n = nationInfo(w, t)
  const sum = (ts: Town[], fn: (v: Town) => number) => ts.reduce((a, v) => a + fn(v), 0)
  const moves = w.moves.filter((m) => all || m.from === t.id || m.to === t.id).reverse()
  const trips = w.trips.filter((m) => all || m.from === t.id || m.to === t.id)
  const people = useMemo(() => {
    const index = new Map<number, number>()
    for (const v of w.towns) for (const p of v.people.alive) index.set(p.id, v.id)
    return index
  }, [w])
  return (
    <div className="frontier">
      <div className="booktabs">
        {[
          ['atlas', Landmark, '国家版图'],
          ['time', History, '国家沿革'],
          ['moves', Footprints, '迁徙记录'],
          ['council', Flag, '地方议政'],
          ['polls', Vote, '公投'],
        ].map(([k, I, label]) => {
          const Icon = I as typeof Flag
          return (
            <button key={String(k)} aria-pressed={page === k} onClick={() => set(String(k))}>
              <Icon />
              {String(label)}
            </button>
          )
        })}
      </div>
      {page === 'time' && <Atlas w={w} />}
      {page === 'polls' && <ReferendumPanel w={w} t={t} inspect={visit} pollId={pollId} />}
      {page === 'council' && <Politics w={w} t={t} inspect={(id) => visit(t.id, id)} />}
      {page === 'atlas' && (
        <>
          <h3>
            现存 {ids.length} 国 · {w.towns.filter((a) => a.pop).length} 座有人聚落
          </h3>
          <div className="realmList">
            {ids.map((id) => {
              const v = w.towns[id],
                members = nationInfo(w, v).members
              return (
                <button
                  aria-pressed={!!t.pop && id === t.polity.nation}
                  key={id}
                  onClick={() => pick(members.find((o) => o.id === id)?.id ?? members[0].id)}
                >
                  <Flag color={colors[id]} fill={colors[id]} />
                  {unionName(w, v)}
                  <small>{members.length} 城</small>
                </button>
              )
            })}
          </div>
          {!!t.pop && (
            <>
              <div className="realmHeading">
                <div>
                  <b style={{ color: colors[n.capital.id] }}>{unionName(w, t)}</b>
                  <small>
                    首都 {n.capital.name}　·　{sum(n.members, (v) => v.pop).toLocaleString()} 人　·　
                    {sum(n.members, (v) => area[v.id]).toLocaleString()} 格
                  </small>
                </div>
                <button onClick={() => focus(t.id, 'territory')}>
                  <MapPin />
                  定位 {t.name}
                </button>
              </div>
              <div className="members">
                {n.members.map((v) => (
                  <button key={v.id} aria-pressed={t.id === v.id} onClick={() => pick(v.id)}>
                    {v.id === n.capital.id ? <Crown /> : <Flag />}
                    {v.name}
                    <small>{v.pop} 人</small>
                    <small>{v.id === n.capital.id ? '首都' : '忠诚 ' + v.polity.loyalty}</small>
                  </button>
                ))}
              </div>
            </>
          )}
          <h3>
            {t.name} · {t.pop ? n.status : '空城'} · {eras[t.era]}
          </h3>
          <p>
            {date(t.founded)}，{t.origin < 0 ? '最初的' : w.towns[t.origin].name + '迁出的'} {t.settlers}{' '}
            位居民在此定居。累计自主迁入 {t.arrivals} 人，迁出 {t.departures} 人。
            {t.origin >= 0 && '迁入统计包含开拓者。'}
          </p>
          {t.pop > 0 && w.towns.length < maxTowns && (
            <div className="preparation">
              <b>
                拓殖筹备 {t.expedition} / {expeditionGoal(w, t)}
              </b>
              <progress value={t.expedition} max={expeditionGoal(w, t)} />
              <p>
                当前条件下每年变化 {expeditionGain(t)} 点。达标后仍需至少 34
                位居民、一季余粮、可达的新址和愿意同行的家庭。
              </p>
            </div>
          )}
          <p>{n.reason}</p>
          <p>{n.independence}</p>
          <small>土地归属受人口、时代和地形通行成本影响。空城没有领地，可由后来者重新定居。</small>
        </>
      )}
      {page === 'moves' && (
        <>
          <div className="line">
            <b>
              已建 {w.towns.length} / {maxTowns} 城址
            </b>
            <div className="spacer" />
            <select
              aria-label="迁徙范围"
              value={all ? 'all' : 'local'}
              onChange={(e) => scope(e.target.value === 'all')}
            >
              <option value="all">全世界</option>
              <option value="local">仅涉及{t.name}</option>
            </select>
          </div>
          <p>
            全世界累计 {sum(w.towns, (v) => v.arrivals).toLocaleString()} 人次自主迁居。此处展示最近 60
            批迁徙，建城与国家变更可在「历史」中追溯。
          </p>
          {!!trips.length && <h3>途中 · {trips.length} 支队伍</h3>}
          {trips.map((trip) => (
            <article key={trip.id}>
              <small>
                {date(trip.departed)} 出发　#{trip.id}　{trip.tag}
              </small>
              <TripTitle w={w} trip={trip} />
              <p>
                带队 {trip.leaderName} · 同行 {trip.people.length} 人 · 已行 {trip.cursor}
                {trip.blocked ? ' 格 · 返程受阻' : ' / ' + (trip.route.length - 1) + ' 格'} · 余粮 {trip.food}
              </p>
              <p>{trip.note}</p>
              {track && (
                <button className="plain" onClick={() => track(trip.id)}>
                  <Footprints />
                  追踪队伍
                </button>
              )}
            </article>
          ))}
          {!moves.length && !trips.length && <p>暂无迁徙。可在大陆使用快进，等待下一支队伍出发。</p>}
          {!!moves.length && <h3>已结束的行程</h3>}
          {moves.map((m) => (
            <article key={m.id}>
              <small>
                {date(m.tick)}　#{m.id}　{m.returned ? '返回原城' : m.found ? '建立新聚落' : '迁居'}
              </small>
              <h3>
                {w.towns[m.from].name} <ArrowRight /> {w.towns[m.to].name} <span>{m.count} 人</span>
              </h3>
              {m.departed !== undefined && (
                <small>
                  用时 {m.tick - m.departed} 季 · 渡海 {m.seaSteps} 格 · 耗粮 {m.ate} · 补给 {m.supply}
                </small>
              )}
              <p>{m.reason}</p>
              <details className="cohort">
                <summary>同行名册 · {m.count} 人</summary>
                <div className="members">
                  {m.cohort?.map((r) => (
                    <button
                      key={r.id}
                      title={'家系 #' + r.clan}
                      disabled={!people.has(r.id)}
                      onClick={() => visit(people.get(r.id)!, r.id)}
                    >
                      {r.name}
                      <small>
                        #{r.id} · {Math.floor(r.age / 4)} 岁
                      </small>
                    </button>
                  ))}
                </div>
                <small>显示出发时年龄。点击在世居民可查看当前档案。</small>
              </details>
              <div className="line">
                <button className="plain" onClick={() => focus(m.to, 'migration', m.id)}>
                  <MapPin />
                  查看路线
                </button>
                {m.lead != null && people.has(m.lead) && (
                  <button className="plain" onClick={() => visit(people.get(m.lead!)!, m.lead!)}>
                    <Users />
                    {m.leaderName} 的档案
                  </button>
                )}
              </div>
            </article>
          ))}
        </>
      )}
    </div>
  )
}
