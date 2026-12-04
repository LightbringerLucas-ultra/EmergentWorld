import { type C, pen } from './draw'
import { type Activity, type ActionFrame, clamp } from './natureTrace'
import { ink, fish, box } from './natureGoods'
import { banner } from './natureLand'

const cream = '#ffe19f',
  blue = '#bff6e8'
export function dock(c: C, dx: number, dy: number, hue: string, p: number) {
  c.save()
  c.rotate(Math.atan2(dy, dx))
  const { r, o } = pen(c)
  r('#23354978', -20, -8, 92, 27)
  for (let i = 0; i < 12; i++) {
    const x = i * 7 - 17
    r('#55363a', x, -13, 8, 26)
    r(i % 2 ? '#c78150' : '#d49754', x, -12, 6, 23)
    r(cream, x, -12, 1, 23)
    r('#ac6237', x + 3, -7 + (i % 4), 1, 8)
  }
  for (let x = -15; x < 69; x += 26)
    for (const y of [-12, 12]) {
      o(ink, x, y, 4, 4)
      o('#dcad65', x - 1, y - 1, 3, 3)
      r(cream, x - 2, y - 2, 2, 2)
    }
  c.restore()
  box(c, dy * 18, -dx * 16, hue)
  banner(c, -dx * 12 - dy * 18, dx * 15 - dy * 11, hue, p)
}
export function shoal(c: C, p: number) {
  const { o, r } = pen(c)
  for (let i = 0; i < 7; i++) {
    const x = ((i % 3) - 1) * 14 + Math.sin(p * 13 + i) * 10,
      y = Math.floor(i / 3) * 7
    o('#13486474', x, y, 6, 2)
    r('#effffe9c', x + 2, y, 4, 1)
  }
  r(blue, 13, 22, 10, 1)
  r('#83faff', -26, 19, 7, 1)
}

// River crossings in a receipt are passable land steps. The platform is
// part of this scene, never a persistent bridge or a second sea voyage.
export function raft(c: C, p: number) {
  const { r, o } = pen(c)
  o('#22547092', -6, 19, 42, 8)
  for (let x = -36; x <= 22; x += 6) {
    r('#51403a', x, -5, 6, 26)
    r('#b67247', x, -5, 5, 23)
    r('#eaa966', x, -5, 2, 23)
    o('#efc887', x + 3, 19, 2.5, 2)
  }
  for (const y of [-2, 12]) {
    r('#644137', -36, y, 60, 3)
    r('#f8d68a', -36, y, 60, 1)
  }
  for (let i = 0; i < 5; i++)
    r(i % 2 ? '#5cd9df' : '#ceffee', -38 + i * 12 + 2 * Math.sin(p * 82 + i), 22 + (i % 3), 8 + i, 1)
}
export function net(c: C, work: number) {
  const f = clamp((work - 0.04) / 0.26) * (1 - clamp((work - 0.59) / 0.31))
  if (f <= 0) return
  const x = 15 + 26 * f,
    y = 8 + 17 * f - 12 * Math.sin(f * Math.PI)
  c.save()
  c.lineWidth = 1.5
  c.strokeStyle = '#fff2c0'
  c.beginPath()
  c.moveTo(17, 0)
  c.lineTo(x, y)
  c.stroke()
  c.translate(x, y)
  c.scale(0.24 + 0.76 * f, 0.55 * (0.24 + 0.76 * f))
  const { r, o } = pen(c)
  o('#0c587ca0', 0, 0, 23, 23)
  if (work > 0.42) {
    fish(c, 5, 1)
    fish(c, -6, -8)
  }
  for (let i = -18; i <= 18; i += 6) {
    const l = Math.sqrt(22 * 22 - i * i)
    r('#e9ffff99', i, -l, 1.2, l * 2)
    r('#dcffeabe', -l, i, l * 2, 1.5)
  }
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5
    const x = Math.cos(angle) * 22,
      y = Math.sin(angle) * 22
    o(i % 2 ? '#ff9a47' : cream, x, y, 3, 3)
    r('#fff8df', x - 2, y - 2, 2, 3)
  }
  c.restore()
  if (work > 0.66) for (let i = 0; i < 6; i++) pen(c).r(blue, x + Math.cos(i) * 13, y + i * 2, 1, 3)
}

export function skiff(c: C, a: Activity, f: ActionFrame, moored: boolean) {
  const { r, o, p } = pen(c),
    trade = a.log.kind === '海贸'
  o('#16516f94', 0, 12, 39, 10)
  for (let i = 0; i < 4; i++) {
    const x = -29 - ((i * 7 + f.p * 120) % 16)
    r('#90eff3', x, 4 + i * 4, 11 + i * 4, 1)
    r('#fffde2', x + 5, 5 + i * 4, 11, 1)
  }
  p(ink, -38, -4, -22, -10, 27, -10, 40, -5, 27, 13, 16, 17, -30, 14)
  p('#974b39', -36, -4, 38, -4, 25, 12, 14, 15, -28, 12)
  p('#e08a47', -36, -4, -21, -9, 32, -8, 37, -4, 20, 7, -29, 4)
  p('#93593d', -31, -4, -21, -7, 30, -7, 28, -3, 21, 4, -26, 2)
  r(cream, -30, 3, 52, 2)
  r('#e4924f', -28, 8, 46, 2)
  for (let i = -25; i < 21; i += 9) {
    r(ink, i, 7, 3, 3)
    r('#d6ac76', i + 1, -4, 4, 6)
  }
  r('#453042', 0, -42, 3, 45)
  r(cream, 1, -43, 1, 45)
  if (!moored && !f.harvesting) {
    p('#b87041', -1, -40, -29, -10, -28, -5, -1, -6)
    p('#fff1bf', -2, -39, -28, -9, -2, -8)
    p('#eed49c', -2, -39, -24, -11, -4, -16, -2, -9)
    p('#fff8d9', -2, -39, -5, -23, -23, -12)
    if (trade) p(a.hue, 4, -35, 22, -10, 5, -13)
  } else {
    r('#563842', -28, -26, 30, 6)
    r('#ffda92', -28, -27, 30, 5)
    for (const x of [-20, -6]) r('#874736', x, -27, 2, 6)
  }
  p(ink, 2, -43, 21, -37, 2, -34)
  p(a.hue, 3, -42, 19, -37, 3, -35)
  r('#fffeeb', 5, -40, 3, 3)
  if (!moored && (f.loaded || f.work > 0.86)) {
    box(c, -16, -3, a.hue)
    if (!trade) fish(c, -16, -10)
  }
  if (!moored && f.harvesting) net(c, f.work)
}
