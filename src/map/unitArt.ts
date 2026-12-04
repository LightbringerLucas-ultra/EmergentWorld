import type { Unit } from './processData'
import { pen, type C, colors } from './draw'
import { personSprite } from './resident'
import { flag } from './sprites'

const ink = '#1b243e',
  gold = '#ffd584',
  light = '#fff8d9'

// Small silhouetted icons remain distinct when the atlas is scaled down.
export function crest(c: C, unit: Unit) {
  const { p, r } = pen(c)
  const { kind } = unit.target
  if (kind === 'construction') {
    p('#b77a51', -10, 7, 3, -7, 6, -3, -6, 10)
    p(gold, -9, 7, 4, -6, 5, -4, -7, 8)
    p('#7294ac', -5, -7, -1, -11, 11, 0, 7, 5)
    p('#cef4fd', -4, -8, -1, -11, 11, 0, 8, 2)
    r(light, -2, -10, 3, 2)
  } else if (kind === 'envoy') {
    r('#745240', -8, -9, 17, 20)
    r('#e7c180', -7, -8, 14, 17)
    r(light, -10, -9, 17, 4)
    r('#936748', -5, -3, 9, 1)
    r('#936748', -5, 0, 6, 1)
    r('#fff2c5', -8, 6, 16, 3)
    p('#df4d48', 3, 6, 3, 11, 6, 9, 8, 11, 8, 5)
    r('#f26152', 2, 2, 7, 6)
    r(light, 4, 3, 2, 2)
  } else {
    for (const d of [-1, 1]) {
      c.save()
      c.scale(d, 1)
      p('#bcdaed', -5, 4, 6, -9, 11, -11, 10, -6, -3, 6)
      p(light, -5, 4, 6, -9, 11, -11, -4, 5)
      p('#ae5840', -10, 9, -6, 4, -3, 7, -8, 11)
      p(gold, -10, 3, -9, 1, -2, 8, -3, 10)
      c.restore()
    }
    r(unit.hue, -2, -2, 4, 4)
  }
}

// Local pixel coordinates of the actual sprite's feet, shared by
// picking, tracking and painting, including charges during an exchange.
export function memberSpot(u: Unit, i: number, sailing: boolean, stride = 0) {
  const n = u.members.length,
    cols = n === 4 ? 2 : Math.ceil(Math.sqrt(n * 1.6)),
    rows = Math.ceil(n / cols)
  const scale = Math.min(2.2, 72 / (Math.min(n, cols) * 14), 49 / (rows * 17))
  const row = Math.floor(i / cols)
  const number = Math.min(cols, n - row * cols)
  const hurt = u.battle?.hurt.has(u.members[i].id)
  const field = u.battle?.field ? u.battle : undefined
  const charge = field && !hurt ? stride : 0
  let x = ((i % cols) - (number - 1) / 2) * 14 * scale
  let y = 15 - (rows - 1 - row) * 16 * scale
  if (charge && field) {
    const face = field.face
    const reach = sailing
      ? 5
      : face.x
        ? 55 - 7 * scale * Math.min(n, cols)
        : face.y > 0
          ? 40
          : 68 - rows * 16 * scale
    x += face.x * charge * reach
    y += face.y * charge * reach
  }
  return { x, y, scale, hurt, charge }
}

