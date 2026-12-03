import { type C, pen, surface, rng, colors, darken } from './draw'

import { building } from './building'

export function village(id: number, stage: number, era: number) {
  const c = surface(100, 94)
  c.translate(50, 70)
  const shadow = '#28353765',
    outline = '#443440',
    wall = '#ffe4a8'
  const light = colors[id],
    roof = ['#d58339', '#c95142', '#8654ad', '#327eac'][id] ?? darken(light, 0.3)
  const dark = ['#89412d', '#75273c', '#533473', '#244672'][id] ?? darken(light, 0.56)
  const { o, p, r } = pen(c)
  o(shadow, 4, 2, 36, 15)
  o('#b39156', 0, 0, 36, 16)
  o('#dcb672', 0, -3, 34, 15)
  if (!stage) {
    for (let i = 0; i < 8; i++) r('#735e4d', i * 7 - 26, -i % 3, 5, (i % 5) + 2)
    r(outline, 2, -18, 2, 21)
    return c.canvas
  }
  function house(x: number, y: number, tower = false) {
    const { p, r, o } = pen(c, x, y)
    const t = tower ? -26 : -12
    o(shadow, 5, -1, 14, 4)
    r(outline, -9, t, 18, 2 - t)
    r(wall, -7, t, 9, -t)
    r('#ad7963', 2, t, 5, -t)
    r('#dcb081', -7, t + 2, 9, 3)
    r(outline, -4, -6, 4, 7)
    r('#6c4950', 4, t + 5, 2, 4)
    if (tower) {
      r('#955c43', -8, -13, 16, 2)
      r('#fff2bd', -8, -14, 10, 1)
      r(outline, -4, -21, 3, 5)
    }
    const tip = t - (tower ? 19 : 11)
    p(outline, -12, t + 3, -1, tip - 2, 3, tip - 1, 12, t + 2, 4, t + 4)
    p(dark, 1, tip, 10, t, 3, t + 2, -1, t)
    p(roof, 0, tip, 4, t + 1, -10, t)
    p(light, 0, tip, -4, t - 2, -9, t)
    r(light, -7, t - 1, 6, 1)
    r('#ffedc4', -1, tip, 2, 2)
  }
  if (era !== 2) {
    if (stage >= 3) house(-28, -9)
    if (stage >= 4) house(28, -9)
    building(c, 0, -4, era, id, 4)
    for (const dir of stage >= 2 ? [-1, 1] : [1]) {
      c.save()
      c.translate(20 * dir, 5)
      c.scale(0.57, 0.57)
      building(c, 0, 0, era, id, 0)
      c.restore()
    }
  } else {
    if (stage >= 2) {
      house(-19, -10)
      house(14, -11)
    }
    if (stage >= 3) {
      house(-30, 1)
      house(30, 0)
    }
    house(0, -3, true)
    house(-15, 6)
    house(16, 5)
    if (stage >= 4) house(4, 13)
    else {
      p('#f7d893', -2, 0, 3, 0, 6, 12, -6, 12)
    }
  }
  r(outline, -1, -63, 3, 15)
  r('#fff1ae', -1, -63, 1, 15)
  o('#ffe390', 0, -64, 2, 2)
  return c.canvas
}
export function flag(c: C, x: number, y: number, color: string, t: number) {
  const { p } = pen(c, x, y)
  const a = Math.round(Math.sin(t * 4) * 2),
    b = Math.round(Math.cos(t * 4) * 3)
  p('#423449', 0, -1, 12, a - 1, 25, b - 1, 20, b + 7, 25, b + 14, 12, a + 14, 0, 14)
  p(color, 1, 1, 12, a + 1, 22, b + 1, 18, b + 7, 22, b + 12, 12, a + 12, 1, 12)
  p('#29153839', 11, a + 1, 15, a + 1, 15, a + 12, 11, a + 12)
  p('#ffffff88', 1, 1, 12, a + 1, 11, a + 3, 1, 3)
  p('#fff8d9', 6, 3, 9, 7, 6, 10, 3, 7)
}

export function ship() {
  const c = surface(46, 48),
    { r, o, p } = pen(c, 20, 38)
  o('#05244e4a', 4, 3, 18, 4)
  r('#92eee8', -18, 1, 31, 2)
  r('#83d4dd', -20, 5, 7, 1)
  p('#442f34', -15, -5, 19, -8, 10, 1, -10, 1)
  p('#b16836', -13, -4, 14, -6, 9, -2, -11, -1)
  r('#d99545', -13, -5, 24, 2)
  r('#432f32', -2, -32, 2, 28)
  p('#ff8060', -2, -32, -12, -31, -3, -27)
  p('#fff3ca', -3, -26, -3, -8, -16, -7)
  p('#cdb782', -3, -26, -4, -10, -16, -7, -6, -12)
  p('#fff5cf', 0, -27, 7, -22, 14, -10, 1, -8)
  p('#e7bb76', 0, -27, 5, -12, 14, -10, 1, -8)
  return c.canvas
}

export function cloud(seed: string) {
  const c = surface(105, 42),
    rand = rng(seed),
    { r } = pen(c)
  for (let i = 0; i < 20; i++) {
    const x = rand() * 62 + 19,
      y = 30 - i * 0.64 + Math.abs(x - 48) * 0.2
    const h = 4 + rand() * 10,
      w = h * 1.38
    for (let a = -Math.floor(h); a <= 3; a++) {
      const b = Math.round(Math.sqrt(1 - (a / h) ** 2) * w)
      r(a < -h * 0.4 ? '#ffffed' : a < -1 ? '#ddf5fb' : a < 1 ? '#afd9eb' : '#8aadc5', x - b, y + a, 2 * b, 1)
    }
  }
  r('#c0e6f0', 3, 37, 26, 1)
  r('#efffff', 74, 32, 30, 1)
  return c.canvas
}
