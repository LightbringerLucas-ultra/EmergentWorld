import Phaser from 'phaser'
import { reducedMotion } from './motion'
import type { World } from '../core'
import { colors, cellSize, type C } from './draw'
import { unionName } from '../core/names'
import { conditions, readout } from './environment'
import { landscape, ocean } from './terrain'
import { atmosphere } from './sea'
import { links, relations } from './diplomacy'
import { layout, markerAt, atlasTowns, type Layer } from './markers'
import { borders } from './borders'
import { migrations, traces, traceAt, type Trace } from './migration'
import { timing, itineraries, destination, tripColor, type Itinerary, type XY } from './travel'
import { plot, pinAt, showPins } from './convoy'

import { detailTerrain } from './detail'
import { continentCover, releaseSeason, seasonArt, seasonFrame, type SeasonArt } from './seasonArt'
import { seasonalScene } from './seasonScene'
import { citizenScene, describe } from './citizenScene'
import { cityScene, cityZoom, cityRadius } from './cityScene'
import { procession } from './procession'
import { processScene } from './processScene'
import { units, type ProcessTarget } from './processData'
export type { ProcessTarget } from './processData'
import type { Focus } from './street'
import { places } from './grounds'
import { streetName } from '../core/streetPlan'
export type StreetState = {
  atlas?: '街景' | '货路'
  town: number
  focus: Focus
  moving?: string
  companions?: number[]
  driver?: number
  parcel?: number
  hint?: string
}
export type { Layer } from './markers'

