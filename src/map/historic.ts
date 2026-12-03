import { colors, pen, type C } from './draw'
const edge = '#41313d',
  wood = '#844838',
  sun = '#ffe6a5',
  slate = '#56546b',
  stone = '#b2a59b',
  copper = '#d27d3e'

export function landmark(c: C, x: number, y: number, id: number, era: number, i: number) {
  const { p, r, o } = pen(c, x, y)
  const paint = colors[id]
  function box(a: number, b: number, w: number, h: number, col = stone) {
    r(edge, a, b, w, h)
    r(slate, a + 1, b + 1, w - 2, h - 2)
    r(col, a + 1, b + 1, w - 5, h - 3)
    r('#fce1a1', a + 1, b + 1, w - 4, 1)
  }
  function arch(a: number, b: number, w: number, h: number) {
    o(edge, a, b, w, w)
    r(edge, a - w, b, w * 2, h)
    r('#66384a', a - w + 1, b - 1, 2, h)
  }
  if (i === 4) {
    if (era === 1) {
      for (const d of [-1, 1]) {
        p(edge, 2 * d, 0, 14 * d, -27, 18 * d, -27, 5 * d, 0)
        box(d * 10 - 2, -27, 5, 27, wood)
      }
      box(-15, -34, 30, 17, copper)
      r(edge, -11, -30, 20, 7)
      r(paint, -11, -23, 21, 1)
      r(wood, -3, -30, 3, 7)
      p(edge, -20, -30, 0, -46, 19, -30)
      p('#ad5b38', -17, -31, 0, -44, 15, -31)
      p(sun, -15, -33, 0, -44, 6, -33)
      for (let k = 0; k < 5; k++) r(wood, -5, -16 + 4 * k, 10, 2)
    } else if (era === 2) {
      box(-16, -32, 32, 33)
      for (let d = -10; d < 11; d += 6) box(d, -36, 5, 6)
      arch(0, -10, 7, 11)
      r(wood, -4, -8, 8, 8)
      r(edge, 0, -9, 1, 10)
      r(paint, -3, -29, 7, 10)
      for (const a of [-17, 16]) {
        box(a - 7, -31, 15, 32)
        box(a - 9, -34, 19, 7)
        p(edge, a - 10, -32, a, -48, a + 10, -32)
        p('#604060', a - 9, -32, a, -46, a + 8, -32)
        p(paint, a - 8, -33, a, -46, a + 2, -33)
        arch(a, -19, 2, 6)
        box(a - 8, -7, 17, 9)
      }
    } else {
      box(-17, -16, 34, 16, '#a8553f')
      box(-9, -30, 19, 31, copper)
      box(-13, -36, 26, 12, wood)
      r(edge, -11, -34, 22, 6)
      for (let k = -10; k < 10; k += 6) r('#ffe893', k, -33, 4, 4)
      o(slate, 0, -36, 15, 5)
      o('#61808a', 0, -39, 10, 6)
      r('#ffe093', -1, -48, 2, 5)
      arch(0, -9, 4, 9)
      r(paint, -8, -21, 14, 2)
    }
    return true
  }
  if (i === 2 && era >= 2) {
    box(-20, -18, 40, 19)
    box(-13, -28, 26, 29, era === 3 ? copper : '#dac49a')
    for (const a of [-8, 0, 8]) arch(a, -20, 2, 6)
    box(-14, -13, 28, 4)
    arch(0, -5, 4, 6)
    o(edge, 0, -31, 16, 12)
    o('#36546a', 0, -31, 15, 11)
    o(era === 2 ? '#9574b2' : '#439c99', -4, -32, 11, 10)
    p('#fff9bf', -12, -31, -10, -37, -5, -40, -8, -31)
    r(edge, -17, -29, 35, 5)
    r(paint, -16, -29, 31, 2)
    if (era === 3) {
      p(edge, 3, -35, 18, -46, 22, -40, 5, -32)
      p('#eeaa6a', 4, -37, 18, -45, 18, -42, 5, -35)
      o(edge, 19, -43, 3, 4)
    } else {
      r(edge, -1, -47, 3, 7)
      r(paint, -3, -45, 7, 1)
    }
    return true
  }
  if (i === 0) {
    // Timber mill with granary and a rotating sail in the inhabited view.
    box(-4, -17, 27, 17, wood)
    p(edge, -6, -16, 5, -29, 16, -29, 26, -14)
    p(copper, -4, -17, 6, -28, 16, -27, 20, -16)
    r('#ffbb63', 5, -27, 11, 2)
    arch(14, -6, 4, 6)
    p(edge, -23, 1, -18, -31, 0, -31, 5, 1)
    p(era === 3 ? '#bd6241' : '#ffe1a8', -21, -1, -17, -29, 0, -28, 2, -1)
    p('#b48165', -4, -29, 0, -28, 2, -1, -3, -1)
    r(wood, -20, -13, 22, 2)
    r(wood, -18, -25, 19, 2)
    p(edge, -22, -26, -9, -40, 4, -26)
    p(paint, -20, -27, -9, -38, -4, -27)
    arch(-9, -6, 3, 7)
    return true
  }
  if (i === 3 && era === 3) {
    box(-24, -21, 48, 20, wood)
    box(-7, -38, 15, 35, copper)
    o(edge, 0, -31, 8, 8)
    o(sun, 0, -31, 6, 6)
    r(edge, 0, -35, 1, 5)
    r(edge, 0, -31, 4, 1)
    for (const a of [-24, 8]) {
      p(edge, a, -21, a + 3, -28, a + 14, -28, a + 17, -21)
      r('#698398', a + 2, -26, 13, 5)
    }
    return true
  }
  if (i === 1 && era <= 2) {
    box(-20, -18, 33, 18, '#b2724f')
    r(edge, -16, -13, 24, 11)
    r('#ae4b33', -13, -10, 6, 7)
    p(edge, -24, -16, -14, -31, 17, -31, 20, -17)
    p('#7a4441', -22, -18, -13, -30, 15, -30, 17, -18)
    for (let k = -13; k < 15; k += 5) p('#bb6748', k, -29, k + 2, -29, k - 5, -18, k - 8, -18)
    box(12, -38, 9, 25)
    box(10, -40, 13, 5)
    box(7, -19, 20, 19)
    arch(17, -7, 6, 7)
    o('#f47b33', 17, -4, 4, 4)
    r(sun, 16, -6, 2, 4)
    p(edge, -11, -6, 2, -6, -2, -3, -1, 0, -9, 0, -7, -3)
    r('#9aada9', -11, -7, 11, 2)
    return true
  }
  return false
}

