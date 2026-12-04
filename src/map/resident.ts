import type { Person } from '../core/people'
import { type C, pen, surface } from './draw'

export const pigment = {
  采集: '#74b056',
  生产: '#df8750',
  研究: '#a589df',
  贸易: '#e5b553',
  守护: '#529bbd',
}
type Appearance = Pick<Person, 'id' | 'job' | 'age' | 'species' | 'sex'>
const trims = ['#70453b', '#46313a', '#be6b42', '#514755', '#8d6649']
const skins = ['#ffe0a8', '#f5c289', '#c4885c', '#fed194']
const border = '#372f38'
function draw(c: C, p: Appearance, back: boolean) {
  const { r } = pen(c)
  const elf = p.species === '森灵',
    child = p.age < 64
  const hair = p.age > 240 ? '#bbb7aa' : elf ? '#6c9558' : trims[p.id % 5]
  const skin = skins[Math.floor(p.id / 32) % 4]
  const hue = child ? '#ea8d85' : pigment[p.job]
  const glyph = back
    ? [
        '  000000  ',
        ' 0hhHhhh0 ',
        ' 0hhhhhh0 ',
        ' 0hhhhhh0 ',
        ' 0hhhhhh0 ',
        ' 0shhhhs0 ',
        '  0hhhh0  ',
        '  000000  ',
      ]
    : [
        '  000000  ',
        ' 0hHHhhh0 ',
        ' 0hhhhhh0 ',
        ' 0hhsssh0 ',
        ' 0hssssE0 ',
        ' 0sE0s0s0 ',
        '  0sssss0 ',
        '  00ss00  ',
      ]
  glyph.push(' 0aabbaa0 ', ' 0abbbba0 ', ' 0sbbbbS0 ', ' 00ttgt00 ', '  0aaba0  ')
  const swatch: Record<string, string> = {
    0: border,
    h: hair,
    H: '#ffd498',
    s: skin,
    E: '#fff0ca',
    a: hue,
    b: hue + 'fa',
    S: '#b2745c',
    t: '#65403d',
    g: '#ffe375',
  }
  if (p.sex === '女') {
    r(border, 1, 4, 8, 6)
    r(hair, 0, 3, 2, 7)
  }
  glyph.forEach((row, y) =>
    [...row].forEach((k, x) => {
      if (k !== ' ') r(swatch[k], x, y, 1, 1)
    }),
  )
  r('#5627424f', 6, 8, 1, 3)
  if (elf) {
    r(skin, 0, 4, 2, 1)
    r(skin, 8, 4, 2, 1)
    r('#d3ec68', 2, 1, 2, 1)
  }
  if (!child) {
    if (p.job === '采集') {
      r('#72473a', 0, 2, 10, 1)
      r('#c68944', 1, 1, 8, 1)
      r('#f4ce79', 3, 0, 4, 1)
    }
    if (p.job === '守护') {
      r('#526276', 1, 1, 8, 3)
      r('#93aab6', 2, 0, 6, 2)
      r('#ead17e', 1, 3, 8, 1)
    }
    if (p.job === '研究') {
      r('#604687', 1, 1, 8, 2)
      r(hue, 2, 0, 6, 1)
      r('#f4cd8b', 6, 1, 1, 2)
    }
  }
}

function key(p: Appearance) {
  return [
    p.id % 5,
    Math.floor(p.id / 32) % 4,
    p.species,
    p.sex,
    p.age < 64 ? 0 : p.age > 240 ? 2 : 1,
    p.job,
  ].join('/')
}
const heads = new Map<string, string>()
export function avatar(p: Person): string {
  const id = key(p)
  if (!heads.has(id)) {
    const c = surface(48, 48)
    c.translate(4, 4)
    c.scale(4, 4)
    draw(c, p, false)
    heads.set(id, c.canvas.toDataURL())
  }
  return heads.get(id)!
}
const bodies = new Map<string, HTMLCanvasElement>()
export function personSprite(c: C, p: Appearance, frame: number, back: boolean, working: boolean) {
  const id = key(p) + back
  if (!bodies.has(id)) {
    const tmp = surface(10, 13)
    draw(tmp, p, back)
    bodies.set(id, tmp.canvas)
  }
  const { r } = pen(c)
  const a = frame % 2
  r(border, -3, -4, 3, 4 - (frame ? 1 - a : 0))
  r(border, 1, -4, 3, 4 - a)
  c.drawImage(bodies.get(id)!, -5, -15 - a)
  if (working) {
    switch (p.job) {
      case '采集':
        r('#5c4536', 5, -10 - a, 1, 6)
        r('#d3e2e3', 4, -10 - a, 4, 2)
        break
      case '生产':
        r('#713e36', 4, -9 - a, 2, 6)
        r('#556580', 3, -10 - a, 5, 3)
        break
      case '研究':
        r('#4e3641', 2, -6, 6, 4)
        r('#fadba2', 3, -7, 5, 4)
        r('#ba7d42', 5, -7, 1, 4)
        break
      case '贸易':
        r('#92613e', 3, -6, 5, 4)
        r('#eca650', 4, -7, 3, 2)
        break
      case '守护':
        r('#d6dde5', 5, -12, 1, 7)
        r('#ffd654', 4, -6, 3, 1)
        break
    }
  }
}
