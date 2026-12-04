import type { Person } from '../core/people'
import { pigment } from './resident'
import { pen, surface, type C } from './draw'

// The 10×15 resident is the silhouette. These opaque marks are a separate
// transparent layer on a 30×45 grid so they can fade in without doubling shadows.
function enrich(c: C, p: Person, frame: number, back: boolean, work: boolean, v: number) {
  const { r } = pen(c),
    elf = p.species === '森灵',
    child = p.age < 64,
    elder = p.age > 240
  const ink = '#332735',
    amber = '#e8aa57',
    light = '#fff1bf',
    gold = '#ffdd73'
  const hair = elder
    ? '#b8b7ad'
    : elf
      ? '#619351'
      : ['#724137', '#523444', '#ba633c', '#534659', '#936141'][p.id % 5]
  const skin = ['#ffe0a8', '#f5c289', '#c4885c', '#fed194'][Math.floor(p.id / 32) % 4]
  const hue = child ? '#ea8d85' : pigment[p.job]
  const band = ['#5be0bd', '#f18d64', '#ffe47b', '#95caff', '#dca8f0', '#ec7d92'][v]
  const hi = '#fff6da68',
    shade = '#50203c58',
    edge = '#3d2b4559'
  // Face and hair follow the slight three-quarter view of the original.
  r(hair, 6, 3, 18, 12)
  r(shade, 22, 3, 2, 12)
  if (back) {
    r(hair, 7, 14, 16, 5)
    r(hair, 10, 19, 10, 2)
    for (const x of [8, 12, 18, 22]) r(edge, x, 12 + (v % 2), 1, 6)
    if (p.sex === '女' || elf) {
      r(ink, 12, 17, 6, 6)
      r(hair, 13, 17, 4, 6)
      r(hi, 13, 17, 1, 4)
      r(band, 12, 20, 6, 2)
    }
  } else {
    r(skin, 9, 12, 15, 6)
    r(skin, 12, 9, 9, 4)
    r(shade, 9, 12, 2, 3)
    r(shade, 12, 9, 9, 2)
    r(shade, 23, 12, 1, 6)
    r(hi, 13, 11, 7, 1)
    r(hair, 11, 9, 3, 2)
    r(edge, 11, 10, 3, 1)
    if (v % 2) {
      r(hair, 14, 9, 2, 1)
      r(hi, 13, 9, 1, 1)
    }
    // Brows, eye whites, iris and one-pixel catchlights.
    for (const x of [11, 19]) {
      r(hair, x, 13, 3, 1)
      r('#fff1c7', x - 1, 15, 4, 3)
      r(ink, x, 15, 3, 3)
      r(ink, x - 1, 15, 1, 1)
      r(['#547355', '#854349', '#745137', '#466681', '#674576', '#72493a'][v], x + 1, 17, 2, 1)
      r('#fffdf1', x + 1, 15, 1, 1)
    }
    r(skin, 9, 18, 13, 2)
    r(skin, 11, 20, 10, 1)
    r(skin, 12, 21, 7, 1)
    r('#ad503947', 9, 18, 2, 2)
    r('#ba4a3978', 10, 18, 3, 1)
    r('#b146396c', 19, 18, 3, 1)
    r('#75333ca4', 15, 20, 3, 1)
    r(shade, 12, 22, 6, 2)
    r('#fff3c080', 16, 16, 1, 2)
    if (elder && p.sex === '男') {
      r(hair, 13, 19, 7, 1)
      r(hair, 13, 21, 5, 2)
      r('#f1e1b1', 13, 21, 2, 1)
    }
  }
  // Wisps below headgear, edged ears and hair ornaments.
  if (p.sex === '女') {
    r(hi, 1, 13, 1, 12)
    r(shade, 2, 17, 1, 10)
    r(band, 1, 21, 2, 2)
  }
  if (elf) {
    r(skin, 0, 12, 6, 2)
    r(hi, 0, 12, 5, 1)
    r(shade, 2, 14, 4, 1)
    r(skin, 24, 12, 6, 2)
    r(hi, 24, 12, 5, 1)
    r(shade, 24, 14, 4, 1)
  }
  const role = child ? '' : p.job
  if (role === '采集') {
    r('#ba672e', 3, 3, 24, 3)
    r('#e19b44', 4, 3, 20, 2)
    r('#814331', 0, 6, 30, 3)
    r('#f5bd58', 1, 6, 28, 2)
    r(light, 2, 6, 12, 1)
    r('#ffe892', 9, 0, 9, 1)
    for (let x = 6; x < 22; x += 3) r('#fff7bc82', x, 3, 1, 2)
    r('#764133', 20, 2, 2, 5)
    r('#5d942c', 21, 1, 3, 3)
    r('#d4ef56', 20, 2, 2, 2)
    r(band, 19, 4, 3, 2)
  } else if (role === '守护') {
    r('#567895', 3, 3, 24, 6)
    r('#88afbd', 6, 0, 18, 6)
    r('#65849b', 17, 1, 5, 6)
    r('#425776', 23, 3, 3, 5)
    r('#d6f0ec', 7, 1, 8, 1)
    r('#badedf', 6, 3, 3, 4)
    r('#ddaf5b', 14, 0, 3, 10)
    r('#ffe78e', 14, 1, 1, 8)
    r('#795046', 3, 8, 24, 1)
    r(light, 4, 9, 12, 1)
    if (!back) {
      r('#493342', 14, 8, 4, 4)
      r(band, 15, 8, 2, 3)
      r(light, 15, 8, 1, 1)
    }
  } else if (role === '研究') {
    r('#674194', 3, 3, 24, 6)
    r('#8559b7', 6, 2, 12, 4)
    r('#c39def', 6, 1, 12, 1)
    r('#533372', 22, 3, 4, 4)
    r(gold, 4, 7, 22, 1)
    r('#4d3459', 18, 2, 3, 7)
    r(light, 19, 3, 1, 6)
    if (!back) {
      r(gold, 17, 5, 5, 2)
      r(band, 18, 4, 3, 4)
      r('#fff', 18, 4, 1, 2)
    }
  } else {
    // Layered locks with light falling from the left.
    for (const x of [7, 11, 15, 20]) {
      r(hi, x, 4, 2, 2)
      r(hi, x - 1, 6, 1, 2)
      r(edge, x + 2, 6, 1, 3)
    }
    r(hair, 7, 1, 16, 2)
    r(hair, 5, 3, 2, 6)
    r(edge, 21, 1, 2, 3)
    r('#ffdeb596', 8, 3, 7, 1)
    if (role === '生产') {
      r('#7d453b', 6, 7, 18, 2)
      r('#c07348', 6, 7, 12, 1)
      r('#905b3c', 7, 6, 3, 4)
      r(amber, 8, 7, 2, 2)
    } else if (role === '贸易' || child || elf) {
      r(ink, 7, 9, 4, 3)
      r(band, 7, 8, 3, 3)
      r(light, 7, 8, 1, 1)
    }
  }
  r(hi, 7, 10, 1, 3)
  // Tailored cuffs, collar and lower pleats retain the job color.
  r(hue, 9, 24, 12, 9)
  r(hi, 6, 24, 4, 2)
  r(hi, 20, 24, 3, 1)
  r(edge, 20, 26, 1, 7)
  r(edge, 8, 27, 2, 6)
  r(amber, 6, 29, 3, 1)
  r('#a66737', 21, 29, 3, 1)
  r('#ffe4b7', 6, 30, 2, 1)
  r(shade, 7, 32, 2, 1)
  r('#683a3c', 9, 33, 12, 3)
  r('#9f6541', 9, 33, 10, 1)
  r(hi, 9, 36, 2, 3)
  r(edge, 13, 36, 2, 3)
  r(edge, 18, 36, 2, 3)
  for (const side of [0, 1]) {
    const x = side ? 18 : 6,
      z = 45 + (frame % 2) * 3 - (side ? frame % 2 : frame === 2 ? 1 : 0) * 3
    r('#774834', x + 1, 39, 7, z - 40)
    r('#c5834b', x + 1, z - 3, 5, 1)
    r('#392b38', x + 1, z - 1, 7, 1)
  }
  if (back) {
    r(edge, 11, 25, 2, 7)
    r(band, 12, 24, 6, 2)
    r(hi, 17, 28, 2, 3)
    return
  }
  r(light, 11, 24, 4, 2)
  r('#ead8ad', 17, 24, 3, 2)
  r(ink, 15, 24, 2, 4)
  r(band, 15, 26, 2, 3)
  r(gold, 15, 33, 3, 2)
  r('#9e6036', 16, 34, 1, 1)
  if (role === '生产') {
    r('#845137', 11, 27, 9, 6)
    r('#b27344', 11, 27, 8, 1)
    r('#593847', 13, 30, 5, 2)
    r('#c28552', 12, 30, 3, 1)
    r('#ffe4b1', 17, 29, 1, 2)
  } else if (role === '采集' || role === '贸易') {
    for (let j = 0; j < 8; j++) {
      r('#573640', 18 - j, 25 + j, 3, 1)
      r('#e3aa60', 18 - j, 25 + j, 1, 1)
    }
    r(ink, 8, 31, 6, 5)
    r('#a96837', 9, 31, 4, 4)
    r(amber, 9, 31, 4, 2)
    r(light, 11, 33, 1, 1)
  } else if (role === '守护') {
    r('#6c8da5', 11, 27, 9, 5)
    r('#b3d0d4', 11, 27, 5, 3)
    r('#e2fffa', 12, 27, 2, 2)
    r('#374761', 14, 28, 4, 3)
    r(gold, 15, 29, 2, 2)
  } else if (role === '研究') {
    r(gold, 11, 25, 1, 8)
    r(amber, 19, 25, 1, 8)
    r('#735093', 13, 29, 5, 3)
    r(light, 15, 29, 1, 3)
  } else {
    r(band, 14, 26, 4, 3)
    r(light, 16, 30, 1, 1)
  }
  if (work) {
    if (role === '生产') {
      r('#b2d4dc', 24, 16, 13, 2)
      r('#333346', 27, 21, 11, 2)
    }
    if (role === '采集') {
      r('#fffbe2', 28, 15, 10, 2)
      r('#71889e', 28, 20, 10, 1)
    }
    if (role === '研究') {
      const a = 3 * (frame % 2)
      r('#fff4c3', 25, 25 + a, 5, 10)
      r('#f6c279', 33, 25 + a, 5, 10)
      for (let j = 0; j < 3; j++) {
        r('#885641', 26, 26 + a + j * 3, 3, 1)
        r('#996245', 34, 26 + a + j * 3, 4, 1)
      }
    }
    if (role === '守护') r('#fcf9dd', 30, 10, 1, 16)
    if (role === '贸易') r('#ffef9d', 27, 25 + (frame % 2) * 3, 6, 2)
  }
}