import { productionSites } from './lineArt'
import { findLine, sitePoint } from './lineSite'
import { resourceScene } from './resourceScene'
import { worldClock } from './worldClock'
import { cast, episodes, workKey, type Episode } from '../episodes'
import { earthScene } from './earthScene'
import { hearthScene } from './hearthScene'
import { natureScene } from './natureScene'
import { civicScene } from './civicScene'
import { civicSpace, type CivicBox } from './civicLayout'
import { macroScene } from './macroScene'
import type { MacroChoice } from '../macroView'
import { highlighted, inTopic, topicColor, localLabel, concerns, type CivicChoice, type CivicEvent } from '../civicEvents'
export function mount(
  host: HTMLElement,
  w: World,
  onSelect: (id: number) => void,
  onTile: (x: number, y: number) => void,
  onTrip?: (id: number) => void,
  feedback?: {
    street: (s: StreetState | null) => void
    radar?: () => SVGSVGElement | null
    zoom: (level: number, factor: number, px: number) => void
    inspect: (id: number) => void
    episode?: (id: string) => void
    process?: (target: ProcessTarget) => void
    civic?: (choice?: CivicChoice) => void
    macro?: (choice?:MacroChoice) => void
  },
) {
  const terrain = detailTerrain(),
    climate = seasonalScene(),
    cities = cityScene(),
    residents = citizenScene(cities.plan),
    travellers = procession(),
    processes = processScene()
  let operation: ProcessTarget | null = null
  cities.sync(w)
  const publicSite = (town: World['towns'][number], site: number) =>
    cities.position(town, { site }) ?? town
  const publicLife = civicScene(publicSite)
  let civicMode: CivicChoice | undefined
  const worldLife = macroScene(publicSite,cities.plan)
  let macroMode: MacroChoice | undefined
  let macroSpot = ''
  let macroManual = false
  let macroFloor = 1
  let original: { x: number; y: number; px: number } | undefined
  let preview: { start: number; local?: number } | undefined
  let publicSpot = ''
  const plants = productionSites()
  const nature = natureScene(),
    earth = earthScene(),
    hearth = hearthScene((town, id) => cities.position(w.towns[town], { site: id }) ?? w.towns[town])
  let replay: Episode | undefined,
    lockedScene = false,
    began = performance.now(),
    pace = 5500,
    duration = 5500,
    pausedAt: number | undefined,
    frameU = 0,
    manual = false
  const stream = worldClock(),
    deposits = resourceScene()
  stream.sync(w)
  function replayClock() {
    const still = reduced.matches && !manual
    return {
      progress:
        pausedAt ??
        (still ? (replay?.kind === '作业' ? 0.5 : 1) : Math.min(1, (performance.now() - began) / duration)),
      paused: pausedAt !== undefined || still,
    }
  }
  function episodeSeek(at: number, paused = true) {
    manual = true
    began = performance.now() - at * duration
    pausedAt = paused ? at : undefined
  }
  function destinationOf(e: Episode) {
    if (e.kind === '作业')
      return {
        point:
          (w.flow?.individual && e.data.crew?.length
            ? residents.at(w, e.data.crew[0].person, frameU)
            : undefined) ??
          nature.center(w, e.data.id, frameU) ??
          w.towns[e.town],
        px: e.data.kind === '海贸' ? 90 : width > 580 ? 220 : 165,
      }
    if (e.kind === '地形') return { point: e.data, px: Math.min(width, height) / 12 }
    return hearth.center(w, e, width, height)
  }
  function replayEpisode(e?: Episode) {
    replay = e
    lockedScene = !!e
    manual = false
    duration =
      e?.kind === '作业'
        ? Math.max(8500, Math.min(50000, e.data.route.length * (e.data.kind === '海贸' ? 170 : 640)))
        : e
          ? 8500
          : pace
    began = performance.now()
    pausedAt = undefined
    if (!e) return
    frameU = w.flow ? stream.position(w) : replayClock().progress
    operation = null
    wheel = undefined
    pointer = keys = null
    following = undefined
    publish(null)
    const match = destinationOf(e)
    if (match) center(match.point, match.px)
  }
  function liveHit(x: number, y: number) {
    if (!w.living || local?.driver !== undefined) return
    const life = hearth.hit(x, y)
    if (life) return life
    const a = (w.flow || !replay || replay.kind === '作业') && nature.hit(x, y)
    if (a) return { ...a, target: workKey(w, a.target) }
    if (w.earth && earth.hit(x, y, zoomLevel() * T))
      return { target: 'earth' + w.earth.id, hue: '#fbe295', title: w.earth.power, info: '地貌变化' }
  }
  let local: StreetState | null = null,
    following: number | undefined
  let wheel: { f: number; x: number; y: number; stamp: number } | undefined
  let sentPx = 0,
    sentFactor = 0
  function publish(s: StreetState | null) {
    if (local?.driver !== undefined && s?.driver !== local.driver) release()
    local = s
    feedback?.street(s)
  }
  let T = cellSize(w.map.width)
  const density = Math.min(2, devicePixelRatio || 1)
  let layer: Layer = 'terrain'
  let pointer: { x: number; y: number } | null = null
  let pinned: number | undefined
  const clock = timing()
  let active: number | null = null
  let journeys: Itinerary[] = [],
    pins: ReturnType<typeof plot> = []
  const regions = borders(),
    drawTowns = atlasTowns()
  let migration: Trace[] = [],
    alliances: ReturnType<typeof links> = []
  let markers: ReturnType<typeof layout> = []
  let width = host.clientWidth || 1,
    height = host.clientHeight || 1
  let cx = (w.map.width * T) / 2,
    cy = (w.map.height * T) / 2,
    factor = 1
  let selected: number | null = null
  let selectedTile: [number, number] | null = null
  const reduced = reducedMotion()
  let stopped = false,
    dirty = true
  let air = atmosphere(w)
  // px is CSS pixels per world cell, independent of screen density.
  function bounds(world: World) {
    const { width: W, height: H, tiles } = world.map
    // Omit open ocean from the frame but leave space around the outermost
    // shores and settlement edges. Inland camera bounds stay world based.
    let x = W * 0.55,
      y = H * 0.55
    for (let i = 0; i < tiles.length; i++) {
      if (tiles[i] < 2) continue
      x = Math.max(x, Math.abs(((i % W) + 0.5) * 2 - W) + 21)
      y = Math.max(y, Math.abs((Math.floor(i / W) + 0.5) * 2 - H) + 21)
    }
    return { x, y }
  }
  let span = bounds(w)
  const fit = () => Math.min(width / span.x, height / span.y) * 0.94
  const limit = () => 700 / fit()
  const zoomFloor = () => macroMode ? macroFloor : 1
  const zoomLevel = () => (fit() * factor) / T
  const point = (x: number, y: number) => ({
    x: width / 2 + ((x + 0.5) * T - cx) * zoomLevel(),
    y: height / 2 + ((y + 0.5) * T - cy) * zoomLevel(),
  })
  function constrain() {
    const bound = (p: number, n: number) => {
      // Allow some ocean in the margins to keep the pointer fixed as the camera
      // zooms in from letterboxed overview, even on ultrawide displays.
      // The focal point in a thematic view is the middle of the visible
      // region, offset from the canvas centre by the inspector.
      if (macroMode) return Math.max(-n*T/4, Math.min(p, n*T*1.25))
      const inset = Math.max(0, ((n * T) / 2) * (2 / factor - 1))
      return Math.max(inset, Math.min(p, n * T - inset))
    }
    cx = bound(cx, w.map.width)
    cy = bound(cy, w.map.height)
  }
  function reset() {
    if (macroMode) {
      macroMode = original = undefined
      worldLife.clear()
      feedback?.macro?.()
    }
    if (civicMode) {
      civicMode = original = preview = undefined
      feedback?.civic?.()
    }
    lockedScene = false
    operation = null
    keys = null
    wheel = undefined
    following = undefined
    if (local) publish(null)
    pointer = null
    pinned = undefined
    refresh()
    factor = 1
    cx = (w.map.width * T) / 2
    cy = (w.map.height * T) / 2
  }
  function frame(points: XY[]) {
    wheel = undefined
    following = undefined
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y)
    const a = Math.min(...xs),
      b = Math.max(...xs),
      c = Math.min(...ys),
      d = Math.max(...ys)
    factor = 1
    const step = zoomLevel() * T
    factor = Math.max(
      1,
      Math.min(
        18 / step,
        (width - 90) / (step * (b - a + 15)),
        Math.max(95, height - 190) / (step * (d - c + 15)),
      ),
    )
    cx = (T * (a + b + 1)) / 2
    cy = (T * (c + d + 1)) / 2
    constrain()
  }
  function track(id: number | null) {
    if (active === id) return
    active = id
    if (id === null) {
      following = undefined
      return
    }
    lockedScene = false
    operation = null
    layer = 'migration'
    pointer = null
    pinned = undefined
    refresh()
    const trip = journeys.find((t) => t.trip.id === id)
    if (trip) frame(trip.points)
  }
  function focus(id: number, moveId?: number) {
    lockedScene = false
    operation = null
    const target = w.towns[id]
    if (!target) return
    pointer = null
    pinned = undefined
    if (moveId !== undefined) {
      layer = 'migration'
      pinned = moveId
      selected = id
      refresh()
      const route = migration.find((m) => m.move.id === moveId)?.points
      if (route) {
        frame(route)
        return
      }
      pinned = undefined
    }
    wheel = undefined
    following = undefined
    factor = Math.max(3, Math.min(7, factor))
    cx = (target.x + 0.5) * T
    cy = (target.y + 0.5) * T
    constrain()
  }
  function refresh() {
    if (layer === 'diplomacy') alliances = links(w, selected)
    if (layer === 'migration') {
      const previous = journeys.find((t) => t.trip.id === active)
      journeys = itineraries(w)
      const current = journeys.find((t) => t.trip.id === active)
      if (previous && !current) pinned = w.moves.find((m) => m.departure === active)?.id
      if (previous && current && previous.trip.route.at(-1) !== current.trip.route.at(-1))
        frame(current.points)
      migration = traces(w, selected, pinned)
    } else {
      pins = []
      journeys = itineraries(w)
    }
  }
  function layers(mode: Layer) {
    if (layer === mode) return
    layer = mode
    pinned = undefined
    pointer = null
    refresh()
  }
  function scale(next: number, x = width / 2, y = height / 2) {
    const before = zoomLevel()
    factor = Math.max(zoomFloor(), Math.min(limit(), next))
    cx += (x - width / 2) * (1 / before - 1 / zoomLevel())
    cy += (y - height / 2) * (1 / before - 1 / zoomLevel())
    constrain()
  }
  function zoom(delta: number, x = width / 2, y = height / 2) {
    if (macroMode) macroManual=true
    keys = null
    const f = Math.max(zoomFloor(), Math.min(limit(), (wheel?.f ?? factor) * 1.48 ** delta))
    if (reduced.matches) {
      wheel = undefined
      scale(f, x, y)
    } else wheel = { f, x, y, stamp: performance.now() }
  }
  function center(q: XY, px?: number) {
    keys = null
    if (px !== undefined) pointer = null
    if (px !== undefined) {
      factor = Math.max(zoomFloor(), Math.min(700, px) / fit())
      wheel = undefined
    }
    cx = (q.x + 0.5) * T
    cy = (q.y + 0.5) * T
    constrain()
  }
  function focusMacro(force = true) {
    if (!macroMode || !w.macro) return
    if (force) macroManual=false
    else if(macroManual || wheel || pinch) return
    const view = worldLife.camera(w,macroMode,width,height,w.flow?.phase ?? 0)
    if (!force && view.key===macroSpot && !view.trip) return
    macroSpot=view.key
    const px = Math.max(.28, view.px)
    macroFloor = Math.min(1, px / fit())
    const a={x:view.p.x+(width/2-view.safeX)/px,y:view.p.y+(height/2-view.safeY)/px}
    center(a,px)
    cx=(a.x+.5)*T
    cy=(a.y+.5)*T
  }
  function macro(choice?:MacroChoice) {
    if(!choice) {
      macroMode=undefined
      macroSpot=''
      if(original) {
        center(original,original.px)
        original=undefined
      }
      worldLife.clear()
      return
    }
    if(!w.macro)return
    if(!macroMode){
      original={x:cx/T-.5,y:cy/T-.5,px:zoomLevel()*T}
      if(local)publish(null)
      lockedScene=false
      following=undefined
      delete canvas.dataset.follow
      delete canvas.dataset.location
      delete canvas.dataset.clock
      operation=null
      replay=undefined
      pinned=undefined
      active=null
      publicLife.clear()
    }
    macroMode=choice
    focusMacro()
  }
  function selectMacro(x:number,y:number) {
    const id=worldLife.hit(x,y)
    if(id===undefined||!macroMode)return
    const close=id===macroMode.town&&macroMode.topic!=='总览'&&macroMode.topic!=='邦交'
    feedback?.macro?.({...macroMode,town:id,key:undefined,folded:false,close,point:undefined,mine:undefined,tracking:undefined})
  }
  function focusCivic() {
    if (!civicMode) return
    const area = civicSpace(width, height)
    const target = highlighted(inTopic(publicLife.events(w), civicMode.topic), civicMode)
    const safeX = area.x + area.w/2, safeY = area.y + area.h/2
    let a: XY, px: number
    if (civicMode.level === '城内' && target) {
      const id = civicMode.town ?? target.town
      const t = w.towns[id]
      const sites = [2, 4, 5, 8, 10].map(i => publicSite(t,i))
      const left = Math.min(...sites.map(p=>p.x)), right = Math.max(...sites.map(p=>p.x))
      const top = Math.min(...sites.map(p=>p.y)), bottom = Math.max(...sites.map(p=>p.y))
      a = { x:(left+right)/2, y:(top+bottom)/2 }
      px = Math.max(33, Math.min(120, (area.w-62)/(right-left+2), (area.h-36)/(bottom-top+1.8)))
      publicSpot = 'town/'+id
    } else if (civicMode.level === '现场' && target) {
      const id = civicMode.town !== undefined && concerns(target, civicMode.town) ? civicMode.town : target.town
      const spot = publicSite(w.towns[id], target.site)
      a = { x: spot.x, y: spot.y + .17 }
      px = Math.min(380, area.w*.71, area.h*.76)
      publicSpot = target.key + '/' + id + '/' + spot.x + '/' + spot.y
    } else {
      const towns = w.towns.filter(t=>t.pop)
      const xs=(towns.length?towns:w.towns).map(t=>t.x), ys=(towns.length?towns:w.towns).map(t=>t.y)
      const left=Math.min(...xs), right=Math.max(...xs), top=Math.min(...ys), bottom=Math.max(...ys)
      a = { x:(left+right)/2,y:(top+bottom)/2 }
      px = Math.min(12,Math.max(68,area.w-Math.min(155,area.w*.27))/(right-left+10),
        Math.max(80,area.h-Math.min(124,area.h*.4))/(bottom-top+9))
      publicSpot = 'all/'+towns.length
    }
    px=Math.max(fit(),px)
    center({ x:a.x + (width/2-safeX)/px, y:a.y + (height/2-safeY)/px },px)
    // At overview zoom a right-hand or bottom inspector may cover ocean.
    // Permit that padding so the inhabited region stays in the usable area.
    if (civicMode.level === '全境' || !target) {
      cx = (a.x+.5+(width/2-safeX)/px)*T
      cy = (a.y+.5+(height/2-safeY)/px)*T
    }
  }
  function civic(choice?: CivicChoice) {
    preview = undefined
    if (!choice) {
      civicMode = undefined
      if (original) {
        center(original, original.px)
        original = undefined
      }
      publicLife.clear()
      return
    }
    if (!w.flow) return
    if (!civicMode) {
      original={ x:cx/T-.5,y:cy/T-.5,px:zoomLevel()*T }
      if (local) publish(null)
      lockedScene=false
      following=undefined
      delete canvas.dataset.follow
      delete canvas.dataset.location
      delete canvas.dataset.clock
      operation=null
      replay=undefined
      pinned=undefined
      active=null
    }
    civicMode=choice
    focusCivic()
  }
  function playCivic(fraction?:number) {
    if (!civicMode) return
    preview={start:performance.now(),local:fraction}
    holdKey=''
  }
  function headline(t:World['towns'][number]) {
    if (!w.flow || macroMode || civicMode || layer!=='terrain' || replay || operation || active!==null || following!==undefined) return
    const e=publicLife.events(w).find(x=>concerns(x,t.id) && (x.state==='active' ||
      (x.rank>=49 && (w.tick-x.tick)*24+frameU-x.phase<24)))
    if (e) return { tag:localLabel(e,t.id), tint:topicColor[e.topic], event:e }
  }
  function publicAt(x:number,y:number) {
    const hit=publicLife.hit(x,y)
    if(hit) return hit
    if (civicMode || !w.flow) return
    const m=markerAt(markers,x,y)
    if(m?.label && m.note && x>=m.label.x+20+m.t.name.length*13 && y>=m.label.y && y<=m.label.y+m.label.h)
      return { town:m.t.id, item:m.note.event }
  }
  function seePublic(e:CivicEvent, town:number) {
    feedback?.civic?.({topic:civicMode?.topic??'全部',key:e.key,town,
      level:civicMode?.level==='全境'?'城内':'现场'})
  }
  function enter(id: number, f: Focus = null, parcel?: number, go = true) {
    const town = w.towns[id]
    if (!town) return
    if (w.flow?.individual && local?.driver === undefined && f && 'person' in f) {
      startFollow(f.person)
      return
    }
    if (f && 'person' in f && locateProcess(f.person)) return
    lockedScene = false
    operation = null
    following = undefined
    const driver = local?.town === id ? local.driver : undefined
    if (go && driver === undefined)
      center(
        (f && cities.position(town, f, parcel)) || town,
        f ? Math.max(zoomLevel() * T, cityZoom(town) * 1.5) : cityZoom(town),
      )
    // Keep the person clear of the inspector on compact viewports.
    if (f && width < 500 && driver === undefined) {
      const place = cities.position(town, f, parcel)
      if (place) {
        center(place, Math.max(zoomLevel() * T, cityZoom(town) * 1.35))
        cx += (width * 0.22) / zoomLevel()
      }
    }
    selected = id
    onSelect(id)
    publish({ town: id, focus: f, parcel, driver })
  }
  function streets(id:number, atlas?:StreetState['atlas']) {
    const t=w.towns[id]
    if(!t || !w.industry.cities[id]?.urban) return
    if(!atlas) {enter(id);return}
    const already=local?.town===id && local.atlas
    if(!already) {
      enter(id,null,undefined,false)
      const small=width<560
      const scale=Math.min(190, (width-(small?12:237))/5.65, (height-(small?200:82))/4.4)
      const px=Math.max(42,scale)
      center({x:t.x-(small?0:111/px), y:t.y+(small?Math.min(1.5,88/px):0)},px)
    }
    publish({town:id,focus:null,atlas})
  }
  function look(f: Focus) {
    if (!local) return
    if (f) enter(local.town, f)
    else {
      following = undefined
      publish({
        ...local,
        moving: undefined,
        companions: undefined,
        focus: null,
        parcel: undefined,
        hint: '',
      })
    }
    canvas.focus({ preventScroll: true })
  }
  function possess(id?: number) {
    if (!local) return
    if (id !== undefined) {
      const town = w.towns[local.town]
      center(cities.position(town, { person: id }) ?? town, Math.max(T * zoomLevel(), cityZoom(town) * 1.5))
    }
    following = undefined
    publish({ ...local, focus: null, moving: undefined, parcel: undefined, driver: id, hint: '' })
    canvas.focus({ preventScroll: true })
  }
  function nearby() {
    if (!local) return
    const target = cities.interact(
      w.towns[local.town],
      w.flow?.individual ? (id) => residents.at(w, id, frameU) : undefined,
    )
    publish({ ...local, focus: target ?? null, parcel: undefined, hint: target ? '' : '再靠近一点' })
  }
  function release() {
    for (const k of 'wasd') cities.key(k, false)
  }
  function currentAt(id: number, u = frameU) {
    const time = 1 + ((w.tick - 1) * 24 + u) * 0.65
    const basic = residents.at(w, id, u)
    if (basic) return basic
    const trip = w.trips.find((r) => r.people.some((p) => p.id === id))
    if (trip) {
      const at = travellers.follow(w, id, time)
      if (at)
        return {
          ...at,
          p: trip.people.find((p) => p.id === id)!,
          town: trip.from,
          label: '迁徙 · ' + trip.mode,
        }
    }
    const unit = units(w).find((v) => v.members.some((p) => p.id === id))
    const pos = unit && processes.personAt(w, id, time)
    if (unit && pos)
      return { ...pos, p: unit.members.find((p) => p.id === id)!, town: unit.target.town, label: unit.title }
  }
  function startFollow(id: number, companions?: number[]) {
    frameU = stream.position(w)
    frameTime = 1 + ((w.tick - 1) * 24 + frameU) * 0.65
    const match = currentAt(id)
    if (!match) return false
    const peers = companions ?? (local?.companions?.includes(id) ? local.companions : undefined)
    operation = null
    replay = undefined
    lockedScene = false
    active = null
    pointer = null
    pinned = undefined
    following = id
    selected = match.town
    onSelect(selected)
    publish({ town: selected, focus: { person: id }, moving: match.label, companions: peers })
    center(match, Math.max(zoomLevel() * T, cityZoom(w.towns[selected]) * 1.6))
    return true
  }
  function locate(id: number) {
    if (w.flow?.individual && startFollow(id)) return
    if (locateProcess(id)) return
    const town = w.towns.find((t) => t.people.alive.some((p) => p.id === id))
    if (town) {
      if (local?.driver !== undefined) possess()
      enter(town.id, { person: id })
      return
    }
    const r = w.trips.find((r) => r.people.some((p) => p.id === id))
    if (r) {
      if (local) publish(null)
      onTrip?.(r.id)
      track(r.id)
      const at = travellers.position(w, id)
      following = id
      if (at) center(at, 225)
    }
  }
  function locateProcess(id: number) {
    const u = units(w).find((row) => row.members.some((person) => person.id === id))
    if (!u) return false
    followProcess(u.target)
    feedback?.process?.(u.target)
    return true
  }
  function followProcess(target: ProcessTarget | null) {
    lockedScene = false
    operation = null
    if (!target) return
    if (target.kind === 'production') {
      const line = findLine(w,target)
      if (!line) return
      pointer=null
      pinned=undefined
      following=undefined
      if (local) publish(null)
      operation=target
      center(sitePoint(line,w.map.width), Math.min(width * 0.48, 160))
      return
    }
    const match = processes.center(
      w,
      target,
      w.flow?.individual ? frameTime : reduced.matches ? 0 : performance.now() / 1000,
    )
    if (!match) return
    pointer = null
    pinned = undefined
    following = undefined
    if (local) publish(null)
    operation = match.u.target
    const scale =
      target.kind === 'army' ? Math.min(width * 0.42, height * 0.33, 190) : Math.min(width * 0.48, 190)
    center(match.q, target.kind === 'construction' ? 145 : scale)
  }
  let land: HTMLCanvasElement | undefined, thumb: string | undefined
  let mantle: SeasonArt | undefined
  function radar(px: number) {
    const root = feedback?.radar?.()
    if (!root || !land) return
    const area = root.lastElementChild!,
      img = root.firstElementChild!
    if (!thumb || !img.hasAttribute('href')) {
      if (!thumb) {
        const tiny = document.createElement('canvas')
        tiny.width = 256
        tiny.height = 256
        tiny.getContext('2d')!.drawImage(land, 0, 0, 256, 256)
        thumb = tiny.toDataURL()
      }
      img.setAttribute('href', thumb)
    }
    const dx = Math.max(12, width / px),
      dy = Math.max(12, height / px)
    area.setAttribute('x', String(cx / T - dx / 2))
    area.setAttribute('y', String(cy / T - dy / 2))
    area.setAttribute('width', String(dx))
    area.setAttribute('height', String(dy))
  }
  let frameTime = 0
  // Limit travel on screen at close zoom while keeping world time and every
  // sprite on the same clock. Evaluate halfway too, for turns in the route.
  function followBound(a: number, b: number) {
    const id =
      following ?? (replay?.kind === '作业' && lockedScene ? replay.data.crew?.[0]?.person : undefined)
    if (id === undefined) return b
    const start = currentAt(id, a)
    if (!start) return b
    const limit = Math.max(26, Math.min(width, height) * 0.068) / (zoomLevel() * T)
    for (let i = 0; i < 5; i++) {
      const middle = currentAt(id, (a + b) / 2),
        end = currentAt(id, b)
      if (!middle || !end) break
      const dist =
        Math.hypot(middle.x - start.x, middle.y - start.y) + Math.hypot(middle.x - end.x, middle.y - end.y)
      if (dist <= limit) break
      b = a + (b - a) * Math.max(0.15, (0.96 * limit) / dist)
    }
    return b
  }
  function camera() {
    if (w.flow?.individual && !document.hidden)
      stream.frame(w, !w.flow.personal && (following !== undefined || lockedScene) ? followBound : undefined)
    frameU = w.flow ? stream.position(w) : replayClock().progress
    frameTime = w.flow
      ? 1 + ((w.tick - 1) * 24 + frameU) * 0.65
      : reduced.matches
        ? 0
        : performance.now() / 1000
    if (wheel) {
      const { x, y, f, stamp } = wheel,
        now = performance.now()
      const end = Math.abs(f / factor - 1) < 0.006 || reduced.matches
      scale(end ? f : factor * (f / factor) ** (1 - Math.exp(-Math.max(1, now - stamp) / 60)), x, y)
      wheel.stamp = now
      if (end) wheel = undefined
    }
    const px = zoomLevel() * T
    if (px !== sentPx || factor !== sentFactor) {
      sentPx = px
      sentFactor = factor
      feedback?.zoom(Math.log(Math.max(1, factor)) / Math.log(limit()), factor, px)
    }
    if (macroMode) {
      if (macroMode.close && macroSpot.includes('/trip/') && !macroManual && !drag && !wheel && !pinch) {
        const view=worldLife.camera(w,macroMode,width,height,frameU)
        if (view.trip) {
          factor=Math.max(1,view.px/fit())
          cx=(view.p.x+.5+(width/2-view.safeX)/view.px)*T
          cy=(view.p.y+.5+(height/2-view.safeY)/view.px)*T
        }
      }
      return
    }
    if (civicMode) {
      radar(px)
      return
    }
    if (lockedScene && replay && !drag) {
      const match = destinationOf(replay)
      if (match) center(match.point)
    }
    if (operation?.kind === 'production' && !drag) {
      const line = findLine(w,operation)
      if (line && px>=18) center(sitePoint(line,w.map.width))
      else operation=null
    } else if (operation && !drag) {
      const match = processes.center(w, operation, frameTime)
      if (match && px >= 18) {
        operation = match.u.target
        center(match.q)
      } else operation = null
    }
    if (w.flow?.individual && following !== undefined) {
      const id = following,
        match = currentAt(id)
      if (match && px >= 22) {
        if (!drag) center(match)
        if (match.town !== local?.town || local.moving !== match.label) {
          if (selected !== match.town) {
            selected = match.town
            onSelect(selected)
          }
          publish({
            town: match.town,
            focus: { person: id },
            moving: match.label,
            companions: local?.companions,
          })
        }
        canvas.dataset.follow = String(id)
        canvas.dataset.location = match.x.toFixed(5) + ',' + match.y.toFixed(5)
        canvas.dataset.clock = String((w.tick - 1) * 24 + frameU)
        radar(px)
        return
      }
      following = undefined
    }
    if (canvas.dataset.follow) {
      delete canvas.dataset.follow
      delete canvas.dataset.location
      delete canvas.dataset.clock
    }
    if (local?.moving && following === undefined) publish(null)
    if (following !== undefined) {
      const q = travellers.follow(w, following, frameTime)
      if (q && px > 30) center(q)
      else {
        const id = following
        following = undefined
        if (!q && px > 30) locate(id)
      }
    }
    if (local?.driver !== undefined && px >= 35) {
      const q = cities.position(w.towns[local.town], { person: local.driver })
      if (q && !drag) {
        center(q)
        if (width < 500 && local.focus) cx += (width * 0.22) / zoomLevel()
      }
    }
    radar(px)
    const q = geo(width / 2, height / 2)
    const town =
      px < (local ? 34 : 39) || following !== undefined || operation || lockedScene
        ? undefined
        : w.towns.find((t) => Math.max(Math.abs(t.x - q.x), Math.abs(t.y - q.y)) <= cityRadius(t) + 1)
    if (town?.id !== local?.town) {
      if (town && active === null) {
        selected = town.id
        onSelect(town.id)
      }
      publish(town ? { town: town.id, focus: null } : null)
    }
  }
  function update(world: World, id: number | null, tile: [number, number] | null = null) {
    if (w !== world) preview = undefined
    stream.sync(world)
    if (world.flow && replay && world !== w) {
      replay = episodes(world).find((e) => e.key === replay?.key)
      if (!replay) lockedScene = false
    }
    if (
      !world.flow &&
      (world.tick !== w.tick || w.seed !== world.seed || (w !== world && replay?.key.startsWith('extra')))
    ) {
      replay = replay?.kind === '地形' ? episodes(world).find((a) => a.key === replay?.key) : undefined
      if (!replay) lockedScene = false
      duration = pace
      began = performance.now()
      pausedAt = undefined
      manual = false
    }
    if (world.map !== w.map || world.seed !== w.seed || world.towns.length !== w.towns.length) {
      const same = w.map.width === world.map.width && w.seed === world.seed
      const keep = zoomLevel() * T
      span = bounds(world)
      if (factor > 1 && same) factor = Math.max(1, keep / fit())
      T = cellSize(world.map.width)
      dirty = true
      air = atmosphere(world)
      w = world
      if (!same) reset()
    }
    w = world
    cities.sync(w)
    if (macroMode && !drag) focusMacro(false)
    if (civicMode && !drag) {
      const target = highlighted(inTopic(publicLife.events(w), civicMode.topic), civicMode)
      if (civicMode.level === '城内' && target) {
        if (publicSpot !== 'town/'+(civicMode.town ?? target.town)) focusCivic()
      } else if (civicMode.level === '现场' && target) {
        const town=civicMode.town!==undefined && concerns(target,civicMode.town) ? civicMode.town : target.town
        const spot=publicSite(w.towns[town],target.site)
        if (publicSpot !== target.key+'/'+town+'/'+spot.x+'/'+spot.y) focusCivic()
      } else if (publicSpot !== 'all/'+w.towns.filter(t=>t.pop).length) focusCivic()
    }
    if (local && !w.towns[local.town]) publish(null)
    const driver = local?.driver,
      watched = local?.focus && 'person' in local.focus ? local.focus.person : undefined
    if (local && !local.moving && (driver !== undefined || watched !== undefined)) {
      const away = units(w).find((row) => row.members.some((p) => p.id === (driver ?? watched)))
      if (away) publish({ ...local, focus: null, driver: undefined, hint: '居民已随队出发，可在地图追踪' })
    }
    if (local?.driver !== undefined && !w.towns[local.town].people.alive.some((p) => p.id === local!.driver))
      publish({ ...local, driver: undefined, hint: '居民已离开，附身结束' })
    if (!civicMode && !macroMode && id !== selected && id !== null) {
      pinned = undefined
      const town = w.towns.find((t) => t.id === id)
      if (town) {
        const { x, y } = point(town.x, town.y)
        if (x < 38 || x > width - 38 || y < 50 || y > height - 42) {
          cx = (town.x + 0.5) * T
          cy = (town.y + 0.5) * T
          constrain()
        }
      }
    }
    selected = id
    selectedTile = tile
    refresh()
  }
  function geo(x: number, y: number) {
    return {
      x: (cx + (x - width / 2) / zoomLevel()) / T - 0.5,
      y: (cy + (y - height / 2) / zoomLevel()) / T - 0.5,
    }
  }
  function lineAt(x: number, y: number) {
    if (layer !== 'migration' || T * zoomLevel() > 30) return
    const pos = geo(x, y)
    return traceAt(migration, pos.x, pos.y, 8 / (T * zoomLevel()))
  }
  function partyAt(x: number, y: number) {
    if (T * zoomLevel() > 30) return
    const candidate = pinAt(pins, { x, y }, layer === 'migration')
    if (candidate) return candidate.trip
    if (layer !== 'migration') return
    if (markerAt(markers, x, y)) return
    const p = geo(x, y)
    return traceAt(journeys, p.x, p.y, 7 / (T * zoomLevel()))?.trip
  }
  function tooltip(c: C, anchor: { x: number; y: number }, color: string, ...lines: string[]) {
    c.save()
    c.font = '600 13px "Microsoft YaHei", sans-serif'
    const span = Math.min(width - 12, 20 + Math.max(...lines.map((line) => c.measureText(line).width)))
    const h = lines.length * 19 + 10
    const x = Math.max(6, Math.min(width - span - 6, anchor.x - span / 2))
    const y = anchor.y - h - 20 > 54 ? anchor.y - h - 20 : Math.min(height - h - 6, anchor.y + 18)
    c.fillStyle = '#111f31f5'
    c.strokeStyle = color
    c.lineWidth = 1
    c.beginPath()
    c.roundRect(x, y, span, h, 6)
    c.fill()
    c.stroke()
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    lines.forEach((line, i) => {
      c.fillStyle = i ? '#e9eef2' : color
      c.fillText(line, x + span / 2, y + 15 + i * 19, span - 14)
    })
    c.restore()
  }
  // Keep a stable frame while paused. UI navigation invalidates it; the
  // terrain baker must finish before any frame can be pinned.
  const still = document.createElement('canvas')
  let holdKey = '',
    holdWorld: World | undefined
  function paint() {
    if (stopped) return
    const motion = preview ? preview.local ?? Math.min(1, (performance.now()-preview.start)/3800) : undefined
    const c = game.canvas.getContext('2d')!
    const pin =
      w.flow && stream.paused() && !wheel && !drag && !(replay?.kind === '地形' && frameU < 5)
        ? JSON.stringify([
            cx,
            cy,
            width,
            height,
            factor,
            layer,
            selected,
            selectedTile,
            pointer,
            keys,
            local,
            operation,
            active,
            pinned,
            following,
            lockedScene,
            replay?.key,
            civicMode,
            macroMode,
            motion,
            frameU,
            canvas.matches(':focus-visible'),
          ])
        : ''
    if (pin && pin === holdKey && holdWorld === w) {
      c.save()
      c.resetTransform()
      c.globalAlpha = 1
      c.globalCompositeOperation = 'copy'
      c.drawImage(still, 0, 0)
      c.restore()
      return
    }
    holdKey = ''
    holdWorld = undefined
    const t = frameTime,
      z = zoomLevel()
    c.save()
    c.imageSmoothingEnabled = false
    c.setTransform(
      density * z,
      0,
      0,
      density * z,
      (width / 2 - cx * z) * density,
      (height / 2 - cy * z) * density,
    )
    const px = z * T
    const season = seasonFrame(w, frameU)
    if (season && px < 35 && land) {
      mantle ??= seasonArt(land, true, 768)
      continentCover(c, mantle, season, w.map.width, w.map.height, T)
    }
    if (px < 40) air(c, t)
    c.save()
    c.setTransform(density, 0, 0, density, 0, 0)
    const unpaved = replay?.kind === '地形'
    const natural = unpaved ? { ...w, towns: [] } : w
    terrain.draw(c, natural, point, px, width, height, t, season)
    if (season) climate.surface(c, w, point, px, width, height, season)
    deposits.draw(c, w, point, px, width, height, season)
    earth.draw(
      c,
      natural,
      point,
      px,
      width,
      height,
      w.flow ? Math.min(1, frameU / 5) : replay && replay.kind !== '地形' ? 1 : frameU,
      replay?.kind === '地形',
    )
    c.restore()
    const eco = !macroMode && !civicMode && layer === 'ecology'
    const publicBorders = (civicMode?.topic === '城邦' || macroMode?.topic === '邦交') && px < 32
    const areas = eco || publicBorders || !civicMode && layer === 'territory' ? regions(w, selected, eco) : undefined
    c.globalAlpha = Math.max(0, Math.min(1, (50 - px) / 22))
    if ((publicBorders || !civicMode && layer !== 'terrain') && c.globalAlpha > 0) {
      c.fillStyle = areas ? '#13213967' : '#14243b47'
      c.fillRect(cx - width / (2 * z), cy - height / (2 * z), width / z, height / z)
    }
    if (areas && c.globalAlpha > 0) c.drawImage(areas.map, 0, 0)
    c.globalAlpha = 1
    c.setTransform(density, 0, 0, density, 0, 0)
    const macroArt = w.macro && !civicMode && !replay && !operation && layer === 'terrain'
    if (macroArt) worldLife.paths(c, w, point, px, width, height, macroMode, reduced.matches ? w.flow?.phase : frameU)
    if (!civicMode && layer === 'diplomacy' && px < 32) relations(c, alliances, point, t)
    const saved = layer === 'migration' ? migration.find((s) => s.move.id === pinned) : undefined
    const engaged = journeys.find((t) => t.trip.id === active)?.trip
    markers =
      px > 32 || civicMode || macroMode
        ? []
        : layout(
            w,
            point,
            z,
            width,
            height,
            layer,
            selected,
            saved ? [saved.move.from, saved.move.to] : engaged ? [engaged.from, engaged.to] : [],
            (town) => cityRadius(town) * px,
            headline,
          )
    const hover = pointer && !drag ? markerAt(markers, pointer.x, pointer.y) : undefined
    const tracing =
      pointer && !drag && !hover && !partyAt(pointer.x, pointer.y) ? lineAt(pointer.x, pointer.y) : undefined
    const detail = tracing ?? saved
    if (!civicMode && !macroMode && px <= 30 && (layer === 'migration' || journeys.length)) {
      if (layer === 'migration') migrations(c, migration, point, t, detail, journeys.length ? 0.46 : 1)
      const obstacles = markers.flatMap((m) => (m.label ? [m.body, m.label] : [m.body]))
      pins = plot(c, clock(journeys, t, w), active, point, width, height, obstacles, layer === 'migration')
    } else pins = []
    const watched =
      local?.driver ?? (local?.focus && 'person' in local.focus ? local.focus.person : undefined)
    const livingFocus =
      watched !== undefined ||
      (w.flow?.individual && (!replay || replay.kind === '作业' || replay.kind === '地形'))
        ? 'skip'
        : w.flow && replay?.kind === '作业'
          ? undefined
          : replay?.key
    const lock = new Set<number>()
    if (w.living && (replay || (px >= 65 && (w.flow || frameU < 1))))
      for (const { e } of hearth.sync(w, livingFocus)) for (const id of cast(e)) lock.add(id)
    const hidden = new Set(lock)
    if (watched !== undefined) lock.add(watched)
    const work = w.living && (w.flow || !replay || replay.kind === '作业')
    if (work && !w.flow?.individual) for (const id of nature.away(w, frameU, lock)) hidden.add(id)
    cities.draw(
      c,
      w,
      point,
      px,
      width,
      height,
      t,
      local?.town ?? selected,
      local?.focus ?? null,
      local?.driver,
      local?.parcel,
      hidden,
      unpaved,
      frameU,
      season,
      local?.atlas==='货路',
    )
    plants.draw(c,w,point,px,width,height,frameU,operation,unpaved ? undefined : reduced.matches ? 0 : t)
    const detailedMine = w.macro && !unpaved ? worldLife.street(c, w, point, px, width, height,
      reduced.matches ? 0 : t, reduced.matches ? w.flow?.phase : frameU,macroMode) : undefined
    travellers.draw(c, w, point, px, width, height, t, active, following)
    if (selectedTile && !local && !civicMode && !macroMode) {
      const { x, y } = point(...selectedTile)
      const d = Math.max(10, z * T)
      c.strokeStyle = '#17273d'
      c.lineWidth = 5
      c.strokeRect(x - d / 2, y - d / 2, d, d)
      c.strokeStyle = '#fff4b2'
      c.lineWidth = 2
      c.strokeRect(x - d / 2, y - d / 2, d, d)
    }
    // The ordinary map shares its labels with deliveries and ongoing work.
    // Draw the transfer beneath them. The dedicated atlas lays out its own
    // labels around the route, and street props belong above the scenery.
    const underLabels = !macroMode && !civicMode && px < 32
    const drawPublic = (reserved: CivicBox[]) =>
      publicLife.draw(
        c, w, point, px, width, height, frameU, reduced.matches || stream.paused(),
        civicMode, motion, reserved,
        !!(lockedScene || operation || local?.focus || local?.atlas || local?.driver !== undefined ||
          following !== undefined || layer !== 'terrain' || active !== null),
      )
    if (underLabels) drawPublic([])
    drawTowns(c, markers, t, true)
    showPins(c, pins, t)
    const reserved = w.progressive
      ? markers.flatMap((m) => (m.label ? [m.label] : [])).concat(pins.map((v) => v.box))
      : []
    if (!macroMode && !civicMode) processes.draw(
      c,
      w,
      point,
      px,
      width,
      height,
      t,
      operation,
      reserved,
      !lockedScene && !local?.focus && local?.driver === undefined,
    )
    if (work && ((!macroMode && !civicMode) || px>=32))
      nature.draw(
        c,
        w,
        point,
        px,
        width,
        height,
        frameU,
        replay?.kind === '作业' ? replay.data.id : null,
        reserved,
        lock,
        detailedMine,
      )
    const followed = residents.draw(
      c,
      w,
      point,
      px,
      width,
      height,
      t,
      frameU,
      hidden,
      local?.driver,
      following,
    )
    if (following !== undefined && w.flow?.individual) {
      const pos = followed ?? currentAt(following)
      if (pos) {
        const q = followed ?? point(pos.x, pos.y)
        const extent = Math.max(10, followed ? followed.size * 10 : px * 0.13)
        c.beginPath()
        c.ellipse(q.x, q.y + extent * 0.76, extent * 0.81, extent * 0.28, 0, 0, Math.PI * 2)
        c.strokeStyle = '#23383e'
        c.lineWidth = 4
        c.stroke()
        c.strokeStyle = '#ffe895'
        c.lineWidth = 2
        c.stroke()
        c.beginPath()
        c.moveTo(q.x - 6, q.y - extent - 10)
        c.lineTo(q.x + 6, q.y - extent - 10)
        c.lineTo(q.x, q.y - extent - 3)
        c.fillStyle = '#ffe895'
        c.closePath()
        c.fill()
      }
    }
    hearth.draw(c, w, point, px, width, height, frameU, livingFocus)
    if (season) climate.sky(c, w, point, px, width, height, season, reduced.matches)
    if (macroArt) worldLife.fronts(c,w,point,px,width,height,reduced.matches?0:t,macroMode,frameU)
    if (!underLabels && !macroMode) drawPublic(reserved)
    if (keys && canvas.matches(':focus-visible') && !local) {
      const p = cursor()
      const { x, y } = point(p.x, p.y)
      const d = Math.max(10, T * z)
      for (const i of [4, 2]) {
        c.strokeStyle = i === 4 ? '#152338' : '#ffde89'
        c.lineWidth = i
        c.strokeRect(x - d / 2, y - d / 2, d, d)
      }
      const msg = 'WASD 平移 · 回车查看 (' + p.x + ', ' + p.y + ')'
      c.font = '12px sans-serif'
      c.textAlign = 'center'
      c.fillStyle = '#192c3f'
      c.fillRect(width / 2 - 106, height - 71, 212, 23)
      c.fillStyle = '#f9dfa1'
      c.fillText(msg, width / 2, height - 56)
    }
    const party = pointer && !drag ? partyAt(pointer.x, pointer.y) : undefined
    const target = pointer && !drag && px >= 30 ? cities.hit(pointer.x, pointer.y) : undefined
    const travelling = pointer && !drag ? travellers.hit(pointer.x, pointer.y) : undefined
    const mission = pointer && !drag ? processes.hit(pointer.x, pointer.y) : undefined
    const live = pointer && !drag && liveHit(pointer.x, pointer.y)
    const ground = pointer && w.flow && !drag && deposits.hit(pointer.x, pointer.y)
    const walker = pointer && !drag && px >= 18 ? residents.near(pointer.x, pointer.y)[0] : undefined
    const publicHit = pointer && !drag && publicAt(pointer.x,pointer.y)
    if (pointer && publicHit && !civicMode) {
      tooltip(c,pointer,topicColor[publicHit.item.topic],w.towns[publicHit.town].name+' · '+publicHit.item.title,
        publicHit.item.value,'点击近看城镇公事')
    } else if (civicMode) {
      // The selected event already has its own accessible readout.
    } else if (pointer && walker) {
      tooltip(c, pointer, '#ffdf90', walker.p.name + ' #' + walker.p.id, describe(walker.a), '点击跟随')
    } else if (pointer && plants.hit(pointer.x,pointer.y)) {
      tooltip(c,pointer,'#e4ca92',plants.hit(pointer.x,pointer.y)!.label,'点击查看工艺')
    } else if (pointer && live) {
      if (!lockedScene) tooltip(c, pointer, live.hue, live.title, w.flow ? '点击跟看' : '点击重看地图现场')
    } else if (pointer && mission) {
      tooltip(c, pointer, mission.hue, mission.title, mission.info, '点击查看进程')
    } else if (pointer && travelling && px > 30) {
      const trip = w.trips.find((r) => r.id === travelling.trip)
      const p = trip?.people.find((p) => p.id === travelling.person)
      if (p && trip)
        tooltip(
          c,
          pointer,
          '#ffd98e',
          p.name + ' #' + p.id,
          trip.mode + (w.flow?.individual ? ' · 点击跟随' : ' · 点击查看传记'),
        )
    } else if (pointer && target) {
      const town = w.towns[target.town],
        f = target.focus
      const p = 'person' in f ? town.people.alive.find((r) => r.id === f.person) : undefined
      const city = w.industry?.cities[town.id]
      const tile = target.parcel
      const type = tile === undefined || !city?.urban ? undefined :
        (city.sites.find(s=>s.tile===tile) ?? city.project?.sites.find(s=>s.tile===tile))?.type
      const point = tile !== undefined && type ? (type === '道路' ? streetName(city,tile) : type) : '主街'
      const label = p
        ? p.name + ' #' + p.id
        : target.parcel !== undefined
          ? point + ' · 地块 #' + target.parcel
          : 'site' in f
            ? f.site===15 ? '码头' : f.site===9 && city?.urban ? '装卸场' :
              f.court === undefined ? places(town)[f.site]?.[0] :
              (f.court + 1) + ' 号院 · ' + (town.housing?.lots.find((l) => l.plot === f.court)?.finished !== undefined || (!town.housing && city?.urban) ? '住宅' : '营帐与工地')
            : null
      if (label) tooltip(c, pointer, '#ffe4a5', label)
    } else if (party && pointer) {
      tooltip(
        c,
        pointer,
        tripColor(party),
        w.towns[party.from].name + ' → ' + destination(w, party),
        party.mode + ' · ' + party.people.length + ' 人 · 粮 ' + party.food,
        party.blocked
          ? '返程受阻 · 点击追踪'
          : '已行 ' + party.cursor + '/' + (party.route.length - 1) + ' 格 · 点击追踪',
      )
    } else if (hover && pointer && !drag) {
      const info = unionName(w, hover.t) + (hover.capital ? ' · 首都' : '')
      if (eco && hover.t.pop) tooltip(c, pointer, hover.hue, ...readout(hover.t))
      else tooltip(c, pointer, hover.hue, hover.t.name + ' · ' + hover.t.pop + ' 人', info)
    } else if (detail && !drag) {
      const { move } = detail
      const anchor = pointer && tracing ? pointer : { x: width / 2, y: height - 22 }
      const date = '第 ' + (1 + Math.floor(move.tick / 4)) + ' 年 ' + ['春', '夏', '秋', '冬'][move.tick % 4]
      const text = date + ' · ' + move.count + ' 人' + (move.returned ? '返回' : move.found ? '建村' : '迁居')
      const body = w.towns[move.from].name + ' → ' + w.towns[move.to].name
      tooltip(
        c,
        anchor,
        move.found ? '#ffcd70' : '#69e6e1',
        body,
        text,
        ...(move.leaderName ? ['带队 ' + move.leaderName] : []),
      )
    } else if (ground && pointer && !lockedScene) {
      tooltip(c, pointer, ground.hue, ground.title, ground.info)
    } else if (areas && pointer && !drag) {
      const at = geo(pointer.x, pointer.y),
        i = Math.round(at.x),
        j = Math.round(at.y)
      if (i >= 0 && i < w.map.width) {
        const owner = w.towns[areas.owner[i + j * w.map.width]]
        if (owner && eco) tooltip(c, pointer, conditions(owner).color, ...readout(owner))
        else if (owner)
          tooltip(c, pointer, colors[owner.polity.nation], unionName(w, owner) + ' · ' + owner.name)
      }
    }
    c.restore()
    if (pin && terrain.settled()) {
      if (still.width !== canvas.width || still.height !== canvas.height) {
        still.width = canvas.width
        still.height = canvas.height
      }
      const f = still.getContext('2d')!
      f.globalCompositeOperation = 'copy'
      f.drawImage(canvas, 0, 0)
      holdWorld = w
      holdKey = pin
    }
  }
  const canvas = document.createElement('canvas')
  canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab'
  class Atlas extends Phaser.Scene {
    ground?: Phaser.GameObjects.Image
    create() {
      this.game.events.on('postrender', paint)
    }
    update() {
      if (stopped) return
      camera()
      if (dirty) {
        if (this.ground) {
          this.ground.destroy()
          this.textures.remove('land')
        }
        land = landscape(w)
        releaseSeason(mantle)
        mantle = undefined
        thumb = undefined
        this.textures.addCanvas('land', land)
        this.ground = this.add.image(0, 0, 'land').setOrigin(0)
        dirty = false
      }
      const z = zoomLevel()
      this.ground!.setPosition((width / 2 - cx * z) * density, (height / 2 - cy * z) * density).setScale(
        z * density,
      )
    }
  }
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent: host,
    canvas,
    scene: Atlas,
    backgroundColor: ocean,
    width: Math.round(width * density),
    height: Math.round(height * density),
    pixelArt: true,
    banner: false,
    autoFocus: false,
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false },
    fps: { limit: w.flow?.individual ? 60 : 30 },
  })
  const resize = new ResizeObserver(() => {
    const px = T * zoomLevel(),
      keep = factor > 1
    width = host.clientWidth || 1
    height = host.clientHeight || 1
    if (keep) factor = Math.max(1, px / fit())
    game.scale.resize(Math.round(width * density), Math.round(height * density))
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    constrain()
    if (civicMode) focusCivic()
    if (macroMode) focusMacro()
  })
  resize.observe(host)
  const events = new AbortController(),
    options = { signal: events.signal }
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '大陆地图。WASD 移动选择，按住 Shift 加速。加减号缩放，回车查看地块。')
  let keys: XY | null = null
  function cursor() {
    return keys ?? { x: Math.floor(cx / T), y: Math.floor(cy / T) }
  }
  canvas.addEventListener(
    'blur',
    () => {
      keys = null
      release()
    },
    options,
  )
  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return
      const k = e.key.toLowerCase(),
        p = cursor()
      if (local?.driver !== undefined && 'wasde'.includes(k)) {
        e.preventDefault()
        if (k === 'e') nearby()
        else cities.key(k, true)
        return
      }
      if (k === 'enter') {
        const at = point(p.x, p.y)
        if(macroMode){selectMacro(at.x,at.y);return}
        const site=publicAt(at.x,at.y)
        if(site){seePublic(site.item,site.town);return}
        if(civicMode)return
        const live = liveHit(at.x, at.y)
        if (live) {
          feedback?.episode?.(live.target)
          return
        }
        const hit = processes.hit(at.x, at.y) ?? plants.hit(at.x,at.y)
        if (hit && feedback?.process) feedback.process(hit.target)
        else onTile(p.x, p.y)
      } else if (k === '+' || k === '=') zoom(1)
      else if (k === '-') zoom(-1)
      else if (['w', 'a', 's', 'd'].includes(k)) {
        if (macroMode) macroManual = true
        lockedScene = false
        operation = null
        following = undefined
        const stride = e.shiftKey ? 10 : 1
        keys = {
          x: Math.min(w.map.width - 1, Math.max(0, p.x + (Number(k === 'd') - Number(k === 'a')) * stride)),
          y: Math.min(w.map.height - 1, Math.max(0, p.y + (Number(k === 's') - Number(k === 'w')) * stride)),
        }
        cx = (keys.x + 0.5) * T
        cy = (keys.y + 0.5) * T
        constrain()
      } else return
      pointer = null
      e.preventDefault()
    },
    options,
  )
  canvas.addEventListener('keyup', (e) => cities.key(e.key.toLowerCase(), false), options)
  window.addEventListener('blur', release, options)
  const fingers = new Map<number, XY>()
  let pinch: { f: number; d: number; q: XY } | undefined
  function gesture() {
    const [a, b] = Array.from(fingers.values())
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)) }
  }
  let drag: { id: number; x: number; y: number; cx: number; cy: number; moved: boolean } | null = null
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') {
        fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY })
        canvas.setPointerCapture(e.pointerId)
        if (fingers.size >= 2) {
          pointer = null
          wheel = undefined
          drag = null
          if (!w.flow?.individual) following = undefined
          const { x, y, d } = gesture()
          pinch = { f: factor, d, q: geo(x, y) }
          lockedScene = false
          operation = null
          return
        }
      }
      if (drag || e.button !== 0) return
      wheel = undefined
      keys = null
      canvas.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.offsetX, y: e.offsetY, cx, cy, moved: false }
    },
    options,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (fingers.has(e.pointerId)) {
        fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY })
        if (pinch && fingers.size >= 2) {
          if(macroMode)macroManual=true
          const { x, y, d } = gesture()
          factor = Math.min(limit(), Math.max(1, (pinch.f * d) / pinch.d))
          cx = (pinch.q.x + 0.5) * T - (x - width / 2) / zoomLevel()
          cy = (pinch.q.y + 0.5) * T - (y - height / 2) / zoomLevel()
          constrain()
          return
        }
      }
      if (drag?.id === e.pointerId) {
        const dx = e.offsetX - drag.x,
          dy = e.offsetY - drag.y
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true
        if (drag.moved) {
          if(macroMode)macroManual=true
          lockedScene = false
          operation = null
          following = undefined
          cx = drag.cx - dx / zoomLevel()
          cy = drag.cy - dy / zoomLevel()
          constrain()
          canvas.style.cursor = 'grabbing'
        }
      } else {
        pointer = e.pointerType === 'touch' ? null : { x: e.offsetX, y: e.offsetY }
        canvas.style.cursor = macroMode ? worldLife.hit(e.offsetX,e.offsetY)!==undefined ? 'pointer':'grab' :
          civicMode ? publicAt(e.offsetX,e.offsetY) ? 'pointer':'grab' :
          publicAt(e.offsetX,e.offsetY) ||
          (w.flow?.individual && residents.near(e.offsetX, e.offsetY).length) ||
          liveHit(e.offsetX, e.offsetY) ||
          processes.hit(e.offsetX, e.offsetY) ||
          cities.hit(e.offsetX, e.offsetY) ||
          travellers.hit(e.offsetX, e.offsetY) ||
          markerAt(markers, e.offsetX, e.offsetY) ||
          lineAt(e.offsetX, e.offsetY) ||
          partyAt(e.offsetX, e.offsetY)
            ? 'pointer'
            : 'grab'
      }
    },
    options,
  )
  canvas.addEventListener(
    'lostpointercapture',
    (e) => {
      fingers.delete(e.pointerId)
      pinch = undefined
      if (e.pointerId === drag?.id) drag = null
    },
    options,
  )
  canvas.addEventListener(
    'pointerleave',
    () => {
      pointer = null
    },
    options,
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (drag?.id !== e.pointerId) return
      const click = !drag.moved
      drag = null
      pointer = null
      canvas.style.cursor = 'grab'
      if (click) {
        if (macroMode) {selectMacro(e.offsetX,e.offsetY);return}
        const site=publicAt(e.offsetX,e.offsetY)
        if(site){seePublic(site.item,site.town);return}
        if(civicMode) return
        if (w.flow?.individual && local?.driver !== undefined) {
          const other = residents.near(e.offsetX, e.offsetY)[0]
          if (other && w.towns[local.town].people.alive.some((p) => p.id === other.p.id)) {
            publish({ ...local, focus: { person: other.p.id }, parcel: undefined })
            return
          }
        }
        if (w.flow?.individual && local?.driver === undefined && T * zoomLevel() >= 18) {
          const crowd = residents.near(e.offsetX, e.offsetY, Infinity).map((v) => v.p.id)
          const mission = processes.personHit(e.offsetX, e.offsetY)
          const migrant = travellers.hit(e.offsetX, e.offsetY)?.person
          if (mission !== undefined) crowd.push(mission)
          if (migrant !== undefined) crowd.push(migrant)
          if (crowd.length && startFollow(crowd[0], crowd)) return
          if (following !== undefined) look(null)
        }
        const live = liveHit(e.offsetX, e.offsetY)
        if (live) {
          feedback?.episode?.(live.target)
          return
        }
        const mission = processes.hit(e.offsetX, e.offsetY) ?? plants.hit(e.offsetX,e.offsetY)
        if (mission && feedback?.process) {
          feedback.process(mission.target)
          return
        }
        lockedScene = false
        operation = null
        const px = T * zoomLevel(),
          tr = travellers.hit(e.offsetX, e.offsetY),
          hit = cities.hit(e.offsetX, e.offsetY)
        if (tr && px > 30) {
          feedback?.inspect(tr.person)
          return
        }
        if (local?.driver !== undefined && !hit) {
          const q = geo(e.offsetX, e.offsetY)
          cities.walk(w.towns[local.town], q.x, q.y)
          return
        }
        if (hit && px >= 30) {
          enter(hit.town, hit.focus, hit.parcel, px < 40 || local?.town !== hit.town)
          return
        }
        if (tr && onTrip) {
          onTrip(tr.trip)
          return
        }
        const trip = partyAt(e.offsetX, e.offsetY)
        if (trip && onTrip) {
          onTrip(trip.id)
          return
        }
        const town = markerAt(markers, e.offsetX, e.offsetY)
        if (town) {
          pinned = undefined
          onSelect(town.t.id)
          return
        }
        const route = lineAt(e.offsetX, e.offsetY)
        pinned = route && route.move.id !== pinned ? route.move.id : undefined
        if (route) {
          refresh()
          return
        }
        const x = Math.floor((cx + (e.offsetX - width / 2) / zoomLevel()) / T)
        const y = Math.floor((cy + (e.offsetY - height / 2) / zoomLevel()) / T)
        if (x >= 0 && y >= 0 && x < w.map.width && y < w.map.height) onTile(x, y)
      }
    },
    options,
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (!drag)
        zoom(Math.max(-1, Math.min(1, -e.deltaY / (e.deltaMode === 0 ? 100 : 3))), e.offsetX, e.offsetY)
    },
    { ...options, passive: false },
  )
  canvas.addEventListener(
    'dblclick',
    (e) => {
      if (macroMode || civicMode) return
      if (local?.driver !== undefined) return
      if (liveHit(e.offsetX, e.offsetY) || processes.hit(e.offsetX, e.offsetY)) return
      const tr = travellers.hit(e.offsetX, e.offsetY)
      const m = markerAt(markers, e.offsetX, e.offsetY)
      if (tr) locate(tr.person)
      else if (m) enter(m.t.id)
      else zoom(2, e.offsetX, e.offsetY)
    },
    options,
  )
  return {
    replayEpisode,
    civic,
    macro,
    playCivic,
    replayClock,
    phase(id: string, p: number, live = w) {
      return nature.phase(live, id, p)
    },
    stream,
    episodeSeek,
    pace(ms: number) {
      pace = ms
    },
    followProcess,
    streets,
    landing(id:number) {
      const town=w.towns[id]
      return town && w.industry?.cities[id]?.urban ? cities.plan(town).district?.quay : undefined
    },
    enter,
    neighborhood() {
      const town = w.towns[0]
      enter(town.id)
      const opening = w.flow?.urban
        ? Math.min(122, Math.max(56, Math.min(width / 8.75, height / 8.2)))
        : Math.min(100, Math.max(49, Math.min(width, height) / 10.6))
      center({ x: town.x, y: town.y + 0.22 }, opening)
    },
    look,
    possess,
    locate,
    nearby,
    panTo(x: number, y: number) {
      lockedScene = false
      operation = null
      following = undefined
      if (local) publish(null)
      const t = w.towns.find((t) => Math.hypot(t.x - x, t.y - y) < 9)
      if (t) enter(t.id)
      else center({ x, y }, Math.max(16, zoomLevel() * T))
    },
    slider(u: number) {
      keys = null
      wheel = undefined
      const f = limit() ** u
      if (f > factor && fit() * factor < 38 && selected !== null && !local) center(w.towns[selected])
      scale(f)
    },
    update,
    diplomacy(visible: boolean) {
      layers(visible ? 'diplomacy' : 'terrain')
    },
    layers,
    focus,
    track,
    zoom(delta: number) {
      if (delta > 0 && fit() * factor < 38 && selected !== null && !local) center(w.towns[selected])
      zoom(delta)
    },
    reset,
    destroy() {
      stopped = true
      publicLife.clear()
      deposits.clear()
      releaseSeason(mantle)
      climate.clear()
      earth.clear()
      terrain.clear()
      cities.clear()
      travellers.clear()
      resize.disconnect()
      events.abort()
      game.events.off('postrender', paint)
      game.destroy(true)
    },
  }
}
