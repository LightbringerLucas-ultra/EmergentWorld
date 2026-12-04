import { useEffect, useRef, useState } from 'react'
import { Clapperboard, Pause, Play, RotateCcw, X } from 'lucide-react'
import type { World } from './core/types'
import type { mount } from './map'
import { previewPayments } from './client'
import { episodes, category, attachPayments, missingReceipts, type Episode } from './episodes'
import './live.css'
type MapView = ReturnType<typeof mount>
type Props = {
  w: World
  current?: Episode
  map: MapView | null
  choose: (e?: Episode) => void
  seek: (kind: 'birth' | 'elder' | 'ocean' | 'step') => void
  busy: boolean
  inspect: (id: number) => void
  pause: () => void
}
export function LiveMap(p: Props) {
  const popup = useRef<HTMLDivElement>(null)
  const [opened, open] = useState(false),
    [filter, set] = useState('全部'),
    [query, search] = useState(''),
    [limit, more] = useState(12)
  const request = useRef<AbortController | null>(null)
  const [progress, update] = useState<number>(),
    [error, report] = useState<string>()
  useEffect(() => {
    update(undefined)
    report(undefined)
    return () => {
      request.current?.abort()
      request.current = null
    }
  }, [opened, p.w])
  async function expandPayments() {
    if (request.current) {
      request.current.abort()
      request.current = null
      update(undefined)
      return
    }
    const ctl = new AbortController()
    request.current = ctl
    update(0)
    report(undefined)
    try {
      const list = await previewPayments(p.w, ctl.signal, (n) => {
        if (!ctl.signal.aborted) update(n)
      })
      if (!ctl.signal.aborted) attachPayments(p.w, list)
    } catch (err) {
      if (!ctl.signal.aborted) report(String(err))
    } finally {
      if (request.current === ctl) {
        request.current = null
        update(undefined)
      }
    }
  }
  const rows = opened ? episodes(p.w) : []
  const found = rows.filter(
    (e) =>
      (filter === '全部' || category(e) === filter) &&
      (!query ||
        [
          p.w.towns[e.town].name,
          e.title,
          e.detail,
          e.kind === '作业' && e.data.person
            ? p.w.towns[e.town].people.alive.find((x) => x.id === e.data.person)?.name
            : '',
          ...e.participants,
        ]
          .join(' ')
          .includes(query)),
  )
  const close = () => popup.current?.hidePopover()
  return (
    <>
      <button
        className="liveOpen"
        aria-label="地图现场"
        aria-expanded={opened}
        onClick={() => {
          p.pause()
          search('')
          set('全部')
          more(12)
          popup.current?.showPopover()
        }}
      >
        <Clapperboard size={16} />
        地图现场
      </button>
      <div
        popover="auto"
        ref={popup}
        className="livePopup"
        onToggle={(e) => open(e.currentTarget.matches(':popover-open'))}
      >
        {opened && (
          <>
            <div className="liveHead">
              <strong>地图现场 · 第 {p.w.tick} 季</strong>
              <button aria-label="关闭现场菜单" onClick={close}>
                <X size={16} />
              </button>
            </div>
            {p.w.tick === 0 && (
              <button
                className="accent"
                disabled={p.busy}
                onClick={() => {
                  close()
                  p.seek('step')
                }}
              >
                推进一季看作业
              </button>
            )}
            <nav>
              {['全部', ...new Set(rows.map(category))].map((k) => (
                <button
                  key={k}
                  aria-pressed={k === filter}
                  onClick={() => {
                    set(k)
                    more(12)
                  }}
                >
                  {k}
                </button>
              ))}
            </nav>
            <input
              placeholder="聚落、姓名、编号或收付事由"
              aria-label="查找现场"
              value={query}
              onChange={(e) => {
                search(e.target.value)
                more(12)
              }}
            />
            {filter === '收付' && (
              <small>
                本季大陆记录 {p.w.life?.totals.slice(0, 16).reduce((s, x) => s + x.payments, 0) ?? 0} 笔 ·
                可重看 {rows.filter((e) => e.kind === '收付').length} 笔
              </small>
            )}
            {(filter === '收付' || (query && filter === '全部')) && missingReceipts(p.w) && (
              <div>
                <button onClick={expandPayments}>
                  {progress === undefined ? '补齐本季收付' : '取消查询 · ' + progress + '%'}
                </button>
                <small> 重演至本季，仅查大陆内交易。</small>
                {error && <p role="alert">{error}</p>}
              </div>
            )}
            <div key={filter + query} className="liveRows">
              {found.slice(0, limit).map((e) => (
                <button
                  key={e.key}
                  onClick={() => {
                    close()
                    p.choose(e)
                  }}
                >
                  <span>{p.w.towns[e.town].name}</span>
                  <b>{e.title}</b>
                  {e.kind === '收付' && (
                    <small>
                      {e.data.from.name} → {e.data.to.name}
                    </small>
                  )}
                </button>
              ))}
              {found.length > limit && <button onClick={() => more(limit + 24)}>再显示 24 条</button>}
              {!found.length && <p>本季没有符合条件的现场。</p>}
            </div>
            <small>以下操作会推进世界，最多 80 年，会跳过途中的季内画面。</small>
            <nav>
              {(['birth', 'elder', 'ocean'] as const).map((k) => (
                <button
                  key={k}
                  disabled={p.busy}
                  onClick={() => {
                    close()
                    p.seek(k)
                  }}
                >
                  {k === 'birth' ? '等下次出生' : k === 'elder' ? '等年老离世' : '等海贸船'}
                </button>
              ))}
            </nav>
          </>
        )}
      </div>
      {p.current && p.map && <Player key={p.current.key} p={p} e={p.current} map={p.map} />}
    </>
  )
}
function Player({ map, e, p }: { map: MapView; e: Episode; p: Props }) {
  const [clock, set] = useState(map.replayClock),
    [details, show] = useState(false)
  useEffect(() => {
    const timer = setInterval(() => {
      const n = map.replayClock()
      set((a) => (n.progress === a.progress && n.paused === a.paused ? a : n))
    }, 100)
    return () => clearInterval(timer)
  }, [map])
  const u = clock.progress,
    done = u >= 1
  const phase =
    e.kind === '作业'
      ? map.phase(e.data.id, u)
      : e.kind === '出生'
        ? u <= 0.43
          ? '家人相聚'
          : '迎接孩子'
        : e.kind === '离世'
          ? u < 0.32
            ? '临别'
            : u < 0.62
              ? '离世'
              : '纪念'
          : e.kind === '收付'
            ? u < 0.22
              ? '待交付'
              : u < 0.78
                ? '支付'
                : '收讫'
            : !e.data.step
              ? '已圈地 · 请推进下一季'
              : u < 0.96
                ? '地貌变化'
                : '本季完成'
  const dest =
    e.kind === '作业' && e.data.kind === '海贸'
      ? p.w.towns.find((t) => t.x + t.y * p.w.map.width === e.data.route.at(-1))
      : undefined
  return (
    <section className="livePlayer" aria-label="地图现场回放">
      {details && (
        <div className="liveDetails">
          <p>{e.detail}</p>
          <small>
            {e.kind === '地形'
              ? '地貌逐季生效。回放时淡去街道底色，便于观察地面。'
              : (e.kind === '作业'
                  ? '按实际地点和数量展示作业。聚落产量合计核算，居民代表集体劳动。'
                  : e.kind === '离世'
                    ? (e.data.tile !== undefined ? '途中纪念。' : '广场纪念。') +
                      (e.data.kin.length ? '' : '未记录当地亲友。')
                    : e.kind === '出生'
                      ? '在居所旁迎接孩子。'
                      : '钱币表示支付方向，金额以记录为准。') + ' 季内动作与站位为示意，回放不改变世界。'}
          </small>
          <nav>
            {e.participants.slice(0, 6).map((id) => (
              <button key={id} onClick={() => p.inspect(id)}>
                人物 #{id}
              </button>
            ))}
          </nav>
        </div>
      )}
      <div className="liveHead">
        <b>
          {p.w.towns[e.town].name} · {e.title}
          {e.kind === '地形' ? ' · ' + e.data.step + '/' + e.data.duration + ' 季' : ''}
        </b>
        <button aria-expanded={details} onClick={() => show(!details)}>
          详情
        </button>
        <button aria-label="收起现场" title="收起现场" onClick={() => p.choose()}>
          <X size={16} />
        </button>
      </div>
      <small>
        本季回放 · {phase}
        {dest ? ' · ' + p.w.towns[e.town].name + ' → ' + dest.name : ''}
      </small>
      {(e.kind !== '地形' || e.data.step > 0) && (
        <div className="liveHead">
          <button
            aria-label={clock.paused || done ? '继续画面' : '暂停画面'}
            onClick={() => map.episodeSeek(done ? 0 : clock.progress, done ? false : !clock.paused)}
          >
            {clock.paused || done ? <Play size={15} /> : <Pause size={15} />}
          </button>
          <input
            type="range"
            min="0"
            max="1000"
            aria-label="现场回放"
            value={Math.round(clock.progress * 1000)}
            onChange={(a) => {
              map.episodeSeek(+a.target.value / 1000)
              set(map.replayClock())
            }}
          />
          <button
            onClick={() => {
              p.choose(e)
              map.episodeSeek(0, false)
            }}
          >
            <RotateCcw size={14} />
            重看
          </button>
        </div>
      )}
    </section>
  )
}
