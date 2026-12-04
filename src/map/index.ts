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

export type { Layer } from './markers'

export function mount(
  host: HTMLElement,
  w: World,
  onSelect: (id: number) => void,
  onTile: (x: number, y: number) => void,
  onTrip?: (id: number) => void,
) {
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
  const zoomLevel = () =>
    Math.min(
      width / (w.map.width * T * (width < 600 ? 0.84 : 0.94)),
      height / (w.map.height * T * (T === 6 ? 0.55 : 0.86)),
    ) * factor
  const point = (x: number, y: number) => ({
    x: width / 2 + ((x + 0.5) * T - cx) * zoomLevel(),
    y: height / 2 + ((y + 0.5) * T - cy) * zoomLevel(),
  })
  function constrain() {
    const m = zoomLevel()
    const bound = (p: number, n: number, length: number) => {
      const inset = Math.min((n * T) / 2, length / (2 * m) - 6 * T)
      return Math.max(inset, Math.min(p, n * T - inset))
    }
    cx = bound(cx, w.map.width, width)
    cy = bound(cy, w.map.height, height)
  }
  function reset() {
    pointer = null
    pinned = undefined
    refresh()
    factor = 1
    cx = (w.map.width * T) / 2
    cy = (w.map.height * T) / 2
  }
  function frame(points: XY[]) {
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y)
    const a = Math.min(...xs),
      b = Math.max(...xs),
      c = Math.min(...ys),
      d = Math.max(...ys)
    factor = 1
    const step = zoomLevel() * T
    factor = Math.max(
      0.76,
      Math.min(4.6, (width - 90) / (step * (b - a + 15)), Math.max(95, height - 190) / (step * (d - c + 15))),
    )
    cx = (T * (a + b + 1)) / 2
    cy = (T * (c + d + 1)) / 2
    constrain()
  }
  function track(id: number | null) {
    if (active === id) return
    active = id
    if (id === null) return
    layer = 'migration'
    pointer = null
    pinned = undefined
    refresh()
    const trip = journeys.find((t) => t.trip.id === id)
    if (trip) frame(trip.points)
  }
  function focus(id: number, moveId?: number) {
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
    factor = Math.max(width < 600 ? 3.1 : 2.1, factor)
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
      journeys = []
    }
  }
  function layers(mode: Layer) {
    if (layer === mode) return
    layer = mode
    pinned = undefined
    pointer = null
    refresh()
  }
  function zoom(delta: number, x = width / 2, y = height / 2) {
    const before = zoomLevel()
    factor = Math.max(0.76, Math.min(6, factor * 1.3 ** delta))
    cx += (x - width / 2) * (1 / before - 1 / zoomLevel())
    cy += (y - height / 2) * (1 / before - 1 / zoomLevel())
    constrain()
  }
  function update(world: World, id: number | null, tile: [number, number] | null = null) {
    if (world.map !== w.map || world.seed !== w.seed || world.towns.length !== w.towns.length) {
      const same = w.map.width === world.map.width && w.seed === world.seed
      T = cellSize(world.map.width)
      dirty = true
      air = atmosphere(world)
      w = world
      if (!same) reset()
    }
    w = world
    if (id !== selected && id !== null) {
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
    if (layer !== 'migration') return
    const pos = geo(x, y)
    return traceAt(migration, pos.x, pos.y, 8 / (T * zoomLevel()))
  }
  function partyAt(x: number, y: number) {
    if (layer !== 'migration') return
    const candidate = pinAt(pins, { x, y })
    if (candidate) return candidate.trip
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
  function paint() {
    if (stopped) return
    const c = game.canvas.getContext('2d')!
    const t = reduced.matches ? 0 : performance.now() / 1000,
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
    air(c, t)
    const eco = layer === 'ecology'
    const areas = eco || layer === 'territory' ? regions(w, selected, eco) : undefined
    if (layer !== 'terrain') {
      c.fillStyle = areas ? '#13213967' : '#14243b47'
      c.fillRect(cx - width / (2 * z), cy - height / (2 * z), width / z, height / z)
    }
    if (areas) c.drawImage(areas.map, 0, 0)
    c.setTransform(density, 0, 0, density, 0, 0)
    if (layer === 'diplomacy') relations(c, alliances, point, t)
    const saved = layer === 'migration' ? migration.find((s) => s.move.id === pinned) : undefined
    const engaged = journeys.find((t) => t.trip.id === active)?.trip
    markers = layout(
      w,
      point,
      z,
      width,
      height,
      layer,
      selected,
      saved ? [saved.move.from, saved.move.to] : engaged ? [engaged.from, engaged.to] : [],
    )
    const hover = pointer && !drag ? markerAt(markers, pointer.x, pointer.y) : undefined
    const tracing =
      pointer && !drag && !hover && !partyAt(pointer.x, pointer.y) ? lineAt(pointer.x, pointer.y) : undefined
    const detail = tracing ?? saved
    if (layer === 'migration') {
      migrations(c, migration, point, t, detail, journeys.length ? 0.46 : 1)
      const obstacles = markers.flatMap((m) => (m.label ? [m.body, m.label] : [m.body]))
      pins = plot(c, clock(journeys, t), active, point, width, height, obstacles)
    }
    if (selectedTile) {
      const { x, y } = point(...selectedTile)
      const d = Math.max(10, z * T)
      c.strokeStyle = '#17273d'
      c.lineWidth = 5
      c.strokeRect(x - d / 2, y - d / 2, d, d)
      c.strokeStyle = '#fff4b2'
      c.lineWidth = 2
      c.strokeRect(x - d / 2, y - d / 2, d, d)
    }
    drawTowns(c, markers, t)
    showPins(c, pins, t)
    if (canvas.matches(':focus-visible')) {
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
    if (party && pointer) {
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
      if (dirty) {
        if (this.ground) {
          this.ground.destroy()
          this.textures.remove('land')
        }
        this.textures.addCanvas('land', landscape(w))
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
    fps: { limit: 30 },
  })
  const resize = new ResizeObserver(() => {
    width = host.clientWidth || 1
    height = host.clientHeight || 1
    game.scale.resize(Math.round(width * density), Math.round(height * density))
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    constrain()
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
    },
    options,
  )
  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return
      const k = e.key.toLowerCase(),
        p = cursor()
      if (k === 'enter') onTile(p.x, p.y)
      else if (k === '+' || k === '=') zoom(1)
      else if (k === '-') zoom(-1)
      else if (['w', 'a', 's', 'd'].includes(k)) {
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
  let drag: { id: number; x: number; y: number; cx: number; cy: number; moved: boolean } | null = null
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (drag || e.button !== 0) return
      keys = null
      canvas.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.offsetX, y: e.offsetY, cx, cy, moved: false }
    },
    options,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (drag?.id === e.pointerId) {
        const dx = e.offsetX - drag.x,
          dy = e.offsetY - drag.y
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true
        if (drag.moved) {
          cx = drag.cx - dx / zoomLevel()
          cy = drag.cy - dy / zoomLevel()
          constrain()
          canvas.style.cursor = 'grabbing'
        }
      } else {
        pointer = e.pointerType === 'touch' ? null : { x: e.offsetX, y: e.offsetY }
        canvas.style.cursor =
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
    () => {
      drag = null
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
  return {
    update,
    diplomacy(visible: boolean) {
      layers(visible ? 'diplomacy' : 'terrain')
    },
    layers,
    focus,
    track,
    zoom,
    reset,
    destroy() {
      stopped = true
      resize.disconnect()
      events.abort()
      game.events.off('postrender', paint)
      game.destroy(true)
    },
  }
}
