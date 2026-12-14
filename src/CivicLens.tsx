import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { ChevronRight, Earth, FastForward, Landmark, MapPin, RotateCcw, X, House } from 'lucide-react'
import type { World } from './core'
import { reducedMotion } from './map/motion'
import {
  civicEvents,
  civicHorizon,
  civicLinks,
  civicTopics,
  concerns,
  followCivic,
  highlighted,
  inTopic,
  jumpLabel,
  localLabel,
  publicTotals,
  topicColor,
  type CivicChoice,
  type CivicEvent,
  type CivicTopic,
  type CivicStep,
} from './civicEvents'
import './civic.css'

type Props = {
  w: World
  choice: CivicChoice
  choose: (next?: CivicChoice) => void
  busy: boolean
  samples: () => void
  jump: (town?: number, step?: CivicStep) => void
  replay: (fraction?: number) => void
  playing: boolean
}

const empty: Record<CivicTopic, string> = {
  全部: '目前没有在册的城镇公事。',
  议政: '成年居民定期表决。议案通过后，还要看本城有没有开课所需的纤维。',
  民生: '居民按季配给。义仓与公仓分开保管。',
  城邦: '有新分会、迁入、疫病或城邦归属变化时，这里会显示进展。',
  星际: '机体投入工作后才会表决。星港建设、充能和启航也会出现在这里。',
}
const timeLabel = (e: CivicEvent) =>
  e.kind === '航行'
    ? '第 ' + e.tick + ' 季启航'
    : e.standing
      ? '第 ' + e.tick + ' 季通过'
      : e.state === 'active' && e.kind !== '疫病' && e.kind !== '迁入'
        ? '第 ' + e.tick + ' 季开始'
        : '第 ' + e.tick + ' 季 · ' + e.phase + ' 刻'
const short = (e: CivicEvent, town: number) =>
  (e.standing ? '施行中' : e.state === 'active' ? '进行中' : e.tick + ' 季') + ' · ' + localLabel(e, town)
function Ballots({ e }: { e: CivicEvent }) {
  if (!e.options || !e.counts) return null
  const high = Math.max(1, ...e.counts)
  return (
    <div className="civicVotes" aria-label="表决票数">
      {e.options.map((option, i) => (
        <div key={option} className={i === e.winner ? 'adopted' : ''}>
          <span>{option}</span>
          <i>
            <i style={{ width: (e.counts![i] / high) * 100 + '%' }} />
          </i>
          <b>{e.counts![i]} 票</b>
        </div>
      ))}
    </div>
  )
}

function Replay({ replay, playing }: Pick<Props, 'replay' | 'playing'>) {
  const [step, set] = useState(2)
  useEffect(() => {
    if (playing) set(2)
  }, [playing])
  if (reducedMotion().matches)
    return (
      <button
        onClick={() => {
          const next = (step + 1) % 3
          set(next)
          replay(next / 2)
        }}
        title="分步查看示意，世界保持暂停"
      >
        <RotateCcw size={14} />
        {['过程', '结果', '起始'][step]}
      </button>
    )
  return (
    <button onClick={() => replay()} title="暂停世界，重看这次动作的示意">
      <RotateCcw size={14} />
      重看动作
    </button>
  )
}

