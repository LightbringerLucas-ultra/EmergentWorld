import { useState, useEffect, useRef } from 'react'
import type { Biography } from './core/biography'
import { previewLife } from './client'
import type { World } from './core'
import { date } from './Observatory'

export function LifeBook({ w, id, openLog }: { w: World; id?: number; openLog?: (id: number) => void }) {
  const [query, setQuery] = useState(id === undefined ? '' : String(id)),
    [bio, setBio] = useState<Biography>()
  const [percent, progress] = useState<number>(),
    [error, setError] = useState(''),
    [filter, setFilter] = useState('')
  const pending = useRef<AbortController | null>(null)
  function stop() {
    pending.current?.abort()
    pending.current = null
    progress(undefined)
  }
  useEffect(() => () => pending.current?.abort(), [])
  async function load(number: number) {
    stop()
    setError('')
    setFilter('')
    setBio(undefined)
    if (!Number.isSafeInteger(number) || number <= 0) {
      setError('请输入居民编号。')
      return
    }
    setQuery(String(number))
    const req = (pending.current = new AbortController())
    progress(0)
    try {
      const b = await previewLife(w, number, req.signal, progress)
      if (!req.signal.aborted) setBio(b)
    } catch (e) {
      if (!req.signal.aborted) setError(e instanceof Error ? e.message : String(e))
    } finally {
      if (pending.current === req) stop()
    }
  }
  return (
    <div className="lifeBook">
      <p>
        输入居民编号可查在世者、旅人和故人。游戏会在本机重演这条时间线，提取实际发生的经历。长世界可能需要等待，取消不会改变游戏进度。
      </p>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault()
          void load(Number(query.trim().replace(/^#/, '')))
        }}
      >
        <input
          aria-label="传记居民编号"
          value={query}
          placeholder="居民编号"
          onChange={(e) => setQuery(e.target.value)}
        />
        {percent === undefined ? (
          <button className="accent" type="submit">
            重建传记
          </button>
        ) : (
          <>
            <progress max="100" value={percent} />
            <button type="button" onClick={stop}>
              取消重演 {percent}%
            </button>
          </>
        )}
      </form>
      {error && <p role="alert">{error}</p>}
      {bio && (
        <>
          <h3>
            {bio.name}{' '}
            <small>
              #{bio.id} · {bio.species} · 第 {bio.generation} 代
            </small>
          </h3>
          <p>
            {date(bio.end)}　{Math.floor(bio.age / 4)} 岁 · {bio.status} · {bio.place} · {bio.job}　
            {bio.cause}
          </p>
          <p>{bio.note}</p>
          <div className="lifeKin">
            {bio.mother > 0 && <button onClick={() => load(bio.mother)}>母亲 #{bio.mother}</button>}
            {bio.father > 0 && <button onClick={() => load(bio.father)}>父亲 #{bio.father}</button>}
            {bio.children.map((c) => (
              <button key={c.id} onClick={() => load(c.id)}>
                子女 · {c.name} #{c.id}
              </button>
            ))}
          </div>
          <div className="line">
            <b>人生经历</b>
            <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="选择经历类型">
              <option value="">全部 {bio.entries.length} 条</option>
              {[...new Set(bio.entries.map((v) => v.kind))].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
          <ol>
            {bio.entries
              .filter((v) => !filter || filter === v.kind)
              .map((v, i) => (
                <li key={i}>
                  <small>
                    {date(v.tick)}　{Math.floor(v.age / 4)} 岁　
                    {v.event !== undefined &&
                      (openLog ? (
                        <button onClick={() => openLog(v.event!)}>事件 #{v.event}</button>
                      ) : (
                        '事件 #' + v.event
                      ))}
                  </small>
                  <strong>{v.kind}</strong>
                  <p>{v.text}</p>
                </li>
              ))}
          </ol>
        </>
      )}
    </div>
  )
}
