import type { World } from './core'
import { survey } from './core/orbit'
import { hash } from './core/random'
type C = CanvasRenderingContext2D
const box = (c: C, color: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = color
  c.fillRect(Math.round(x), Math.round(y), w, h)
}
export function space(c: C, w: World) {
  // Pixel nebula, followed by a projected hemisphere of the actual home map.
  const rnd = (i: number) => hash(w.seed + i) / 4294967296
  const r = (color: string, x: number, y: number, a = 1, b = a) => box(c, color, x, y, a, b)
  const palette = [
    '#204e78',
    '#30869f',
    '#efd388',
    '#88b968',
    '#307153',
    '#789062',
    '#8a8a91',
    '#f7efe9',
    '#51b6c0',
  ]
  r('#0c1127', 0, 0, 448, 108)
  for (let x = 0; x < 448; x += 3)
    for (let y = 0; y < 108; y += 3) {
      const d = Math.abs(y + x * 0.42 + 8 * Math.cos(x / 16) - 136)
      if (d < 66)
        r(
          d > 47 ? '#131630' : d > 31 ? '#1c1e42' : d > 22 ? '#2a2450' : d > 10 ? '#362755' : '#512f60',
          x,
          y,
          3,
        )
    }
  for (let i = 0; i < 360; i++) {
    const x = rnd(i * 13) * 448,
      y = rnd(i * 719 + 14) * 108
    if (i % 29 === 0) {
      r('#9690bb', x - 2, y, 5, 1)
      r('#9690bb', x, y - 2, 1, 5)
    }
    r(['#ffdaaa', '#afbdde', '#7271a3'][i % 3], x, y)
  }
  const sphere = (cx: number, rad: number, distant: boolean) => {
    const gl = c.createRadialGradient(cx, 53, rad - 4, cx, 53, rad + 18)
    gl.addColorStop(0, distant ? '#f481637f' : '#70ebf39b')
    gl.addColorStop(1, '#00000000')
    c.fillStyle = gl
    c.fillRect(cx - rad - 21, 0, (rad + 22) * 2, 108)
    for (let y = -rad; y <= rad; y++)
      for (let x = -rad; x <= rad; x++) {
        const d = x * x + y * y
        if (d > rad * rad) continue
        const z = Math.sqrt(rad * rad - d)
        const u = Math.floor((Math.atan2(x, z) / Math.PI + 0.5) * 255),
          v = Math.floor((Math.asin(y / rad) / Math.PI + 0.5) * 255)
        const sand =
          Math.cos(u / 13) + Math.sin(v / 14) + Math.sin((u * v) / 320) + Math.cos(u / 4 - v / 8) * 0.28
        const color = distant
          ? sand > 1.35
            ? '#ffe1ae'
            : sand > 0
              ? '#e99472'
              : sand > -1
                ? '#ba5e60'
                : '#84495e'
          : palette[w.map.tiles[v * 256 + u]]
        r(color, cx + x, 53 + y)
        const light = z * 0.45 - x * 0.66 - y * 0.53
        if (light < rad * 0.16) r(light < 0 ? '#171331ad' : '#10164b54', cx + x, 53 + y)
        if (z < rad * 0.22) r(distant ? '#ffc979aa' : '#a3edffbb', cx + x, 53 + y)
      }
  }
  sphere(58, 38, false)
  sphere(392, 31, true)
  if (w.orbit.port >= 0) {
    const path = (a: number) => [104 + 245 * a, 53 - 23 * Math.sin(a * Math.PI)]
    for (let i = 0; i < 50; i++) {
      const [x, y] = path(i / 49)
      r(w.orbit.paused ? '#82718f' : '#6cdcd7', x, y, 3, 1)
    }
    for (const f of w.orbit.flights) {
      let n = (w.tick - f.departed) / (f.due - f.departed)
      if (f.from === 16) n = 1 - n
      const [x, y] = path(n)
      c.save()
      c.translate(Math.floor(x), Math.floor(y))
      if (f.from === 16) c.scale(-1, 1)
      craft(c, 0, 0, w.orbit.mode === '灵航')
      c.restore()
    }
  }
}
export function craft(c: C, x: number, y: number, magic: boolean) {
  const r = (tone: string, u: number, v: number, w: number, h: number) => box(c, tone, x + u, y + v, w, h)
  r(magic ? '#cd6cff' : '#ff965b', -18, -2, 12, 4)
  r('#fff9aa', -14, -1, 10, 2)
  for (let d = -1; d <= 1; d += 2)
    for (let i = 3; i < 12; i++)
      r(i % 4 === 0 ? '#eef7ff' : magic ? '#bf8cff' : '#7ce2e7', -9 + i, d * i, 13 - i, 1)
  r('#311f40', -10, -4, 18, 8)
  r('#b6bdcd', -9, -3, 19, 6)
  r('#f7ebe0', -7, -3, 16, 3)
  r('#f3ba70', 7, -2, 6, 3)
  r('#65d8ff', 1, -2, 5, 2)
  r('#6f5d92', -6, 1, 11, 2)
}
export function settlement(c: C, w: World, selected: number) {
  const r = (tone: string, x: number, y: number, a = 1, b = a) => box(c, tone, x, y, a, b)
  for (let i = 0; i < 96; i++) {
    const x = (i % 12) * 20,
      y = Math.floor(i / 12) * 16,
      s = survey(w, i)
    r(['#814954', '#8d4e54', '#965759', '#a7625c'][s.water - 1], x, y, 20, 16)
    for (let j = 0; j < s.ore; j++) r('#bd7564', x + ((i + 13 * j) % 18), y + ((j * 7 + i * 5) % 14), 2, 1)
    if (s.rock) {
      r('#5f394d', x + 3, y + 6, 13, 6)
      r('#d68565', x + 5, y + 4, 8, 6)
      r('#eea675', x + 7, y + 3, 5, 2)
    }
  }
  const blocks = w.orbit.blocks
  if (blocks.length) {
    const base = blocks[0].cell,
      X = (base % 12) * 20 + 10,
      Y = Math.floor(base / 12) * 16 + 8
    for (const m of blocks) {
      const x = (m.cell % 12) * 20 + 10,
        y = Math.floor(m.cell / 12) * 16 + 8
      r('#b29b90', Math.min(x, X), y, Math.abs(x - X) + 1, 2)
      r('#b29b90', X, Math.min(y, Y), 2, Math.abs(y - Y) + 1)
    }
  }
  for (const m of blocks) {
    const x = (m.cell % 12) * 20,
      y = Math.floor(m.cell / 12) * 16
    r('#513548', x + 2, y + 10, 16, 5)
    r('#596489', x + 3, y + 5, 14, 8)
    if (m.type === '穹顶' || m.type === '水培') {
      const tone = m.type === '穹顶' ? '#69ccea' : '#7ee2b0'
      r('#e9e3cb', x + 2, y + 8, 16, 4)
      r(tone, x + 4, y + 5, 12, 5)
      r(tone, x + 6, y + 3, 8, 5)
      r('#f1fff8', x + 7, y + 3, 4, 2)
      r('#4b5480', x + 8, y + 10, 4, 4)
    } else if (m.type === '光伏') {
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) r('#4db4e2', x + 3 + 5 * i, y + 3 + 3 * j, 4, 2)
    } else {
      r(m.type === '矿场' ? '#e7ad5b' : '#dcdeed', x + 3, y + 3, 14, 4)
      r('#f6d197', x + 5, y + 1, 2, 6)
      for (let i = 0; i < 3; i++) r('#88ecda', x + 5 + i * 4, y + 9, 2, 1)
    }
  }
  if (selected >= 0) {
    c.strokeStyle = '#ffef9c'
    c.strokeRect((selected % 12) * 20 + 0.5, Math.floor(selected / 12) * 16 + 0.5, 19, 15)
  }
}