export function CivicLens({ w, choice, choose, busy, jump, replay, playing, samples }: Props) {
  const rows = useMemo(() => civicEvents(w), [w])
  const pool = inTopic(rows, choice.topic)
  const event = highlighted(pool, choice)
  const next = followCivic(w, event)
  const town = choice.town ?? event?.town
  const towns = w.towns.filter((t) => t.pop || pool.some((a) => concerns(a, t.id)))
  const list = town === undefined ? [] : pool.filter((a) => concerns(a, town))
  const chosen = (item: CivicEvent, level = choice.level) =>
    choose({
      topic: choice.topic,
      key: item.key,
      town: town !== undefined && concerns(item, town) ? town : item.town,
      level,
    })
  const [expanded, expand] = useState(false)
  const color = event?.topic ?? (choice.topic === '全部' ? '民生' : choice.topic)
  const tint = { '--civic-ink': topicColor[color] } as CSSProperties
  const sameTown = town !== undefined && choice.town !== undefined
  const other = event?.other !== undefined ? (event.town === town ? event.other : event.town) : undefined
  const links = event && civicLinks(pool, event)
  const related = list.filter((a) => a !== event && !links?.items.includes(a))
  return (
    <>
      <nav className="civicTopics" aria-label="城镇公事分类">
        <b>
          <Landmark size={17} />
          城镇公事
        </b>
        {civicTopics.map((topic) => (
          <button
            key={topic}
            aria-pressed={choice.topic === topic}
            onClick={() => {
              const t = sameTown && inTopic(rows, topic).some((a) => concerns(a, town)) ? town : undefined
              choose({ topic, town: t, level: t !== undefined ? choice.level : '全境' })
              expand(false)
            }}
          >
            {topic}
          </button>
        ))}
        <button className="civicSamples" onClick={samples} aria-label="城镇公事实例" title="查看真实存档中的公事">
          实例
        </button>
        <button
          className="civicExit"
          aria-label="退出城镇公事"
          title="退出城镇公事 · Esc"
          onClick={() => choose()}
        >
          <X size={17} />
        </button>
      </nav>
      {choice.level === '全境' && <div className="civicTotals">{publicTotals(w, rows, choice.topic)}</div>}
      <section className={'civicPanel' + (expanded ? ' civicMore' : '')} aria-label="城镇公事" style={tint}>
        <div className="civicNav">
          <button
            aria-pressed={choice.level === '全境'}
            onClick={() => choose({ topic: choice.topic, level: '全境', key: event?.key, town: choice.town })}
            title="查看全部城镇和活动联系"
          >
            <Earth size={15} />
            全境
          </button>
          <button
            aria-pressed={choice.level === '城内'}
            disabled={!event}
            onClick={() => event && chosen(event, '城内')}
            title="同时看本城各处的公事"
          >
            <House size={15} />
            城内
          </button>
          <button
            aria-pressed={choice.level === '现场'}
            disabled={!event}
            onClick={() => event && chosen(event, '现场')}
            title="定位活动所在的场所"
          >
            <MapPin size={15} />
            近看现场
          </button>
          <span title="含正在进行的事项、现行决议及最近四季的活动">近四季</span>
        </div>
        <div className="civicSelect">
          <select
            value={town ?? ''}
            aria-label="选择城镇"
            onChange={(ev) => {
              const id = ev.currentTarget.value
              const n = id === '' ? undefined : Number(id)
              choose({
                topic: choice.topic,
                town: n,
                level: n !== undefined && pool.some((e) => concerns(e, n)) ? choice.level : '全境',
              })
            }}
          >
            <option value="">全境动态</option>
            {towns.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
                {pool.some((a) => concerns(a, t.id)) ? '' : ' · 暂无'}
              </option>
            ))}
          </select>
          <select
            value={event?.key ?? ''}
            aria-label="选择公事"
            disabled={!event}
            onChange={(ev) => {
              const e = list.find((a) => a.key === ev.currentTarget.value)
              if (e) chosen(e)
            }}
          >
            {!event && <option value="">暂无记录</option>}
            {list.map((e) => (
              <option key={e.key} value={e.key}>
                {short(e, town!)}
              </option>
            ))}
          </select>
          <button className="civicFold" aria-expanded={expanded} onClick={() => expand(!expanded)}>
            {expanded ? '收起' : '详情'}
          </button>
        </div>
        <div className="civicBody" key={String(town) + '/' + (event?.key ?? choice.topic)}>
          {event ? (
            <>
              <div className="civicWhen">
                <span>{event.remote ? '晨星 · 曙港' : event.topic + ' · ' + w.towns[town!].name}</span>
                <span>{timeLabel(event)}</span>
              </div>
              <div className="civicTitle">
                <strong>{event.title}</strong>
                <b>{event.value}</b>
              </div>
              <p>{event.detail}</p>
              {event.stores && event.kind !== '储备' && (
                <div className="civicStock">
                  {event.stores.map((s) => (
                    <div key={s.name}>
                      <span>{s.name}</span>
                      <b>
                        {s.before} → {s.after}
                      </b>
                      <span>
                        {s.after >= s.before ? '+' : '−'}
                        {Math.abs(s.after - s.before)} 份
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {event.voyage && (
                <div className="civicRoute">
                  <div>
                    <span>{event.voyage.incoming ? '晨星' : w.towns[event.town].name}</span>
                    <span>{event.voyage.incoming ? w.towns[event.town].name : '晨星'}</span>
                  </div>
                  <progress aria-label="航程" max={1} value={event.voyage.progress} />
                  <div>
                    <small>第 {event.voyage.depart} 季</small>
                    <small>第 {event.voyage.due} 季</small>
                  </div>
                </div>
              )}
              <Ballots e={event} />
              {event.steps !== undefined && (event.state === 'active' || event.kind !== '星港') && (
                <div className="civicSteps" aria-label={'经过 ' + event.steps + ' 季'}>
                  {[1, 2, 3, 4].map((n) => (
                    <i key={n} className={n <= event.steps! ? 'reached' : ''} />
                  ))}
                </div>
              )}
              {other !== undefined && (
                <button
                  className="civicOther"
                  onClick={() => choose({ ...choice, town: other, key: event.key, level: '现场' })}
                >
                  去{w.towns[other].name}看另一端 <ChevronRight size={14} />
                </button>
              )}
              {links && (
                <div className="civicList civicLinks">
                  <div>{links.title}</div>
                  {links.items.map((a) => (
                    <button
                      key={a.key}
                      onClick={() =>
                        choose({
                          topic: choice.topic,
                          key: a.key,
                          town: a.town,
                          level: choice.level,
                        })
                      }
                    >
                      <small>{a.tick} 季</small>
                      <span>
                        {a.town === town ? '' : w.towns[a.town].name + ' · '}
                        {a.label}
                      </span>
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </div>
              )}
              {related.length > 0 && (
                <div className="civicList">
                  <div>
                    {event.remote ? '星港与晨星' : '同城公事'} <span>{related.length} 项</span>
                  </div>
                  {related.map((a) => (
                    <button key={a.key} onClick={() => chosen(a)}>
                      <small>{a.tick} 季</small>
                      <span style={{ color: topicColor[a.topic] }}>{localLabel(a, town!)}</span>
                      <ChevronRight size={14} />
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <strong>
                {sameTown ? w.towns[town].name + ' · ' : ''}近四季暂无
                {choice.topic === '全部' ? '公事' : choice.topic + '记录'}
              </strong>
              <p>{empty[choice.topic]}</p>
              {pool.length > 0 && (
                <button onClick={() => choose({ topic: choice.topic, level: '全境' })}>查看其他城镇</button>
              )}
            </>
          )}
        </div>
        <div className="civicActions">
          {event && !event.noReplay && (
            <Replay
              key={event.key}
              replay={(fraction) => {
                if (choice.level !== '现场' && !(choice.level === '全境' && event.kind === '粮援'))
                  chosen(event, '现场')
                replay(fraction)
              }}
              playing={playing}
            />
          )}
          <button
            className="civicJump"
            disabled={busy}
            title={
              next ? '推进整个世界至第 ' + next.tick + ' 季结算' : '推进整个世界，最多 ' + civicHorizon + ' 季'
            }
            onClick={() => jump(town, next)}
          >
            <FastForward size={14} />
            快进至{next?.label ?? jumpLabel[choice.topic]}
          </button>
        </div>
        <small className="civicFoot">
          {next
            ? '快进会推进全境至第 ' + next.tick + ' 季结算'
            : '重看只演示动作 · 快进最多推进 ' + civicHorizon + ' 季'}
        </small>
      </section>
    </>
  )
}
