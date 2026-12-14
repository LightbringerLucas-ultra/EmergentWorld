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
import { aheadForPlayback, run, replaceTimeline } from './client'
import * as db from './storage'
import { mount, type StreetState } from './map'
import { Locator } from './Locator'
import { Search, Maximize, Minimize } from 'lucide-react'
import './lens.css'
import { eras, maxTowns, type World, type Action } from './core/types'
import { defaults, maxTick, encode, recipe } from './core/rules'
import { localSnapshot, type LocalSnapshot } from './core/civic'
import type { Milestone } from './core/macro'
import { sections, type Section, SetupPanel, Archive, Lab, Miracles } from './Observatory'
import { EcologyPanel } from './EcologyPanel'
import { HouseholdPanel } from './HouseholdPanel'
import { EconomyPanel } from './EconomyPanel'
import { PeoplePanel } from './PeoplePanel'
import { watch, related, change as personalChange } from './core/watch'
import { flows, keyFor, type Flow } from './flows'
import { ProcessPanel } from './ProcessPanel'
import type { ProcessTarget } from './map'
import { Settings, PanelsTopLeft } from 'lucide-react'
import { Village } from './Village'
import { Ambience } from './Ambience'
import './observatory.css'
import type { Command } from './protocol'
import { Sprite } from './sprites'
import './style.css'

import { colors } from './palette'
import { expeditionGoal } from './core/migration'
import { Frontier, MapLayers, countries, type Layer } from './Frontier'
import { unionName } from './core/names'
import { territory } from './core/territory'
import { Guide, type Lesson } from './Guide'
import { BookOpen } from 'lucide-react'
import { TripPanel } from './TripPanel'
import { Crown, Route, Ship, Footprints, Vote } from 'lucide-react'
import { useMemo } from 'react'
type Until = 'frontier' | 'move' | 'nation' | 'split'
type Shortcut = 'trip' | 'sea' | 'vote'
const seeking: Record<Until, string> = {
  frontier: '下一聚落',
  move: '下次迁徙',
  nation: '国界变动',
  split: '下次分裂',
}
const terrain = ['深海', '浅海', '沙滩', '草原', '森林', '丘陵', '山地', '雪峰', '河流']
const seasons = ['春', '夏', '秋', '冬']
const year = (tick: number) => Math.floor(tick / 4) + 1
const date = (tick: number) => '第 ' + year(tick) + ' 年 · ' + seasons[tick % 4]
const errorText = (e: unknown) => {
  if (e instanceof DOMException && e.name === 'QuotaExceededError')
    return '本机存储空间不足，原进度未变。请先导出当前世界，再清理旧存档。'
  if (e instanceof SyntaxError) return '文件格式损坏，原进度未变。请重新选择导出的 JSON 或备份。'
  return e instanceof Error ? e.message : String(e)
}
const randomSeed = () =>
  crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0').toUpperCase()
import historySamples from './samples.json'
import { urbanExamples, urbanView, seasonExamples, liveExamples, communityExamples, communitySceneNumbers } from './liveExamples'
import { size } from './core/wild'
import { IndustryPanel } from './IndustryPanel'
import { SocietyPanel } from './SocietyPanel'
import { WildPanel } from './WildPanel'
import { OrbitPanel } from './OrbitPanel'
import { ReduceMotion } from './ReduceMotion'
import { offworld } from './core/orbit'
import { Factory, Network, Orbit } from 'lucide-react'
const domains = { industry: '城市与企业', wild: '原野与流域', society: '社会与外交', orbit: '星际与机器议会' }
type Domain = keyof typeof domains
type Modal = 'find' | Domain | 'new' | 'files' | 'help' | 'civic' | 'macro' | Exclude<Section, 'village'> | null
const classic = new URLSearchParams(location.search).get('classic') === '1'
const liveMode = !classic && !new URLSearchParams(location.search).has('progress')
const flowMode = liveMode && !new URLSearchParams(location.search).has('living')
const query = new URLSearchParams(location.search)
const personalMode = flowMode && !query.has('flow') && !query.has('individual')
const trafficMode = personalMode && !query.has('personal')
const transitionsMode = trafficMode && !query.has('traffic')
const communityMode = transitionsMode && !query.has('transitions')
const seasonsMode = communityMode && !query.has('community')
const urbanMode = seasonsMode && !query.has('seasons')
const macroMode = urbanMode && !query.has('urban')
const provisionMode = macroMode && !query.has('macro')
const samples = { ...(urbanMode ? urbanExamples : {}), ...(seasonsMode ? seasonExamples : {}), ...(communityMode ? communityExamples : {}), ...(transitionsMode ? liveExamples : {}), ...historySamples }
const upgradePower = urbanMode ? '启用街巷生长' : seasonsMode ? '启用四季与舟运生产' : communityMode ? '启用城防与师徒采运' : transitionsMode ? '启用战役与工艺转型' : trafficMode ? '启用排队与补运' : personalMode ? '启用个人交货与建村' : flowMode ? '启用居民行动' : liveMode ? '启用现场' : '启用进程'
import { StreamMap } from './StreamMap'
import { CivicLens } from './CivicLens'
import { MacroLens } from './MacroLens'
import { MacroGallery, sceneData } from './MacroGallery'
import { sampleView } from './macroSamples'
import { allScenes as macroCases } from './supplySamples'
import { atNote, horizon, nextMacro, type MacroChoice, type MacroWatch } from './macroView'
import { CivicGallery } from './CivicGallery'
import { civicView } from './civicSamples'
import { allCities, civicHorizon, nextCivic, resolveCivicStep, type CivicChoice, type CivicStep } from './civicEvents'
const standard = classic
  ? defaults
  : {
      ...defaults,
      progressive: true,
      ...(liveMode ? { living: true } : {}),
      ...(flowMode ? { flow: true, individual: !new URLSearchParams(location.search).has('flow'), personal: personalMode, traffic: trafficMode, transitions: transitionsMode, community: communityMode, seasons: seasonsMode, urban: urbanMode, ...(macroMode ? {macro:true} : {}), ...(provisionMode ? {provision:true} : {}) } : {}),
    }
