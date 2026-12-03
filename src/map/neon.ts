import { type C, pen, colors } from './draw'
const ink = '#101b3a',
  blue = '#3778a9',
  pale = '#badcff',
  cyan = '#60f9ff',
  pink = '#ff86f3',
  green = '#65ffc6',
  white = '#effffc'

function glow(c: C, color: string, x: number, y: number, radius: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, radius)
  g.addColorStop(0, color + '65')
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(x - radius, y - radius, 2 * radius, 2 * radius)
}

export function futuristic(c: C, x: number, y: number, id: number, role: number) {
  c.save()
  c.translate(x, y)
  const { p, o, r } = pen(c)
  const hue = [green, '#ffa95c', pink, '#ffc563', cyan, cyan, colors[id]][role]
  glow(c, hue, 0, -15, 45)
  function box(a: number, b: number, w: number, h: number) {
    r(ink, a, b, w, h)
    r('#26355e', a + 1, b + 1, w - 2, h - 2)
    r(blue, a + 1, b + 1, w - 6, h - 4)
    r(pale, a + 1, b + 1, w - 6, 2)
    r('#778cb5', a + 1, b + 3, 2, h - 5)
  }
  function disc(a: number, b: number, w: number, h: number) {
    o(ink, a, b + 3, w, h)
    o(hue, a, b + 1, w - 1, h)
    o('#38467e', a, b, w, h)
    o('#83a9d2', a, b - 2, w - 1, h)
    o('#293463', a, b - 3, w - 3, h - 1)
  }
  // Every structure has a different profile and function.
  disc(0, -5, 28, 6)
  switch (role) {
    case 0: {
      // Terraced biosphere under a glass dome
      o(ink, 0, -17, 24, 22)
      o('#397794', 0, -18, 23, 20)
      o('#79ccca', -4, -19, 17, 17)
      o('#174967', 0, -13, 22, 14)
      for (let i = 0; i < 7; i++) {
        const a = i * 5 - 16,
          b = -12 - (i % 3) * 3
        r('#874746', a, b, 2, 7)
        o('#247652', a, b - 2, 6, 5)
        o('#68ce64', a - 2, b - 4, 4, 4)
        r('#e9ff9f', a - 3, b - 6, 3, 1)
      }
      for (const w of [10, 23]) {
        c.beginPath()
        c.ellipse(0, -13, w, 24, 0, Math.PI, Math.PI * 2)
        c.strokeStyle = hue
        c.lineWidth = 1.7
        c.stroke()
      }
      r('#b5fffbad', -18, -28, 36, 1)
      r('#c5fffeaa', -23, -18, 46, 1)
      r(white, -11, -32, 5, 1)
      r(white, -9, -34, 1, 5)
      box(-23, -12, 46, 11)
      r(ink, -22, -10, 43, 5)
      for (let i = -20; i < 22; i += 6) r(hue, i, -9, 3, 2)
      box(-7, -13, 15, 15)
      r(ink, -3, -9, 6, 10)
      break
    }
    case 1: {
      // Robotic assembly berth with hinged cranes
      box(-22, -18, 43, 17)
      r(ink, -18, -15, 33, 12)
      for (let i = -17; i <= 15; i += 6) r(hue, i, -4, 3, 2)
      box(-9, -20, 15, 14)
      r('#17274c', -8, -15, 11, 6)
      r(cyan, -6, -14, 7, 2)
      for (const dir of [-1, 1]) {
        c.save()
        c.scale(dir, 1)
        box(15, -25, 10, 22)
        p(ink, 15, -20, 12, -39, 18, -40, 22, -21)
        p('#d66539', 17, -22, 14, -38, 17, -39, 21, -22)
        p(hue, 16, -22, 13, -38, 15, -38, 19, -22)
        p(ink, 14, -42, 2, -31, 6, -26, 18, -37)
        p(hue, 14, -40, 4, -31, 6, -29, 16, -38)
        r(ink, 3, -33, 4, 10)
        r(pale, 4, -31, 1, 6)
        for (const [a, b] of [
          [15, -38],
          [19, -22],
        ]) {
          o(ink, a, b, 5, 5)
          o(blue, a, b, 4, 4)
          o(cyan, a, b, 2, 2)
        }
        c.restore()
      }
      glow(c, hue, 0, -23, 9)
      r(white, -2, -23, 4, 1)
      r(hue, 0, -25, 1, 5)
      break
    }
    case 2: {
      // Research core suspended between three rings
      for (const dir of [-1, 1]) {
        c.save()
        c.scale(dir, 1)
        p(ink, 9, -3, 23, -5, 19, -26, 16, -20)
        p(blue, 12, -6, 21, -7, 18, -24)
        p(pale, 11, -6, 13, -6, 18, -24)
        r(cyan, 18, -16, 1, 8)
        c.restore()
      }
      box(-7, -18, 15, 18)
      r(ink, -5, -13, 9, 12)
      r(hue, -3, -13, 2, 9)
      disc(0, -17, 16, 6)
      glow(c, hue, 0, -32, 18)
      p('#583ba4', 0, -47, 11, -32, 0, -19, -10, -32)
      p('#e984ff', 0, -47, 3, -32, -10, -32)
      p('#ab90ff', 0, -19, 3, -32, -10, -32)
      p('#ffe7fd', 0, -46, 0, -33, -6, -32)
      for (const dir of [-1, 1]) {
        c.beginPath()
        c.ellipse(0, -32, 20, 6, 0.25 * dir, 0, 7)
        c.lineWidth = 1
        c.strokeStyle = dir > 0 ? hue : cyan
        c.stroke()
      }
      r(white, 14, -41, 1, 6)
      r(white, 12, -39, 5, 2)
      break
    }
    case 3: {
      // Cargo skiff and market platform
      box(-20, -17, 39, 17)
      r(ink, -18, -15, 30, 10)
      r(pink, -18, -13, 29, 2)
      for (let i = -15; i < 14; i += 8) {
        r('#d79149', i, -10, 6, 7)
        r(hue, i, -10, 6, 1)
      }
      disc(0, -20, 25, 4)
      p(ink, -28, -29, 18, -33, 25, -44, 26, -25, -18, -22)
      p('#3670ab', -25, -29, 18, -31, 24, -40, 23, -26, -18, -23)
      p('#a2d3eb', -24, -28, -10, -35, 10, -35, 19, -30)
      p('#184773', -19, -29, -9, -34, 1, -34, -4, -30)
      r(cyan, -10, -32, 6, 1)
      r(hue, -18, -27, 39, 1)
      p(pink, 4, -28, 17, -25, 13, -22, 3, -24)
      for (const a of [-14, 16]) {
        glow(c, cyan, a, -23, 6)
        r(white, a, -24, 3, 1)
      }
      break
    }
    case 4: {
      // Observation spire with an elevated command deck
      for (const dir of [-1, 1]) {
        c.save()
        c.scale(dir, 1)
        p(ink, 6, 0, 22, -4, 16, -30, 8, -20)
        p(blue, 8, -3, 19, -4, 15, -28, 10, -21)
        p(pale, 8, -4, 11, -4, 14, -26)
        r(hue, 14, -18, 2, 13)
        c.restore()
      }
      box(-7, -33, 14, 33)
      r(ink, -4, -27, 8, 26)
      for (let i = 0; i < 5; i++) r(hue, -3, -26 + 4 * i, 4, 2)
      disc(0, -29, 20, 5)
      o('#2a668e', 0, -35, 14, 5)
      r(ink, -14, -35, 29, 5)
      for (let i = -12; i < 12; i += 5) r(cyan, i, -34, 4, 3)
      disc(0, -37, 16, 3)
      r(pale, -1, -48, 2, 8)
      glow(c, hue, 0, -46, 10)
      r(white, -2, -47, 4, 2)
      break
    }
    default: {
      box(-21, -23, 22, 21)
      box(-4, -33, 22, 31)
      for (let i = 0; i < 4; i++) {
        r(ink, -1, -28 + i * 6, 14, 4)
        r(hue, 0, -28 + i * 6, 10, 2)
        if (i < 3) r(cyan, -18, -17 + i * 6, 11, 2)
      }
      r(white, 17, -26, 2, 18)
    }
  }
  c.restore()
}

