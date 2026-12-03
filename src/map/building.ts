import { colors, darken, pen, type C } from './draw'
import { landmark } from './historic'
import { futuristic } from './neon'

// The same silhouettes appear on the atlas and in the inhabited view.
export function building(c: C, x: number, y: number, era: number, id: number, role: number) {
  if (era === 4) {
    futuristic(c, x, y, id, role)
    return
  }
  const { p, r, o } = pen(c, x, y)
  const ink = '#38313d',
    brown = '#834e3b',
    wood = '#d39556',
    cream = '#ffdda1'
  const stripe = colors[id],
    shade = ['#a55138', '#9e393e', '#673996', '#315c95'][id] ?? darken(stripe, 0.56)
  o('#34364752', 5, 0, 30, 6)
  if (era > 0 && landmark(c, x, y, id, era, role)) return
  if (era === 0 && role <= 1) {
    const supply = role === 0
    r(ink, -20, -15, 40, 16)
    r('#a66743', -18, -15, 36, 13)
    for (let i = -16; i <= 17; i += 6) {
      r('#744536', i, -15, 4, 15)
      r('#d99855', i, -15, 2, 13)
    }
    r(ink, -7, -13, 13, 13)
    r(wood, -8, -1, 15, 2)
    p(ink, -28, -9, -17, -31, 16, -31, 28, -9, 14, -7, -14, -7)
    p(brown, -26, -11, -16, -29, 16, -29, 26, -11, 13, -9, -13, -9)
    p(supply ? '#e8a849' : '#bc6847', -26, -12, -16, -29, 9, -29, 15, -10, -14, -10)
    p(supply ? cream : '#eb9c60', -25, -13, -16, -29, 8, -29, 8, -24, -15, -23)
    for (let i = -17; i < 12; i += 4) {
      r(supply ? '#ffce66' : '#ec9650', i, -18 + (i % 3), 2, 4)
      r('#74383685', i + 1, -13, 1, 5)
    }
    r('#5c3640', -17, -31, 33, 2)
    r(stripe, -9, -31, 12, 2)
    if (!supply) {
      r(ink, 17, -21, 11, 22)
      r('#aa7470', 18, -20, 6, 19)
      r('#4d3441', 19, -10, 8, 10)
      r('#fe6842', 20, -7, 5, 6)
      r('#ffd65b', 21, -5, 3, 3)
    }
  } else if (era === 0) {
    const tip = role === 4 ? -45 : -34
    p(ink, -26, -4, 0, tip, 28, -3, 10, 3, -17, 3)
    p('#a56342', -24, -4, 0, tip + 2, 26, -3, 10, 1, -15, 1)
    p('#df9b50', -24, -4, 0, tip + 2, 15, 0, -14, 0)
    p(cream, -23, -5, 0, tip + 1, 5, -1, -12, -1)
    p(shade, -16, tip * 0.45, 17, tip * 0.45, 21, tip * 0.31, -19, tip * 0.31)
    p(stripe, -15, tip * 0.48, 8, tip * 0.48, 10, tip * 0.32, -18, tip * 0.32)
    p(brown, -8, 1, -2, -19, 7, 1)
    p(ink, -6, 1, -2, -15, 5, 1)
    r('#74412e', -1, tip - 4, 2, 6)
    r(cream, -2, tip + 2, 5, 2)
    if (role === 2) {
      p('#51436a', -15, -14, -1, -32, 4, -14)
      p('#bd84ce', -11, -16, -1, -29, 3, -16)
      r('#ffe99c', -3, -23, 2, 7)
      r('#ffe99c', -5, -20, 6, 2)
      for (const sign of [-1, 1]) {
        r(ink, 22 * sign, -33, 2, 27)
        o('#794a71', 22 * sign + 1, -32, 4, 4)
        o('#fbe68a', 22 * sign, -33, 2, 2)
      }
    }
    for (const side of [-1, 1]) {
      r(ink, side * 26, -6, 2, 6)
      r('#ffcf7d', side * 26, -4, 2, 1)
    }
  } else if (era <= 2 || role === 6) {
    const tower = role === 4 || role === 2
    const h = tower ? 30 : 20,
      w = tower ? 15 : 21
    r(ink, -w, -h, 2 * w, h + 1)
    r(cream, -w + 2, -h, 2 * w - 4, h - 1)
    r('#ab7963', w - 9, -h, 8, h)
    for (let i = -w + 4; i < w - 5; i += 8) r(brown, i, -h + 1, 2, h - 2)
    for (let i = -h + 4; i < 0; i += 11) r(brown, -w + 1, i, 2 * w - 2, 2)
    r('#603537', -6, -11, 8, 11)
    r(ink, -4, -9, 6, 9)
    r('#eeca77', -7, -1, 11, 2)
    if (!tower) {
      r('#5d4b51', 9, -38, 6, 17)
      r('#c59c73', 8, -38, 8, 3)
    }
    const t = h + 17
    p(ink, -w - 5, -h + 3, -4, -t - 2, 4, -t, w + 5, -h + 3)
    p(shade, -w - 3, -h + 1, -3, -t, 4, -t + 1, w + 3, -h + 1)
    p(era === 1 ? '#cd7933' : stripe, -w - 3, -h + 1, -3, -t, w - 10, -h + 1)
    p(cream, -w - 3, -h + 1, -3, -t, -7, -t + 6)
    for (let j = 0; j < 4; j++) r('#5f293f56', -5 - j * 3, -t + 4 * j + 4, j * 6 + 4, 1)
    r('#55363b', -w - 3, -h + 1, 2 * w + 6, 2)
    r(ink, -8, -h - 5, 8, 8)
    r(cream, -7, -h - 4, 6, 6)
    r(shade, -5, -h - 4, 2, 5)
    if (tower) r(ink, -4, -21, 4, 6)
  } else {
    // Brick powerhouse, with a copper flue and exposed flywheel.
    function stack(a: number, width: number, h: number) {
      r(ink, a, -h, width, h + 1)
      r('#a35d45', a + 1, -h + 2, width - 3, h - 3)
      r('#623e44', a + width - 6, -h, 5, h)
      r('#d99563', a + 1, -h + 1, 2, h - 1)
      r(ink, a - 1, -h, width + 2, 4)
      r(stripe, a, -h + 1, width, 2)
      for (let y = -h + 7; y < -3; y += 7) {
        r(ink, a + 4, y, width - 9, 5)
        for (let x = 4; x < width - 6; x += 5) r('#ffe083', a + x, y + 1, 3, 2)
      }
    }
    r(ink, -17, -43, 8, 25)
    r('#b86b49', -16, -42, 4, 24)
    for (let y = -42; y < -20; y += 8) r('#dcab7f', -18, y, 10, 2)
    stack(-22, 18, 20)
    stack(-11, 25, 34)
    stack(10, 16, 22)
    o(brown, 0, -24, 6, 6)
    o(wood, 0, -24, 5, 5)
    o(ink, 0, -24, 3, 3)
    r(ink, -5, -10, 10, 10)
    r(stripe, -4, -9, 8, 2)
  }
}
