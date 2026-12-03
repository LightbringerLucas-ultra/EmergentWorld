import type { Town } from '../core/types'
import { type C, pen } from './draw'
import type { Point } from './walking'

export interface Animal extends Point {
  site: number
  left: boolean
  gait: number
  action: '警戒' | '采食' | '逃避' | '游走' | '追逐' | '巡视'
  stag: boolean
}
function heads(total: number, maximum: number, cap: number) {
  if (!total) return 0
  return Math.min(total, cap, Math.max(1, Math.ceil((cap * total) / Math.max(maximum, 1))))
}

// Representative sprites. Chase and feeding cues require an actual recorded
// event this season. Rendering never removes an animal or rolls a new event.
export function herd(t: Town, time: number): Animal[] {
  const { eco: e } = t,
    n = e.nature
  const count = heads(e.animals, e.herdMax, 5),
    wolves = heads(n.wolves, n.wolfMax, 3)
  const phase = (time / 11 + t.id * 0.17) % 1
  const chasing = count > 0 && wolves > 0 && n.flow.predation > 0 && phase > 0.64
  const dash = chasing ? Math.sin(((phase - 0.64) * Math.PI) / 0.36) : 0
  const pack: Animal[] = []
  for (let j = 0; j < count; j++) {
    const angle = time * 0.68 + j * 2.07
    const stride = Math.cos(angle)
    const pause = Math.abs(stride) < 0.68
    pack.push({
      x: -165 + (j % 2) * 27 + Math.sin(angle) * 5 + dash * 3,
      y: 28 + Math.floor(j / 2) * 15 + Math.cos(angle * 0.6) * 3 - dash * 18,
      gait: chasing ? Math.sin(time * 19 + j) : pause ? 0 : Math.sin(time * 7 + j),
      action: chasing ? '逃避' : pause ? (n.flow.grazed ? '采食' : '警戒') : '游走',
      site: 7,
      stag: j === 0 && count > 1,
      left: !chasing && stride < 0,
    })
  }
  for (let j = 0; j < wolves; j++) {
    const a = time * 0.48 + j * 2.65
    pack.push({
      x: -175 + j * 21 + Math.sin(a) * 6,
      y: 75 + (j % 2) * 7 - dash * (j === 0 ? 27 : 15),
      gait: Math.sin(time * (chasing ? 16 : 6) + j),
      site: 11,
      stag: false,
      left: !chasing && Math.cos(a) < 0,
      action: chasing ? '追逐' : '巡视',
    })
  }
  return pack.sort((a, b) => a.y - b.y)
}

export function animal(c: C, a: Animal, active: boolean) {
  const { x, y, action, left, gait, site, stag } = a
  c.save()
  c.translate(x, y)
  c.scale(left ? -1 : 1, 1)
  const { o, p, r } = pen(c)
  o(active ? '#ffe7ac' : '#23283457', -1, 0, 10, 2.6)
  const ink = site === 7 ? '#4b3031' : '#252b3f'
  for (const leg of [-5, 3]) {
    const step = (leg > 0 ? -1 : 1) * Math.round(gait * 2)
    r(ink, leg + 2 - step, -5, 1, 5)
    r(site === 7 ? '#905132' : '#63657e', leg + step, -5, 2, 5)
    r(ink, leg + step, 0, 2, 1)
  }
  if (site === 7) {
    const raised = action !== '采食'
    r('#fff5b7', -8, -11, 2, 4)
    r(ink, -7, -10, 13, 7)
    r('#c17a45', -6, -11, 10, 7)
    r('#e39856', -5, -11, 9, 3)
    r('#ffdaa4', -3, -5, 6, 1)
    r('#ffe5b2', -4, -10, 2, 1)
    r('#ffe5b2', -1, -8, 2, 1)
    const top = raised ? -16 : -6
    p('#804432', 2, -8, 5, top, 8, top + 3, 5, -4, 3, -3)
    p('#eba463', 1, -9, 5, top + 1, 6, top + 2, 4, -5)
    if (stag) {
      p(ink, 6, top + 2, 3, top - 4, 1, top - 8, 4, top - 5, 5, top - 8, 5, top - 3, 7, top)
      p('#fbd98e', 5, top - 2, 5, top - 6, 4, top - 6, 4, top - 4, 2, top - 5)
    }
    r('#724031', 5, top, 5, 4)
    r('#dd9050', 5, top, 4, 3)
    r('#fbd79e', 7, top + 3, 4, 2)
    r(ink, 8, top + 1, 1, 1)
    r(ink, 10, top + 2, 2, 1)
    r('#924934', 4, top - 2, 2, 3)
  } else {
    p(ink, -5, -9, -13, -4, -12, -1, -6, -5)
    p('#7e85a5', -5, -8, -12, -3, -10, -3)
    r(ink, -7, -9, 13, 6)
    r('#687699', -6, -10, 11, 6)
    r('#acb5d2', -5, -10, 9, 2)
    p(ink, 1, -8, 3, -15, 6, -12, 8, -14, 9, -10, 12, -7, 4, -3)
    p('#879ac0', 3, -6, 4, -13, 6, -10, 8, -11, 10, -8, 5, -4)
    r('#d8e2eb', 5, -8, 6, 2)
    r(ink, 10, -9, 2, 2)
    r('#ffe574', 7, -10, 2, 1)
    r('#b6bfd4', -2, -5, 5, 1)
  }
  c.restore()
}
