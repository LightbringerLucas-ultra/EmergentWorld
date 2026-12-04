import { pen, type C } from './draw'
import type { Account, Figure, Birth, Death } from '../core/lifeEvents'
import { personSprite } from './resident'
export const unitInterval = (v: number) => Math.max(0, Math.min(1, v))
export const smooth = (v: number) => {
  v = unitInterval(v)
  return v * v * (3 - 2 * v)
}
const ink = '#412e3e',
  light = '#fff1bf'
export function glint(c: C, x: number, y: number, hue = light) {
  const { r } = pen(c, x, y)
  r(hue, -2, 0, 5, 1)
  r(hue, 0, -2, 1, 5)
  r('#fff', 0, 0, 1, 1)
}
function heart(c: C, x: number, y: number) {
  const { r } = pen(c, x, y)
  r('#913f5b', -3, -1, 7, 3)
  r('#ff8495', -3, -2, 3, 2)
  r('#ff8495', 1, -2, 3, 2)
  r('#ff8392', -2, 0, 5, 2)
  r('#dc566d', -1, 2, 3, 1)
  r(ink, 0, 3, 1, 1)
  r('#ffe7c4', -2, -2, 1, 1)
}
function person(c: C, p: Figure, x: number, y: number, frame = 0, k = 1) {
  c.save()
  c.translate(Math.round(x), Math.round(y))
  c.scale(k, k)
  pen(c).o('#35284446', 1, 0, 6, 2)
  personSprite(c, p, frame, false, false)
  c.restore()
}
function flowers(c: C, x: number, y: number) {
  const { r } = pen(c, x, y)
  r('#23634b', -2, -2, 5, 3)
  r('#8aba5e', -3, -2, 3, 2)
  for (const [a, b] of [
    [-2, -3],
    [2, -2],
    [0, -6],
  ]) {
    r(light, a - 1, b, 3, 1)
    r('#ffffff', a, b - 1, 1, 3)
    r('#ffbf54', a, b, 1, 1)
  }
}
function basket(c: C, shown: boolean) {
  const { o, r } = pen(c)
  o('#38253256', 0, 3, 10, 3)
  r(ink, -9, -6, 18, 9)
  r(ink, -7, 2, 14, 3)
  r('#ca7c46', -7, 1, 14, 2)
  r('#f1ab61', -8, -2, 16, 4)
  r(light, -9, -2, 18, 1)
  r('#a05436', -8, -6, 16, 4)
  r('#ffd6a2', -7, -5, 14, 3)
  for (let i = -5; i < 6; i += 3) r('#c07952', i, -1, 1, 3)
  if (shown) {
    r('#fff9ed', -6, -8, 7, 6)
    r('#e3957b', -5, -7, 5, 4)
    r('#ffcb9e', -5, -6, 5, 2)
    r(ink, -4, -6, 1, 1)
    r(ink, -2, -6, 1, 1)
    r('#8dcecc', 0, -7, 6, 5)
    r('#e2ffde', 0, -7, 2, 5)
    r('#5badb9', 4, -4, 2, 2)
  }
}
export function welcome(c: C, b: Birth, u: number) {
  const approach = smooth(u * 3.3)
  person(c, b.mother, -8, -3)
  person(c, b.father, 30 - 20 * approach, 5 - 8 * approach, approach < 1 ? Math.floor(u * 23) : 0)
  if (u > 0.18) basket(c, u > 0.43)
  if (u > 0.39 && u < 0.76) {
    const t = (u - 0.39) / 0.37
    c.save()
    c.globalAlpha *= Math.sin(t * Math.PI)
    for (let i = 0; i < 6; i++) {
      const a = i * 1.047
      glint(c, Math.cos(a) * (6 + 15 * t), -5 + Math.sin(a) * (5 + 13 * t))
    }
    c.restore()
  }
  if (u > 0.5) heart(c, 1, -10 - 9 * smooth((u - 0.5) * 4))
  if (u > 0.74) flowers(c, -12, 4)
}
export function farewell(c: C, d: Death, u: number) {
  const { o, r } = pen(c)
  const fade = smooth((u - 0.32) / 0.27),
    walk = smooth((u - 0.12) / 0.53)
  if (fade < 1) {
    c.save()
    c.globalAlpha *= 1 - fade
    if (d.at !== undefined && d.cause === '年老') {
      const rest = smooth((u - 0.17) / 0.15)
      const x = -12 * (1 - smooth(u / 0.18))
      const stick = pen(c, x - 5, -2)
      stick.r('#543738', 0, -6, 2, 9)
      stick.r('#dfb373', 0, -7, 3, 2)
      c.translate(x, 0)
      c.scale(1, 1 - rest * 0.18)
      person(c, d.person, 0, 0, x ? Math.floor(u * 56) : 0)
    } else person(c, d.person, 0, 0)
    c.restore()
  }
  if (fade > 0) {
    c.save()
    c.globalAlpha *= fade
    o('#2535485a', 1, 1, 8, 2)
    r('#44465a', -4, -10, 9, 11)
    r('#a6abb5', -4, -9, 7, 9)
    r('#bccad0', -3, -11, 6, 3)
    r('#e5e4d7', -2, -11, 4, 1)
    r('#516077', -2, -7, 4, 1)
    r('#516077', -1, -5, 2, 1)
    r('#576679', -6, 0, 12, 2)
    r('#bdc7b9', -6, 0, 10, 1)
    if (u > 0.69) flowers(c, -3, 2)
    c.restore()
  }
  d.kin
    .slice(0, 2)
    .forEach((p, i) =>
      person(
        c,
        p,
        (27 - 15 * walk) * (i ? 1 : -1),
        4 - 4 * walk,
        walk < 1 && walk > 0 ? Math.floor(25 * u) : 0,
        p.age < 64 ? 0.83 : 1,
      ),
    )
  if (u > 0.34 && u < 0.9) {
    const v = (u - 0.34) / 0.56
    c.save()
    c.globalAlpha *= Math.sin(v * Math.PI)
    glint(c, 3 * Math.sin(v * 5), -11 - v * 18, '#cfecff')
    glint(c, -6 + 6 * v, -6 - 15 * v, '#a9e5ff')
    c.restore()
  }
}
function chest(c: C, open: boolean) {
  const { r, o } = pen(c)
  o('#13253055', 1, 1, 9, 2)
  r(ink, -7, -7, 14, 8)
  r('#ab5939', -6, -7, 12, 7)
  r('#e0a261', -6, -6, 12, 1)
  r(ink, -7, open ? -13 : -10, 14, 5)
  r('#d47a3a', -6, open ? -12 : -9, 12, 3)
  r(light, -5, open ? -12 : -9, 10, 1)
  if (open) {
    r('#5b3e3e', -6, -9, 12, 3)
    r('#fac263', -4, -8, 7, 1)
  }
  for (const x of [-5, 3]) {
    r('#ffc153', x, -7, 2, 7)
    r('#fce19b', x, -6, 1, 6)
  }
  r('#e9bb5f', -1, -5, 2, 3)
}
export function payee(c: C, p: Figure | undefined, account: Account, dir: number, u: number) {
  if (p && p.age < 4) {
    basket(c, true)
    return
  }
  if (p) {
    const approach = smooth(u / 0.3),
      leave = smooth((u - 0.78) / 0.22)
    person(
      c,
      p,
      dir * (14 - 14 * approach + 7 * leave),
      0,
      approach < 1 || (leave > 0 && leave < 1) ? Math.floor(24 * u) : 0,
      p.age < 64 ? 0.85 : 1,
    )
  } else {
    chest(c, u > 0.18 && u < 0.83)
    if (account.kind === '国库') {
      const { r } = pen(c)
      r('#f5bf56', -3, -17, 7, 2)
      for (const x of [-3, 0, 3]) r(light, x, -19, 1, 3)
    }
  }
}
export function coin(c: C, x: number, y: number, copper: boolean) {
  const { r } = pen(c, x, y)
  r(ink, -2, -3, 5, 7)
  r(ink, -3, -2, 7, 5)
  r(copper ? '#e27c49' : '#e8a833', -2, -2, 5, 5)
  r(copper ? '#ffaf6d' : '#ffe765', -2, -2, 4, 4)
  r(light, -1, -2, 3, 1)
  r(copper ? '#824330' : '#c48524', 0, 0, 1, 1)
}
export function pay(c: C, x: number, y: number, amount: number, copper: boolean, u: number) {
  for (let i = 0; i < Math.min(amount, 3); i++) {
    const v = unitInterval((u - 0.22 - i * 0.08) / (0.56 - (Math.min(3, amount) - 1) * 0.08))
    if (v > 0 && v < 1) coin(c, x * smooth(v), -8 + y * smooth(v) - 13 * Math.sin(Math.PI * v), copper)
  }
  if (u > 0.78) {
    coin(c, x, y - 20, copper)
    glint(c, x + 4, y - 23)
  }
}