// Occupants are drawn from the actual roster; no decorative extra people.
export function formation(
  c: C,
  u: Unit,
  time: number,
  moving: boolean,
  sailing: boolean,
  stride = 0,
  talks?: number,
) {
  const { r, p, o } = pen(c)
  const hue = u.battle ? u.hue : colors[u.target.town],
    armed = u.target.kind === 'army'
  const field = u.battle?.field ? u.battle : undefined
  if (field && !sailing) {
    o('#35453787', 2, 3, 46, 28)
    o('#80674e', 0, 1, 44, 26)
    o('#c6a469', 0, -1, 44, 25)
    o('#ddbc79', -5, -5, 37, 21)
    for (let i = 0; i < 70; i++) {
      const a = i * 2.39 + u.side,
        d = Math.sqrt(i / 72)
      const x = 42 * d * Math.cos(a),
        y = 24 * d * Math.sin(a)
      r(i % 3 ? '#a27f536b' : '#fff2a489', x, y - 2, 1 + (i % 3), 1)
      if (i > 62) {
        r('#727342', x, y, 3, 2)
        r('#adbc63', x + 1, y - 2, 1, 3)
      }
    }
  } else o('#18213556', 3, 16, 43, 14)
  if (sailing) {
    o('#6cf3e8', 0, 20, 49, 10)
    p(ink, -46, -2, -33, -22, 28, -21, 48, 2, 34, 24, 24, 27, -35, 23)
    p('#a0593d', -45, 2, 47, 4, 32, 21, 24, 24, -33, 20)
    p('#dfa65f', -42, -2, -31, -18, 27, -17, 43, 2, 29, 16, -31, 15)
    for (let x = -29; x < 33; x += 9) r('#f7d484', x, -10, 2, 25)
    r('#7e4338', -29, 19, 56, 2)
    r(gold, -30, 16, 59, 2)
  }
  if (talks !== undefined) {
    // A writing desk beside the envoy. Ink appears while the council
    // considers the request. No seal of approval before the actual vote.
    r(ink, 10, 0, 33, 6)
    r('#734937', 12, 6, 4, 11)
    r('#734937', 37, 6, 4, 11)
    r('#b07943', 11, -3, 31, 6)
    r(gold, 11, -3, 31, 1)
    r('#fff2c5', 15, -9, 18, 12)
    for (let line = 0; line < Math.floor(talks * 4); line++) r('#855c40', 17, -7 + 2 * line, 10 - line, 1)
    r(ink, 34, -5, 6, 4)
    p(light, 36, -5, 38, -16, 43, -19, 42, -11)
  }
  const pole = armed ? -34 : -24
  c.save()
  const flip = field?.face.x ? field.face.x < 0 : !!u.side
  if (flip) c.scale(-1, 1)
  r(ink, pole - 1, -43, 3, 58)
  r(gold, pole, -45, 1, 59)
  r(light, pole - 1, -46, 3, 3)
  flag(c, pole + 2, -41, hue, time)
  c.restore()
  u.members.forEach((person, i) => {
    const { x, y, scale, hurt, charge } = memberSpot(u, i, sailing, stride)
    const frame = moving || (charge > 0 && charge < 0.99) ? 1 + ((i + Math.floor(time * 10)) % 2) : 0
    c.save()
    c.translate(x, y)
    c.scale(scale, scale)
    if (flip) c.scale(-1, 1)
    o('#2523397f', 1, 0, 6, 2)
    personSprite(c, person, frame, !!field && field.face.y < 0 && !hurt, false)
    c.translate(0, -(frame % 2))
    if (armed) {
      r(ink, -4, -16, 8, 4)
      r('#778698', -3, -15, 6, 3)
      r('#d5eced', -2, -15, 3, 1)
      r(hue, -4, -13, 8, 1)
      if (hurt) {
        r('#ffeaba', -4, -13, 8, 2)
        r(ink, 3, -10, 5, 6)
        r('#ffbe6d', 4, -8, 3, 1)
        r('#ffbe6d', 5, -9, 1, 3)
      } else {
        c.save()
        c.translate(5, -5)
        if (charge) c.rotate(charge * (field?.face.y === 1 ? 2.9 : field?.face.y === -1 ? 0.1 : 1.45))
        r(ink, -1, -8, 2, 12)
        r(light, 0, -8, 1, 8)
        r(gold, -2, 0, 4, 1)
        c.restore()
      }
      p(ink, -7, -9, -1, -9, -1, -4, -4, -1, -7, -4)
      p(hue, -6, -8, -2, -8, -2, -5, -4, -3, -6, -5)
      r(light, -5, -7, 2, 2)
    } else {
      r(ink, -5, -16, 10, 3)
      r(hue, -3, -16, 6, 2)
      r(gold, -1, -15, 2, 2)
      r(hue, -3, -7, 2, 4)
      r(ink, 1, -8, 6, 6)
      r(light, 2, -7, 4, 4)
      r('#ec5945', 3, -6, 2, 2)
    }
    c.restore()
  })
}
