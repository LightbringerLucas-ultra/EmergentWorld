import { siteCarrier, siteTime } from './core/housingRuns'
import { useEffect, useRef, useState, useMemo } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, X, User, Footprints, Leaf } from 'lucide-react'
import { conditions } from './map/environment'
import { eras, type Town, type World, type Action, type Job } from './core/types'
import { previewCareer } from './client'
import { choices, jobs, type Career, type Person } from './core/people'
import { mealOf, received } from './core/civic'
import { places } from './map/grounds'
import { avatar } from './map/resident'
import { homeNumber } from './map/citizenMotion'
import { StreetAtlas } from './StreetAtlas'
import { dwelling } from './core/address'
import { streetName, front } from './core/streetPlan'
import { houseCost, type HomeWorker } from './core/housing'
import { units } from './map/processData'
import type { mount, StreetState } from './map'
import { type Focus } from './map/street'
import { activity, intention } from './map/activity'
import { blockArt, X as tileWidth, Y } from './map/avenue'
import './map/village.css'

export function Village({
  w,
  t,
  apply,
  inspect,
  exit,
  map,
  local,
  eco,
  industry,
  wait,
  family,
  setFamily,
  locked,
}: {
  wait: (id: number, family: boolean) => void
  family: boolean
  setFamily: (family: boolean) => void
  locked: boolean
  w: World
  t: Town
  apply: (a: Action) => void
  inspect: (person: number) => void
  local: StreetState
  map: ReturnType<typeof mount>
  exit: () => void
  eco?: () => void
  industry?: () => void
}) {
  const [mainStreet, streetMode] = useState(false)
  const { driver: driverId, focus, hint, parcel } = local
  const [sheet, setSheet] = useState(0)

  const [order, setJob] = useState<Job>()
  const { alive } = t.people
  const driver = alive.find((p) => p.id === driverId)
  const site = focus && 'site' in focus ? focus.site : -1
  const court = focus && 'site' in focus ? focus.court : undefined
  const house = court === undefined ? undefined : t.housing?.lots.find((l) => l.plot === court)
  const crew = t.housing?.shift?.plot === court ? t.housing?.shift?.workers : undefined
  const phase = w.flow?.phase ?? 24
  const time = siteTime(w.tick, phase)
  const liveSite = !!w.flow?.traffic
  const fetching = crew?.some(a => {
    const run = a.runs?.at(-1)
    return !a.stopped && run?.request && run.end > time
  })
  const delivering = crew?.flatMap(a => {
    if (a.runs) {
      const load = siteCarrier(a)
      return load ? [{ wood: load.wood, stone: load.stone }] : []
    }
    return !a.stopped && a.depart !== undefined && !a.unloaded ? [{ wood: a.wood, stone: a.stone }] : []
  }) ?? []
  const required = house ? ([['木材', 'wood'], ['石料', 'stone']] as const).map(([name, key]) => ({
    name, missing: houseCost[key] - house[key], stock: t.eco.stock[name],
    onRoad: delivering.reduce((total, a) => total + a[key], 0),
  })).filter((g) => g.missing > 0) : []
  const waitingFor = required.filter((g) => g.missing > g.onRoad).map((g) => g.name).join('、')
  const shiftDelivered = crew?.every((a) => a.unloaded || a.stopped || (phase > 13 && a.depart === undefined))
  function houseStatus() {
    if (house?.finished !== undefined) return '已完工 · 可入住'
    if (!crew?.length) return '临时营帐'
    if (liveSite) {
      if (required.some(g => g.onRoad)) return '材料运往工地'
      if (fetching) return '返仓补领建材'
      if (waitingFor) return '等待' + waitingFor
      return crew.some(a => a.started !== undefined) ? '正在施工' : '材料齐备，准备施工'
    }
    if (shiftDelivered && waitingFor) return '等待' + waitingFor
    if (required.some((g) => g.onRoad)) return '材料运往工地'
    if (required.length) return crew.some((a) => phase >= a.ready) ? '等待' + waitingFor : '工人前往公仓'
    if (phase > 19) return '本班收工'
    return crew.some((a) => a.started !== undefined) ? '正在施工' : '材料齐备，准备施工'
  }
  function workerStatus(a: HomeWorker) {
    if (a.stopped) return '已离班'
    const run = a.runs?.at(-1)
    if (run) {
      const loaded = !!(run.wood || run.stone)
      if (time < run.end) {
        if (run.to === '公仓') return run.request ? run.from === '家' ? '从家支援补料' : '返仓补领建材' : '前往公仓'
        if (run.to === '家') return '收工回家'
        return loaded ? '运料途中' : '前往工地'
      }
      if (run.to === '家') return '已回家'
      if (run.to === '公仓') return '在公仓等料'
      if (house?.finished !== undefined) return '完工收工'
      return a.started !== undefined ? '现场施工' : waitingFor ? '等待' + waitingFor : '现场备工'
    }
    if (house?.finished !== undefined) return '完工收工'
    if (phase > 19) return '本班收工'
    if (a.depart === undefined) return phase < a.ready ? '前往公仓' : phase > 13 ? '本班未领料' : '在公仓等料'
    if (!a.unloaded) return a.wood || a.stone ? '运料途中' : '前往工地'
    if (a.started !== undefined) return '现场施工'
    return waitingFor ? '等待' + waitingFor : '现场备工'
  }
  const chosenId = focus && 'person' in focus ? focus.person : undefined
  const ration=chosenId===undefined?undefined:mealOf(w,t.id)
  const fed=chosenId!==undefined&&ration?received(ration,chosenId):undefined
  const chosen =
    chosenId === undefined
      ? undefined
      : (alive.find((p) => p.id === chosenId) ??
        w.trips.flatMap((q) => q.people).find((p) => p.id === chosenId))
  const remote =
    !!local.moving &&
    (!!w.trips.some((q) => q.people.some((p) => p.id === chosenId)) ||
      units(w).some((u) => u.members.some((p) => p.id === chosenId)))
  const [more, details] = useState(false)
  useEffect(() => {
    details(false)
  }, [chosenId])
  const overlaps = useMemo(() => {
    if (!local.companions || local.companions.length < 2) return []
    const ids = new Set(local.companions)
    return [...w.towns.flatMap((t) => t.people.alive), ...w.trips.flatMap((r) => r.people)].filter((p) =>
      ids.has(p.id),
    )
  }, [local.companions, w.tick])
  const state = places(t)
  const city = w.industry.cities[t.id]
  const pier = city.urban && map.landing(t.id)
  const boats = pier ? (w.landUse??[]).filter(a=>a.town===t.id && a.dock===pier.dock && a.tick===w.tick) : []
  if (city.urban) {
    state[3][0]='集市'
    state[9]=['公仓装卸场','本季搬运 '+(city.urban.flow?.loads??0)+' 趟 · 工料 '+city.supplies+' 份',
      t.eco.receivingPaused ? '仓门暂停收货' : '货车到仓后验收，居民依次卸货。']
    if (pier || site===15) state[15]=pier ? [
      pier.fishing ? '渔船码头' : w.map.tiles[pier.water]===8 ? '河岸码头' : '海岸码头',
      '岸边 ('+(t.x+pier.x)+'，'+(t.y+pier.y)+') · 公仓工料 '+city.supplies+' 份',
      boats.length ? boats.map(a=>a.kind+' '+a.amount+a.unit).join('、') : '本季暂无船只在这里装卸。',
    ] : ['旧码头','岸线发生变化','请重新查看主街。']
  }
  const room = dwelling(city.urban?.rooms,chosenId??-1)
  const unit = city.urban?.rooms.find(r=>r.tile===parcel)
  const lot = city.sites.find(s=>s.tile===parcel)
  const rebuild = city.urban?.rebuilt.filter(a=>a.tile===parcel).at(-1)
  const residents = (ids:number[]) => <div className="streethomes">
    {ids.map(id=>alive.find(p=>p.id===id)).map(p=>p &&
      <button key={p.id} title={'跟随 '+p.name+' #'+p.id} onClick={()=>map.locate(p.id)}>{p.name}</button>)}
  </div>
  const progress = city.project
  const future = progress?.sites.find((p) => p.tile === parcel)
  const env = conditions(t)
  const capacity = 26
  const n = Math.max(1, Math.ceil(alive.length / capacity)),
    page = Math.min(n - 1, sheet)
  const shown = alive.slice(page * capacity, page * capacity + capacity)
  if (driver && !shown.includes(driver)) shown.push(driver)
  if (chosen && !shown.includes(chosen)) shown.push(chosen)
  function select(f: Focus) {
    map.look(f)
  }
  useEffect(() => {
    setJob(undefined)
  }, [chosenId])
  function attach(p: Person) {
    map.possess(p.id)
  }
  function assign(p: Person, job: Job) {
    apply({ town: t.id, power: '指派', person: p.id, job })
    setJob(undefined)
  }
  if (mainStreet) return <Avenue key={t.id} w={w} t={t} back={() => streetMode(false)} industry={industry} />
  return (
    <div className="village aerial">
      <div className="vstrip vtop">
        <button onClick={exit} title="缩回全图">
          <ArrowLeft />
          世界
        </button>
        <b>
          {t.name}{chosen && local.moving ? '名册' : ''} · {eras[t.era]}
        </b>
        <select
          aria-label="选择居民或地点"
          value=""
          onChange={(e) => {
            const [mode, id] = e.target.value.split('-')
            select(mode === 'b' ? { site: +id } : { person: +id })
          }}
        >
          <option value="" disabled>
            查看
          </option>
          <optgroup label="地点">
            {state.map(([name], i) => (
              <option value={'b-' + i} key={i}>
                {i === 6 && t.housing?.shift ? name + ' · 建屋工地' : name}
              </option>
            ))}
          </optgroup>
          <optgroup label="居民">
            {shown.map((p) => (
              <option value={'r-' + p.id} key={p.id}>
                {p.name}{' '}
                {w.flow?.individual
                  ? '#' +
                    p.id +
                    ' · ' +
                    (t.housing?.shift?.workers.some((a) => a.person === p.id) ? '建屋' : city.shift?.people.includes(p.id)
                      ? '建造'
                      : (w.landUse?.find((a) => a.crew?.some((m) => m.person === p.id))?.kind ?? activity(p)))
                  : ' · ' + activity(p)}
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
      {city.urban && <StreetAtlas key={t.id+'-'+(local.atlas??'')} city={city} town={t} local={local} map={map} dock={!!pier} ledger={industry}/>}
      {eco && !w.flow?.individual && (
        <button className="vweather" onClick={eco} title="查看生态详情" style={{ color: env.color }}>
          <Leaf />
          {t.site} · {env.label}
        </button>
      )}
      {!city.urban && !w.flow?.individual && (
        <button className="vstreet" onClick={() => streetMode(true)} title="查看实际建设与货车位置">
          主街实景
        </button>
      )}
      {(chosen || site >= 0 || parcel !== undefined) && (
        <div className={'vpanel' + (city.urban ? ' urbanInfo' : '') + (local.moving ? ' following' + (!more ? ' short' : '') : '')}>
          <button className="vclose" title="收起" onClick={() => select(null)}>
            <X />
          </button>
          {chosen && (
            <>
              <div className="vname">
                <img alt="" src={avatar(chosen)} />
                <b>
                  {chosen.name} <small>#{chosen.id}</small>
                </b>
              </div>
              {local.moving && (
                <>
                  <strong className="routeLabel">{local.moving}</strong>
                  {overlaps.length > 1 && (
                    <select
                      aria-label="切换重叠居民"
                      value={chosen.id}
                      onChange={(e) => map.locate(Number(e.target.value))}
                    >
                      {overlaps.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} #{p.id}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="followRow">
                    <span>跟随中 · {remote ? '在外' : room ? '家在街宅 #'+room.tile : '家在 ' + (homeNumber(chosen) + 1) + ' 号院'}</span>
                    <button aria-expanded={more} onClick={() => details((v) => !v)}>
                      {more ? '简略' : '详情'}
                    </button>
                  </div>
                </>
              )}
              {(!local.moving || more) && (
                <>
                  <div>
                    {chosen.species} · {Math.floor(chosen.age / 4)} 岁 ·{' '}
                    {chosen.age < 64 ? '成长中' : (chosen.order > w.tick ? '受指派' : '自主') + chosen.job}
                  </div>
                  {!local.moving && chosen.age >= 64 && (
                    <small className="vplan">
                      下一步 · {activity(chosen)}
                      <br />
                      {driverId === chosen.id ? '手动移动' : '步行示意'} →{' '}
                      {state[intention(chosen, t).site][0]}
                    </small>
                  )}
                  <small>最近经历 · {entry(chosen.memories.at(-1))}</small>
                  {fed!==undefined && <small style={{color:fed?'#afecd1':'#ffc091'}}>
                    第 {w.tick} 季 · {ration!.phase} 刻{fed?'领到口粮':'未领到口粮'}
                  </small>}
                  {!remote && room &&
                    <button onClick={()=>map.enter(t.id,{site:6},room.tile)}>查看街宅 #{room.tile}</button>}
                  {!remote && t.housing && (
                    <button onClick={() => select({ site: 6, court: homeNumber(chosen) })}>
                      查看 {homeNumber(chosen) + 1} 号院
                    </button>
                  )}
                  <div className="vrow">
                    <button onClick={() => inspect(chosen.id)}>
                      <User />
                      档案
                    </button>
                    {!remote && chosen !== driver && (
                      <button className="accent" onClick={() => attach(chosen)}>
                        <Footprints />
                        附身
                      </button>
                    )}
                  </div>
                  {!remote && !driver && (
                    <>
                      <div className="vrow vobserve">
                        <select
                          aria-label="居民观察目标"
                          disabled={locked}
                          value={family ? 'family' : 'career'}
                          onChange={(e) => setFamily(e.target.value === 'family')}
                        >
                          <option value="career">职业行踪</option>
                          <option value="family">人生家事</option>
                        </select>
                        <button className="vwait" disabled={locked} onClick={() => wait(chosen.id, family)}>
                          等此人变化
                        </button>
                      </div>
                      <small>
                        世界最多推进 40 季。成年、迁居或离世时暂停。
                        {family ? '也等首次立愿、育儿及父母、子女或共同育儿者离世。' : '也等转职或指派到期。'}
                      </small>
                    </>
                  )}
                  {driver && driver.age >= 64 && driver !== chosen && (
                    <>
                      <div className="vrow">
                        {(['相助', '结友', '切磋'] as const).map((power, i) => (
                          <button
                            key={power}
                            title={
                              ['赠送至多 5 铜币', '取代双方当前的互助伙伴', '同业各用 15 专注，提升技能'][i]
                            }
                            onClick={() => apply({ power, person: driver.id, target: chosen.id, town: t.id })}
                          >
                            {power}
                          </button>
                        ))}
                      </div>
                      <small>每季一次 · 结友会取代双方原有伙伴</small>
                    </>
                  )}
                  {!remote && chosen.age >= 64 && (
                    <>
                      <Decision key={chosen.id} w={w} t={t} p={chosen} />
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
            </>
          )}
          {parcel !== undefined && (
            <>
              <b>
                {future ? (progress?.title==='翻修'?'翻修':'在建') + future.type : lot?.type==='道路' && city.urban ? streetName(city,parcel) : lot?.type ?? '主街'}{' '}
                · #{parcel}
              </b>
              <span>地价 {city.value[parcel]} 铜</span>
              {city.urban && lot && <small>
                第 {lot.tick} 季建成{rebuild && ' · 第 '+rebuild.tick+' 季翻修'}
                {lot.type!=='道路' && front(city,parcel)!==undefined && ' · 门前 #'+front(city,parcel)}
                {lot.type==='道路' && city.block===parcel && ' · 已封路'}
              </small>}
              {unit && <><small>街宅住户 · {unit.occupants.filter(id=>alive.some(p=>p.id===id)).length} 人</small>
                {residents(unit.occupants)}</>}
              {lot?.type==='道路' && city.urban?.flow && <small>本季出门 {city.urban.flow.people} 人 · 搬运 {city.urban.flow.loads} 趟</small>}
              {future && progress && (
                <small>
                  {progress.pause ? '停工 · ' + progress.pause : progress.stage} · 本格 {future.work}/
                  {future.need} 工 · 工程 {progress.done}/{progress.total} 工
                </small>
              )}
              {city.urban && driverId===undefined && <button onClick={()=>map.streets(t.id,'街景')}>返回主街</button>}
              <button onClick={industry}>街区账本</button>
            </>
          )}
          {site >= 0 && parcel === undefined && (
            <>
              {site === 6 && city.urban && court!==undefined && !t.housing ? <>
                <b>{court+1} 号院</b>
                <small>现居此院 · 点姓名跟随</small>
                {residents(alive.filter(p=>homeNumber(p)===court && !dwelling(city.urban?.rooms,p.id)).map(p=>p.id))}
              </> : site === 6 && t.housing ? (
                house ? (
                  <>
                    <b>{house.plot + 1} 号院 · {houseStatus()}</b>
                    <div>到场木材 {house.wood}/{houseCost.wood} · 石料 {house.stone}/{houseCost.stone}</div>
                    {crew && required.map((g) => (
                      <small key={g.name}>工地还缺{g.name} {g.missing} · 公仓 {g.stock} · 正运往工地 {g.onRoad}</small>
                    ))}
                    {!liveSite && shiftDelivered && waitingFor && <small>本班搬运已结束，剩余材料要等下一季再运。</small>}
                    <div>已施工 {house.work}/{houseCost.work} 工</div>
                    {crew?.map((a) => {
                      const p = alive.find((person) => person.id === a.person)
                      if (!p) return null
                      return <button key={p.id} onClick={() => map.locate(p.id)}>跟随 {p.name} · {workerStatus(a)}</button>
                    })}
                    <small>住户 · {alive.filter((p) => homeNumber(p) === house.plot && !dwelling(city.urban?.rooms,p.id)).map((p) => p.name).join('、') || '空置'}</small>
                  </>
                ) : (
                  <>
                    <b>居所 · 已建 {t.housing.lots.filter((l) => l.finished !== undefined).length}/{t.housing.lots.length} 院</b>
                    {t.housing.lots.map((l) => <button key={l.plot} onClick={() => select({ site: 6, court: l.plot })}>
                      {l.plot + 1} 号院 · {l.finished !== undefined ? '住宅' : t.housing?.shift?.plot === l.plot ? '工地' : '营帐'}
                    </button>)}
                  </>
                )
              ) : (
                <>
                  <b>{state[site][0]}</b>
                  <div>{state[site][1]}</div>
                  <div>{state[site][2]}</div>
                </>
              )}
              {site===15 && !!boats.length && residents(boats.flatMap(a=>a.crew?.map(p=>p.person)??[]))}
              {city.urban && driverId===undefined && <button onClick={()=>map.streets(t.id,'街景')}>返回主街</button>}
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
      <div className="vstrip vbottom" hidden={!!local.moving || !!local.atlas}>
        {driver ? (
          <>
            <button onClick={() => select({ person: driver.id })}>
              <img alt="" src={avatar(driver)} />
              {driver.name}
            </button>
            <span>{hint || 'WASD 或点地移动'}</span>
            <button onClick={() => map.nearby()}>E 互动</button>
            <button
              onClick={() => {
                map.possess()
                select(null)
              }}
            >
              离身
            </button>
          </>
        ) : (
          <span>
            {hint ||
              (!t.pop
                ? '此处暂无居民'
                : w.flow?.individual
                  ? '点居民跟随 · 滚轮缩放'
                  : t.pop + ' 位居民 · 点击查看 · 步行示意')}
          </span>
        )}
      </div>
    </div>
  )
}

const stamp = (tick: number) => 1 + Math.floor(tick / 4) + '年' + '春夏秋冬'[tick % 4]
function Change({ event, w }: { event: NonNullable<Career['last']>; w: World }) {
  const [first, next] = event.rows
  const names = { gap: '用工缺口', trait: '性格', species: '物种', desire: '动机', skill: '经验' }
  const factors = (Object.keys(names) as (keyof typeof names)[]).sort(
    (a, b) => first[b] - next[b] - (first[a] - next[a]),
  )
  const k = factors[0],
    delta = first[k] - next[k]
  return (
    <>
      <strong>
        {stamp(event.tick)} · {w.towns[event.town]?.name} · 自主转职
      </strong>
      <small>
        {event.from} → {first.job} {first.score}
        <br />
        次选 {next.job} {next.score} · 差 {first.score - next.score} 分
      </small>
      <small>
        {first.score === next.score
          ? '最高分并列，按职业顺序选择。'
          : '最大优势 · ' + names[k] + ' +' + delta + ' 分'}
      </small>
      <details>
        <summary>比较当时分项</summary>
        <table>
          <thead>
            <tr>
              <th>分项</th>
              <th>{first.job}</th>
              <th>{next.job}</th>
            </tr>
          </thead>
          <tbody>
            {factors.map((key) => (
              <tr key={key}>
                <th>{names[key]}</th>
                <td>{first[key]}</td>
                <td>{next[key]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {[first, next].map((r) => (
          <small key={r.job}>
            {r.job}目标约 {r.target.toFixed(1)} 人，除本人已有 {r.others} 人。
            {r.desire !== 0 &&
              '动机来自' +
                Object.entries({
                  生计: r.need,
                  志向: r.calling,
                  习俗: r.rite,
                  战事: r.trauma,
                  招工: r.hiring,
                })
                  .filter(([, v]) => v)
                  .map(([name, v]) => name + ' ' + v)
                  .join('、') +
                '。'}
          </small>
        ))}
      </details>
    </>
  )
}
function entry(memory?: [number, string]) {
  if (!memory) return '暂无记录'
  return stamp(memory[0]) + ' · ' + memory[1]
}

function Decision({ w, t, p }: { w: World; t: Town; p: Person }) {
  const [expanded, set] = useState(false)
  const job = useRef<AbortController | null>(null)
  const [percent, progress] = useState(-1)
  const [error, fail] = useState('')
  const [record, result] = useState<{ career: Career; tick: number }>()
  useEffect(() => {
    result(undefined)
    progress(-1)
    return () => job.current?.abort()
  }, [w.map])
  async function trace() {
    job.current?.abort()
    const controller = (job.current = new AbortController())
    const { signal } = controller
    progress(0)
    fail('')
    try {
      const career = await previewCareer(w, p.id, signal, progress)
      if (!signal.aborted) result({ career, tick: w.tick })
    } catch (e) {
      if (!signal.aborted) fail(String(e))
    } finally {
      if (job.current === controller) progress(-1)
    }
  }
  const last = [...p.memories]
    .reverse()
    .find(([, text]) => /^选择.+，当时评分 |^受指派从事|^指派结束/.test(text))
  const ranked = expanded
    ? choices(w, t, p).sort((a, b) => b.score - a.score || Number(b.job === p.job) - Number(a.job === p.job))
    : []
  return (
    <details
      className="vdecision"
      onToggle={(e) => {
        if (e.target !== e.currentTarget) return
        const open = e.currentTarget.open
        set(open)
        if (!open) job.current?.abort()
        else if (w.tick <= 16 && record?.tick !== w.tick) void trace()
      }}
    >
      <summary>查看择业依据</summary>
      {expanded && (
        <>
          {last && (!record || record.tick !== w.tick || !last[1].startsWith('选择')) && (
            <small>{entry(last)}</small>
          )}
          {percent >= 0 ? (
            <button onClick={() => job.current?.abort()}>取消重演 · {percent}%</button>
          ) : (
            record?.tick !== w.tick && (
              <button onClick={() => void trace()}>{record ? '更新转职记录' : '重演最近转职'}</button>
            )
          )}
          {error && <small>{error}</small>}
          {record && record.tick === w.tick && (
            <div className="vrecord">
              <small>
                截至 {stamp(record.tick)}
                {record.career.inherited && ' · 从旧档升级后查起'}
              </small>
              {record.career.last ? (
                <Change event={record.career.last} w={w} />
              ) : (
                <small>未发生可追溯的自主转职。</small>
              )}
            </div>
          )}
          <small>{p.order > w.tick ? '指派期内不自主换职。' : '工作周期结束后择高分，同分优先留任。'}</small>
          <strong>当前评分 · 前两名与现职</strong>
          {ranked
            .filter((s, i) => i < 2 || s.job === p.job)
            .map((s) => (
              <small key={s.job}>
                <strong>
                  {s.job} {s.score}
                  {s.job === p.job && ' · 现职'}
                </strong>
                <br />
                缺口 {s.gap} · 性格 {s.trait} · 物种 {s.species}
                <br />
                动机 {s.desire} · 经验 {s.skill}
              </small>
            ))}
          <small>当前评分随全城分工变化。重演只查询自主转职，年数越多等候越久。</small>
        </>
      )}
    </details>
  )
}

function Avenue({ w, t, back, industry }: { w: World; t: Town; back: () => void; industry?: () => void }) {
  const b = w.industry.cities[t.id]
  const [selected, set] = useState(-1)
  const art = useMemo(() => (b ? blockArt(t, b, w.tick % 4) : ''), [t, b, w.tick])
  const cart = b?.orders.at(-1)
  const index =
    selected >= 0 ? selected : cart?.escrow ? cart.cell : (b?.project?.sites[0]?.tile ?? b?.road[0] ?? 31)
  const parcel = b?.sites.find((p) => p.tile === index)
  const project = b?.project,
    planned = project?.sites.find((p) => p.tile === index)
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
              const pending = project?.sites.find((p) => p.tile === i)
              const name =
                b.block === i ? '断路' : truck ? '货车' : (type ?? (pending ? '在建' + pending.type : '空地'))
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
              #{index} {parcel?.type ?? (planned ? '在建' + planned.type : '空地')} · 地价 {b.value[index]} 铜
            </b>
            <span>
              {planned && project
                ? (project.pause ? '停工 · ' + project.pause : project.stage) +
                  ' · 本格 ' +
                  planned.work +
                  '/' +
                  planned.need +
                  ' 工 · 工程 ' +
                  project.done +
                  '/' +
                  project.total +
                  ' 工'
                : !b.road.length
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
