export const cellSize = (width: number) => (width > 200 ? 6 : 10)
export { colors } from '../palette'
export function darken(color: string, amount: number) {
  const rgb = [1, 3, 5].map((j, i) =>
    Math.round(parseInt(color.slice(j, j + 2), 16) * (1 - amount) + [25, 16, 44][i] * amount),
  )
  return 'rgb(' + rgb.join(',') + ')'
}

export type C = CanvasRenderingContext2D
export { layoutRandom as rng } from '../core/layoutRandom'

export function surface(width: number, height: number) {
  const el = document.createElement('canvas')
  el.width = width
  el.height = height
  return el.getContext('2d')!
}

export function pen(c: C, x = 0, y = 0) {
  return {
    r(fill: string, a: number, b: number, w: number, h: number) {
      c.fillStyle = fill
      c.fillRect(Math.round(x + a), Math.round(y + b), Math.round(w), Math.round(h))
    },
    p(fill: string, ...points: number[]) {
      c.fillStyle = fill
      c.beginPath()
      for (let i = 0; i < points.length; i += 2) c.lineTo(x + points[i], y + points[i + 1])
      c.fill()
    },
    o(fill: string, a: number, b: number, w: number, h: number) {
      c.fillStyle = fill
      c.beginPath()
      c.ellipse(x + a, y + b, w, h, 0, 0, 7)
      c.fill()
    },
  }
}

export type Rand = () => number
const woods = [
  ['#193f43', '#226451', '#33855a', '#6aad56', '#accc69'],
  ['#173e42', '#225655', '#29765d', '#4ca36a', '#8ec677'],
  ['#234744', '#346143', '#669342', '#9cba48', '#dadd6a'],
  ['#584435', '#95643c', '#b98536', '#dcb244', '#f6db66'],
  ['#233f4e', '#31546a', '#487f79', '#72b091', '#bcd9aa'],
]
export function tree(c: C, x: number, y: number, k: number, rand: Rand) {
  const { r, o, p } = pen(c, x, y)
  const [a, b, d, e, f] = woods[k]
  const tall = rand() < 0.4 || k === 4 || k === 1
  o('#173f474b', 3, 0, 7, 2)
  r('#534734', -1, -6, 3, 7)
  r('#ad7944', -1, -3, 1, 3)
  if (tall) {
    const h = 12 + rand() * 9
    for (let i = 0; i < 3; i++) {
      const n = 6 - i,
        t = -4 - i * h * 0.22
      p(a, 0, t - h * 0.5, n, t, 1, t + 2, -n, t)
      p(d, 0, t - h * 0.5, 2, t - 1, 0, t - 2, -3, t, -n, t - 1)
      p(e, 0, t - h * 0.5, -2, t - 3, -n, t - 1)
      r(f, -3, t - 4, 2, 1)
    }
  } else {
    const v = rand() * 4
    o(a, 1, -8, 6, 6)
    o(b, -1, -10 - v, 6, 6)
    o(b, 4, -8, 4, 4)
    o(d, -4, -8, 4, 4)
    o(d, 0, -12 - v, 5, 5)
    o(e, -2, -13 - v, 4, 3)
    r(f, -4, -15 - v, 3, 1)
    r(e, -6, -10, 3, 2)
    r(d, 3, -10, 3, 2)
    r(e, 2, -12, 2, 1)
    r(b, -1, -8, 2, 2)
  }
}

// A ridge and its secondary gullies divide each peak into lit and shaded faces.
export function peak(c: C, x: number, y: number, snow: boolean, rand: Rand, small = false, frost = false) {
  const h = (small ? 14 : snow ? 47 : 28) * (0.8 + 0.65 * rand())
  c.save()
  c.translate(x, y)
  c.scale(((0.78 + rand() * 0.65) * h) / 52, h / 52)
  const { p, o } = pen(c)
  const a = -11 + rand() * 18
  o('#1e41444f', 10, -4, 39, 9)
  const shade = snow || frost ? '#344660' : '#494450',
    mid = snow || frost ? '#63768c' : '#836b62'
  const warm = snow || frost ? '#9298a2' : '#b79570',
    light = snow || frost ? '#c2c1af' : '#dfbb82'
  p(
    shade,
    -41,
    -3,
    -23,
    -21,
    a - 16,
    -29,
    a,
    -51,
    a + 12,
    -36,
    a + 14,
    -38,
    26,
    -19,
    39,
    -5,
    26,
    -5,
    18,
    1,
    4,
    -3,
    -7,
    3,
    -19,
    -1,
  )
  p(mid, a, -51, a + 2, -34, -2, -23, 2, -13, -8, 3, -20, -3, -40, -3, -24, -21, a - 16, -29)
  p(warm, a, -51, a - 1, -36, -12, -28, -9, -22, -26, -9, -21, -18, -39, -3, -22, -24, a - 16, -29)
  p(light, a, -50, a - 4, -37, a - 16, -27)
  p(light, a - 12, -31, -15, -23, -34, -9)
  p(warm, -3, -25, 0, -16, -10, -4, -7, -12, -17, -6)
  p(light, -3, -23, -6, -15, -17, -6)
  p(mid, a + 14, -38, 24, -13, 14, -24, 12, -20)
  p(warm, a + 14, -38, a + 13, -32, 12, -25)
  p(mid, a + 4, -32, 8, -21, 7, -18, 18, -4, 5, -14)
  p(mid, 22, -21, 35, -8, 25, -13)
  if (snow || frost) {
    p(
      '#98bbd1',
      a,
      -51,
      a + 12,
      -36,
      a + 14,
      -38,
      23,
      -23,
      a + 13,
      -32,
      12,
      -23,
      a + 4,
      -36,
      6,
      -23,
      0,
      -29,
      -4,
      -21,
      -9,
      -28,
    )
    p('#d9e9ef', a, -51, a + 4, -39, a + 1, -38, -3, -24, -8, -29, -15, -24, -14, -29, -24, -19, a - 16, -29)
    p('#fffced', a, -51, a - 1, -39, -9, -30, -7, -36, -20, -24, a - 15, -31)
    p('#fffdec', a + 14, -38, a + 15, -34, 12, -30)
    p('#e5edf0', -3, -23, -6, -17, -13, -11)
    if (frost) {
      p('#c4dfe8', a - 15, -28, -18, -20, -37, -5, -22, -22)
      p('#f0fbf5', a - 15, -28, -18, -22, -35, -7, -25, -21)
      p('#a2c1d4', 10, -25, 17, -22, 24, -12, 11, -20)
      p('#dfeced', -8, -20, -18, -7, -7, -13, -9, -9, -3, -18)
    }
  }
  c.restore()
}
