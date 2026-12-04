import { pen, rng, surface, tree, peak, type C } from './draw'
import { building } from './building'
import { worksite } from './worksite'
import type { Building, City } from '../core/industry'
import type { Town } from '../core/types'

export function crate(c: C, x = 0, y = 0) {
  const { r, p } = pen(c, x, y)
  r('#423039', -5, -10, 10, 10)
  r('#b86334', -4, -9, 8, 8)
  r('#f6b752', -4, -9, 8, 3)
  p('#e79139', -3, -6, 3, -6, 3, -1)
  r('#ffe292', -1, -9, 2, 8)
}
export function barrier(c: C, x = 0, y = 0) {
  const { r, o, p } = pen(c, x, y)
  o('#15213270', 1, 0, 16, 3)
  for (const i of [-12, 8]) {
    r('#45374b', i, -11, 4, 12)
    r('#db6b51', i + 1, -11, 2, 10)
    r('#ffc55b', i, -14, 4, 4)
  }
  r('#452e39', -15, -10, 30, 7)
  r('#f5bd60', -14, -9, 28, 5)
  for (let i = -12; i <= 6; i += 6) p('#af483f', i, -4, i + 3, -4, i + 7, -9, i + 4, -9)
}
export function cart(c: C, x: number, y: number, era: number) {
  const { r, p, o } = pen(c, x, y)
  const hue = ['#a8774e', '#a85636', '#b45c42', '#5793ad', '#60e7de'][era]
  o('#1e243855', 1, 0, 22, 4)
  r('#302f40', -19, -10, 37, 8)
  r(hue, -18, -9, 35, 6)
  r('#ffce8c', -17, -8, 20, 1)
  if (era >= 3) {
    p('#35314d', 4, -9, 4, -18, 12, -18, 18, -9)
    p('#73cade', 6, -10, 6, -16, 11, -16, 15, -10)
    r('#b3ffe1', 7, -15, 3, 2)
    r('#fff27a', 16, -7, 3, 2)
  } else {
    r('#513442', 5, -15, 4, 8)
    p(hue, 6, -15, 17, -18, 18, -16, 7, -12)
    r('#eed69b', 6, -14, 2, 9)
  }
  for (const q of [-12, 12]) {
    if (era === 4) {
      o('#30233f', q, -3, 7, 3)
      o('#a2fef2', q, -1, 5, 1)
    } else {
      o('#2b293b', q, -3, 5, 5)
      o('#b99874', q, -3, 3, 3)
      o('#5a414a', q, -3, 1, 1)
    }
  }
  for (const i of [-12, -3]) crate(c, x + i, y - 8)
}
export function premises(c: C, x: number, y: number, era: number, hue: number, type: Building) {
  const role = type === '工坊' ? 1 : type === '仓库' ? 3 : 6
  building(c, x, y, era, type === '仓库' ? 3 : hue, role)
  if (type === '仓库') {
    crate(c, x - 24, y)
    crate(c, x - 15, y)
    crate(c, x - 20, y - 9)
    crate(c, x + 16, y)
  }
}
export function moth(c: C, kind: number) {
  const { r, p } = pen(c)
  const ink = '#392836',
    hue = ['#f6e6a9', '#e9944b', '#80decb'][kind]
  for (const a of [-1, 1]) {
    c.save()
    c.scale(a, 1)
    p(ink, 1, -1, 12, -9, 16, -8, 11, 4, 9, 4, 10, 8, 4, 10, 1, 5)
    p(hue, 1, 0, 12, -7, 14, -7, 10, 2, 8, 2, 8, 7, 4, 8, 1, 5)
    p('#ffffef', 2, 0, 10, -6, 13, -6, 7, -3)
    r(ink, 8, -3, 3, 3)
    r('#ffebc4', 9, -2, 1, 1)
    r('#5a3437', 4, 4, 2, 2)
    r(ink, 1, -6, 1, 4)
    r(hue, 2, -7, 1, 2)
    c.restore()
  }
  r(ink, -2, -3, 4, 10)
  r('#a06343', -1, 0, 2, 6)
  r('#ebae6e', -1, -3, 2, 3)
}

export const X = 74,
  Y = 53
