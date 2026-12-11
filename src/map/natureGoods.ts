import { pen, type C } from './draw'
import type { Kind } from './natureTrace'

export const ink = '#382e38'
export function timber(c: C, x: number, y: number) {
  const { r, o } = pen(c, x, y)
  r(ink, -10, -4, 18, 9)
  o(ink, 7, 0, 4, 5)
  r('#a45636', -9, -3, 17, 7)
  r('#dc8650', -9, -2, 16, 3)
  r('#f6b560', -7, -3, 14, 1)
  r('#723c33', -5, 1, 9, 1)
  r('#aa583c', -3, -1, 5, 1)
  o('#ffd78f', 7, 0, 3, 4)
  o('#b87841', 7, 0, 2, 2)
  r('#ffe49b', 6, -1, 2, 2)
}
export function stone(c: C, x: number, y: number) {
  const { r, p } = pen(c, x, y)
  p(ink, -9, 2, -6, -6, 3, -8, 10, -1, 8, 6, -5, 6)
  p('#a9babe', -7, 2, -5, -5, 3, -6, 8, -1, 6, 5, -5, 5)
  p('#dbe9d8', -5, -5, 3, -6, 7, -2, 0, -1, -5, -2)
  p('#667486', 0, 0, 8, -1, 6, 4, 1, 5)
  r('#fffbe4', -3, -4, 4, 1)
  r('#7b898c', -5, 2, 3, 2)
}
export function fish(c: C, x: number, y: number) {
  const { r, p } = pen(c, x, y)
  p('#25435b', -11, -4, -6, -2, -2, -5, 4, -4, 10, 0, 4, 5, -2, 4, -6, 2, -10, 5)
  p('#6ccae3', -10, -3, -6, -1, 0, -4, 5, -2, 9, 0, 4, 3, -3, 3, -6, 1, -9, 3)
  r('#cef9ff', -4, 1, 11, 1)
  r('#e5fff1', -2, -2, 5, 1)
  r('#f8ffff', 4, -2, 3, 3)
  r('#183c57', 5, -1, 1, 2)
  p('#3683b0', 1, 1, -2, 3, 0, 4)
}
export function plantBundle(c: C, x: number, y: number, herb: boolean) {
  const {r, p} = pen(c, x, y)
  if (herb) {
    p('#794f36', -8,-3,-6,5,6,5,9,-3)
    r('#cab16e', -8,-3,16,3)
    for (const d of [-4,0,4]) {
      p('#396c41', d,0,d-3,-9,d+1,-8,d+3,-2)
      r('#c487bc',d-2,-10+d%3,4,3)
      r('#f9d1d8',d-2,-10+d%3,2,1)
    }
  } else {
    for (const d of [-5,-2,1,4]) {
      p('#92703f', d-4,4,d-1,-9,d+4,-10,d+1,4)
      p('#dbcb80', d-3,3,d,-9,d+2,-9,d,3)
    }
    r('#71533a', -7,-2,13,3); r('#c78a55', -6,-2,10,1)
  }
}
export function box(c: C, x: number, y: number, hue: string) {
  const { r } = pen(c, x, y)
  r(ink, -10, -7, 20, 15)
  r('#c9804b', -9, -6, 18, 12)
  r('#98503d', 4, -5, 5, 11)
  r('#ffd57b', -9, -6, 18, 3)
  r('#e0964a', -9, -3, 18, 1)
  r(hue, -5, -6, 3, 12)
  r('#ffec99', -4, -2, 2, 4)
}
function icon(c: C, kind: Kind, hue: string) {
  const { r, p, o } = pen(c)
  if (kind === '伐木') {
    timber(c, -2, 4)
    timber(c, 1, -3)
    p('#74d469', -8, -5, -9, -10, -4, -8, -3, -5)
  } else if (kind === '采矿') {
    stone(c, -1, 1)
    stone(c, 3, -3)
  } else if (kind === '捕鱼') {
    fish(c, -2, 4)
    fish(c, 1, -4)
  } else if (kind === '狩猎') {
    for (const d of [-1, 1]) {
      c.save()
      c.scale(d, 1)
      p('#ffda98', 1, 1, 10, -6, 11, -10, 8, -7, 7, -11, 6, -6, 5, -5, 4, -8, 4, -4, 1, -2)
      p('#c37f45', 0, 9, 6, 1, 10, -1, 2, -1, 0, -3)
      c.restore()
    }
    o('#f9cb97', 0, 4, 4, 6)
    r('#673632', -2, 7, 4, 2)
  } else if (kind === '采药' || kind === '割麻') {
    plantBundle(c, 0, 1, kind === '采药')
  } else if (kind === '海贸') {
    p('#e5ad55', -11, 3, 10, 3, 5, 8, -6, 8)
    p('#fff0bd', -7, 1, 1, -11, 2, 1)
    p(hue, 3, -7, 9, 1, 3, 1)
    r('#72d7e2', -10, 8, 15, 2)
  } else box(c, 0, 0, hue)
}

export function badge(c: C, x: number, y: number, kind: Kind, hue: string, scale: number) {
  c.save()
  c.translate(Math.round(x), Math.round(y))
  c.scale(scale, scale)
  const { p } = pen(c)
  const plate = (color: string, k: number) =>
    p(color, -k, -k + 5, -k + 5, -k, k - 5, -k, k, -k + 5, k, k - 5, k - 5, k, -k + 5, k, -k, k - 5)
  plate('#12253e', 16)
  plate(hue, 14.5)
  plate('#1c3243', 13)
  icon(c, kind, hue)
  c.restore()
}

// One bundle represents a load; the exact seasonal quantity is on the map card.
export function cargo(c: C, kind: Kind, hue: string, n: number) {
  if (kind === '伐木') {
    timber(c, 0, 1)
    if (n >= 2) timber(c, 3, -6)
    if (n >= 4) timber(c, 0, -12)
  } else if (kind === '采矿') {
    stone(c, -4, -1)
    if (n >= 2) stone(c, 4, -5)
  } else if (kind === '采药' || kind === '割麻') {
    plantBundle(c, 0, -1, kind === '采药')
  } else {
    box(c, 0, -1, hue)
    if (kind === '捕鱼') fish(c, 0, -7)
  }
}
