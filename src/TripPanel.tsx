import { useState } from 'react'
import {
  ArrowRight,
  CheckCircle,
  Footprints,
  MapPin,
  Package,
  Ship,
  Tent,
  Users,
  Wheat,
  X,
  Route,
} from 'lucide-react'
import type { World } from './core/types'
import { costs } from './core/rules'
import { crossingAt } from './core/waterTravel'
import { date } from './Observatory'
import type { Focus } from './Frontier'
import { avatar } from './map/resident'
import { destination, location, tripColor, type Trip } from './map/travel'
import './travel.css'

const icons = { 陆行: Footprints, 渡海: Ship, 渡河: Ship, 补给: Package, 扎营: Tent }
export function TripTitle({ w, trip }: { w: World; trip: Trip }) {
  const Icon = icons[trip.mode]
  return (
    <div className="tripTitle">
      <b>{w.towns[trip.from].name}</b>
      <ArrowRight />
      <b>{destination(w, trip)}</b>
      <span style={{ color: tripColor(trip) }}>
        <Icon />
        {trip.mode}
      </span>
    </div>
  )
}

export function TripPanel({
  w,
  id,
  track,
  aid,
  focus,
  exit,
  busy,
}: {
  w: World
  id: number
  track: (id: number) => void
  aid: (id: number) => void
  focus: Focus
  exit: () => void
  busy?: boolean
}) {
  const trip = w.trips.find((q) => q.id === id)
  const done = w.moves.find((q) => q.departure === id)
  const [tab, setTab] = useState('journey')
  const close = (
    <button className="plain" onClick={exit} title="结束追踪">
      <X />
      返回
    </button>
  )
  if (!trip) {
    const label = done ? (done.returned ? '已返回' : done.found ? '新村建成' : '已抵达') : '行程结束'
    const lost =
      !done &&
      w.events.find((e) => e.kind === '返程' && e.parents.includes(id) && e.cause.includes('全部离世'))
    return (
      <section className="panel tripPanel">
        <h2>
          <CheckCircle />
          {label}
          <div className="spacer" />
          {close}
        </h2>
        <div className="tripInside">
          {done ? (
            <>
              <b>
                {w.towns[done.from].name} → {w.towns[done.to].name}
              </b>
              <p>
                {date(done.tick)} · {done.count} 人 · 用时 {done.tick - (done.departed ?? done.tick)} 季
              </p>
              <p>
                消耗 {done.ate ?? 0} 份口粮 · 补给 {done.supply ?? 0} 份
              </p>
              <button className="plain" onClick={() => focus(done.to, 'territory')}>
                <MapPin />
                查看{w.towns[done.to].name}
              </button>
            </>
          ) : (
            <p>
              队伍 #{id} · {lost ? lost.cause : '已不在途中。可在迁徙记录和历史中查找相关事件。'}
            </p>
          )}
        </div>
      </section>
    )
  }
  const { x, y } = location(trip.route[trip.cursor], w.map.width)
  const crossing = crossingAt(w, trip)
  const target = trip.blocked ? w.towns[trip.from] : location(trip.route.at(-1)!, w.map.width)
  const price = w.setup.faith ? costs.援粮 : 0,
    short = w.devotion < price
  const title = short ? '神力不足' : '补充两季口粮' + (price ? ' · 消耗 ' + price + ' 神力' : '')
  return (
    <section className="panel tripPanel">
      <h2>
        <Route />
        队伍追踪
        {w.trips.length > 1 && (
          <select aria-label="切换在途队伍" value={trip.id} onChange={(e) => track(Number(e.target.value))}>
            {w.trips.map((t) => (
              <option value={t.id} key={t.id}>
                #{t.id} {t.leaderName}
              </option>
            ))}
          </select>
        )}
        <div className="spacer" />
        {close}
      </h2>
      <div className="tripInside" key={id}>
        <TripTitle w={w} trip={trip} />
        <div className="tripRoute">
          {trip.blocked ? (
            <small>已走 {trip.cursor} 格 · 返程受阻</small>
          ) : (
            <>
              <progress
                aria-label="行程进度"
                max={trip.route.length - 1 || 1}
                value={trip.cursor}
                style={{ accentColor: tripColor(trip) }}
              />
              <small>
                {trip.cursor} / {trip.route.length - 1} 格
              </small>
            </>
          )}
        </div>
        <div className="tripTabs">
          <button aria-pressed={tab === 'journey'} onClick={() => setTab('journey')}>
            <Footprints />
            行程
          </button>
          <button aria-pressed={tab === 'people'} onClick={() => setTab('people')}>
            <Users />
            名册 {trip.people.length} 人
          </button>
          <div className="spacer" />
          <button title={title} className="tripAid" onClick={() => aid(trip.id)} disabled={busy || short}>
            <Wheat />
            援粮{price ? ' −' + price : ''}
          </button>
        </div>
        <div className="tripScroll" key={tab}>
          {tab === 'journey' ? (
            <>
              <div className="tripStores">
                <div>
                  <small>余粮</small>
                  <b>{trip.food}</b>
                </div>
                <div>
                  <small>本季补给</small>
                  <b>+{trip.received}</b>
                </div>
                <div>
                  <small>本季消耗</small>
                  <b>−{trip.used}</b>
                </div>
                {trip.short > 0 && (
                  <div>
                    <small>缺口</small>
                    <b className="tripRisk">{trip.short}</b>
                  </div>
                )}
              </div>
              {crossing && <p>{crossing.hulls} 艘{crossing.kind} · {crossing.stage} · {crossing.river ? '河面' : '海面'}</p>}
              <p>{trip.note}</p>
              <small>
                带队 {trip.leaderName} · 行进 {w.tick - trip.departed} 季 · 渡海 {trip.seaSteps} 格
                {!!trip.riverSteps && <> · 渡河 {trip.riverSteps} 格</>}
              </small>
              <details>
                <summary>出发记录与累计收支</summary>
                <p>
                  {date(trip.departed)} · {trip.tag} #{trip.id}
                </p>
                <p>
                  坐标 ({x}, {y}) → ({target.x}, {target.y})
                </p>
                <p>
                  出发携粮 {trip.stored} · 累计补给 {trip.supply} · 累计消耗 {trip.ate}
                </p>
                <p>
                  其中野外采集 {trip.gathered} · 途中死亡 {trip.losses} 人
                </p>
                <p>
                  公款 {trip.cash} 金币 · 民生公账 {trip.bank} 铜币
                </p>
                <p>{trip.reason}</p>
              </details>
            </>
          ) : (
            trip.people.map((person) => (
              <details key={person.id} className="traveller">
                <summary>
                  <img alt="" src={avatar(person)} />
                  {person.name}
                  {person.id === trip.lead ? ' · 带队' : ''}
                  <small>
                    {Math.floor(person.age / 4)} 岁 · 健康 {person.health}
                  </small>
                </summary>
                <p>
                  #{person.id} · 家系 #{person.clan} · {person.species} ·{' '}
                  {person.age < 64 ? '未成年' : person.job}
                </p>
                <p>
                  饥饿 {person.hunger} · 持有 {person.wealth} 铜币
                </p>
                <small>{person.memories.at(-1)?.[1]}</small>
              </details>
            ))
          )}
        </div>
      </div>
    </section>
  )
}
