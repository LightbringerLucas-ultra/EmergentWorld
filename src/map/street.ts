import type { Town } from '../core/types'
import type { Person } from '../core/people'
import { places, ground, life } from './grounds'
import { intention, activity } from './activity'
import { network, districts, walk, type Point, distance, clamp } from './walking'
import {reducedMotion} from './motion'
import { conditions } from './environment'
import { weather, homes, wetSite } from './biome'
import { herd, animal, type Animal } from './wildlife'
import { pen } from './draw'
import { personSprite } from './resident'

export type Focus = { person: number } | { site: number; court?: number } | null
export type StreetState = {
  t: Town
  seed: string
  season: number
  shown: Person[]
  driver: Person | undefined
  focus: Focus
}

// Position is presentation state. Worker counts and phase changes come from the core.
export function street(
  canvas: HTMLCanvasElement,
  state: () => StreetState,
  look: (f: Focus) => void,
  far: () => void,
) {
  const ctx = canvas.getContext('2d')!
  const scale = Math.min(2, window.devicePixelRatio || 1)
  const prefersStill = reducedMotion()
  type Actor = Point & {
    person: Person
    back: boolean
    moving: boolean
    work: boolean
    path: Point[]
    goal: Point | null
  }
  let map = new Map<number, Actor>()
  const keys = new Set<string>()
  let pointer: Point | null = null,
    dest: Point | null = null,
    lastDriver: number | undefined
  let frameId = 0,
    lastTime = 0
  let left = 0,
    top = 0,
    z = 1
  let decor: HTMLCanvasElement | undefined,
    iteration = ''
  const groundCache = new Map<string, HTMLCanvasElement>()
  let pack: Animal[] = [],
    hubs = districts(state().seed, state().t)
  let { pathTo, nearest, walkable, visible } = network(hubs),
    streets = ''
  const present = (i: number) =>
    i === 7
      ? state().t.eco.animals > 0
      : i === 8
        ? state().t.machines > 0
        : i === 11
          ? state().t.eco.nature.wolves > 0
          : true
  let labels: string[][] = [],
    lastTown: Town | undefined
  function beastAt(pt: Point) {
    return pack
      .slice()
      .reverse()
      .find((a) => Math.abs(a.x - pt.x) < 11 && pt.y > a.y - 19 && pt.y < a.y + 3)
  }
  function hit(pt: Point): Focus {
    const target = { x: pt.x, y: pt.y + 6 }
    const actor = Array.from(map.values()).sort((a, b) => distance(target, a) - distance(target, b))[0]
    if (actor && distance(target, actor) < 10) return { person: actor.person.id }
    const beast = beastAt(pt)
    if (beast) return { site: beast.site }
    const i = hubs.findIndex((h, i) => {
      if (!present(i) || i >= 11 || i === 7) return false
      const height = i < 5 ? 50 + 23 / z : [18, 33, 36, 21, 23, 17][i - 5]
      const half = i < 5 ? 26 : i === 6 ? 20 : 16
      return Math.abs(pt.x - h.x) < half && pt.y > h.y - height && pt.y < h.y + (i === 7 ? 12 : 4)
    })
    if (i >= 0) return { site: i }
    const t = state().t
    if (wetSite(t) ? pt.y > 88 && (t.site === '海湾' || pt.y < 150) : distance(pt, hubs[14]) < 19)
      return { site: 14 }
    if (pt.x < -120 && pt.x > -201 && pt.y > 12 && pt.y < 86) return { site: 13 }
    if (Math.abs(pt.x) > 168 || pt.y < -85) return { site: 12 }
    return null
  }
  function nearby() {
    if (lastDriver === undefined) return
    const pl = map.get(lastDriver)
    if (!pl) return
    const near = Array.from(map.values())
      .filter((p) => p !== pl)
      .sort((a, b) => distance(pl, a) - distance(pl, b))[0]
    const i =
      hubs
        .map((h, i) => [distance(pl, h), i])
        .filter(([d, i]) => present(i) && d < (i === 5 ? 23 : 32))
        .sort(([a], [b]) => a - b)[0]?.[1] ?? -1
    if (i >= 0) look({ site: i })
    else if (near && distance(pl, near) < 28) look({ person: near.person.id })
    else far()
  }
  function draw(now: number) {
    frameId = requestAnimationFrame(draw)
    if (now - lastTime < 26) return
    const dt = Math.min(0.07, (now - lastTime) * 0.001)
    lastTime = now
    const time = prefersStill.matches ? 0 : now * 0.001
    const { t, shown, driver, focus, seed, season } = state()
    if (document.querySelector('dialog[open]')) {
      dest = null
      keys.clear()
      pointer = null
    }
    if (t !== lastTown) {
      labels = places(t)
      lastTown = t
    }
    if (lastDriver !== driver?.id) {
      dest = null
      lastDriver = driver?.id
      for (const body of map.values()) {
        body.path = []
        body.goal = null
      }
    }
    const W = canvas.clientWidth,
      H = canvas.clientHeight
    if (!W || !H) return
    if (canvas.width !== Math.round(W * scale) || canvas.height !== Math.round(H * scale)) {
      canvas.width = Math.round(W * scale)
      canvas.height = Math.round(H * scale)
    }
    z = Math.max(Math.min(W / 394, (H - 67) / 236), W / 1190, H / 548)
    left = W / 2
    top = H / 2 - 4 * z
    const grid = seed + ':' + t.id + ':' + t.era + ':' + t.site
    if (grid !== streets) {
      streets = grid
      hubs = districts(seed, t)
      ;({ pathTo, nearest, walkable, visible } = network(hubs))
      dest = null
      for (const pl of map.values()) {
        Object.assign(pl, nearest(pl))
        pl.path = []
        pl.goal = null
      }
    }
    const env = conditions(t),
      n = t.eco.nature
    const density = t.eco.trees === 0 ? 0 : t.eco.trees < t.eco.forestMax * 0.5 ? 1 : 2
    const key = [
      seed,
      t.id,
      t.polity.nation,
      t.era,
      t.site,
      season,
      t.eco.tech.灵术,
      t.eco.tech.耕作,
      density,
      homes(t),
      env.dry,
      env.smog,
      env.poor,
      Math.ceil((n.grass * 4) / Math.max(n.grassMax, 1)),
    ].join(':')
    if (key !== iteration) {
      labels = places(t)
      iteration = key
      if (!groundCache.has(key)) {
        if (groundCache.size >= 4) groundCache.delete(groundCache.keys().next().value!)
        groundCache.set(key, ground(t, seed, season, density))
      }
      decor = groundCache.get(key)
    }
    ctx.setTransform(scale * z, 0, 0, scale * z, scale * left, scale * top)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(decor!, -600, -280)
    life(ctx, t, time)
    pack = herd(t, time)
    for (const a of pack) animal(ctx, a, !!focus && 'site' in focus && focus.site === a.site)
    const actors = new Map<number, Actor>()
    const spots: Point[] = []
    shown.forEach((person) => {
      const id = person.id,
        k = Math.floor(id / 32)
      const mind = intention(person, t),
        h = hubs[mind.site]
      const u = h.x + (mind.site === 7 ? 34 : 0),
        v = h.y + 11
      let place = nearest({ x: u, y: v })
      // Spread work crews around the target station without losing stable IDs.
      for (let step = 0; step < 240; step++) {
        const a = k * 17 + step * 2.39996
        const rad = Math.sqrt(4 + step) * 6
        const candidate = { x: u + Math.cos(a) * rad, y: v + Math.sin(a) * rad * 0.72 }
        if (walkable(candidate) && spots.every((q) => distance(q, candidate) > 15)) {
          place = candidate
          break
        }
      }
      spots.push(place)
      const body: Actor = map.get(id) ?? {
        ...place,
        person,
        back: false,
        moving: false,
        work: false,
        path: [],
        goal: null,
      }
      body.person = person
      actors.set(id, body)
      const me = driver?.id === id
      const previous = { x: body.x, y: body.y }
      if (me) {
        const dx = Number(keys.has('d')) - Number(keys.has('a'))
        const dy = Number(keys.has('s')) - Number(keys.has('w'))
        if (dx || dy) {
          dest = null
          body.path = []
          const speed = (62 * dt) / Math.hypot(dx, dy)
          if (visible(body, { x: body.x + dx * speed, y: body.y })) body.x += dx * speed
          if (visible(body, { x: body.x, y: body.y + dy * speed })) body.y += dy * speed
        } else if (dest) {
          if (body.goal !== dest) {
            body.path = pathTo(body, dest)
            body.goal = dest
          }
          walk(body, body.path, 62 * dt)
          if (!body.path.length) dest = null
        }
      } else {
        // After reaching the workplace a resident may walk a short errand.
        // This motion never advances their simulated task.
        const turn = Math.floor(time / (3 + (id % 5)) + k * 0.63)
        const radius = person.job === '守护' && mind.work ? 26 : mind.work ? 4 : 12
        if (turn % 2 && time) {
          const anchor = {
            x: place.x + radius * Math.cos(turn + k),
            y: place.y + radius * Math.sin(turn + k),
          }
          if (walkable(anchor)) place = anchor
        }
        if (!body.goal || distance(body.goal, place) > 0.1) {
          body.path = pathTo(body, place)
          body.goal = place
        }
        walk(body, body.path, prefersStill.matches ? Infinity : dt * (37 + (id % 13)))
      }
      body.moving = distance(previous, body) > 0.01
      body.back = body.y < previous.y - 0.25
      body.work = mind.work && !body.moving && distance(body, h) < 65
    })
    map = actors
    const hover = pointer ? hit(pointer) : null
    canvas.style.cursor = hover ? 'pointer' : driver ? 'crosshair' : 'default'
    const { o, p } = pen(ctx)
    if (dest) {
      o('#fff1af', dest.x, dest.y, 4, 2)
      o('#836252', dest.x, dest.y, 2, 1)
    }
    // Only the selected path is drawn so a crowd does not obscure the street.
    const tracked = dest ? driver?.id : focus && 'person' in focus ? focus.person : undefined
    const actor = tracked === undefined ? undefined : map.get(tracked)
    if (actor?.path.length) {
      ctx.beginPath()
      ctx.moveTo(actor.x, actor.y)
      for (const pt of actor.path) ctx.lineTo(pt.x, pt.y)
      ctx.setLineDash([3, 3])
      ctx.lineWidth = 2.4
      ctx.strokeStyle = '#433135b8'
      ctx.stroke()
      ctx.lineWidth = 1.1
      ctx.strokeStyle = '#fffac6'
      ctx.stroke()
      ctx.setLineDash([])
    }
    for (const { x, y, back, person, moving, work } of Array.from(map.values()).sort((a, b) => a.y - b.y)) {
      const id = person.id,
        me = id === driver?.id
      const active = focus && 'person' in focus && id === focus.person
      o(me || active ? '#ffe08c' : '#33354451', x, y, 8, 3)
      if (me) {
        p('#1d2a34', x - 5, y - 23, x + 5, y - 23, x, y - 17)
        p('#ffdc7c', x - 4, y - 22, x + 4, y - 22, x, y - 18)
      }
      ctx.save()
      ctx.translate(Math.round(x), Math.round(y))
      const small = person.age < 64
      ctx.scale(small ? 0.8 : 1, small ? 0.8 : 1)

      personSprite(ctx, person, moving || work ? 1 + (Math.floor(time * 6 + id) % 2) : 0, back, work)
      ctx.restore()
    }
    weather(ctx, t, time, season)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    function tag(x: number, y: number, label: string, bright: boolean) {
      ctx.font = '600 12px "Microsoft YaHei",sans-serif'
      const hw = Math.ceil(ctx.measureText(label).width / 2) + 8
      const X = Math.round(clamp(left + z * x, hw, W - hw)),
        Y = Math.round(clamp(top + z * y, 63, H - 44))
      ctx.fillStyle = '#192b38ee'
      ctx.strokeStyle = bright ? '#ffdf97' : '#bfd9c981'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.roundRect(X - hw, Y - 21, hw * 2, 21, 5)
      ctx.fill()
      ctx.stroke()
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = bright ? '#ffdf97' : '#fff5d5'
      ctx.fillText(label, X, Y - 10)
    }
    labels.forEach(([name], i) => {
      const pointing = hover && 'site' in hover && hover.site === i
      const { x, y } = i >= 11 && pointing && pointer ? pointer : hubs[i]
      const a = pointing && pointer ? beastAt(pointer) : null
      if (a) {
        tag(a.x, a.y - 18, name + ' · ' + a.action, true)
        return
      }
      const active = Boolean(
        (focus && 'site' in focus && focus.site === i) || (hover && 'site' in hover && hover.site === i),
      )
      if (i < 5 || active)
        tag(x, y - (i < 5 ? (i === 2 || i === 4 ? 50 : 44) : i === 6 ? 35 : 18), name, active)
    })
    if (hover && 'person' in hover) {
      const { person, x, y } = map.get(hover.person)!
      tag(x, y - 17, person.name + ' · ' + activity(person), true)
    }
  }
  const signal = new AbortController(),
    opt = { signal: signal.signal }
  const at = (e: MouseEvent) => ({ x: (e.offsetX - left) / z, y: (e.offsetY - top) / z })
  canvas.addEventListener(
    'pointermove',
    (e) => {
      pointer = at(e)
    },
    opt,
  )
  canvas.addEventListener(
    'pointerleave',
    () => {
      pointer = null
    },
    opt,
  )
  canvas.addEventListener(
    'click',
    (e) => {
      const pt = at(e),
        f = hit(pt)
      look(f)
      if (lastDriver !== undefined && !f) dest = nearest(pt)
    },
    opt,
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        lastDriver === undefined ||
        document.querySelector('dialog[open]') ||
        (e.target as HTMLElement)?.matches?.('input,textarea,select') ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey
      )
        return
      const k = e.key.toLowerCase()
      if (!['w', 'a', 's', 'd', 'e'].includes(k)) return
      e.preventDefault()
      if (k === 'e') {
        if (!e.repeat) nearby()
      } else {
        if (!e.repeat) look(null)
        keys.add(k)
      }
    },
    opt,
  )
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()), opt)
  window.addEventListener('blur', () => keys.clear(), opt)
  frameId = requestAnimationFrame(draw)
  return {
    nearby,
    destroy() {
      cancelAnimationFrame(frameId)
      signal.abort()
    },
  }
}