type Frame = { c: C; x: number; y: number }
const limit = 1024,
  columns = 8,
  memo = new Map<string, Frame>()
let pool: C | undefined
const w = 54,
  h = 60
export const detailStrength = (height: number) => Math.min(1, Math.max(0, (height - 48) / 18))

export function details(
  c: C,
  p: Person,
  pose: string,
  back: boolean,
  work: boolean,
  frame: number,
  x: number,
  y: number,
  s: number,
  amount: number,
) {
  const v = ((p.id ^ Math.floor(p.id / 128)) >>> 0) % 6
  const name = pose + '/' + v
  let pic = memo.get(name)
  if (!pic) {
    if (memo.size === limit) {
      const old = memo.keys().next().value!
      pic = memo.get(old)!
      memo.delete(old)
      pic.c.clearRect(pic.x, pic.y, w, h)
    } else {
      const i = memo.size % columns ** 2
      if (i === 0) pool = surface(columns * w, columns * h)
      pic = { c: pool!, x: (i % columns) * w, y: Math.floor(i / columns) * h }
    }
    pic.c.save()
    pic.c.translate(pic.x + 12, pic.y + 6 - (frame % 2) * 3)
    enrich(pic.c, p, frame, back, work, v)
    pic.c.restore()
    memo.set(name, pic)
  }
  const alpha = c.globalAlpha
  c.globalAlpha = alpha * amount
  c.drawImage(pic.c.canvas, pic.x, pic.y, w, h, x - 9 * s, y - 9 * s, 18 * s, 20 * s)
  c.globalAlpha = alpha
}