export function blockArt(t: Town, b: City, season: number) {
  const width = 9 * X,
    height = 7 * Y,
    era = t.era
  const c = surface(width, height)
  const lawn = ['#a9c65d', '#90b858', '#c2ae58', '#a9baa2'][season]
  const hues = ['#18698d', '#3a9da8', '#e6c678', lawn, '#729851', '#9e995d', '#949276', '#d6e3ef', '#3ca7ae']
  const ID = (x: number, y: number) =>
    Math.min(8, Math.max(0, Math.floor(x / X))) + 9 * Math.min(6, Math.max(0, Math.floor(y / Y)))
  const q = rng(t.name + 'road')
  for (let y = 0; y < height; y += 3)
    for (let x = 0; x < width; x += 3) {
      const g = b.ground[ID(x + Math.sin(y * 0.24) * 7 + q() * 6, y + Math.sin(x * 0.16) * 6 + q() * 5)]
      c.fillStyle = hues[g]
      c.fillRect(x, y, 3, 3)
      if (q() < 0.3) {
        c.fillStyle = q() < 0.5 ? '#dffaad47' : '#455a4b33'
        c.fillRect(x, y, q() * 8, 1 + q() * 2)
      }
    }
  const lead = (i: number) => (i % 9) * X + X / 2
  const level = (i: number) => Math.floor(i / 9) * Y + Y / 2
  for (let i = 0; i < 63; i++) {
    const x = lead(i),
      y = level(i),
      type = b.sites.find((s) => s.tile === i)?.type
    const { r, o } = pen(c, x, y)
    if (type) {
      if (type === '道路') {
        r('#5d5342', -X / 2, -15, X, 30)
        r(era < 3 ? '#e4c37c' : '#546473', -X / 2, -14, X, 28)
        if (era < 3) for (let i = 0; i < 12; i++) r('#aa784655', q() * 67 - 34, q() * 24 - 12, 5, 1)
        else for (let j = -30; j < 29; j += 24) r(era === 4 ? '#88fff8' : '#f9dd8b', j, 0, 15, 1)
        // Verge lamps and fences follow the surveyed road, never the vacant lots.
        const wood = era < 3 ? '#67463b' : '#273d56'
        for (const j of [-34, 16]) {
          r(wood, j, 17, 20, 3)
          r(era < 3 ? '#d89a55' : '#809cb0', j, 17, 19, 1)
          for (const a of [j, j + 16]) {
            r(wood, a, 15, 3, 8)
            r(era === 4 ? '#7bfff1' : '#ffce7a', a, 14, 3, 2)
          }
        }
        if (i % 2) {
          o('#38273465', 25, -12, 5, 2)
          r(wood, 21, -30, 3, 17)
          o('#fee8ad3c', 22, -28, 10, 10)
          r(wood, 19, -32, 7, 9)
          r(era >= 3 ? '#77f1f3' : '#ffb64d', 20, -30, 5, 5)
          r('#fff8c9', 21, -29, 2, 4)
        }
        for (const side of [-1, 1]) {
          if (!b.sites.some((s) => s.tile === i + 9 * side)) continue
          r(era < 3 ? '#e4c37c' : '#899099', -8, side < 0 ? -29 : 12, 16, 18)
        }
      } else {
        o(era === 4 ? '#253f58' : '#876f4c', 0, 6, 35, 19)
        o(era === 4 ? '#436676' : '#cead6c', 0, 4, 35, 19)
        r(era < 3 ? '#e4c37c' : '#97918c', -8, b.road.includes(i - 9) ? -26 : 2, 16, 26)
      }
      continue
    }
    if (b.project?.sites.some((s) => s.tile === i)) continue
    const g = b.ground[i]
    if (g === 6 || g === 7) {
      peak(c, x, y + 16, g === 7, q)
      continue
    }
    if (g === 8 || g < 2) {
      for (let j = 0; j < 9; j++) r('#daffe787', q() * 46 - 26, q() * 28 - 14, 7, 1)
      continue
    }
    for (let j = 0; j < 15; j++) {
      const a = q() * 70 - 35,
        d = q() * 46 - 22
      r('#54672472', a, d, 5, 2)
      r('#5f8255', a, d - 2, 2, 3)
      r(['#f3ed7f', '#6c9943', '#ecc452', '#effffe'][season], a, d - 2, 3, 1)
    }
    const n = g === 4 ? 16 : Math.floor(q() * 5)
    for (let j = 0; j < n; j++) {
      const a = x + q() * 58 - 29,
        d = y - 18 + (j * 42) / n
      tree(c, a, d, season === 3 ? 4 : season === 2 ? 3 : g === 4 ? 1 : 2, q)
    }
  }
  for (const site of b.sites.slice().sort((a, b) => a.tile - b.tile)) {
    if (site.type === '道路') continue
    const x = lead(site.tile),
      y = level(site.tile) + 12
    premises(c, x, y, era, t.id, site.type)
    if (site.type === '住宅') {
      const { r } = pen(c, x, y)
      for (const side of [-1, 1]) {
        const x = side < 0 ? -27 : 12
        r('#633738', x, 2, 15, 4)
        r('#bd6642', x, 2, 15, 2)
        for (let j = 0; j < 13; j += 3) {
          r('#498045', x + j, 0, 2, 3)
          r(era === 4 ? '#8efdff' : j % 2 ? '#eb944d' : '#fff490', x + j, -2, 2, 2)
        }
      }
    }
  }
  if (b.project)
    for (const s of b.project.sites)
      worksite(c, lead(s.tile), level(s.tile), s, b.project.stage, !!b.project.pause)
  if (b.block >= 0) barrier(c, lead(b.block), level(b.block) - 2)
  const order = b.orders.at(-1)
  if (order?.escrow) cart(c, lead(order.cell), level(order.cell) + 10, era)
  return c.canvas.toDataURL()
}
