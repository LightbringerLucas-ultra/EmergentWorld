import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Play,
  Pause,
  StepForward,
  FastForward,
  Plus,
  Minus,
  Focus,
  Copy,
  Dices,
  Save,
  FolderOpen,
  Globe2,
  ScrollText,
  Flag,
  Map as MapIcon,
  X,
  ChevronRight,
  HelpCircle,
  Trash2,
  Download,
  Upload,
  Sun,
  Snowflake,
  Leaf,
  Users,
  Wheat,
  History,
  Mouse,
  MapPin,
  Sparkles,
} from 'lucide-react'
import { run } from './client'
import * as db from './storage'
import { mount } from './map'
import type { World } from './core'
import type { Command } from './protocol'
import { Sprite } from './sprites'
import './style.css'

const colors = ['#ffc76c', '#ff8b79', '#c5a1ff', '#79d8fc']
const terrain = ['深海', '浅海', '沙滩', '草原', '森林', '丘陵', '山地', '雪峰', '河流']
const seasons = ['春', '夏', '秋', '冬']
const year = (tick: number) => Math.floor(tick / 4) + 1
const date = (tick: number) => '第 ' + year(tick) + ' 年 · ' + seasons[tick % 4]
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const randomSeed = () =>
  crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0').toUpperCase()
