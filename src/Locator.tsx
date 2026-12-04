import { useMemo, useState } from 'react'
import { Search, MapPin, Orbit } from 'lucide-react'
import type { World } from './core'
import type { Person } from './core/people'
import { avatar } from './map/resident'

export function Locator({
  world: w,
  locate,
  inspect,
  space,
}: {
  world: World
  locate: (id: number) => void
  inspect: (id: number) => void
  space: (id: number) => void
}) {
  const [q, set] = useState(''),
    [page, show] = useState(0)
  const all = useMemo(() => {
    const rows: { p: Person; at: string; on: boolean }[] = []
    function add(list: Person[], at: string, on = true) {
      for (const p of list) rows.push({ p, at, on })
    }
    w.towns.forEach((t) => add(t.people.alive, t.name))
    w.trips.forEach((r) => add(r.people, w.towns[r.from].name + ' · ' + r.mode))
    if (w.orbit.colony) add(w.orbit.colony.people.alive, '晨星 · 曙港', false)
    w.orbit.flights.forEach((r) => add(r.people, '星际航班', false))
    return rows
  }, [w])
  const earth = all.filter((r) => r.on).length
  const term = q.trim(),
    key = term.replace(/^#/, '')
  const list = !term
    ? all
    : all.filter(({ p, at }) =>
        /^\d+$/.test(key)
          ? p.id === Number(key)
          : [p.name, at, p.job, p.species].some((s) => s.includes(term)),
      )
  const n = 10
  return (
    <section className="locator">
      <p>
        大陆与旅队 {earth.toLocaleString()} 人 · 晨星与飞船 {(all.length - earth).toLocaleString()} 人
      </p>
      <label>
        <Search size={16} />
        <input
          autoFocus
          aria-label="查找居民"
          placeholder="姓名、#编号、聚落、职业或物种"
          value={q}
          onChange={(e) => {
            set(e.target.value)
            show(0)
          }}
        />
      </label>
      <small>远景中相邻的人点可能重叠。定位可直接放大到本人。晨星与飞船居民见星际。</small>
      <div className="roster">
        {list.slice(page * n, (page + 1) * n).map(({ p, at, on }) => (
          <div key={p.id}>
            <img src={avatar(p)} alt="" />
            <span>
              {p.name}{' '}
              <small>
                #{p.id} · {at} · {p.age < 64 ? '成长中' : p.job}
              </small>
            </span>
            <button onClick={() => inspect(p.id)}>档案</button>
            <button className="accent" onClick={() => (on ? locate(p.id) : space(p.id))}>
              {on ? <MapPin /> : <Orbit />}
              {on ? '定位' : '星际'}
            </button>
          </div>
        ))}
      </div>
      {!list.length ? (
        <p>没有匹配的在世居民。故人可在「人物 → 传记」查找。</p>
      ) : (
        list.length > n && (
          <div className="line">
            <button disabled={!page} onClick={() => show(page - 1)}>
              上一页
            </button>
            <small>
              {page + 1} / {Math.ceil(list.length / n)}
            </small>
            <button disabled={(page + 1) * n >= list.length} onClick={() => show(page + 1)}>
              下一页
            </button>
          </div>
        )
      )}
    </section>
  )
}
