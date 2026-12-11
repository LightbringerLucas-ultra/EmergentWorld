import type { HomePlot } from '../core/housing'
import type { Town } from '../core/types'
import type { Plan } from './cityPlan'
import { pen, type C } from './draw'

function tent(c: C) {
  const { o, p, r } = pen(c)
  o('#41463990', 2, 3, 13, 4)
  p('#5f423c', -12, 3, -5, -9, 6, -10, 13, 3)
  p('#f2cd91', -12, 2, -5, -9, 4, -9, -3, 2)
  p('#bf8460', -3, 2, 5, -10, 12, 2)
  p('#493d3c', 0, 2, 5, -6, 8, 2)
  r('#ffdca5', -7, -9, 13, 2)
}

// Each visible part corresponds to a material arrival or a committed unit of labor.
// The pieces stay in place when the roof is finished.
function structure(c: C, l: HomePlot) {
  const { r, o, p } = pen(c)
  if (!l.stone && !l.wood && !l.work) return
  o('#47493672', 3, 9, 26, 7)
  if (l.stone) {
    for (const x of [-20, -9, 2, 13]) {
      r('#666062', x, 5, 10, 5)
      r('#b3b2a4', x, 5, 9, 2)
    }
  }
  for (let i = 0; i < l.wood - Math.min(l.work, l.wood); i++) {
    const y = 12 - 3 * i
    r('#644137', -27, y, 15, 3)
    r('#e3a863', -27, y, 14, 1)
    r('#f6ca88', -27, y + 1, 2, 2)
  }
  if (l.work >= 1) for (const x of [-18, 0, 17]) {
    r('#6d4139', x, -11, 4, 18)
    r('#edbd72', x, -11, 2, 17)
  }
  if (l.work >= 2) {
    r('#a86643', -18, -11, 38, 3)
    for (const y of [-6, -2, 2]) {
      r('#b27950', -14, y, 14, 4)
      r('#edbf7e', -14, y, 14, 1)
      r('#b27950', 8, y, 8, 4)
    }
  }
  if (l.work >= 3) {
    p('#5d4039', -24, -9, -13, -23, 9, -23, 23, -9, 18, -9, 8, -20, -11, -20, -19, -9)
    r('#e0ab68', -12, -23, 22, 2)
  }
  if (l.work >= 4) {
    p('#734c40', -25, -9, -14, -23, 9, -23, -1, -9)
    p('#c18851', -24, -10, -13, -22, 6, -22, -3, -10)
    for (const x of [-20, -15, -10]) r('#ebbe75', x, -13, 3, 2)
  }
  if (l.finished !== undefined) {
    p('#6e463b', -2, -9, 9, -23, 24, -9)
    p('#d5a15c', 0, -10, 9, -21, 21, -10)
    r('#533c3c', 1, -6, 7, 13)
    r('#edbc76', 5, -6, 3, 13)
    r('#5e7375', -12, -6, 7, 6)
    r('#ead296', -11, -5, 3, 3)
    r('#d1a46c', -2, 8, 14, 2)
  }
}

export function homesteads(c: C, t: Town, g: Plan) {
  if (!t.housing) return
  c.save()
  c.scale(0.01, 0.01)
  for (const l of t.housing.lots) {
    const a = g.homes[l.plot]
    c.save()
    c.translate(Math.round(a.x * 100), Math.round(a.y * 100))
    structure(c, l)
    if (l.finished === undefined) {
      c.translate(-17, 17)
      tent(c)
    }
    c.restore()
  }
  c.restore()
}
