import Phaser from 'phaser'
import type { World } from '../core'
import { colors, cellSize, pen } from './draw'
import { village, flag } from './sprites'
import { landscape, ocean } from './terrain'
import { atmosphere } from './sea'
import { relations } from './diplomacy'

export function mount(
  host: HTMLElement,
  w: World,
  onSelect: (id: number) => void,
  onTile: (x: number, y: number) => void,
) {
  let T = cellSize(w.map.width)
  const density = Math.min(2, devicePixelRatio || 1)
  let overlay = false
  let width = host.clientWidth || 1,
    height = host.clientHeight || 1
  let cx = (w.map.width * T) / 2,
    cy = (w.map.height * T) / 2,
    factor = 1
  let selected: number | null = null
  let selectedTile: [number, number] | null = null
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let stopped = false,
    dirty = true
  let air = atmosphere(w)
  const sprites = new Map<number, HTMLCanvasElement>()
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
    factor = 1
    cx = (w.map.width * T) / 2
    cy = (w.map.height * T) / 2
  }
  function zoom(delta: number, x = width / 2, y = height / 2) {
    const before = zoomLevel()
    factor = Math.max(0.76, Math.min(6, factor * 1.3 ** delta))
    cx += (x - width / 2) * (1 / before - 1 / zoomLevel())
    cy += (y - height / 2) * (1 / before - 1 / zoomLevel())
    constrain()
  }
  function update(world: World, id: number | null, tile: [number, number] | null = null) {
    if (world.map !== w.map || world.seed !== w.seed) {
      const same = w.map.width === world.map.width && w.seed === world.seed
      T = cellSize(world.map.width)
      dirty = true
      air = atmosphere(world)
      w = world
      if (!same) reset()
    }
    w = world
    if (id !== selected && id !== null) {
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
  }
  function marker(town: World['towns'][number]) {
    const { x, y } = point(town.x, town.y)
    const size = Math.max(width < 540 ? 0.48 : 0.67, zoomLevel())
    return { x, y, size, label: y + size * 16 + 3 }
  }
  function hit(x: number, y: number) {
    return w.towns.find((t) => {
      const a = marker(t)
      return Math.abs(x - a.x) < Math.max(a.size * 41, 29) && y > a.y - 65 * a.size && y < a.label + 25
    })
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
    c.setTransform(density, 0, 0, density, 0, 0)
    if (overlay) relations(c, w, point, t)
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
    for (const town of w.towns) {
      const { x, y, size, label } = marker(town)
      const { id, pop, name } = town,
        color = colors[id]
      const stage = pop < 1 ? 0 : pop < 40 ? 1 : pop < 100 ? 2 : pop < 150 ? 3 : 4
      const key = 100 * town.era + 10 * id + stage
      if (!sprites.has(key)) sprites.set(key, village(id, stage, town.era))
      c.save()
      c.translate(x, y)
      c.scale(size, size)
      if (selected === id) {
        c.beginPath()
        c.ellipse(0, 0, 47, 21, 0, 0, 7)
        c.lineWidth = 5 / size
        c.strokeStyle = '#1c303a'
        c.stroke()
        c.lineWidth = 2 / size
        c.strokeStyle = color
        c.stroke()
      }
      c.drawImage(sprites.get(key)!, -50, -70)
      if (pop > 0) flag(c, 1, -62, color, t + id)
      c.restore()
      c.save()
      c.translate(Math.round(x), Math.round(label))
      c.font = 'bold 13px "Microsoft YaHei",sans-serif'
      const hw = Math.ceil(c.measureText(name).width / 2) + 16
      c.fillStyle = '#182637f5'
      c.strokeStyle = selected === id ? color : '#becbc1b3'
      c.lineWidth = selected === id ? 2 : 1
      c.beginPath()
      c.roundRect(-hw - 0.5, 0.5, hw * 2 + 1, 23, 5)
      c.shadowColor = '#061521aa'
      c.shadowBlur = 5
      c.shadowOffsetY = 2
      c.fill()
      c.shadowColor = 'transparent'
      c.stroke()
      pen(c).p(color, -hw + 8, 12, -hw + 12, 8, -hw + 16, 12, -hw + 12, 16)
      c.fillStyle = '#fffaed'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(name, 6, 12)
      c.restore()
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
  let drag: { id: number; x: number; y: number; cx: number; cy: number; moved: boolean } | null = null
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (drag || e.button !== 0) return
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
      } else canvas.style.cursor = hit(e.offsetX, e.offsetY) ? 'pointer' : 'grab'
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
    'pointerup',
    (e) => {
      if (drag?.id !== e.pointerId) return
      const click = !drag.moved
      drag = null
      canvas.style.cursor = 'grab'
      if (click) {
        const town = hit(e.offsetX, e.offsetY)
        if (town) {
          onSelect(town.id)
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
      overlay = visible
    },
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