export function neonGround(c: C, id: number, river: boolean, houses: number, bay: boolean) {
  const { r, o } = pen(c)
  c.save()
  c.globalCompositeOperation = 'multiply'
  r('#4c639b', -600, -280, 1200, 560)
  c.restore()
  r('#25166d48', -600, -280, 1200, 560)
  // Illuminated ramps, pavement markings and urban skyline at the tree line.
  const paths = [
    [-600, -2, 600, -2],
    [-3, -40, -3, 35, -13, 49, -13, bay ? 120 : 180],
    [-113, -27, -113, -2],
    [112, -26, 112, -2],
    [-145, 55, -48, 55, -5, 13, 44, 56, 144, 56],
  ]
  for (const [width, color] of [
    [24, ink],
    [22, '#4d73a3'],
    [20, '#273756'],
    [17, '#3c496e'],
  ] as const) {
    c.beginPath()
    for (const path of paths) {
      c.moveTo(path[0], path[1])
      for (let i = 2; i < path.length; i += 2) c.lineTo(path[i], path[i + 1])
    }
    c.strokeStyle = color
    c.lineWidth = width
    c.lineJoin = 'bevel'
    c.stroke()
  }
  for (let k = -590; k < 600; k += 13) {
    r('#708ab8', k, -2, 8, 1)
    r(k % 3 ? cyan : pink, k, -12, 4, 1)
    r(cyan, k, 8, 4, 1)
  }
  for (let i = -190; i <= 190; i += 38) {
    if (((i / 38 + 5) * 7 + id) % 11 >= houses) continue
    c.save()
    c.translate(i, -82 - Math.abs(i % 23))
    c.scale(0.75, i % 3 ? 1 : 1.4)
    futuristic(c, 0, 0, id, 6)
    c.restore()
  }
  for (const a of [-40, 39, -166, 166]) {
    r(ink, a, -17, 3, 13)
    r(blue, a, -17, 1, 12)
    r(cyan, a - 3, -18, 8, 2)
    glow(c, cyan, a, -17, 15)
  }
  if (river)
    for (const a of [-24, -3]) {
      r(cyan, a, 96, 1, bay ? 24 : 50)
      for (let i = 0; i < (bay ? 2 : 4); i++) glow(c, cyan, a, 101 + 13 * i, 8)
    }
  for (let i = 0; i < 4; i++) {
    r('#174764', -87, -52 + i * 6, 39, 5)
    r(green, -85, -51 + i * 6, 34, 2)
  }
  for (const a of [80, -146])
    for (let k = 0; k < 5; k++) {
      const x = a + (k % 3) * 7 - 10,
        y = (a < 0 ? -20 : -33) - Math.floor(k / 3) * 6
      r(ink, x, y - 7, 8, 8)
      r(blue, x + 1, y - 6, 6, 6)
      r(pale, x + 1, y - 6, 6, 1)
      r(green, x + 3, y - 3, 2, 2)
    }
  o(ink, 0, 12, 36, 20)
  o('#4f7095', 0, 11, 35, 19)
  o(cyan, 0, 11, 32, 18)
  o('#394565', 0, 11, 31, 17)
  o(ink, 0, 13, 12, 6)
  o(cyan, 0, 11, 11, 6)
  o('#203a63', 0, 9, 11, 6)
}

export function beacon(c: C, time: number) {
  const { o, p, r } = pen(c)
  glow(c, cyan, 0, 1, 16)
  const y = -4 + Math.sin(time * 2)
  p('#69f9ef47', -9, y, 8, y, 3, 9, -3, 9)
  o(cyan, 0, y, 6, 6)
  o('#4b71ad', 0, y, 5, 5)
  c.beginPath()
  c.ellipse(0, y, 9, 3, Math.sin(time * 0.42) * 0.5, 0, 7)
  c.lineWidth = 1
  c.strokeStyle = green
  c.stroke()
  r(white, -3, y - 3, 2, 2)
  for (let i = 0; i < 18; i++) {
    const x = ((i * 47 + time * 13) % 410) - 205
    r(i % 2 ? cyan : pink, x, -100 + Math.sin(i * 17) * 19, 3, 1)
  }
}