import { episodes, type Episode } from './episodes'
import { LiveMap } from './LiveMap'
function App() {
  const [simple, simplify] = useState(!classic)
  const [phasePause, autoPause] = useState(!flowMode)
  const [cinema, setCinema] = useState(true),
    [rate, setRate] = useState(1)
  const [browsing, setBrowsing] = useState(false)
  const [subject, setSubject] = useState('')
  const meter = useRef<HTMLSpanElement>(null),
    pulseBusy = useRef(false)
  const [processKey, setProcess] = useState<string>()
  const [episodeKey, setEpisodeKey] = useState<string>()
  const sceneClick = useRef<(key: string) => void>(() => {})
  const feedback = useRef<(t: ProcessTarget) => void>(() => {})
  const civicClick = useRef<(c?: CivicChoice) => void>(() => {})
  const [publicView, setPublicView] = useState<CivicChoice>()
  const macroClick = useRef<(c?:MacroChoice) => void>(() => {})
  const [macro, setMacro] = useState<MacroChoice>()
  const [returnMacro,setReturnMacro]=useState<MacroChoice>()
  const [sceneIndex, setSceneIndex] = useState<number>()
  const [sceneRoll, rollScenes] = useState(false)
  const observedParty = useRef<number | undefined>(undefined)
  const tools = useRef<HTMLDivElement>(null)
  const [guide, guiding] = useState(false)
  const [lessons, learn] = useState(new Set<Lesson>())
  const learned = (lesson: Lesson) => learn((done) => (done.has(lesson) ? done : new Set(done).add(lesson)))
  const [setup, setSetup] = useState(defaults)
  const [layer, setLayer] = useState<Layer>('terrain')
  const [eventType, setEventType] = useState<Until>('frontier')
  const [wallet, setWallet] = useState(false)
  const [politicalPage, openPage] = useState<'atlas' | 'moves' | 'polls'>('atlas')
  const [tracked, setTracked] = useState<number | null>(null)
  const [pollId, setPollId] = useState<number>()
  const [spaceTarget, setSpaceTarget] = useState<number>()
  const [near, street] = useState<StreetState | null>(null)
  // Two branches may have the same town, seed and tick. Reset the local
  // inspector only after a successful load, never on an ordinary step.
  const [worldRevision, replaceView] = useState(0)
  const [mini, showMini] = useState(false)
  const radar = useRef<SVGSVGElement>(null)
  const zoomSlide = useRef<HTMLInputElement>(null)
  const zoomText = useRef<HTMLOutputElement>(null)
  const see = useRef<(id: number) => void>(() => {})
  const remembered = useRef<Record<number, { id: number; wallet: boolean }>>({})
  const [person, setPerson] = useState<number>()
  const [rebuilding, setRebuilding] = useState<AbortController>()
  const [progress, setProgress] = useState<number>()
  useEffect(() => {
    const update = (e: Event) => setProgress((e as CustomEvent<number>).detail)
    window.addEventListener('progress', update)
    return () => window.removeEventListener('progress', update)
  }, [])
  const [world, setWorld] = useState<World>()
  const [big, expand] = useState(false)
  const village = !!near && !!world?.towns[near.town]
  const [selected, select] = useState<number | null>(null)
  const [tile, setTile] = useState<[number, number] | null>(null)
  const [playing, play] = useState(false),
    [speed, setSpeed] = useState(classic ? 1 : liveMode ? 0.25 : 0.5)
  const [modal, show] = useState<Modal>(null),
    [seed, setSeed] = useState('')
  const [files, setFiles] = useState<db.Save[]>([]),
    [filter, setFilter] = useState(-1)
  const [msg, message] = useState(''),
    [busy, setBusy] = useState(false)
  const host = useRef<HTMLDivElement>(null)
  const [sourceId, viewLog] = useState<number>()
  const branch = useRef<db.Save['link']>(undefined)
  const sceneOrigin = useRef<{
    file: ReturnType<typeof encode>
    snapshot: LocalSnapshot
    link: db.Save['link']
    choice?: CivicChoice
    macro?: MacroChoice
  } | undefined>(undefined)
  const dialog = useRef<HTMLDialogElement>(null)
  const view = useRef<ReturnType<typeof mount> | null>(null)
  const locked = useRef(false)
  const stopWatching = useRef(false)
  const [waiting, waitFor] = useState(false)
  const [receipt, report] = useState<{
    id: number
    name: string
    tick: number
    seasons: number
    text: string
    family: boolean
    kin: number[]
  }>()
  const [trail, addStop] = useState<{ id: number; name: string; tick: number; text: string }[]>([])
  const [family, setFamily] = useState(false)
  function endWatch() {
    report(undefined)
    addStop([])
  }
  const side = useRef<HTMLElement>(null)
  const timer = useRef<number>(0)
  function tell(s: string) {
    message(s)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => message(''), 3800)
  }
  async function act(work: () => Promise<unknown>) {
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
      setProgress(undefined)
    }
  }
  const pick = (id: number | null) => {
    setTracked(null)
    select(id)
    setPerson(undefined)

    setTile(null)
  }
  function track(id: number) {
    if (macro) macroClick.current()
    if (publicView) civicClick.current()
    setProcess('m' + id)
    pick(null)
    setLayer('migration')
    setTracked(id)
    show(null)
  }
  async function replace(command: Command, link?: db.Save['link']) {
    let w: World
    if (command.type === 'rewind' || command.type === 'restore' || command.type === 'recall') {
      const controller = new AbortController()
      setRebuilding(controller)
      setProgress(0)
      try {
        w = await replaceTimeline(command, controller.signal, async () => {
          setRebuilding(undefined)
          if (command.type === 'rewind') {
            const parent = Number(await db.save(world!, branch.current, true))
            link = { parent, fork: command.tick }
          }
        })
      } finally {
        setRebuilding(undefined)
      }
    } else w = await run(command)
    observedParty.current = undefined
    replaceView(n => n + 1)
    sceneOrigin.current = undefined
    setPublicView(undefined)
    setMacro(undefined)
    setReturnMacro(undefined)
    setSceneIndex(undefined)
    rollScenes(false)
    setEpisodeKey(undefined)
    setSubject('')
    setBrowsing(false)
    view.current?.stream.reset()
    view.current?.replayEpisode()
    view.current?.reset()
    endWatch()
    setProcess(undefined)
    setFamily(false)
    remembered.current = {}
    branch.current = link
    if (command.type === 'restore') learned('restore')
    play(false)
    pick(null)
    if (command.type === 'create') learn(new Set())
    setWorld(w)
    show(null)
    if (w.flow?.individual && command.type === 'create') {
      view.current?.update(w, null)
      view.current?.neighborhood()
    }
    if (w.trips.length) track((w.trips.find((r) => r.mode === '渡海') ?? w.trips[0]).id)
    return w
  }
  const advance = (count: number) =>
    act(async () => {
      if (simple) message('')
      setWorld(await run({ type: 'advance', count }))
    })
  const refresh = async () => setFiles((await db.list()).reverse())
  function open(m: Modal) {
    setSpaceTarget(undefined)
    message('')
    play(false)
    show(m)
    if (m === 'files' || m === 'time') void act(refresh)
    if (m === 'new') {
      setSeed(randomSeed())
      setSetup({
        ...(world?.setup ?? defaults),
        progressive: standard.progressive,
        living: standard.living,
        flow: standard.flow,
        individual: standard.individual,
        personal: standard.personal,
        traffic: standard.traffic,
        transitions: standard.transitions,
        community: standard.community,
        seasons: standard.seasons,
        urban: standard.urban,
        macro: standard.macro,
        provision: standard.provision,
      })
    }
    if (m === 'history') {
      viewLog(undefined)
      setFilter(selected ?? -1)
    }
  }
  useEffect(() => {
    void run({ type: 'create', seed: 'AURORA-01', setup: standard })
      .then(setWorld)
      .catch((e) => message(errorText(e)))
  }, [])
  useEffect(() => {
    if (!world || !host.current) return
    const map = mount(
      host.current,
      world,
      pick,
      (x, y) => {
        select(null)
        setTracked(null)
        setEpisodeKey(undefined)
        view.current?.replayEpisode()
        setTile([x, y])
      },
      track,
      {
        street: (s) => {
          street(s)
          if (s?.moving) {
            setEpisodeKey(undefined)
            setSubject('')
          }
        },
        episode: (k) => sceneClick.current(k),
        process: (t) => feedback.current(t),
        civic: (choice) => civicClick.current(choice),
        macro: (choice) => macroClick.current(choice),
        radar: () => radar.current,
        inspect: (id) => see.current(id),
        zoom: (level, scale, px) => {
          if (zoomSlide.current) zoomSlide.current.value = String(Math.round(1000 * level))
          if (zoomText.current) {
            zoomText.current.textContent =
              (scale === 1 ? '1' : scale < 10 ? scale.toFixed(1) : Math.round(scale)) + '×'
            zoomText.current.title = '每格 ' + px.toFixed(1) + ' 像素'
            zoomText.current.dataset.px = String(px)
            zoomSlide.current?.setAttribute(
              'aria-valuetext',
              zoomText.current.textContent + '，' + zoomText.current.title,
            )
          }
        },
      },
    )
    view.current = map
    if (world.flow?.individual) map.neighborhood()
    return () => {
      map.destroy()
      view.current = null
    }
  }, [!!world])
  useEffect(() => {
    if (world) {
      view.current?.update(world, selected, tile)
      view.current?.layers(layer)
      view.current?.track(tracked)
    }
  }, [world, selected, tile, layer, tracked])
  useEffect(() => {
    const previous = observedParty.current
    observedParty.current = undefined
    if (!world?.macro || macro?.topic !== '拓殖' || macro.town === undefined) return
    const party = world.trips.find(r => r.tag === '开拓' && r.from === macro.town)
    observedParty.current = party?.id
    if (previous === undefined || party) return
    // Keep following this particular group after the travelling roster is
    // removed. A different town's founding must never pull the camera away.
    const village = world.macro.notes.find(e => e.stage === '建村' &&
      e.subject === previous && e.other === macro.town && e.tick === world.tick)
    if (village) macroClick.current({ ...macro, town: village.town, key: village.id })
  }, [world, macro])
  useEffect(() => {
    if (modal) dialog.current?.showModal()
  }, [modal])
  useEffect(() => {
    if (world?.flow) return
    view.current?.pace(playing ? 950 / speed : 5500)
    if (!playing) return
    // The fixed interval controls submission only. Busy ticks are skipped, never queued.
    const handle = setInterval(() => {
      if (!locked.current && !document.hidden) void advance(1)
    }, 1000 / speed)
    return () => clearInterval(handle)
  }, [playing, speed, !!world?.flow])
  useEffect(() => {
    const map = view.current
    if (!map || !world?.flow) return
    const playbackRate = playing && !browsing ? rate : 0
    map.stream.rate(playbackRate)
    aheadForPlayback(playbackRate)
    let raf = 0,
      alive = true
    const draw = () => {
      if (!alive) return
      if (meter.current) meter.current.style.transform = 'scaleX(' + map.stream.position(world) / 24 + ')'
      if (!playing || browsing) return
      if (!document.hidden && !locked.current && !pulseBusy.current && map.stream.ready(world)) {
        pulseBusy.current = true
        void run({ type: 'pulse' })
          .then((w) => {
            setWorld(w)
            if (w.flow?.phase === 24 && w.tick === maxTick) play(false)
          })
          .catch((err) => {
            play(false)
            tell(errorText(err))
          })
          .finally(() => {
            pulseBusy.current = false
          })
        return
      }
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
  }, [world, playing, rate, browsing])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        document.querySelector('.livePopup:popover-open') ||
        (e.code === 'Space' && e.target instanceof Element && e.target.closest('button, summary')) ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLInputElement ||
        modal ||
        !world ||
        e.repeat ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey
      )
        return
      if (e.code === 'Space') {
        e.preventDefault()
        play((p) => !p)
      }
      if (world.flow && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) {
        e.preventDefault()
        setRate((r) => Math.min(16, Math.max(0.5, e.code === 'ArrowRight' ? 2 * r : r / 2)))
        return
      }
      if (e.code === 'ArrowRight') {
        e.preventDefault()
        play(false)
        void advance(1)
      }
      if (e.code === 'Escape') {
        if (macro) {
          macroClick.current()
          return
        }
        if (publicView) {
          civicClick.current()
          return
        }
        if (big) {
          expand(false)
          return
        }
        if (near?.focus) view.current?.look(null)
        else if (near?.driver !== undefined) view.current?.possess()
        else pick(null)
      }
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
  }, [modal, world, near, big, publicView, macro])
  useEffect(() => {
    if (selected !== null) learned('land')
    if (village) learned('village')
    if (modal === 'people') learned('people')
    if (modal && modal in domains) learned(modal as Domain)
    if (modal === 'time') learned('lab')
    if (world && world.tick > 0) learned('time')
    if (world && tracked !== null) {
      const t = world.trips.find((r) => r.id === tracked)
      if (t) learned('trip')
      if (t?.mode === '渡海') learned('sea')
    }
    if (modal === 'polity' && politicalPage === 'polls' && world?.polls.length) learned('vote')
  }, [selected, modal, politicalPage, village, tracked, world])
  const owner = useMemo(
    () => (world && tile ? world.towns[territory(world)[tile[1] * world.map.width + tile[0]]] : undefined),
    [tile, world],
  )
  const items = useMemo(() => (world ? flows(world) : []), [world])
  const item = items.find((f) => f.key === processKey)
  const traveler = world?.trips.find((r) => r.id === item?.trip)
  const warning = !!traveler && traveler.food < traveler.people.length
  const status = item?.stage
  const previousStage = useRef<string>('')
  useEffect(() => {
    if (phasePause && processKey && simple) play(false)
    if (item?.map && (status === '集结' || status === '整队') && previousStage.current === item.key + '交涉')
      view.current?.followProcess(item.map)
    previousStage.current = (item?.key ?? '') + (status ?? '')
    if (!item && processKey) setProcess(undefined)
  }, [status, processKey, warning, traveler?.mode])
  if (!world) return <div className="loading">{msg || '正在生成大陆…'}</div>
  const { tick, towns } = world
  const elapsedTick = world.flow && world.flow.phase !== 24 ? tick - 1 : tick
  const town = selected === null ? null : towns[selected]
  const traveling = world.trips.reduce((s, r) => s + r.people.length, 0)
  const total = (field: 'pop' | 'food') =>
    towns.reduce(
      (sum, t) => sum + t[field],
      field === 'pop'
        ? traveling + offworld(world)
        : (world.orbit.colony?.food ?? 0) +
            world.orbit.flights.reduce((s, f) => s + f.food, 0) +
            world.trips.reduce((s, r) => s + r.food, 0),
    )
  const current = town ?? owner ?? towns[0]
  const showCountry = (page: 'atlas' | 'moves' | 'polls', id?: number) => {
    setPollId(id)
    openPage(page)
    open('polity')
  }
  const focus = (id: number, mode: Layer, move?: number) => {
    show(null)
    view.current?.reset()
    pick(id)
    setLayer(mode)
    view.current?.layers(mode)
    view.current?.focus(id, move)
  }
  function focusResident(w: World, id: number) {
    if (macro) macroClick.current()
    if (publicView) civicClick.current()
    if (
      w.orbit.flights.some((f) => f.people.some((p) => p.id === id)) ||
      w.orbit.colony?.people.alive.some((p) => p.id === id)
    ) {
      open('orbit')
      setSpaceTarget(id)
    } else if (watch(w, id).alive) {
      if (item?.kind === '工艺' || (w.flow?.transitions && item?.kind === '战事')) setProcess(undefined)
      show(null)
      view.current?.update(w, selected, tile)
      view.current?.locate(id)
    } else inspect(id)
  }
  const waitPerson = (id: number, family: boolean) =>
    act(async () => {
      let now = world
      const before = watch(now, id, family)
      if (!before.alive || tick >= maxTick) return
      const send = (text: string, kin: number[] = []) =>
        report({ id, name: before.name, tick: now.tick, seasons: now.tick - tick, text, kin, family })
      expand(false)
      setFamily(family)
      stopWatching.current = false
      play(false)
      waitFor(true)
      send('正在等候 · 每 8 季可停')
      side.current?.scrollTo(0, 0)
      const end = Math.min(tick + 40, maxTick)
      try {
        let event = ''
        while (now.tick < end && !stopWatching.current) {
          now = await run({
            type: 'advance',
            until: 'person',
            family,
            person: id,
            count: Math.min(8, end - now.tick),
          })
          event = personalChange(before, watch(now, id, family))
          if (event) break
          send('正在等候 · 每 8 季可停')
        }
        const after = watch(now, id, family)
        if (event)
          addStop((items) => [{ id, name: before.name, tick: now.tick, text: event }, ...items].slice(0, 12))
        send(
          event || (stopWatching.current ? '已停止等候' : '未出现所等变化'),
          event ? related(before, after) : [],
        )
        setWorld(now)
        if (watch(now, id).alive) focusResident(now, id)
      } catch (e) {
        send('等候中断 · ' + errorText(e))
        setWorld(now)
      } finally {
        play(false)
        waitFor(false)
      }
    })
  const seek = (until: Until | Shortcut) => {
    play(false)
    void act(async () => {
      const w = await run({ type: 'advance', count: Math.min(4000, maxTick - tick), until })
      setWorld(w)
      view.current?.reset()
      if (until === 'trip' || until === 'sea') {
        const r =
          until === 'trip'
            ? w.trips.find((r) => r.id >= world.nextId)
            : w.trips.find((r) => r.mode === '渡海')
        if (r) {
          track(r.id)
          message('')
          return
        }
        tell('在本次搜索范围内没有符合条件的队伍。')
        return
      }
      if (until === 'vote') {
        const p = w.polls.find((q) => q.tick === w.tick)
        if (p) {
          pick(p.town)
          setLayer('territory')
          showCountry('polls', p.id)
        } else tell('本次推演未出现独立公投。')
        return
      }
      const kinds = {
        frontier: ['拓殖'],
        move: ['迁徙', '拓殖'],
        nation: ['扩张', '分裂', '建国', '迁都', '废城', '复居'],
        split: ['分裂'],
      }[until]
      const evt = w.events.find((e) => e.tick === w.tick && kinds.includes(e.kind))
      const move = w.moves.at(-1)
      if (evt || (until === 'move' && move?.tick === w.tick)) {
        const id = until === 'frontier' ? w.towns.length - 1 : until === 'move' && move ? move.to : evt!.town
        pick(id)
        setLayer(until === 'move' || until === 'frontier' ? 'migration' : 'territory')
        view.current?.reset()
        tell(date(w.tick) + '　' + (evt?.text ?? w.towns[id].name + '迎来居民'))
      } else tell('本次未发生该事件，停在 ' + date(w.tick))
    })
  }
  const canAdvance = towns.some((t) => t.pop && t.era < 4)
  const forward = () => {
    play(false)
    void act(async () => {
      const w = await run({
        type: 'advance',
        count: Math.min(4000, maxTick - world.tick),
        until: canAdvance ? 'era' : 'milestone',
      })
      setWorld(w)
      const change = w.events.find((e) => e.tick === w.tick && e.kind === '科技' && e.text.includes('进入'))
      const pioneer = change ? w.towns[change.town] : undefined
      if (pioneer) {
        pick(pioneer.id)
        tell(date(w.tick) + '　' + pioneer.name + '进入' + eras[pioneer.era])
      } else if (!canAdvance && w.history.length > world.history.length) tell(w.history.at(-1)!.text)
      else tell('本次推演未找到目标事件，停在 ' + date(w.tick))
    })
  }
  const inspect = (id: number, household = modal === 'households') => {
    const place = towns.find(
      (t) => t.people.alive.some((p) => p.id === id) || t.people.dead.some((p) => p.id === id),
    )
    if (place) pick(place.id)
    setWallet(household)
    setPerson(id)
    open('people')
  }
  see.current = inspect
  const chooseEpisode = (e?: Episode, w = world) => {
    if (e && macro) macroClick.current()
    if (e && publicView) civicClick.current()
    setEpisodeKey(e?.key)
    if (e) {
      if (!w.flow) play(false)
      show(null)
      setProcess(undefined)
      pick(null)
      setLayer('terrain')
      view.current?.update(w, null)
      view.current?.track(null)
    }
    view.current?.replayEpisode(e)
  }
  sceneClick.current = (k) => chooseEpisode(episodes(world).find((e) => e.key === k))
  function seeCivic(choice?: CivicChoice, w = world!) {
    if (choice) {
      if (!w.flow) return
      if (macro) macroClick.current()
      setEpisodeKey(undefined)
      setProcess(undefined)
      setSubject('')
      setBrowsing(false)
      pick(null)
      setLayer('terrain')
      view.current?.update(w, null)
      view.current?.track(null)
      view.current?.layers('terrain')
    }
    setPublicView(choice)
    view.current?.civic(choice)
  }
  civicClick.current = (choice) => seeCivic(choice)
  const rememberOrigin = () => {
    if (sceneOrigin.current) return sceneOrigin.current
    const file = encode(world)
    return { file, snapshot: localSnapshot(world, file.digest), link: branch.current, choice: publicView, macro }
  }
  const visitCivic = (title:string, data:unknown) => void act(async () => {
    const origin = rememberOrigin()
    const w = await replace({type:'restore',data})
    sceneOrigin.current = origin
    const choice = civicView(title,w)
    seeCivic(choice ?? allCities, w)
  })
  const leaveCivicSample = () => void act(async () => {
    const previous = sceneOrigin.current
    if (!previous) return
    const w = await replace({type:'restore',data:previous.file,snapshot:previous.snapshot},previous.link)
    if (previous.macro) seeMacro(previous.macro, w)
    else if (previous.choice) seeCivic(previous.choice, w)
    else if (w.flow?.individual) {
      view.current?.update(w,null)
      view.current?.neighborhood()
    }
    tell('已返回原世界 · ' + date(w.tick))
  })
  function seeMacro(choice?:MacroChoice, w = world!) {
    rollScenes(false)
    if (choice) {
      if (!w.macro) return
      setReturnMacro(undefined)
      if (publicView) civicClick.current()
      setEpisodeKey(undefined)
      setProcess(undefined)
      setSubject('')
      setBrowsing(false)
      pick(null)
      setLayer('terrain')
      view.current?.update(w, null)
      view.current?.track(null)
      view.current?.layers('terrain')
    }
    setMacro(choice)
    view.current?.macro(choice)
  }
  macroClick.current = c => seeMacro(c)
  const visitMacro = (i:number,continuous=false) => void act(async () => {
    rollScenes(false)
    const scene = macroCases[i], data = sceneData(i)
    if (!scene || !data) throw Error('找不到这个实景存档')
    const origin = rememberOrigin()
    const w = await replace({type:'restore', data, sample:true})
    sceneOrigin.current = origin
    setSceneIndex(i)
    seeMacro(sampleView(scene, w), w)
    rollScenes(continuous)
  })
  const recallMacro = (event: Milestone) => void act(async () => {
    if (!macro || !world.macro?.notes.includes(event)) return
    play(false)
    const origin = rememberOrigin()
    const w = await replace({ type: 'recall', data: recipe(world), event })
    sceneOrigin.current = origin
    const choice = atNote(macro, event, true)
    choice.close = ['工业','拓殖','粮情','矿源'].includes(event.topic) || event.stage.startsWith('旧市')
    seeMacro(choice, w)
  })
  const reviewSupply = (supply: import('./macroRecall').SupplyMoment) => void act(async () => {
    if (!macro || !world.macro?.provision || (macro.topic !== '粮情' && macro.topic !== '矿源')) return
    rollScenes(false)
    play(false)
    const origin = rememberOrigin()
    const w = await replace({ type: 'recall', data: recipe(world), supply })
    sceneOrigin.current = origin
    seeMacro({ topic:macro.topic, town:supply.town, close:true, tracking:true },w)
  })
  const jumpMacro = (watch?:MacroWatch) => void act(async () => {
    if (!macro || !world.macro || !world.flow) return
    play(false)
    message('')
    const count = Math.min(watch ? horizon : 1, maxTick - elapsedTick)
    const w = await run(watch ? {type:'advance',count,until:'macro',macro:watch} : {type:'advance',count})
    setWorld(w)
    const e = watch && nextMacro(w,watch,tick,world.flow.phase)
    if (e) seeMacro(atNote(macro,e,watch.town !== undefined), w)
    else {
      seeMacro({...macro, key:undefined}, w)
      if (watch) tell('已推进 ' + (w.tick - elapsedTick) + ' 季，未遇到所选变化。')
    }
  })
  const jumpCivic = (town?: number, next?:CivicStep) => void act(async () => {
    if (!publicView || !world.flow) return
    play(false)
    message('')
    const topic = publicView.topic
    const count = Math.min(next?Math.max(1,next.tick-elapsedTick):civicHorizon, maxTick - tick)
    const w = await run(next?{type:'advance',count}:{ type: 'advance', count, until: 'civic', civicTopic: topic })
    setWorld(w)
    const e = next ? resolveCivicStep(w,next) : nextCivic(w, topic, tick, world.flow.phase, town)
    if (e) seeCivic({topic, town:e.other === town ? town ?? e.town : e.town, key:e.key, level:publicView.level}, w)
    else tell('已推进 ' + (w.tick - elapsedTick) + ' 季，未遇到符合条件的公事。')
    if (next?.kind==='口粮' && e?.kind==='口粮') tell('本季结算完毕，未发生开仓或粮援。')
  })
  const waitScene = (kind: 'birth' | 'elder' | 'ocean' | 'step') =>
    void act(async () => {
      play(false)
      const w = await run({
        type: 'advance',
        count: Math.min(kind === 'step' ? 1 : 320, maxTick - tick),
        until: kind === 'step' ? undefined : kind,
      })
      setWorld(w)
      const list = episodes(w)
      const e = list.find((a) =>
        kind === 'birth'
          ? a.kind === '出生'
          : kind === 'elder'
            ? a.kind === '离世' && a.data.cause.includes('年老')
            : a.kind === '作业' && (kind === 'step' || a.data.kind === '海贸'),
      )
      chooseEpisode(e ?? list.find((a) => a.kind === '地形'), w)
      if (!e) tell('已推进 ' + (w.tick - tick) + ' 季，暂未遇到，可以继续等待。')
    })
  function chooseFlow(f?: Flow, w = world!, target?: ProcessTarget) {
    if (f && macro) macroClick.current()
    if (f && publicView) civicClick.current()
    if (episodeKey) chooseEpisode()
    if (f && !(w.flow?.transitions && (f.kind === '工艺' || f.kind === '战事'))) play(false)
    side.current?.scrollTo(0, 0)
    setProcess(f?.key)
    view.current?.followProcess(null)
    if (!f) {
      setTracked(null)
      return
    }
    if (f.trip !== undefined) {
      view.current?.update(w, null)
      track(f.trip)
      view.current?.track(f.trip)
      return
    }
    pick(f.town)
    view.current?.track(null)
    view.current?.update(w, f.town)
    if (f.map && !f.done) {
      if (f.stage === '交涉') view.current?.focus(f.town)
      view.current?.followProcess(target ?? f.map)
    } else view.current?.focus(f.town)
  }
  feedback.current = (t) => {
    const f = items.find((f) => f.key === keyFor(world, t))
    if (!f) return
    simplify(true)
    expand(false)
    chooseFlow(f, world, t)
  }
  function detailFlow(f: Flow) {
    pick(f.town)
    if (f.kind === '疫病' || (f.kind === '迁徙' && f.key.startsWith('p'))) {
      open('history')
      viewLog(f.id)
      return
    }
    if (f.kind === '迁徙' || f.kind === '政事') {
      showCountry(f.kind === '迁徙' ? 'moves' : f.title.includes('公投') ? 'polls' : 'atlas')
      return
    }
    open(
      f.kind === '战事' || f.kind === '外交'
        ? 'society'
        : f.kind === '研究' || f.kind === '工艺'
          ? 'economy'
          : f.kind === '建筑' && !f.title.endsWith('星港')
            ? 'industry'
            : 'orbit',
    )
  }
  const apply = (action: Action) => {
    play(false)
    void act(async () => {
      if (
        action.power === '启用粮矿演变' || action.power === '启用全境演变' ||
        action.power === '启用街巷生长' || action.power === '启用四季与舟运生产' || action.power === '启用城防与师徒采运' ||
        action.power === '启用战役与工艺转型' ||
        action.power === '启用排队与补运' ||
        action.power === '启用个人交货与建村' ||
        action.power === '启用居民行动' ||
        action.power === '启用连续世界' ||
        action.power === '启用进程' ||
        action.power === '启用现场'
      ) {
        const parent = Number(await db.save(world, branch.current, true))
        const w = await run({ type: 'act', action })
        branch.current = { parent, fork: world.tick }
        setWorld(w)
        tell(
          action.power === '启用粮矿演变' ? '已备份原进度。下一季起启用粮情与矿源，公仓存货照旧。' :
          action.power === '启用全境演变' ? '已备份原进度。下一季开始全境演变，商路从实际交货起算。' :
          action.power === '启用街巷生长' ? '已备份原进度。下季起保留老街，在空地上扩建。' :
          action.power === '启用四季与舟运生产' ? '已备份。下一季起启用四季、舟运和生产改造。' : action.power === '启用城防与师徒采运'
            ? '已备份。下一季起启用城防、家庭学艺和实名采运。'
            : action.power === '启用战役与工艺转型'
            ? '已备份。下一季起，新出征与工艺改造会显示在地图上。'
            : action.power === '启用排队与补运'
            ? '已备份。下一季起，仓门按到达顺序卸货，缺料工地可在当季再领料。'
            : action.power === '启用个人交货与建村'
            ? '已备份原进度。下一季起居民按到仓顺序交货，新建村庄由居民逐栋盖房。'
            : w.flow
            ? '已保存原进度。继续播放，下一季起居民按各自路线行动。'
            : w.living
              ? '已保存原进度，推进一季看地图现场。'
              : '已保存原进度，从本季启用逐季进程。',
        )
        return
      }
      const w = await run({ type: 'act', action })
      setWorld(w)
      learned('act')
      if (w.earth && w.earth.id !== world.earth?.id) {
        chooseEpisode(
          episodes(w).find((e) => e.kind === '地形'),
          w,
        )
        return
      }
      if (action.power === '修路' || action.power === '复电') learned('repair')
      if (action.power !== '援粮') {
        setTracked(null)
        select(action.town)
      }
      if (simple && ['争端', '结盟', '解盟'].includes(action.power)) {
        const fresh = flows(w).find(
          (x) => !x.done && x.id >= world.nextId && (x.kind === '外交' || x.kind === '战事'),
        )
        if (fresh) chooseFlow(fresh, w)
      }
      tell(w.events.find((e) => e.id === w.catalysts[action.town])!.cause)
    })
  }
  const enter = () => {
    if (macro) macroClick.current()
    if (publicView) civicClick.current()
    pick(current.id)
    view.current?.enter(current.id)
  }
  const rewind = (n: number) =>
    void act(async () => {
      await replace({ type: 'rewind', tick: n })
      tell('已另存原进度并回溯至 ' + date(n))
    })
  const pioneer = towns
    .filter((v) => v.pop)
    .sort((a, b) => b.expedition / expeditionGoal(world, b) - a.expedition / expeditionGoal(world, a))[0]
  const recent = [...world.events].reverse()
  const highlights = world.history
    .filter(
      (e) => e.tick > 0 && e.tick >= tick - 40 && (!town || e.town === town.id || e.text.includes(town.name)),
    )
    .slice(-3)
    .reverse()
  const logs = [...highlights, ...recent.filter((e) => !highlights.some((h) => h.id === e.id))]
  const saveNow = () =>
    act(async () => {
      branch.current = { parent: Number(await db.save(world, branch.current)), fork: tick }
      learned('save')
      tell('已保存 · ' + date(tick) + (world.flow ? ' · 第 ' + world.flow.phase + ' 刻' : ''))
      if (modal === 'files' || modal === 'time') await refresh()
    })
  function lesson(k: Lesson) {
    if (!world) return
    play(false)
    if (k === 'land') focus(current.id, 'territory')
    if (k === 'time') void advance(1)
    if (k === 'village') enter()
    if (k === 'people') {
      setPerson(undefined)
      setWallet(false)
      open('people')
    }
    if (k === 'save') void saveNow()
    if (k === 'act') open('miracles')
    if (k === 'trip' || k === 'sea') {
      const next = world.trips.find((r) => k === 'trip' || r.mode === '渡海')
      if (next) track(next.id)
      else seek(k)
    }
    if (k === 'vote') {
      const last = world.polls.at(-1)
      if (last) {
        pick(last.town)
        showCountry('polls', last.id)
      } else seek('vote')
    }
    if (k in domains) open(k as Domain)
    if (k === 'repair') open('industry')
    if (k === 'restore') open('files')
    if (k === 'lab') open('time')
  }
  function timeline(full: boolean) {
    const target = full ? filter : (selected ?? -1)
    const events = logs.filter((l) => target < 0 || l.town === target || l.text.includes(towns[target].name))
    return (
      <div className="timeline" key={target}>
        {!events.length && <p>近期没有相关事件</p>}
        {events.slice(0, full ? 160 : 16).map((e) => (
          <details key={e.id} open={full || undefined}>
            <summary>
              <i style={{ background: colors[e.town] }} />
              <small>
                {date(e.tick)}
                {highlights.includes(e) && <span className="highlight"> ✦ {e.kind}</span>}
              </small>
              <span>{e.text}</span>
            </summary>
            <p>{e.cause}</p>
            {e.kind === '公投' && (
              <button
                onClick={() => {
                  pick(e.town)
                  showCountry('polls', e.id)
                }}
              >
                查阅选票
              </button>
            )}
          </details>
        ))}
      </div>
    )
  }
  return (
    <main
      className={
        (world.flow ? 'stream ' + (cinema ? 'cinema ' : '') : '') +
        (big ? 'expanded ' : '') +
        (simple ? 'quiet' : 'full')
      }
    >
      <header>
        <Sprite kind="globe" size={46} />
        <div className="brand">
          <b>文明涌现</b>
          <small>EMERGENT WORLD</small>
        </div>
        {sceneOrigin.current && !macro && !publicView ? (
          <button className="returnScene" disabled={busy} onClick={leaveCivicSample} title="正在查看临时副本">
            返回原世界
          </button>
        ) : (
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
        )}
        <div className="spacer" />
        {simple && (
          <button className="tool-menu" popoverTarget="world-tools">
            <Settings />
            工具与设置
          </button>
        )}
        {!simple && (
          <button onClick={() => simplify(true)} title="切回简洁界面">
            <PanelsTopLeft />
            进程
          </button>
        )}
        {simple && (
          <div className="settings-menu" popover="auto" id="world-tools" ref={tools}>
            <h2>世界工具</h2>
            <div className="settings-grid">
              {(Object.keys(sections) as Section[]).map((k) => {
                const Icon = sections[k].icon
                return (
                  <button
                    key={k}
                    onClick={() => {
                      tools.current?.hidePopover()
                      if (k === 'village') enter()
                      else if (k === 'polity') showCountry('atlas')
                      else open(k)
                    }}
                  >
                    <Icon />
                    {sections[k].label}
                  </button>
                )
              })}
            </div>
            <details>
              <summary>城市、原野、社会与星际</summary>
              <div className="settings-grid">
                {(Object.keys(domains) as Domain[]).map((k) => (
                  <button
                    key={k}
                    onClick={() => {
                      tools.current?.hidePopover()
                      open(k)
                    }}
                  >
                    {domains[k]}
                  </button>
                ))}
              </div>
            </details>
            <h2>显示与播放</h2>
            <label>
              <input type="checkbox" checked={phasePause} onChange={(e) => autoPause(e.target.checked)} />{' '}
              跟看换阶段或旅队缺粮时暂停
            </label>
            <div className="setting-controls">
              <ReduceMotion />
              <Ambience w={world} t={current} village={village} />
              <button
                onClick={() => {
                  tools.current?.hidePopover()
                  guiding(!guide)
                  play(false)
                }}
              >
                引导
              </button>
              <button
                onClick={() => {
                  tools.current?.hidePopover()
                  open('help')
                }}
              >
                说明
              </button>
            </div>
            <button
              onClick={() => {
                tools.current?.hidePopover()
                simplify(false)
              }}
            >
              <PanelsTopLeft />
              打开完整面板
            </button>
            <small>可在顶部点“进程”切回简洁界面。</small>
          </div>
        )}
        {!simple && (
          <button
            className="tutorial-trigger"
            aria-label="新手引导"
            aria-pressed={guide}
            onClick={() => {
              guiding(!guide)
              play(false)
            }}
          >
            <BookOpen />
            <span>引导</span>
          </button>
        )}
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
        {!simple && (
          <>
            <ReduceMotion />
            <Ambience w={world} t={current} village={village} />
            <button className="plain" title="操作说明" onClick={() => open('help')}>
              <HelpCircle />
            </button>
          </>
        )}
      </header>
      <section className="workspace">
        <div className="left">
          {guide && <Guide done={lessons} act={lesson} busy={busy} exit={() => guiding(false)} />}
          <div className="stage">
            <nav className="rail panel">
              {(Object.keys(sections) as Section[]).map((k) => {
                const { label, icon: Icon, title } = sections[k]
                const back = k === 'village' && village
                return (
                  <button
                    key={k}
                    title={back ? '回到大陆' : title}
                    disabled={busy}
                    onClick={() => {
                      if (k === 'village') {
                        if (back) view.current?.reset()
                        else enter()
                      } else {
                        if (k === 'people') {
                          const old = remembered.current[current.id]
                          setPerson(old?.id)
                          setWallet(old?.wallet ?? false)
                        }
                        if (k === 'polity') showCountry('atlas')
                        else open(k)
                      }
                    }}
                  >
                    {back ? <MapIcon /> : <Icon />}
                    {back ? '大陆' : label}
                  </button>
                )
              })}
            </nav>
            <div className={'map panel' + (publicView ? ' isCivic' : macro ? ' isMacro' : '')}>
              <div ref={host} className="canvas" />
              {world.flow && publicView && (
                <CivicLens
                  w={world} choice={publicView} choose={c => seeCivic(c)}
                  samples={() => open('civic')}
                  busy={busy || tick >= maxTick} playing={playing} jump={jumpCivic}
                  replay={fraction => {
                    play(false)
                    view.current?.playCivic(fraction)
                  }}
                />
              )}
              {world.flow && world.macro && macro && (
                <MacroLens
                  w={world} choice={macro} choose={c => seeMacro(c)}
                  samples={() => open('macro')} scene={sceneIndex} visit={visitMacro}
                  rolling={sceneRoll} roll={rollScenes} blocked={!!modal}
                  review={reviewSupply} pause={() => {rollScenes(false); play(false)}}
                  recall={recallMacro} decelerate={() => setRate(n => Math.min(n, 1))}
                  back={sceneOrigin.current ? leaveCivicSample : undefined}
                  busy={busy} limit={elapsedTick >= maxTick} playing={playing} jump={jumpMacro}
                  follow={key => {
                    const flow=items.find(f=>f.key===key)
                    if(!flow)return
                    setReturnMacro(macro)
                    chooseFlow(flow)
                  }}
                  cargo={id=>{
                    const load=episodes(world).find(e=>e.kind==='作业'&&e.data.id==='freight'+id)
                    if(!load)return
                    setReturnMacro(macro)
                    chooseEpisode(load)
                  }}
                />
              )}
              {world.flow && !publicView && !macro && (
                <StreamMap
                  civic={() => seeCivic(allCities)}
                  macro={c => seeMacro(c)}
                  returnMacro={returnMacro}
                  apply={apply}
                  w={world}
                  map={view.current}
                  processes={items}
                  currentProcess={cinema && !near?.moving ? item : undefined}
                  revealProcess={() => setCinema(false)}
                  clearProcess={() => chooseFlow()}
                  observeProcess={(f) => { chooseFlow(f); simplify(true); expand(false) }}
                  current={episodeKey ? episodes(world).find((e) => e.key === episodeKey) : undefined}
                  choose={chooseEpisode}
                  inspect={inspect}
                  follow={(id) => focusResident(world, id)}
                  tile={tile}
                  clearTile={() => setTile(null)}
                  subject={subject}
                  watching={setSubject}
                  browsing={setBrowsing}
                  playing={playing && !browsing}
                  decelerate={() => setRate((n) => Math.min(n, 1))}
                />
              )}
              {world.living && !world.flow && (
                <LiveMap
                  w={world}
                  map={view.current}
                  current={episodeKey ? episodes(world).find((e) => e.key === episodeKey) : undefined}
                  choose={chooseEpisode}
                  seek={waitScene}
                  busy={busy || tick >= maxTick}
                  inspect={inspect}
                  pause={() => play(false)}
                />
              )}

              {publicView || macro ? null : village && near && view.current ? (
                <Village
                  wait={waitPerson}
                  family={family}
                  setFamily={setFamily}
                  locked={busy || tick >= maxTick}
                  map={view.current}
                  local={near}
                  industry={() => {
                    pick(near.town)
                    open('industry')
                  }}
                  eco={() => {
                    pick(near.town)
                    open('ecology')
                  }}
                  key={worldRevision + '-' + near.town}
                  w={world}
                  t={towns[near.town]}
                  inspect={inspect}
                  apply={apply}
                  exit={() => view.current?.reset()}
                />
              ) : (
                <>
                  {simple ? (
                    <select
                      className="layer-select"
                      aria-label="地图图层"
                      value={layer}
                      onChange={(e) => setLayer(e.target.value as Layer)}
                    >
                      {Object.entries({
                        terrain: '地形',
                        territory: '疆域',
                        migration: '迁徙',
                        diplomacy: '外交',
                        ecology: '生境',
                      }).map(([k, n]) => (
                        <option key={k} value={k}>
                          图层 · {n}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <MapLayers
                      mode={layer}
                      change={(l) => {
                        if (l !== 'migration') setTracked(null)
                        setLayer(l)
                      }}
                    />
                  )}
                  <div className="compass">
                    N
                    <svg viewBox="0 0 40 44">
                      <path fill="#fff1b9" d="M20 0L30 35L20 27L10 35Z" />
                      <path fill="#b68c52" d="M20 0V27L30 35Z" />
                    </svg>
                  </div>
                  <div className="hint">
                    <Mouse />
                    滚轮缩放 · 双击聚落 · 拖动平移
                  </div>
                </>
              )}
              {tile && (
                <button className="tile" title="在这里施展神迹" onClick={() => open('miracles')}>
                  <MapPin />
                  {terrain[world.map.tiles[tile[1] * world.map.width + tile[0]]]} ({tile.join(', ')}) ·{' '}
                  {owner ? unionName(world, owner) : '无主'}
                  <Sparkles />
                </button>
              )}
              {mini && !publicView && !macro && (
                <svg
                  className="radar"
                  role="img"
                  aria-label="导航图，点击地图移动视野"
                  ref={radar}
                  viewBox={`0 0 ${world.map.width} ${world.map.height}`}
                  onPointerDown={(e) => {
                    const b = e.currentTarget.getBoundingClientRect()
                    const x = ((e.clientX - b.left) * world.map.width) / b.width - 0.5
                    const y = ((e.clientY - b.top) * world.map.height) / b.height - 0.5
                    view.current?.panTo(x, y)
                  }}
                >
                  <image width="100%" height="100%" />
                  {towns.map((t) => (
                    <circle
                      key={t.id}
                      cx={t.x + 0.5}
                      cy={t.y + 0.5}
                      r="5"
                      fill={colors[t.polity.nation]}
                      stroke="#111e33"
                      strokeWidth="2"
                    >
                      <title>{t.name}</title>
                    </circle>
                  ))}
                  <rect
                    fill="rgba(255,239,192,.10)"
                    stroke="#fff2c0"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              )}
              <div className={'tools lens' + (village ? ' closeup' : '')}>
                <button title="查找并定位居民" aria-label="寻人" onClick={() => open('find')}>
                  <Search size={15} />
                  寻人
                </button>
                <input
                  type="range"
                  ref={zoomSlide}
                  min="0"
                  max="1000"
                  defaultValue="0"
                  aria-label="地图缩放"
                  onChange={(e) => view.current?.slider(Number(e.target.value) / 1000)}
                />
                <button title="导航图" aria-pressed={mini} onClick={() => showMini(!mini)}>
                  <MapIcon size={15} />
                </button>
                <button
                  className="expandMap"
                  disabled={waiting}
                  title={big ? '还原界面' : '展开地图'}
                  onClick={() => {
                    guiding(false)
                    expand(!big)
                  }}
                >
                  {big ? <Minimize size={15} /> : <Maximize size={15} />}
                </button>
                <output ref={zoomText} aria-hidden="true">
                  1×
                </output>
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
                {playing && !browsing ? '推演中' : '已暂停'} · <span data-testid="tick">{elapsedTick}</span>{' '}
                季
                {world.flow ? (
                  <>
                    {' '}
                    已过 · <span data-testid="phase">{world.flow.phase}</span>/24 刻
                  </>
                ) : (
                  '已过'
                )}
              </small>
            </div>
            <div className="spacer" />
            {world.flow && (
              <div className="beatLine" title="本季经过">
                <span ref={meter} />
              </div>
            )}
            <button className="accent" onClick={() => play(!playing)}>
              {playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
              {playing ? '暂停' : world.flow ? '播放' : '开始'}
            </button>
            {world.flow ? (
              <>
                <button
                  aria-label="快进"
                  title="快进一档，最高 16 倍"
                  onClick={() => {
                    setRate((n) => Math.min(16, n * 2))
                    play(true)
                  }}
                >
                  <FastForward size={17} fill="currentColor" />
                </button>
                <select
                  className="flowRate"
                  aria-label="连续倍速"
                  title="目标倍速，实际速度取决于世界与绘制负载。"
                  value={rate}
                  onChange={(e) => setRate(Number(e.target.value))}
                >
                  {[0.5, 1, 2, 4, 8, 16].map((n) => (
                    <option key={n} value={n}>
                      {n}×
                    </option>
                  ))}
                </select>
                {simple && !big && (
                  <button aria-expanded={!cinema} onClick={() => setCinema(!cinema)}>
                    {cinema ? '世界' : '收起'}
                  </button>
                )}
              </>
            ) : (
              <>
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
                {simple && (
                  <select
                    className="paceSelect"
                    aria-label="播放速度"
                    value={speed}
                    onChange={(e) => setSpeed(+e.target.value)}
                  >
                    {[0.25, 0.5, 1, 2, 4, 8].map((n) => (
                      <option key={n} value={n}>
                        {n < 1 ? 1 / n + ' 秒/季' : n + ' 季/秒'}
                      </option>
                    ))}
                  </select>
                )}
                <div className="rates">
                  {[1, 2, 4, 8].map((v) => (
                    <button
                      aria-pressed={speed === v}
                      key={v}
                      onClick={(e) => {
                        setSpeed(v)
                        if (e.detail > 0) e.currentTarget.blur()
                      }}
                    >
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
              </>
            )}
          </footer>
        </div>
        <aside ref={side}>
          {receipt && (
            <section className="panel watch-note" aria-label="居民观察">
              <h2>
                {receipt.name} <small>#{receipt.id}</small>
                <div className="spacer" />
                {!waiting && (
                  <button className="plain" title="结束观察" onClick={endWatch}>
                    <X />
                  </button>
                )}
              </h2>
              <div aria-live="polite">
                <small>
                  {receipt.family ? '人生家事' : '职业行踪'} · {date(receipt.tick)} · 经过 {receipt.seasons}{' '}
                  季
                </small>
                <p>{receipt.text}</p>
                {!waiting && tick !== receipt.tick && (
                  <small>这是上次停下时的记录。继续将从{date(tick)}起算。</small>
                )}
              </div>
              {waiting ? (
                <button
                  onClick={() => {
                    stopWatching.current = true
                  }}
                >
                  停止等候
                </button>
              ) : (
                <div className="line">
                  <button onClick={() => focusResident(world, receipt.id)}>
                    {watch(world, receipt.id).alive ? '找到本人' : '查看故人'}
                  </button>
                  {watch(world, receipt.id).alive && (
                    <button
                      disabled={busy || tick >= maxTick}
                      title={'继续观察' + receipt.name + '的' + (receipt.family ? '人生家事' : '职业行踪')}
                      onClick={() => waitPerson(receipt.id, receipt.family)}
                    >
                      继续等候
                    </button>
                  )}
                </div>
              )}
              {!waiting && receipt.kin.length > 0 && (
                <div className="watch-kin">
                  {receipt.kin
                    .map((id) => watch(world, id))
                    .filter((k) => k.alive)
                    .map((k) => (
                      <button
                        key={k.id}
                        title="转到此人，不推进时间"
                        onClick={() => {
                          report({
                            id: k.id,
                            name: k.name,
                            tick,
                            seasons: 0,
                            text: '接着观察 · ' + k.place + ' · ' + Math.floor(k.age / 4) + ' 岁',
                            family: true,
                            kin: [receipt.id],
                          })
                          setFamily(true)
                          focusResident(world, k.id)
                        }}
                      >
                        转看{k.name} #{k.id}
                      </button>
                    ))}
                </div>
              )}
              {trail.length > 0 && (
                <details>
                  <summary>观察足迹 · {trail.length} 条</summary>
                  <small>仅留最近 12 次等到的变化。结束观察、换档或回溯后清空。</small>
                  <ol>
                    {trail.map((row, i) => (
                      <li key={i}>
                        <small>
                          {date(row.tick)} · {row.name} #{row.id}
                        </small>
                        <br />
                        {row.text}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
            </section>
          )}
          {simple ? (
            <ProcessPanel
              items={items}
              item={item}
              w={world}
              choose={chooseFlow}
              supply={(topic,id)=>seeMacro({topic,town:id,close:true,point:topic==='粮情'?'田地':'炭炉'})}
              town={town}
              busy={busy || tick === maxTick}
              seek={() => seek('trip')}
              enter={enter}
              clear={() => pick(null)}
              apply={apply}
              inspect={inspect}
              expand={detailFlow}
              history={(id) => {
                open('history')
                viewLog(id)
              }}
              follow={(id) => focusResident(world, id)}
              liveMode={liveMode}
              flowMode={flowMode}
              personalMode={personalMode}
              family={id => inspect(id, true)}
              communityMode={communityMode}
            seasonsMode={seasonsMode}
            urbanMode={urbanMode}
              transitionsMode={transitionsMode}
              trafficMode={trafficMode}
              enable={() =>
                apply({
                  power: upgradePower,
                  town: current.id,
                })
              }
            />
          ) : (
            <>
              <section className="panel">
                <h2>
                  <Globe2 />
                  世界概览
                  <div className="spacer" />
                  <button
                    className="plain investigate"
                    title="推进到任一聚落时代跃迁，全体到达未来后改为下一里程碑。最多推进 1,000 年。"
                    disabled={busy || tick >= maxTick}
                    onClick={forward}
                  >
                    <FastForward />
                    {canAdvance ? '下一突破' : '下一大事'}
                  </button>
                </h2>
                <nav className="domains" aria-label="观察世界">
                  {(
                    [
                      ['industry', Factory, '城市'],
                      ['wild', Leaf, '原野'],
                      ['society', Network, '社会'],
                      ['orbit', Orbit, '星际'],
                    ] as const
                  ).map(([key, Icon, label]) => (
                    <button key={key} title={domains[key]} onClick={() => open(key)}>
                      <Icon />
                      {label}
                    </button>
                  ))}
                </nav>
                <div className="metrics">
                  {(
                    [
                      ['people', '总人口', total('pop')],
                      [
                        'house',
                        '聚落',
                        towns.filter((t) => t.pop > 0).length + Number(!!world.orbit.colony?.pop),
                      ],
                      [
                        'nation',
                        '国家',
                        countries(world).length +
                          Number(world.orbit.independent && !!world.orbit.colony?.pop),
                      ],
                      ['grain', '粮食储备', total('food')],
                    ] as const
                  ).map(([k, label, n]) => (
                    <div key={k}>
                      {k === 'nation' ? <Crown className="crownIcon" /> : <Sprite kind={k} color="#df8152" />}
                      <strong>{n.toLocaleString()}</strong>
                      <small>{label}</small>
                    </div>
                  ))}
                </div>
                {pioneer && towns.length < maxTowns && (
                  <button
                    className="plain"
                    style={{ width: '100%', margin: '6px auto 0', fontSize: 12 }}
                    title="查看建城条件"
                    onClick={() => {
                      pick(pioneer.id)
                      showCountry('atlas')
                    }}
                  >
                    {tick === 0 ? '四村起步 · 居民自主开拓' : pioneer.name + ' · 开拓筹备'}
                    <progress
                      max={expeditionGoal(world, pioneer)}
                      value={pioneer.expedition}
                      style={{ width: 58, height: 6, accentColor: '#8be2be' }}
                    />
                    {Math.min(100, Math.floor((pioneer.expedition * 100) / expeditionGoal(world, pioneer)))}%
                  </button>
                )}
                <div className="quickTrips" role="group" aria-label="旅行与公投">
                  {traveling > 0 ? (
                    <button disabled={busy} title="追踪在途队伍" onClick={() => track(world.trips[0].id)}>
                      <Footprints />
                      {traveling} 人在途
                    </button>
                  ) : (
                    <button disabled={busy || tick >= maxTick} onClick={() => seek('trip')}>
                      <Footprints />
                      下次出发
                    </button>
                  )}
                  <button disabled={busy || tick >= maxTick} onClick={() => seek('sea')}>
                    <Ship />
                    下次渡海
                  </button>
                  <button disabled={busy || tick >= maxTick} onClick={() => seek('vote')}>
                    <Vote />
                    下次公投
                  </button>
                </div>
                <div className="seek">
                  <button className="plain" onClick={() => showCountry('moves')}>
                    <Route />
                    迁徙记录
                  </button>
                  <div className="spacer" />
                  <button
                    className="seekButton"
                    title="按条件推演并暂停，最多推进 1,000 年"
                    disabled={
                      busy || tick >= maxTick || (eventType === 'frontier' && towns.length >= maxTowns)
                    }
                    onClick={() => seek(eventType)}
                  >
                    <FastForward />
                    {eventType === 'frontier' && towns.length >= maxTowns ? '城址已满' : seeking[eventType]}
                  </button>
                  <select
                    aria-label="快进目标"
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as Until)}
                  >
                    {Object.entries(seeking).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              </section>
              {tracked !== null ? (
                <TripPanel
                  id={tracked}
                  w={world}
                  busy={busy}
                  track={track}
                  focus={focus}
                  exit={() => pick(null)}
                  aid={(id) => {
                    const r = world.trips.find((v) => v.id === id)
                    if (r) apply({ town: r.from, power: '援粮', target: id })
                  }}
                />
              ) : (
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
                    <div className="townscroll">
                      {towns.map((t) => (
                        <button
                          title={t.pop ? unionName(world, t) : '空城'}
                          className="row"
                          key={t.id}
                          onClick={() => pick(t.id)}
                        >
                          {t.pop && t.polity.nation === t.id ? (
                            <Crown color={colors[t.id]} fill={colors[t.id]} />
                          ) : (
                            <Flag
                              color={t.pop ? colors[t.polity.nation] : '#8fa2a7'}
                              fill={t.pop ? colors[t.polity.nation] : '#8fa2a7'}
                            />
                          )}
                          <b>
                            {t.name}
                            <em
                              style={{
                                color: ['#e7d1ad', '#9be8ab', '#ccb0fe', '#f4ba82', '#80deef'][t.era],
                              }}
                            >
                              {t.pop ? eras[t.era] : '空城'}
                            </em>
                          </b>
                          <span>{t.pop}</span>
                          <span>{t.food}</span>
                          <ChevronRight />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="detail">
                      <b style={{ color: colors[town.polity.nation] }}>{town.name}</b> · {eras[town.era]}{' '}
                      <button
                        className="plain townlink"
                        onClick={() => (village ? view.current?.reset() : enter())}
                      >
                        {village ? '大陆全图' : '进入小镇'}
                        <ChevronRight />
                      </button>
                      <button className="plain allegiance" onClick={() => showCountry('atlas')}>
                        {town.pop
                          ? unionName(world, town) +
                            ' · ' +
                            (town.id === town.polity.nation ? '首都' : '忠诚 ' + town.polity.loyalty)
                          : '空城'}
                        <ChevronRight />
                      </button>
                      <p>
                        人口 {town.pop}（{town.delta >= 0 ? '+' : ''}
                        {town.delta}）　存粮 {town.food}
                      </p>
                      <p>
                        {town.site} · 肥力 {town.fertility}% · 机械 {town.machines}
                      </p>
                      <p>
                        {town.founded === tick && town.origin >= 0
                          ? '从' + towns[town.origin].name + '迁来 ' + town.settlers + ' 人'
                          : tick
                            ? town.weather + ' · 产粮 ' + town.harvest + ' · 需求 ' + town.need
                            : '初始聚落，尚未结算'}
                      </p>
                    </div>
                  )}
                </section>
              )}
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
            </>
          )}
        </aside>
      </section>
      {!modal && (msg || progress !== undefined) && (
        <div role="status">{progress !== undefined ? '正在推演 ' + progress + '%' : msg}</div>
      )}
      {modal && (
        <dialog
          ref={dialog}
          className={modal in sections || modal in domains ? 'wide' : ''}
          onCancel={(e) => {
            e.preventDefault()
            if (rebuilding) rebuilding.abort()
            else if (!busy) show(null)
          }}
        >
          {rebuilding && (
            <div className="notice" style={{ position: 'sticky', top: 0, zIndex: 10, background: '#10212c' }}>
              重演中 {progress ?? 0}% · 保留原进度　
              <button onClick={() => rebuilding.abort()}>取消重演</button>
            </div>
          )}
          <h2>
            {
              {
                ...domains,
                civic: '城镇公事 · 实例',
                macro: '全境演变 · 实景选段',
                find: '定位居民',
                economy: sections.economy.title,
                ecology: sections.ecology.title,
                households: sections.households.title,
                people: sections.people.title,
                polity: sections.polity.title,
                time: sections.time.title,
                miracles: sections.miracles.title,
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
          {[
            ...Object.keys(domains),
            'people',
            'households',
            'ecology',
            'economy',
            'polity',
            'miracles',
          ].includes(modal) && (
            <div
              className="tabs townTabs"
              ref={(el) => {
                if (el && el.scrollWidth > el.clientWidth) {
                  const btn = el.querySelector<HTMLElement>('[aria-pressed=true]')
                  if (btn)
                    el.scrollLeft = btn.offsetLeft - el.offsetLeft - el.clientWidth / 2 + btn.clientWidth / 2
                }
              }}
            >
              {towns.map((v) => (
                <button aria-pressed={current === v} key={v.id} onClick={() => pick(v.id)}>
                  <Flag fill={colors[v.polity.nation]} color={colors[v.polity.nation]} />
                  {v.name}
                </button>
              ))}
            </div>
          )}
          {modal in domains && (
            <div className="domainTime">
              <b>{date(tick)}</b>
              <button disabled={busy || tick >= maxTick} onClick={() => advance(1)}>
                推进一季
              </button>
              <button disabled={busy || tick > maxTick - 4} onClick={() => advance(4)}>
                推进一年
              </button>
              <button disabled={busy} onClick={saveNow}>
                保存此刻
              </button>
            </div>
          )}
          {modal === 'industry' && (
            <IndustryPanel w={world} t={current} inspect={inspect} apply={apply} busy={busy} />
          )}
          {modal === 'wild' && (
            <WildPanel
              key={current.id}
              w={world}
              t={current}
              tile={tile}
              advance={advance}
              apply={apply}
              busy={busy}
            />
          )}
          {modal === 'society' && (
            <SocietyPanel w={world} t={current} inspect={inspect} apply={apply} busy={busy} />
          )}
          {modal === 'orbit' && (
            <OrbitPanel
              targetId={spaceTarget}
              w={world}
              t={current}
              inspect={inspect}
              apply={apply}
              busy={busy}
              fast={(until) =>
                void act(async () => {
                  const count = Math.min(4000, maxTick - tick)
                  const next = await run({ type: 'advance', count, until })
                  setWorld(next)
                  if (next.orbit.port >= 0) pick(next.orbit.port)
                  if (next.tick === tick + count) tell('已达本轮推演上限，请检查航线记录')
                })
              }
            />
          )}
          {modal === 'find' && (
            <Locator
              world={world}
              locate={(id) => {
                if (macro) macroClick.current()
                if (publicView) civicClick.current()
                show(null)
                view.current?.locate(id)
              }}
              inspect={inspect}
              space={(id) => {
                open('orbit')
                setSpaceTarget(id)
              }}
            />
          )}
          {modal === 'economy' && <EconomyPanel key={current.id} w={world} t={current} apply={apply} />}
          {modal === 'ecology' && <EcologyPanel w={world} t={current} apply={apply} busy={busy} />}
          {modal === 'households' && <HouseholdPanel w={world} t={current} inspect={inspect} follow={id => focusResident(world, id)} />}
          {modal === 'people' && (
            <PeoplePanel
              locate={(id) => {
                if (macro) macroClick.current()
                if (publicView) civicClick.current()
                show(null)
                view.current?.locate(id)
              }}
              remember={(id, wallet) => {
                remembered.current[current.id] = { id, wallet }
              }}
              openLog={(id) => {
                open('history')
                viewLog(id)
              }}
              wallet={wallet}
              key={current.id}
              w={world}
              t={current}
              apply={apply}
              person={person}
              visit={(town, id) => {
                pick(town)
                setPerson(id)
              }}
            />
          )}
          {modal === 'polity' && (
            <Frontier
              initial={politicalPage}
              pollId={pollId}
              track={track}
              w={world}
              t={current}
              focus={focus}
              pick={pick}
              visit={(id, p) => {
                pick(id)
                inspect(p)
              }}
            />
          )}
          {modal === 'miracles' && <Miracles w={world} t={current} tile={tile} apply={apply} busy={busy} />}
          {modal === 'time' && (
            <Lab
              link={branch.current}
              load={(s) =>
                void act(async () =>
                  replace(
                    { type: 'restore', data: s.world, snapshot: await db.snapshot(s.id) },
                    { parent: s.id, fork: s.world.tick },
                  ),
                )
              }
              w={world}
              files={files}
              busy={busy}
              advance={advance}
              rewind={rewind}
              save={saveNow}
            />
          )}
          {modal === 'macro' && (
            <MacroGallery select={visitMacro} back={sceneOrigin.current ? leaveCivicSample : undefined} save={saveNow} busy={busy}/>
          )}
          {modal === 'civic' && (
            <CivicGallery select={visitCivic} back={sceneOrigin.current?leaveCivicSample:undefined} save={saveNow} busy={busy}/>
          )}
          {modal === 'new' && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (seed.trim()) void act(() => replace({
                  type: 'create', seed: seed.trim(), setup: { ...setup, urban: !!setup.flow && !!setup.urban, macro: !!setup.flow && !!setup.urban && !!setup.macro, provision: !!setup.flow && !!setup.urban && !!setup.macro && !!setup.provision },
                }))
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
              {macroMode && <button type="button" className="civicGalleryEntry" onClick={()=>open('macro')}>全境演变实景</button>}
              {urbanMode && <button type="button" className="civicGalleryEntry" onClick={()=>open('civic')}>城镇公事实例</button>}
              <details className="samples">
                <summary>从历史场景开始 · {Object.keys(samples).length} 个</summary>
                <p>将替换当前世界。请先保存。场景使用各自的规则和种子，可继续演化。</p>
                <button type="button" disabled={busy} onClick={saveNow}>
                  先保存
                </button>
                <div>
                  {Object.entries(samples).map(([label, data]) => (
                    <button
                      key={label}
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        act(async () => {
                          const w = await replace({ type: 'restore', data })
                          learn(new Set())
                          const street = urbanView(label)
                          if (street) {
                            pick(street.town)
                            setProcess(undefined)
                            setLayer('terrain')
                            view.current?.track(null)
                            view.current?.update(w, street.town)
                            view.current?.streets(street.town, street.mode)
                          } else if (label in seasonExamples) {
                            const spot = flows(w).find(f => !f.done && f.town === 0 &&
                              (label === '使者备筏渡河' ? f.kind === '外交' : f.kind === '工艺' && f.title.includes('梯田')))
                            if (spot) chooseFlow(spot, w)
                          } else if (label in communityExamples) {
                            const number = communitySceneNumbers[label]
                            if (number === 5 || number === 6) {
                              const kind = number === 5 ? '采药' : '割麻'
                              const town = number === 5 ? 1 : 5
                              const site = episodes(w).find(e => e.town === town && e.kind === '作业' && e.data.kind === kind)
                              if (site) chooseEpisode(site, w)
                            } else {
                              const spot = flows(w).find(f => !f.done && (number <= 2 || number === 7
                                ? f.kind === '战事'
                                : f.kind === '工艺' && f.town === 0 && f.title.includes('梯田') && w.towns[f.town].eco.lines?.some(l => l.kind === '梯田' && l.school)))
                              if (spot) chooseFlow(spot, w)
                            }
                          } else if (label in liveExamples) {
                            const rows=flows(w)
                            const kind = label.includes('复用') ? '循环工场' : label.includes('机体') ? '机体装配线' : '梯田'
                            const spot=/出征|城内|撤军/.test(label)
                              ? rows.find(f=>f.kind==='战事' && !f.done)
                              : rows.find(f=>f.kind==='工艺' && f.title.includes(kind) && f.people?.length)
                            if (spot) chooseFlow(spot,w)
                            else {
                              view.current?.update(w,0)
                              view.current?.focus(0)
                              pick(0)
                            }
                          }
                          if (/移民|晨星/.test(label)) {
                            pick(w.orbit.port)
                            open('orbit')
                          }
                          if (/危机|停战|资源争夺/.test(label)) {
                            pick(0)
                            open('society')
                          }
                          if (/订单|货运/.test(label)) {
                            pick(0)
                            open('industry')
                          }
                          if (label === '草蛾分化') {
                            pick(0)
                            const id = w.actions.at(-1)?.target ?? 70
                            setTile([(id % w.wild.cols) * size, Math.floor(id / w.wild.cols) * size])
                            open('wild')
                          }
                          if (label === '逐户选票') {
                            const p = w.polls.at(-1)!
                            pick(p.town)
                            showCountry('polls', p.id)
                          }
                          if (label === '独立公投前夕') tell('下一季进行表决，点「国家」查看公投')
                          if (label === '晨星公投') tell('进入「晨星」查看逐户选票')
                        })
                      }
                    >
                      {label}
                      <small>第 {data.tick} 季</small>
                    </button>
                  ))}
                </div>
              </details>
              <details className="worldOptions" open={!simple || undefined}>
                <summary>高级设置 · 人口、环境与演化</summary>
                <label>
                  <input
                    type="checkbox"
                    checked={!!setup.progressive}
                    onChange={(e) =>
                      setSetup({
                        ...setup,
                        progressive: e.target.checked,
                        living: e.target.checked && liveMode,
                        flow: e.target.checked && flowMode,
                      })
                    }
                  />
                  逐季进程（关闭后采用 2.2 规则）
                </label>
                {liveMode && setup.progressive && (
                  <label>
                    <input
                      type="checkbox"
                      checked={!!setup.living}
                      onChange={(e) =>
                        setSetup({ ...setup, living: e.target.checked, flow: e.target.checked && flowMode })
                      }
                    />
                    地图现场与地貌作业（关闭后采用 2.3 规则）
                  </label>
                )}
                {flowMode && setup.living && (
                  <label>
                    <input
                      type="checkbox"
                      checked={!!setup.flow}
                      onChange={(e) => setSetup({ ...setup, flow: e.target.checked })}
                    />
                    连续世界（关闭后采用 2.4 回放规则）
                  </label>
                )}
                {urbanMode && setup.flow && (
                  <label>
                    <input
                      type="checkbox"
                      checked={!!setup.urban}
                      onChange={(e) => setSetup({ ...setup, urban: e.target.checked })}
                    />
                    街巷生长与货车绕行（关闭后采用 2.11 规则）
                  </label>
                )}
                {macroMode && setup.flow && setup.urban && (
                  <label>
                    <input type="checkbox" checked={!!setup.macro}
                      onChange={e => setSetup({ ...setup, macro:e.target.checked })} />
                    全境演变（工业、拓殖、贸易与邦交，关闭后沿用 2.13 规则）
                  </label>
                )}
                {provisionMode && setup.flow && setup.urban && setup.macro && (
                  <label>
                    <input type="checkbox" checked={!!setup.provision}
                      onChange={e => setSetup({ ...setup, provision:e.target.checked })} />
                    粮矿演变（备荒、济粮与供矿接力，关闭后沿用 2.14 规则）
                  </label>
                )}
                <SetupPanel value={setup} change={setSetup} />
              </details>
              <p>相同种子和规则会重现同一世界。生成后，当前未保存的进度将丢失。</p>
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
              <p>
                存档保存在当前浏览器。读取或导入会替换当前进度，建议先保存，并定期导出备份。可导入 1.1–1.3 和
                2.0–2.15 的 JSON。可备份旧世界，从下一季启用新规则。1.x
                接续后，未来的迁徙和分裂时间可能改变。
              </p>
              {provisionMode && !world.macro?.provision && !world.flow?.nextProvision && !world.flow?.nextMacro && (
                <div className="line">
                  <button disabled={busy} className="accent" onClick={()=>{show(null);apply({power:'启用粮矿演变',town:0})}}>
                    备份并启用粮矿演变
                  </button>
                  <small>含全境演变。下季起城市提前备粮、运送救济，并按炉况调矿。</small>
                </div>
              )}
              {world.flow?.nextProvision && <p>已备份，下季开始粮矿演变。</p>}
              {macroMode && !world.macro && !world.flow?.nextMacro && (
                <div className="line">
                  <button disabled={busy} className="accent" onClick={()=>{show(null);apply({power:'启用全境演变',town:0})}}>
                    备份并启用全境演变
                  </button>
                  <small>包含此前的连续世界与街巷规则。只统计启用后的交货。</small>
                </div>
              )}
              {world.flow?.nextMacro && !world.flow.nextProvision && <p>已备份，下季开始全境演变。</p>}
              {urbanMode && !world.flow?.urban && !world.flow?.nextUrban && !world.flow?.seasons && !world.flow?.nextSeasons &&
                <div className="line"><small>只升级到 2.11</small>
                  <button disabled={busy} onClick={()=>{show(null);apply({power:'启用四季与舟运生产',town:0})}}>
                    备份并启用四季与舟运生产
                  </button>
                </div>}
              {flowMode && (urbanMode ? !world.flow?.urban && !world.flow?.nextUrban : seasonsMode ? !world.flow?.seasons && !world.flow?.nextSeasons : communityMode ? !world.flow?.community && !world.flow?.nextCommunity : transitionsMode ? !world.flow?.transitions && !world.flow?.nextTransitions : trafficMode ? !world.flow?.traffic && !world.flow?.nextTraffic : personalMode ? !world.flow?.personal && !world.flow?.nextPersonal : !world.flow?.individual && !world.flow?.nextIndividual) && (
                <button
                  disabled={busy}
                  onClick={() => {
                    show(null)
                    apply({ power: upgradePower, town: 0 })
                  }}
                >
                  {'备份并' + upgradePower}
                </button>
              )}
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
                  disabled={busy}
                  id="import"
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (f)
                      void act(async () => {
                        if (f.size > 4_000_000) throw Error('文件过大')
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
                      #{s.id} · {String(s.world?.seed ?? '损坏的存档')}
                      {s.beforeRewind ? ' · 回溯前' : ''}
                      <small>
                        {s.link ? '来自 #' + s.link.parent + ' 第 ' + s.link.fork + ' 季' : '起点'} ·{' '}
                        {s.world?.actions?.length ?? 0} 次操作
                        {s.world?.actions?.length ? ' · 最近' + s.world.actions.at(-1)?.power : ''}
                      </small>
                      <small>
                        {date(s.world?.tick)}
                        {s.world.phase != null ? ' · 第 ' + s.world.phase + ' 刻' : ''} ·{' '}
                        {new Date(s.time).toLocaleString('zh-CN')}
                      </small>
                    </div>
                    <button
                      disabled={busy}
                      onClick={() =>
                        act(async () =>
                          replace(
                            { type: 'restore', data: s.world, snapshot: await db.snapshot(s.id) },
                            { parent: s.id, fork: s.world.tick },
                          ),
                        )
                      }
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
            <Archive
              visit={inspect}
              sourceId={sourceId}
              w={world}
              initial={filter}
              rewind={rewind}
              busy={busy}
            />
          )}
          {modal === 'help' && (
            <>
              {macroMode && <section className="civicHelp">
                <div><b>全境演变</b>
                  <button type="button" disabled={busy} onClick={() => open('macro')}>打开实景选段</button>
                </div>
                <p>点城名看当地近况，再点「看现场」。可切换粮情、矿源、工业、拓殖、商路与邦交。「下一次变化」会实际推进世界，最多 400 季。旧世界可在存档页先备份再启用粮矿演变。</p>
                <p>「粮情」同时看田地水分、仓中余粮与上次配给。粮仓里的五只碗按实发比例装饭，补粮后等下次配给才更新。「矿源」可点回矿点、关仓、公仓和炭炉。星矿过关才可用，成交与投炉分别计数。</p>
                <p>选「跟拍」后播放，镜头跟着本城运粮、避旱或运矿冶炼切换。点一个地点可固定镜头。「实景选段」里点「连看」可依次观看本组关键时刻。用「返回原世界」恢复原来的进度。</p>
              </section>}
              {world.flow && (
                <section className="civicHelp">
                  <div>
                    <b>城镇公事</b>
                    <button type="button" disabled={busy} onClick={() => open('civic')}>查看公事实例</button>
                  </div>
                  <p>点城名旁的活动提示进入现场，或在地图上方选「城镇公事」查看各城近四季的变化。</p>
                  <p>
                    试试「青岚配给不足」。先看多少人没领到粮，点「快进至本季结算」看义仓开仓，再点「快进至下次配给」核对人数。
                  </p>
                  <small>快进会推进整个世界，重看动作会暂停时间。看完实例可点「实例 → 返回原世界」。</small>
                </section>
              )}
              <p>
                点顶栏「引导」可按十六个步骤试玩。「下次出发」与「下次渡海」会快进并跟踪队伍。「下次公投」会推演到下一场并打开投票记录。
                点「下一聚落」可观察建村，旁边下拉可改为「下次分裂」等。城址最多 16
                个，空城可复居。领地按人口、时代与地形划分。右侧旗帜颜色代表所属国家。点「下一突破」停在任一聚落迈入新时代的那一季，单次最多推进
                1,000 年。点击地图上的旗帜或右侧聚落查看收支，点击纪事展开原因。
              </p>
              <p>
                空格播放或暂停，连续世界用左右箭头调速，旧规则用右箭头推进一季，Esc 取消选择。十年按钮一次结算
                40 季。切换到后台会暂停。
              </p>
              <p>刷新后回到默认大陆。离开前请手动保存，重要进度请导出 JSON。</p>
              <p>
                全图的人点对应大陆全部在世居民，密集时会重叠。把鼠标放在聚落上滚轮放大，双击聚落或点「寻人」可直达近处。触屏可双指缩放。移动和建筑细节会随比例显现，点居民即可跟随，拖动地图或按
                Esc
                退出。快进时持续跟随选中的居民。采集与建造对应实际货物和工量，普通日常路线按职业与家庭安排。展开详情可查看档案或附身。用
                WASD 或点地移动，按 E
                与附近地点互动。选另一位居民可相助、结友或切磋。科技面板展示资源、研发条件与机体。国家面板显示议政和外交。历史可检索里程碑与关联编号。
              </p>
              <p>
                点击地块后点坐标可改造土地。实验面板支持千年快进、历史分支和存档对照。新世界可设置气候、初始人口、魔法和神力规则。
              </p>
              <p>
                点「正在发生」选择现场，点播放或快进跟随过程。每季 24
                刻。暂停时可以移动镜头，查看当前库存、账户和在途货款。选「自动跟看」会在目标出现时定位并减速。打开「世界」查看建筑、外交与迁徙等进程。旧版世界可在右栏备份并升级。
              </p>
              <small>
              文明涌现 · v2.15　支持导入 1.1–1.3 和 2.0–2.15 的 JSON，更早的存档请用原版游戏打开。
              </small>
            </>
          )}
          {rebuilding ? null : progress !== undefined ? (
            <div className="notice">
              正在推演 {progress}% <progress value={progress} max={100} />
            </div>
          ) : (
            msg && <div className="notice">{msg}</div>
          )}
        </dialog>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
