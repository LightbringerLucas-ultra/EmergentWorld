import { type C, pen, tree } from './draw'
import { animal } from './wildlife'
import { type Activity, clamp } from './natureTrace'
import { box, ink, stone, timber } from './natureGoods'
const pale = '#fff5af'
function shaft(c: C, x: number, y: number, w: number, h: number) {
  const { r } = pen(c, x, y)
  r(ink, 0, 0, w, h)
  r('#c68041', 1, 0, w - 2, h - 1)
  r('#ffe293', 1, 1, h > w ? 1 : w - 3, h > w ? h - 3 : 1)
}
export function banner(c: C, x: number, y: number, hue: string, t: number) {
  const { p, r } = pen(c, x, y),
    flap = Math.round(Math.sin(t * 36))
  shaft(c, x, y - 25, 3, 26)
  r(pale, 0, -27, 3, 3)
  p(ink, 3, -24, 20, -21 + flap, 16, -17, 20, -11, 3, -14)
  p(hue, 3, -23, 17, -21 + flap, 14, -17, 17, -13, 3, -15)
  p('#fffaec', 5, -19, 8, -22, 11, -19, 8, -16)
  r('#ffffff62', 3, -23, 6, 1)
}
function clearing(c: C, mine: boolean) {
  const { r, o } = pen(c)
  o('#34352e64', 2, 9, 47, 22)
  o(mine ? '#846954' : '#81703c', 0, 5, 45, 22)
  o(mine ? '#b5a177' : '#b4aa50', -2, 3, 43, 21)
  o(mine ? '#ceae7e' : '#cbb464', 6, 6, 33, 16)
  for (let i = 0; i < 65; i++) {
    const a = 2.4 * i,
      d = Math.sqrt(i / 62),
      x = Math.cos(a) * 44 * d,
      y = 5 + Math.sin(a) * 21 * d
    r(i % 2 ? '#fff0828a' : '#62594264', x, y, 2 + (i % 4), 1)
    if (i > 53) {
      r('#55623d', x, y - 2, 3, 3)
      r('#aac750', x + 1, y - 3, 1, 3)
    }
  }
}
function chips(c: C, f: number, mine: boolean) {
  if (f * 4.2 < 0.68 || f > 0.72) return
  const t = (f * 4.2 + 0.32) % 1
  if (t > 0.6) return
  const { r, p } = pen(c, 11, -2)
  const k = Math.sin(t * 5)
  for (let i = 0; i < 6; i++) {
    r(
      mine ? '#bce3de' : i % 2 ? '#bc6736' : '#f7bb70',
      t * (i - 3) * 12,
      t * t * 135 - t * (60 + (i % 3) * 23),
      2,
      2,
    )
  }
  c.save()
  c.translate(11, -2)
  c.scale(k, k)
  pen(c).p('#fff7aa', 0, -7, 2, -2, 6, 1, 1, 2, 0, 7, -1, 2, -6, 1, -2, -2)
  c.restore()
  p('#fffef0', 0, -3, 2, 0, 0, 3, -2, 0)
}
export function site(c: C, a: Activity, f: number) {
  const { r, p, o } = pen(c)
  const { kind, amount } = a.log
  const mine = kind === '采矿'
  clearing(c, mine)
  banner(c, -32, -6, a.hue, f)
  if (kind === '伐木') {
    o('#5945318f', 23, 8, 17, 6)
    p('#68412f', 10, 8, 14, 3, 14, -2, 22, -2, 23, 4, 29, 8)
    r('#bf733c', 16, -2, 6, 10)
    r('#95502c', 19, -2, 2, 9)
    o('#ffe299', 18, -2, 5, 2)
    const fall = clamp((f - 0.67) / 0.22)
    if (f < 0.98) {
      c.save()
      c.globalAlpha *= 1 - clamp((f - 0.88) / 0.1)
      c.translate(18, -3)
      c.rotate(fall * fall * 1.4 + Math.sin(f * 26) * 0.025)
      c.scale(2.35, 2.35)
      tree(c, 0, 0, 0, () => 0.28)
      c.restore()
    }
    if (fall > 0)
      for (let i = 0; i < 11; i++) {
        r(i % 2 ? '#426836' : '#9cb339', 28 + ((i * 7) % 35) * fall, -42 + ((i * 3) % 19) + fall * 37, 3, 2)
      }
    if (f > 0.86) {
      timber(c, 24, 16)
      if (amount > 1) timber(c, 32, 9)
    }
    shaft(c, -30, 13, 23, 3)
    shaft(c, -26, 16, 16, 3)
  } else if (mine) {
    p('#353344', 8, 8, 6, -12, 22, -31, 35, -26, 46, -6, 38, 10)
    p('#89a0a9', 8, -12, 22, -29, 32, -20, 23, 3, 9, 6)
    p('#586479', 22, -29, 34, -25, 44, -6, 36, 8, 24, 6, 30, -19)
    p('#bec8bf', 10, -13, 21, -27, 23, -21, 15, -11, 9, -4)
    p('#4c4a59', 16, 7, 13, -5, 16, -18, 18, -9, 22, -4)
    p('#d09864', 32, -15, 39, -8, 35, -7, 40, 0, 32, -6, 34, -9)
    for (let i = 0; i < (f > 0.7 ? 2 : 5); i++) {
      r(i % 2 ? '#514c53' : '#c4dde0', 10 + i * 2, -3 - i * 2, 4, 6)
      r('#fff2c7', 10 + i * 2, -3 - i * 2, 3, 1)
    }
    shaft(c, 4, -26, 4, 23)
    shaft(c, 36, -26, 4, 27)
    shaft(c, 2, -29, 41, 5)
    r('#64523e', 5, -26, 6, 3)
    r('#ecb571', 7, -26, 2, 2)
    r('#544446', 14, -25, 1, 7)
    o('#ffbd4949', 14, -16, 9, 9)
    r(ink, 11, -20, 7, 8)
    r('#ffb344', 12, -19, 5, 6)
    r(pale, 13, -18, 2, 4)
    if (f > 0.5) stone(c, 25, 14)
    if (f > 0.8 && amount > 1) stone(c, 32, 8)
  } else if (kind === '狩猎') {
    if (f < 0.68)
      animal(
        c,
        {
          x: 28 - f * 13,
          y: 5,
          site: 7,
          stag: true,
          left: true,
          action: f > 0.18 ? '警戒' : '采食',
          gait: Math.sin(f * 22),
        },
        false,
      )
    else box(c, 20, 8, a.hue)
    for (let i = 0; i < 6; i++) {
      r('#775138', 17 + i * 4, i % 2 ? 14 : 12, 2, 3)
      r('#775138', 18 + i * 4, i % 2 ? 18 : 16, 2, 2)
    }
  } else box(c, 22, 6, a.hue)
  if (mine || kind === '伐木') chips(c, f, mine)
}

export function tool(c: C, a: Activity, f: number) {
  const { kind } = a.log
  if (kind !== '采矿' && kind !== '伐木') return
  const { p, r } = pen(c)
  const stroke = (f * 4.2) % 1
  const swing = f >= 0.75 ? 0 : Math.max(0, 1 - Math.abs(stroke - 0.68) / 0.33)
  c.save()
  c.translate(1, 1)
  c.rotate(swing * 1.26 + 0.1)
  shaft(c, -1, -14, 3, 17)
  if (kind === '采矿') {
    p(ink, -8, -9, -5, -15, 4, -17, 9, -11, 2, -13, -6, -11)
    p('#c6e1e0', -8, -10, -4, -14, 4, -16, 7, -12, 1, -14)
  } else {
    p(ink, -3, -15, 5, -16, 9, -19, 9, -8, 4, -11, -3, -10)
    p('#6094ab', -2, -14, 5, -15, 8, -17, 8, -10, 4, -12, -2, -11)
    r('#ecfaf9', 7, -16, 2, 6)
  }
  r('#ffcf8a', 0, -3, 3, 4)
  c.restore()
}