export function oldSquare(c: C, era: number, id: number) {
  const { r, o } = pen(c)
  if (era >= 2) {
    const plaza = '#aaa291'
    r(plaza, -475, -9, 950, 21)
    o(plaza, 0, 12, 43, 25)
    for (let i = -230; i <= 230; i += 8)
      for (let j = -8; j < 35; j += 5) {
        const a = i + (j % 2) * 4
        if (j > 8 && a * a + 3 * (j - 10) ** 2 > 1440) continue
        r((i * j) % 3 ? '#c6bc9f' : '#b6b097', a, j, 7, 4)
        r('#e0d0aa', a, j, 5, 1)
      }
    for (const x of [-42, 39, -164, 166]) {
      r(edge, x, -32, 3, 23)
      r('#c7b097', x, -32, 1, 23)
      if (era === 2) {
        r(colors[id], x + 2, -31, 8, 14)
        r(wood, x + 4, -29, 4, 7)
        r(sun, x - 1, -33, 13, 2)
      } else {
        o('#ffe88864', x, -29, 9, 9)
        r(edge, x - 2, -31, 7, 7)
        r('#ffce59', x - 1, -30, 5, 5)
        r('#fff5ab', x, -29, 3, 3)
      }
    }
  }
  if (era === 3) {
    for (let i = -440; i < 440; i += 7) r(wood, i, 79, 4, 12)
    for (const y of [80, 88]) {
      r(edge, -440, y, 880, 3)
      r(stone, -440, y, 880, 1)
    }
    for (let i = 0; i < 3; i++) {
      const a = 118 - 29 * i
      r(edge, a, 69, 28, 15)
      r(i ? '#a3483f' : '#417274', a + 1, 70, 25, 12)
      r('#ebbf74', a + 2, 70, 22, 2)
      for (const x of [a + 5, a + 21]) {
        o(edge, x, 84, 4, 4)
        o(stone, x, 84, 2, 2)
      }
      if (!i) {
        r(edge, a + 19, 60, 5, 11)
        r(slate, a, 64, 11, 9)
        r(sun, a + 2, 67, 6, 3)
      }
    }
  }
}
export function sail(c: C, time: number, era: number) {
  c.save()
  c.translate(-122, -52)
  c.rotate(time * 0.72)
  const { r, o } = pen(c)
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2)
    r(wood, -1, -19, 2, 19)
    r('#7e4b38', -4, -19, 5, 13)
    for (let j = 0; j < 4; j++) r(sun, -4, -18 + j * 3, 4, 2)
  }
  o(edge, 0, 0, 3, 3)
  o('#f6d479', 0, 0, 1.5, 1.5)
  c.restore()
  const { o: bubble } = pen(c)
  for (let j = 0; j < 4; j++) {
    const d = (time * 5 + j * 5) % 22
    const x = 112 + (era === 3 ? -14 : 16),
      y = era === 3 ? -69 : -67
    bubble('#fff6dc49', x + d * 0.62 + Math.sin(d * 0.4) * 3, y - d, 2 + d * 0.28, 3 + d * 0.16)
  }
}
