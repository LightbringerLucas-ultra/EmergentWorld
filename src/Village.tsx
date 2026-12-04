import { useEffect, useRef, useState, useMemo } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, X, User, Footprints, Leaf } from 'lucide-react'
import { conditions } from './map/environment'
import { eras, type Town, type World, type Action, type Job } from './core/types'
import { jobs, type Person } from './core/people'
import { places } from './map/grounds'
import { avatar } from './map/resident'
import { street, type Focus } from './map/street'
import { activity, intention } from './map/activity'
import { blockArt, X as tileWidth, Y } from './map/avenue'
import './map/village.css'

export function Village({
  w,
  t,
  apply,
  inspect,
  exit,
  eco,
  industry,
}: {
  w: World
  t: Town
  apply: (a: Action) => void
  inspect: (person: number) => void
  exit: () => void
  eco?: () => void
  industry?: () => void
}) {
  const [mainStreet, streetMode] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [driverId, drive] = useState<number>()
  const [focus, look] = useState<Focus>(null)
  const [sheet, setSheet] = useState(0)
  const [hint, setHint] = useState('')
  const [order, setJob] = useState<Job>()
  const { alive } = t.people
  const driver = alive.find((p) => p.id === driverId)
  const site = focus && 'site' in focus ? focus.site : -1
  const chosen = focus && 'person' in focus ? alive.find((p) => p.id === focus.person) : undefined
  const state = places(t)
  const env = conditions(t)
  const capacity = 26
  const n = Math.max(1, Math.ceil(alive.length / capacity)),
    page = Math.min(n - 1, sheet)
  const shown = alive.slice(page * capacity, page * capacity + capacity)
  if (driver && !shown.includes(driver)) shown.push(driver)
  if (chosen && !shown.includes(chosen)) shown.push(chosen)
  const data = { t, seed: w.seed, season: w.tick % 4, shown, driver, focus }
  const snapshot = useRef(data)
  snapshot.current = data
  const controller = useRef<ReturnType<typeof street> | null>(null)
  function select(f: Focus) {
    look(f)
    setJob(undefined)
    setHint('')
  }
  useEffect(() => {
    drive(undefined)
    setSheet(0)
    select(null)
  }, [t.id, w.seed])
  useEffect(() => {
    if (mainStreet) return
    const c = street(
      canvas.current!,
      () => snapshot.current,
      select,
      () => setHint('再靠近一点'),
    )
    controller.current = c
    return () => {
      c.destroy()
      controller.current = null
    }
  }, [t.id, w.seed, mainStreet])
  useEffect(() => {
    if (driverId !== undefined && !driver) {
      drive(undefined)
      setHint('这位居民已离开，附身结束')
    }
  }, [driver, driverId])
  function attach(p: Person) {
    drive(p.id)
    select(null)
    canvas.current?.focus()
  }
  function assign(p: Person, job: Job) {
    apply({ town: t.id, power: '指派', person: p.id, job })
    setJob(undefined)
  }
  if (mainStreet) return <Avenue key={t.id} w={w} t={t} back={() => streetMode(false)} industry={industry} />
  return (
    <div className="village">
      <canvas ref={canvas} tabIndex={0} aria-label={t.name + '近景，WASD 移动，E 互动'} />
      <div className="vstrip vtop">
        <button onClick={exit} title="退出聚落">
          <ArrowLeft />
          世界
        </button>
        <b>
          {t.name} · {eras[t.era]}
        </b>
        <select
          aria-label="选择居民或地点"
          value=""
          onChange={(e) => {
            const [mode, id] = e.target.value.split('-')
            select(mode === 'b' ? { site: +id } : { person: +id })
            canvas.current?.focus()
          }}
        >
          <option value="" disabled>
            查看
          </option>
          <optgroup label="地点">
            {state.map(([name], i) => (
              <option value={'b-' + i} key={i}>
                {name}
              </option>
            ))}
          </optgroup>
          <optgroup label="居民">
            {shown.map((p) => (
              <option value={'r-' + p.id} key={p.id}>
                {p.name} · {activity(p)}
              </option>
            ))}
          </optgroup>
        </select>
        {n > 1 && (
          <>
            <button
              title="上一组居民"
              onClick={() => {
                select(null)
                setSheet((page + n - 1) % n)
              }}
            >
              <ChevronLeft />
            </button>
            <span>
              {page + 1}/{n}
            </span>
            <button
              title="下一组居民"
              onClick={() => {
                select(null)
                setSheet((page + 1) % n)
              }}
            >
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      {eco && (
        <button className="vweather" onClick={eco} title="查看生态详情" style={{ color: env.color }}>
          <Leaf />
          {t.site} · {env.label}
        </button>
      )}
      <button className="vstreet" onClick={() => streetMode(true)} title="查看实际建设与货车位置">
        主街实景
      </button>
      {(chosen || site >= 0) && (
        <div className="vpanel">
          <button className="vclose" title="收起" onClick={() => select(null)}>
            <X />
          </button>
          {chosen && (
            <>
              <div className="vname">
                <img alt="" src={avatar(chosen)} />
                <b>{chosen.name}</b>
              </div>
              <div>
                {chosen.species} · {Math.floor(chosen.age / 4)} 岁 · {activity(chosen)}
              </div>
              {chosen.age >= 64 && <small>本季计划前往{state[intention(chosen, t).site][0]}</small>}
              <small>{chosen.memories.at(-1)?.[1]}</small>
              <div className="vrow">
                <button onClick={() => inspect(chosen.id)}>
                  <User />
                  档案
                </button>
                {chosen !== driver && (
                  <button className="accent" onClick={() => attach(chosen)}>
                    <Footprints />
                    附身
                  </button>
                )}
              </div>
              {driver && driver.age >= 64 && driver !== chosen && (
                <>
                  <div className="vrow">
                    {(['相助', '结友', '切磋'] as const).map((power, i) => (
                      <button
                        key={power}
                        title={['赠送至多 5 铜币', '取代双方当前的互助伙伴', '同业各用 15 专注，提升技能'][i]}
                        onClick={() => apply({ power, person: driver.id, target: chosen.id, town: t.id })}
                      >
                        {power}
                      </button>
                    ))}
                  </div>
                  <small>每季一次 · 结友会取代双方原有伙伴</small>
                </>
              )}
              {chosen.age >= 64 && (
                <>
                  <div className="vrow">
                    <select
                      aria-label="指派职业"
                      value={order ?? chosen.job}
                      onChange={(e) => setJob(e.target.value as Job)}
                    >
                      {jobs.map((j) => (
                        <option key={j}>{j}</option>
                      ))}
                    </select>
                    <button onClick={() => assign(chosen, order ?? chosen.job)}>指派 24 季</button>
                  </div>
                  {chosen.order > w.tick && (
                    <small>
                      {chosen.job}指派剩余 {chosen.order - w.tick} 季
                    </small>
                  )}
                </>
              )}
            </>
          )}
          {site >= 0 && (
            <>
              <b>{state[site][0]}</b>
              <div>{state[site][1]}</div>
              <div>{state[site][2]}</div>
              {eco && (site === 0 || site === 7 || site >= 9) && (
                <button onClick={eco}>
                  <Leaf />
                  生态详情
                </button>
              )}
              {site < 5 && (
                <>
                  <small>
                    {jobs[site]} · 成年居民 {alive.filter((p) => p.job === jobs[site] && p.age >= 64).length}{' '}
                    人
                  </small>
                  {driver && driver.age >= 64 ? (
                    <button onClick={() => assign(driver, jobs[site])}>
                      指派{driver.name}
                      {jobs[site]} 24 季
                    </button>
                  ) : (
                    <small>附身成年居民后可在此指派</small>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
      <div className="vstrip vbottom">
        {driver ? (
          <>
            <button onClick={() => select({ person: driver.id })}>
              <img alt="" src={avatar(driver)} />
              {driver.name}
            </button>
            <span>{hint || 'WASD 或点地移动'}</span>
            <button onClick={() => controller.current?.nearby()}>E 互动</button>
            <button
              onClick={() => {
                drive(undefined)
                select(null)
              }}
            >
              离身
            </button>
          </>
        ) : (
          <span>
            {hint ||
              (!t.pop ? '此处暂无居民' : '活动示意 · 点击居民、地点或动物' + (n > 1 ? ' · 分组展示' : ''))}
          </span>
        )}
      </div>
    </div>
  )
}

function Avenue({ w, t, back, industry }: { w: World; t: Town; back: () => void; industry?: () => void }) {
  const b = w.industry.cities[t.id]
  const [selected, set] = useState(-1)
  const art = useMemo(() => (b ? blockArt(t, b, w.tick % 4) : ''), [t, b, w.tick])
  const cart = b?.orders.at(-1)
  const index = selected >= 0 ? selected : cart?.escrow ? cart.cell : (b?.road[0] ?? 31)
  const parcel = b?.sites.find((p) => p.tile === index)
  return (
    <div className="village avenue">
      <div className="vstrip vtop">
        <button onClick={back}>
          <ArrowLeft />
          居民活动
        </button>
        <b>{t.name} · 主街</b>
        {industry && <button onClick={industry}>街区账本</button>}
      </div>
      {b && (
        <>
          <div
            className="parcels"
            role="group"
            aria-label="主街实景 · 方向键选地块"
            style={{ backgroundImage: 'url(' + art + ')', aspectRatio: (tileWidth * 9) / (Y * 7) }}
          >
            {b.value.map((_, i) => {
              const type = b.sites.find((p) => p.tile === i)?.type
              const truck = !!cart?.escrow && cart.cell === i
              const name = b.block === i ? '断路' : truck ? '货车' : (type ?? '空地')
              return (
                <button
                  key={i}
                  aria-label={'地块 ' + i + ' · ' + name}
                  aria-pressed={i === index}
                  tabIndex={i === index ? 0 : -1}
                  onClick={() => set(i)}
                  onKeyDown={(e) => {
                    const offset = (
                      { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 } as Record<string, number>
                    )[e.key]
                    if (!offset) return
                    e.preventDefault()
                    e.stopPropagation()
                    const j = (i + offset + 63) % 63
                    set(j)
                    ;(e.currentTarget.parentElement!.children[j] as HTMLButtonElement).focus()
                  }}
                >
                  {['工坊', '仓库', '货车', '断路'].includes(name) && <span>{name}</span>}
                </button>
              )
            })}
          </div>
          <div className="vstrip vbottom" aria-live="polite">
            <b>
              #{index} {parcel?.type ?? '空地'} · 地价 {b.value[index]} 铜
            </b>
            <span>
              {!b.road.length
                ? b.status
                : b.block === index
                  ? '道路阻断'
                  : cart?.cell === index && cart.escrow
                    ? '订单 #' + cart.id + ' · ' + cart.status
                    : parcel
                      ? '建于第 ' + parcel.tick + ' 季'
                      : '点击地块或用方向键查看'}
            </span>
            {cart?.escrow ? <button onClick={() => set(-1)}>跟随货车</button> : null}
          </div>
        </>
      )}
    </div>
  )
}