type Modal = 'new' | 'files' | 'help' | 'history' | null
function App() {
  const [world, setWorld] = useState<World>()
  const [selected, select] = useState<number | null>(null)
  const [tile, setTile] = useState<[number, number] | null>(null)
  const [playing, play] = useState(false),
    [speed, setSpeed] = useState(1)
  const [modal, show] = useState<Modal>(null),
    [seed, setSeed] = useState('')
  const [files, setFiles] = useState<db.Save[]>([]),
    [filter, setFilter] = useState(-1)
  const [msg, message] = useState(''),
    [busy, setBusy] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const view = useRef<ReturnType<typeof mount> | null>(null)
  const locked = useRef(false)
  const timer = useRef<number>(0)
  function tell(s: string) {
    message(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => message(''), 3800)
  }
  async function act(work: () => Promise<void>) {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    try {
      await work()
    } catch (e) {
      play(false)
      tell(errorText(e))
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  const pick = (id: number | null) => {
    select(id)
    setTile(null)
  }
  async function replace(command: Command) {
    const w = await run(command)
    play(false)
    pick(null)
    setWorld(w)
    show(null)
  }
  const advance = (count: number) => act(async () => setWorld(await run({ type: 'advance', count })))
  const refresh = async () => setFiles((await db.list()).reverse())
  function open(m: Modal) {
    play(false)
    show(m)
    if (m === 'files') void act(refresh)
    if (m === 'new') setSeed(randomSeed())
    if (m === 'history') setFilter(selected ?? -1)
  }
  useEffect(() => {
    void run({ type: 'create', seed: 'AURORA-01' })
      .then(setWorld)
      .catch((e) => message(errorText(e)))
  }, [])
  useEffect(() => {
    if (!world || !host.current) return
    const map = mount(host.current, world, pick, (x, y) => {
      select(null)
      setTile([x, y])
    })
    view.current = map
    return () => {
      map.destroy()
      view.current = null
    }
  }, [!!world])
  useEffect(() => {
    if (world) view.current?.update(world, selected, tile)
  }, [world, selected, tile])
  useEffect(() => {
    if (modal) dialog.current?.showModal()
  }, [modal])
  useEffect(() => {
    if (!playing || busy) return
    const handle = setTimeout(() => void advance(1), 1000 / speed)
    return () => clearTimeout(handle)
  }, [playing, speed, busy, world])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (modal || !world || e.repeat || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.code === 'Space') {
        e.preventDefault()
        play((p) => !p)
      }
      if (e.code === 'ArrowRight') {
        e.preventDefault()
        play(false)
        void advance(1)
      }
      if (e.code === 'Escape') pick(null)
    }
    const hide = () => {
      if (document.hidden) play(false)
    }
    window.addEventListener('keydown', key)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('keydown', key)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [modal, world])
  if (!world) return <div className="loading">{msg || '正在生成大陆…'}</div>
  const { tick, towns } = world
  const town = selected === null ? null : towns[selected]
  const total = (field: 'pop' | 'food') => towns.reduce((sum, t) => sum + t[field], 0)
  const logs = [...world.events].reverse()
  const saveNow = () =>
    act(async () => {
      await db.save(world)
      tell('已保存 · ' + date(tick))
      if (modal === 'files') await refresh()
    })
  function timeline(full: boolean) {
    const target = full ? filter : (selected ?? -1)
    const events = logs.filter((l) => target < 0 || l.town === target)
    return (
      <div className="timeline" key={target}>
        {!events.length && <p>近期没有相关事件</p>}
        {events.slice(0, full ? 160 : 16).map((e) => (
          <details key={e.id} open={full || undefined}>
            <summary>
              <i style={{ background: colors[e.town] }} />
              <small>{date(e.tick)}</small>
              <span>{e.text}</span>
            </summary>
            <p>{e.cause}</p>
          </details>
        ))}
      </div>
    )
  }
  return (
    <main>
      <header>
        <Sprite kind="globe" size={46} />
        <div className="brand">
          <b>文明涌现</b>
          <small>EMERGENT WORLD</small>
        </div>
        <button
          className="seed"
          title="复制世界种子"
          onClick={() =>
            act(async () => {
              await navigator.clipboard.writeText(world.seed)
              tell('已复制种子')
            })
          }
        >
          <span>世界种子</span>
          <code>{world.seed}</code>
          <Copy />
        </button>
        <div className="spacer" />
        <button onClick={saveNow} disabled={busy}>
          <Save />
          保存
        </button>
        <button onClick={() => open('files')} disabled={busy}>
          <FolderOpen />
          存档
        </button>
        <button className="accent" disabled={busy} onClick={() => open('new')}>
          <Plus />
          新世界
        </button>
        <button className="plain" title="操作说明" onClick={() => open('help')}>
          <HelpCircle />
        </button>
      </header>
      <section className="workspace">
        <div className="left">
          <div className="map panel">
            <div ref={host} className="canvas" />
            <div className="badge">
              <MapIcon />
              大陆全图
            </div>
            <div className="compass">
              N
              <svg viewBox="0 0 40 44">
                <path fill="#fff1b9" d="M20 0L30 35L20 27L10 35Z" />
                <path fill="#b68c52" d="M20 0V27L30 35Z" />
              </svg>
            </div>
            <div className="tools">
              {[
                [Plus, '放大'],
                [Minus, '缩小'],
                [Focus, '复位视角'],
              ].map(([icon, label], i) => {
                const Icon = icon as typeof Plus
                return (
                  <button
                    title={String(label)}
                    key={i}
                    onClick={() => (i === 2 ? view.current?.reset() : view.current?.zoom(i ? -1 : 1))}
                  >
                    <Icon />
                  </button>
                )
              })}
            </div>
            {tile && (
              <button className="tile" onClick={() => pick(null)}>
                <MapPin />
                {terrain[world.map.tiles[tile[1] * world.map.width + tile[0]]]} ({tile.join(', ')})<X />
              </button>
            )}
            <div className="hint">
              <Mouse />
              滚轮缩放 · 拖动平移
            </div>
          </div>
          <footer className="panel">
            <div className="season">
              {
                [
                  <Sprite kind="flower" size={35} />,
                  <Sun color="#ffc85f" />,
                  <Leaf color="#ff9963" />,
                  <Snowflake color="#98ddff" />,
                ][tick % 4]
              }
            </div>
            <div className="time">
              <b data-testid="date">{date(tick)}</b>
              <small>
                <i className={playing ? 'live' : ''} />
                {playing ? '推演中' : '已暂停'} · <span data-testid="tick">{tick}</span> 季已过
              </small>
            </div>
            <div className="spacer" />
            <button className="accent" onClick={() => play(!playing)}>
              {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
              {playing ? '暂停' : '开始'}
            </button>
            <button
              disabled={busy}
              onClick={() => {
                play(false)
                void advance(1)
              }}
            >
              <StepForward />
              下一季
            </button>
            <div className="rates">
              {[1, 2, 4, 8].map((v) => (
                <button aria-pressed={speed === v} key={v} onClick={() => setSpeed(v)}>
                  {v}×
                </button>
              ))}
            </div>
            <button
              disabled={busy}
              title="暂停并推进 40 季"
              onClick={() => {
                play(false)
                void advance(40)
              }}
            >
              <FastForward />
              十年
            </button>
          </footer>
        </div>
        <aside>
          <section className="panel">
            <h2>
              <Globe2 />
              世界概览
            </h2>
            <div className="metrics">
              {(
                [
                  ['people', '总人口', total('pop')],
                  ['house', '聚落', towns.length],
                  ['grain', '粮食储备', total('food')],
                ] as const
              ).map(([k, label, n]) => (
                <div key={k}>
                  <Sprite kind={k} color="#df8152" />
                  <strong>{n.toLocaleString()}</strong>
                  <small>{label}</small>
                </div>
              ))}
            </div>
          </section>
          <section className="panel">
            <h2>
              <Flag />
              {town ? '聚落详情' : '聚落一览'}
              <div className="spacer" />
              {town ? (
                <button className="plain" onClick={() => pick(null)}>
                  <X />
                  返回
                </button>
              ) : (
                <small>
                  <Users />
                  人口　
                  <Wheat />
                  粮食
                </small>
              )}
            </h2>
            {!town ? (
              towns.map((t) => (
                <button className="row" key={t.id} onClick={() => pick(t.id)}>
                  <Flag color={colors[t.id]} fill={colors[t.id]} />
                  <b>{t.name}</b>
                  <span>{t.pop}</span>
                  <span>{t.food}</span>
                  <ChevronRight />
                </button>
              ))
            ) : (
              <div className="detail">
                <b style={{ color: colors[town.id] }}>{town.name}</b> · {town.site}
                <p>
                  人口 {town.pop}（{town.delta >= 0 ? '+' : ''}
                  {town.delta}）　存粮 {town.food}
                </p>
                <p>
                  肥力 {town.fertility}%　劳力上限 {town.capacity} 人
                </p>
                <p>
                  {tick
                    ? town.weather + ' · 产粮 ' + town.harvest + ' · 需求 ' + town.need
                    : '初始聚落，尚未结算'}
                </p>
              </div>
            )}
          </section>
          <section className="panel events">
            <h2>
              <ScrollText />
              {town ? town.name + '纪事' : '世界纪事'}
              <div className="spacer" />
              <button className="plain" onClick={() => open('history')}>
                查看全部
                <ChevronRight />
              </button>
            </h2>
            {timeline(false)}
          </section>
        </aside>
      </section>
      {!modal && msg && <div role="status">{msg}</div>}
      {modal && (
        <dialog
          ref={dialog}
          onCancel={(e) => {
            e.preventDefault()
            if (!busy) show(null)
          }}
        >
          <h2>
            {
              {
                new: (
                  <>
                    <Sparkles />
                    创建新世界
                  </>
                ),
                files: (
                  <>
                    <FolderOpen />
                    本地存档
                  </>
                ),
                history: (
                  <>
                    <History />
                    世界纪事
                  </>
                ),
                help: (
                  <>
                    <HelpCircle />
                    操作说明
                  </>
                ),
              }[modal]
            }
            <div className="spacer" />
            <button title="关闭" className="plain" disabled={busy} onClick={() => show(null)}>
              <X />
            </button>
          </h2>
          {modal === 'new' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (seed.trim()) void act(() => replace({ type: 'create', seed: seed.trim() }))
              }}
            >
              <label htmlFor="seed">世界种子</label>
              <div className="line">
                <input id="seed" maxLength={64} value={seed} onChange={(e) => setSeed(e.target.value)} />
                <button type="button" onClick={() => setSeed(randomSeed())}>
                  <Dices />
                  随机
                </button>
              </div>
              <p>同一种子会重现相同的大陆与初始聚落。生成后，当前未保存的进度将丢失。</p>
              <div className="line">
                <button type="button" disabled={busy} onClick={saveNow}>
                  保存当前进度
                </button>
                <button disabled={busy || !seed.trim()} className="accent">
                  生成大陆
                </button>
              </div>
            </form>
          )}
          {modal === 'files' && (
            <>
              <p>存档保存在当前浏览器。读取或导入会替换当前进度，建议先保存，并定期导出备份。</p>
              <div className="line">
                <button disabled={busy} className="accent" onClick={saveNow}>
                  <Save />
                  保存当前
                </button>
                <button onClick={() => db.backup(world)}>
                  <Download />
                  导出当前
                </button>
                <button disabled={busy} onClick={() => document.getElementById('import')?.click()}>
                  <Upload />
                  导入
                </button>
                <input
                  hidden
                  id="import"
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (f)
                      void act(async () => {
                        if (f.size > 2_000_000) throw Error('文件过大')
                        await replace({ type: 'restore', data: JSON.parse(await f.text()) })
                        tell('已导入，请保存以留在本机')
                      })
                  }}
                />
              </div>
              <div className="records">
                {!files.length && <p>没有可显示的存档</p>}
                {files.map((s) => (
                  <div className="line" key={s.id}>
                    <div className="file">
                      {String(s.world?.seed ?? '损坏的存档')}
                      <small>
                        {date(s.world?.tick)} · {new Date(s.time).toLocaleString('zh-CN')}
                      </small>
                    </div>
                    <button
                      disabled={busy}
                      onClick={() => act(() => replace({ type: 'restore', data: s.world }))}
                    >
                      读取
                    </button>
                    <button
                      disabled={busy}
                      title="删除"
                      onClick={() => {
                        if (confirm('永久删除这份存档？'))
                          void act(async () => {
                            await db.remove(s.id)
                            await refresh()
                          })
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
          {modal === 'history' && (
            <>
              <div className="line">
                <select value={filter} onChange={(e) => setFilter(Number(e.target.value))}>
                  <option value={-1}>全部聚落</option>
                  {towns.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <small>全世界保留最近 160 条事件</small>
              </div>
              {timeline(true)}
            </>
          )}
          {modal === 'help' && (
            <>
              <p>
                观察四个聚落如何随季节和天气积累粮食、改变人口。点击地图上的旗帜或右侧聚落查看收支，点击纪事展开原因。
              </p>
              <p>空格开始或暂停，→ 推进一季，Esc 取消选择。十年按钮一次结算 40 季。切换到后台会暂停。</p>
              <p>刷新后回到默认大陆。离开前请手动保存，重要进度请导出 JSON。</p>
              <small>阶段 1 · v0.1　人口按聚落汇总，尚无个体 NPC 或时代演进。</small>
            </>
          )}
          {msg && <div className="notice">{msg}</div>}
        </dialog>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
