import type { CivicEvent } from '../civicEvents'
import { pen, type C } from './draw'

// Pixel art at 112 × 72. The origin of every street prop is the centre of
// its footprint (56, 60). The quantities are printed separately. One sack
// or one stroke on the backdrop is never used as a unit of simulation.
export const artWidth = 112,
  artHeight = 72
const ink = '#2d2836',
  dark = '#4b3540',
  umber = '#844538',
  terra = '#b95c33',
  pine = '#256258',
  leaf = '#449568',
  mint = '#83d798',
  wood = '#ca8749',
  straw = '#efb85f',
  glow = '#ffe391',
  paper = '#fff2be',
  white = '#fff9e4',
  scarlet = '#cf4940',
  sky = '#6ec7ce',
  steel = '#445574',
  pewter = '#7f98a8',
  ice = '#bcf3e5',
  lilac = '#a799da'
const cloth = [leaf, '#d5664d', '#378ba2', '#9872ad']
const metal = [mint, straw, sky]
const cut = (q: number) => Math.max(0, Math.min(1, q))
function step(p: number, start: number, end: number) {
  const q = cut((p - start) / (end - start))
  return q * q * (3 - 2 * q)
}
const lerp = (a: number, b: number, p: number) => Math.round(a + (b - a) * p)
const lift = (p: number) => Math.sin(cut(p) * Math.PI)

function props(c: C) {
  const { r, o, p: poly } = pen(c)
  function box(x: number, y: number, w: number, h: number, fill: string, edge = ink) {
    if (h < 1 || w < 1) return
    r(edge, x, y, w, h)
    if (h > 2 && w > 2) r(fill, x + 1, y + 1, w - 2, h - 2)
  }
  function line(x: number, y: number, dx: number, dy: number, color: string, w = 1) {
    const n = Math.max(1, Math.abs(dx - x), Math.abs(dy - y))
    for (let i = 0; i <= n; i++) r(color, lerp(x, dx, i / n), lerp(y, dy, i / n), w, w)
  }
  function star(x: number, y: number, n = 2, col = white) {
    r(col, x - n, y, 2 * n + 1, 1)
    r(col, x, y - n, 1, 2 * n + 1)
  }
  function sparks(x: number, y: number, p: number) {
    if (p < 0.01) return
    for (let i = 0; i < 4; i++)
      star(x - 13 + i * 9, y - (i % 2) * 4 - p * 5, i % 2 === 0 ? 1 : 2, i % 2 ? white : glow)
  }
  function pole(x: number, top: number, foot: number, metallic = false) {
    box(x - 2, top, 5, foot - top, metallic ? steel : umber)
    r(metallic ? pewter : wood, x - 1, top + 1, 1, foot - top - 2)
    box(x - 3, foot - 5, 7, 6, metallic ? pewter : wood)
    box(x - 3, top - 2, 7, 6, metallic ? pewter : straw)
    r(metallic ? ice : glow, x - 2, top - 1, 4, 1)
  }
  function stage(width: number, metallic = false) {
    const x = 56 - width / 2
    o('#402e3659', 57, 61, width / 2 + 5, 7)
    box(x + 5, 56, 5, 9, metallic ? steel : umber)
    box(x + width - 10, 56, 5, 9, metallic ? steel : umber)
    box(x, 48, width, 13, metallic ? steel : umber)
    r(metallic ? pewter : wood, x + 1, 49, width - 2, 6)
    r(metallic ? ice : glow, x + 2, 49, width - 4, 1)
    r(metallic ? ice : straw, x + 1, 54, width - 2, 1)
    r(metallic ? '#63768f' : terra, x + 3, 57, width - 6, 2)
    for (let j = x + 4; j < 112 - x - 2; j += 8) {
      r(dark, j, 57, 2, 2)
      r(metallic ? ice : straw, j, 57, 1, 1)
    }
  }
  function sack(x: number, y: number, col = straw) {
    box(x - 4, y - 13, 8, 5, col)
    box(x - 5, y - 9, 10, 10, terra)
    box(x - 6, y - 7, 12, 6, col)
    r(col, x - 4, y - 8, 7, 6)
    r(glow, x - 4, y - 6, 2, 3)
    r(umber, x - 2, y - 10, 5, 1)
    r(wood, x + 1, y - 5, 3, 2)
  }
  function flag(x: number, y: number, col: string, span: number, p: number) {
    const width = Math.max(1, Math.round(p * span))
    for (let j = 0; j < width; j++) {
      const edge = j === 0 || j === width - 1
      const a = y + Math.round(Math.sin(j * 0.3 + p * 3) * 1.4)
      r(ink, x + j, a, 1, 13)
      if (!edge) {
        r(col, x + j, a + 1, 1, 10)
        r('#fffad487', x + j, a + 1, 1, 2)
        r('#31283f60', x + j, a + 8, 1, 3)
      }
    }
    if (width > 12) star(x + Math.floor(width * 0.4), y + 5, 2, paper)
  }
  function scroll(x: number, y: number, w: number, h: number) {
    box(x, y, w, h, paper, dark)
    r('#eac184', x + 1, y + 2, w - 2, 2)
    for (let i = 5; i < h - 2; i += 3) r('#bc8552', x + 4, y + i, w - 8 - (i % 2) * 3, 1)
    for (const b of [y - 1, y + h - 2]) {
      box(x - 3, b, w + 6, 4, wood)
      r(straw, x - 2, b + 1, w + 1, 1)
    }
  }
  function sign(x: number, y: number, i: number) {
    if (i === 0) {
      for (let n = 0; n < 4; n++) r(paper, x - n, y - 4 + n * 2, 2 * n + 1, 2)
      r(paper, x, y + 3, 1, 2)
    } else if (i === 1) {
      r(paper, x - 4, y - 3, 3, 3)
      r(paper, x + 2, y - 3, 3, 3)
      r(paper, x - 5, y + 1, 4, 3)
      r(paper, x + 2, y + 1, 4, 3)
      r(paper, x - 1, y + 2, 3, 1)
    } else if (i === 2) {
      r(paper, x - 5, y - 3, 5, 6)
      r(paper, x + 1, y - 3, 5, 6)
      r(ink, x, y - 2, 1, 6)
      r(wood, x - 4, y - 1, 3, 1)
      r(wood, x + 2, y - 1, 3, 1)
    } else {
      for (let j = 0; j < 5; j++) r(paper, x - j, y - 4 + j, 2 * j + 1, 1)
      r(paper, x - 3, y + 1, 7, 3)
      r(dark, x, y + 2, 1, 2)
    }
  }
  function bowl(x: number, y: number, food: boolean, q: number) {
    if (food) {
      o(white, x, y - 5, 5, 3)
      r(glow, x - 2, y - 7, 1, 2)
      r(straw, x + 1, y - 6, 2, 1)
      if (q > 0.1)
        for (let i = 0; i < 2; i++) {
          const j = (q + i * 0.43) % 1
          r('#fffde9ce', x - 3 + i * 5 + Math.sin(j * 6), y - 11 - j * 5, 1, 3)
        }
    }
    box(x - 7, y - 6, 15, 4, food ? ice : '#b4a798')
    r(dark, x - 5, y - 2, 11, 3)
    r(food ? pine : umber, x - 4, y - 3, 9, 3)
    r(ink, x - 3, y, 7, 2)
    r(food ? sky : '#947169', x - 2, y - 1, 5, 1)
  }
  return { r, o, poly, line, box, star, sparks, pole, stage, sack, flag, scroll, sign, bowl }
}
type Art = ReturnType<typeof props>

function assembly(a: Art, e: CivicEvent, f: number) {
  const { r, box, pole, stage, sign, sparks } = a
  const machine = e.kind === '机器议会',
    votes = e.counts!,
    iWin = e.winner ?? 0
  const gap = machine ? 28 : 22,
    hue = machine ? metal : cloth
  stage(96, machine)
  pole(11, 17, 57, machine)
  pole(101, 17, 57, machine)
  box(8, 13, 96, 6, machine ? steel : terra)
  r(machine ? ice : glow, 10, 14, 92, 1)
  for (let i = 0; i < votes.length; i++) {
    const x = 56 + (i - (votes.length - 1) / 2) * gap
    const y = lerp(10, 1, step(f, 0.68, 0.9))
    const amount = lerp(
      0,
      Math.round((votes[i] / Math.max(...votes, 1)) * 18),
      step(f, 0.06 + i * 0.07, 0.49 + i * 0.06),
    )
    const win = i === iWin && f > 0.68
    box(x - 8, 16, 17, 18, hue[i])
    r('#fffdb442', x - 6, 17, 2, 15)
    if (machine) {
      box(x - 6, 19, 13, 11, ink, pewter)
      if (i === 2) {
        a.line(x - 3, 27, x, 21, ice)
        a.line(x, 21, x + 3, 27, ice)
        r(straw, x, 25, 1, 3)
      } else if (i === 0) sign(x, 24, 1)
      else {
        r(straw, x - 3, 21, 7, 7)
        r(dark, x - 1, 23, 3, 3)
      }
    } else sign(x, 24, i)
    if (win) {
      box(x - 9, y + 3, 19, 8, straw)
      r(glow, x - 7, y + 4, 14, 1)
      for (const dx of [-8, 0, 8]) {
        box(x + dx - 1, y, 4, 6, glow)
        r(white, x + dx, y + 1, 1, 1)
      }
      r(scarlet, x - 2, y + 6, 5, 3)
      sparks(x, y + 8, step(f, 0.76, 0.98))
    }
    if (machine) {
      box(x - 10, 32, 21, 22, steel)
      for (let j = 0; j < 6; j++) r(j < Math.ceil(amount / 3) ? hue[i] : ink, x - 7, 49 - j * 3, 15, 2)
      box(x + 9, 36, 3, 14, pewter)
    } else {
      for (let j = 0; j < Math.ceil(amount / 3); j++) {
        const y = 48 - 3 * j,
          q = x - 7 + (j % 2)
        r(dark, q, y, 14, 4)
        r(paper, q + 1, y + 1, 12, 2)
        r(terra, q + 3, y + 1, 2, 2)
      }
      box(x - 9, 47, 19, 9, umber)
      r(wood, x - 8, 48, 17, 2)
      r(hue[i], x - 6, 51, 13, 3)
    }
  }
}

function school(a: Art, e: CivicEvent, f: number) {
  const { r, box, stage, pole, star, sparks } = a
  const idle = e.state === 'idle'
  stage(86)
  pole(24, 21, 50)
  pole(88, 21, 50)
  box(19, 17, 74, 7, tealColor)
  r(mint, 20, 18, 71, 2)
  for (let i = 0; i < 3; i++) {
    box(15, 49 - i * 5, 21, 6, i === 1 ? scarlet : pine)
    r(paper, 18, 50 - i * 5, 16, 2)
  }
  const unfold = idle ? 0 : step(f, 0.09, 0.54)
  if (idle) {
    const cover = lerp(2, 26, step(f, 0, 0.46))
    box(32, 27, 48, 26, dark)
    box(32, 27, 48, cover, pine)
    if (cover > 4) r(sky, 35, 29, 2, cover - 4)
    if (cover >= 21) {
      box(47, 32, 20, 13, straw)
      a.sign(56, 38, 2)
    }
    const bar = lerp(1, 52, step(f, 0.4, 0.72))
    box(30, 43, bar, 5, wood)
    if (f > 0.67) {
      box(52, 40, 8, 10, straw)
      r(ink, 55, 42, 2, 5)
    }
    if (f > 0.74) a.line(76, 21, 88, 33, scarlet, 3)
    if (f > 0.82) a.line(76, 33, 88, 21, scarlet, 3)
    return
  }
  const width = lerp(5, 23, unfold)
  for (const d of [-1, 1]) {
    const x = d === -1 ? 56 - width : 56
    box(x - 2, 24, width + 4, 30, tealColor)
    box(x, 21, width, 29, paper, umber)
    r(glow, x + 1, 22, width - 2, 3)
    if (width > 11)
      for (let j = 0; j < 6; j++) r(j === 0 ? terra : '#bd8d64', x + 3, 27 + j * 3, width - 7 - (j % 2) * 3, 1)
  }
  if (f > 0.42 && f < 0.88) {
    const p = step(f, 0.42, 0.88),
      x = 56 + Math.cos(p * Math.PI) * 21,
      y = 24 - lift(p) * 14
    a.poly(white, 56, 24, x, y, x, y + 23, 56, 48)
    a.line(x, y, x, y + 23, wood)
  }
  box(79, 43, 12, 11, steel)
  r(ice, 80, 44, 10, 1)
  a.line(84, 43, 94, 21, ink, 3)
  a.line(85, 43, 95, 21, straw)
  a.line(94, 21, 96, 16, dark, 3)
  if (f > 0.48) {
    star(25, 15, 3)
    sparks(56, 14, step(f, 0.5, 0.9))
  }
}
const tealColor = '#30857b'

function store(a: Art, e: CivicEvent, f: number, sender: boolean) {
  const { r, box, stage, sack, poly } = a
  const gift = e.kind === '义仓' && e.delta! > 0
  const still = e.kind === '储备',
    moves = step(f, 0.11, 0.87)
  const aid = e.kind === '粮援'
  const peak = Math.max(1, ...e.stores!.flatMap((b) => [b.before, b.after]))
  stage(104)
  for (const [i, x] of [24, 88].entries()) {
    const left = !i,
      top = left ? pine : umber
    const here = aid && left === sender
    box(x - 16, 27, 33, 28, top)
    r(dark, x - 14, 29, 29, 20)
    r(ink, x - 13, 31, 27, 17)
    for (let n = 0; n <= 9; n++) {
      const depth = 4 + Math.round(n * 1.55)
      r(ink, x - depth, 12 + n, depth * 2 + 1, 2)
      r(left ? leaf : terra, x - depth + 2, 13 + n, depth * 2 - 3, 1)
      if (n % 3 === 0) r(left ? mint : wood, x - depth + 3, 13 + n, depth * 2 - 5, 1)
    }
    box(x - 20, 22, 41, 6, left ? pine : umber)
    r(glow, x - 19, 23, 39, 1)
    box(x - 6, 15, 13, 12, straw)
    if (aid) {
      a.sign(x, 20, 3)
      if (here) a.star(x, 10, 3, glow)
    } else if (left) {
      r(pine, x - 3, 18, 7, 2)
      r(pine, x - 1, 17, 3, 7)
      r(pine, x - 3, 21, 7, 2)
    } else a.sign(x, 20, 3)
    for (const d of [-1, 1]) {
      box(x + d * 14 - 2, 28, 5, 25, wood)
      r(straw, x + d * 14 - 1, 29, 1, 22)
    }
    const bin = e.stores![i]
    const fill = (bin.before + (bin.after - bin.before) * moves) / peak
    const h = Math.ceil(fill * 17)
    if (h > 0) {
      r(wood, x - 11, 49 - h, 23, h)
      r(straw, x - 11, 49 - h, 23, Math.ceil(h * 0.7))
      r(glow, x - 11, 49 - h, 22, 2)
      for (let n = 0; n < 7; n++) r(terra, x - 10 + 3 * n, 49 - h + ((n * 7) % h), 1, 1)
    }
    box(x - 17, 48, 35, 7, umber)
    r(wood, x - 16, 49, 33, 2)
  }
  if (!still) {
    const dx = gift ? -1 : 1
    const shade = gift ? mint : glow
    box(44, 19, 25, 14, ink)
    r(shade, 49, 24, 14, 4)
    poly(shade, 56 + dx * 10, 26, 56 + dx * 3, 20, 56 + dx * 3, 32)
    for (let i = 0; i < 3; i++) {
      const v = step(f, 0.03 + i * 0.18, 0.55 + i * 0.18)
      if (v <= 0 || v >= 1) continue
      sack(56 + dx * lerp(-23, 23, v), 50 - lerp(0, 4, lift(v)))
    }
    if (f > 0.9) sack(gift ? 38 : 74, 55)
  } else {
    sack(51, 53)
    sack(62, 54)
  }
}

function meals(a: Art, e: CivicEvent, f: number) {
  const { r, o, box, stage, sack, bowl } = a
  const missed = -(e.delta ?? 0),
    n = e.total ?? 1
  const empty = missed === 0 ? 0 : missed === n ? 5 : Math.min(4, Math.max(1, Math.round((missed * 5) / n)))
  // A cloth back to the serving counter keeps people passing behind a
  // crowded ration site visually separate from its kettle and steam.
  if (n >= 1000) {
    box(17, 6, 78, 43, '#1d4648')
    for (let x = 21; x < 94; x += 8) {
      r('#255055', x, 12, 5, 36)
      r('#183945', x + 5, 12, 1, 36)
    }
    for (const x of [14, 93]) {
      box(x, 4, 6, 46, umber)
      r(wood, x + 1, 6, 2, 42)
      box(x - 1, 40, 8, 9, wood)
      r(straw, x, 41, 6, 2)
    }
    box(12, 2, 89, 7, wood)
    r(straw, 13, 3, 87, 1)
    for (let i = 0; i < 9; i++) {
      const x = 16 + 9 * i
      box(x, 6, 10, 7, i % 2 ? pine : leaf)
      r(i % 2 ? leaf : mint, x + 1, 7, 8, 1)
      r(straw, x + 1, 11, 8, 1)
    }
    r(straw, 29, 15, 1, 8)
    for (let i = 0; i < 2; i++) {
      r(glow, 26, 15 + i * 3, 2, 2)
      r(straw, 28, 16 + i * 3, 1, 2)
      r(straw, 30, 16 + i * 3, 1, 2)
      r(glow, 31, 15 + i * 3, 2, 2)
    }
  }
  stage(96)
  sack(24, 44)
  sack(34, 43)
  sack(29, 36)
  box(40, 33, 33, 16, steel)
  box(36, 29, 41, 7, pewter)
  r(sky, 41, 32, 31, 1)
  r('#29364d', 47, 44, 20, 5)
  r(terra, 50, 45, 14, 4)
  r(straw, 54, 45, 5, 4)
  if (empty !== 5) {
    o(paper, 56, 29, 17, 4)
    o(white, 53, 28, 9, 3)
    for (let i = 0; i < 4; i++) {
      const v = (f + i * 0.25) % 1
      r('#fff9e4ca', 46 + i * 6 + Math.round(Math.sin(6 * v)), 21 - v * 11, 2, 5)
    }
  }
  a.line(66, 31, lerp(68, 83, lift(f)), 15, umber, 4)
  a.line(66, 31, lerp(68, 83, lift(f)), 15, straw, 2)
  box(81, 30, 9, 17, pine)
  r(mint, 82, 31, 7, 1)
  for (let i = 0; i < 5; i++) {
    const v = step(f, 0.08 + i * 0.12, 0.31 + i * 0.12)
    bowl(20 + 18 * i, 55, i < 5 - empty && v > 0.43, v)
  }
}

function guildHall(a: Art, e: CivicEvent, f: number, owner: string) {
  const { stage, box, r, flag, pole, sign, line } = a
  stage(92)
  pole(13, 13, 51)
  pole(93, 13, 51)
  flag(15, 15, owner, 19, 1)
  flag(76, 15, leaf, 19, 1)
  box(32, 12, 46, 9, pine)
  r(mint, 34, 14, 42, 2)
  box(35, 21, 40, 17, umber)
  box(40, 20, 30, 21, paper)
  for (let j = 0; j < 4; j++) r(wood, 44, 23 + 4 * j, 21 - (j % 2) * 7, 1)
  const counts = e.counts!
  for (let i = 0; i < 3; i++) {
    const x = 28 + i * 27
    box(x - 12, 40, 25, 14, counts[i] ? wood : dark)
    if (!counts[i]) continue
    const q = step(f, 0.06 + i * 0.08, 0.7 + i * 0.1)
    const y = i === 0 ? lerp(29, 45, q) : i === 1 ? lerp(46, 27, q) : 36
    const dx = i === 2 ? lerp(-8, 7, q) : 0
    box(x + dx - 6, y - 6, 13, 13, i === 0 ? pine : i === 1 ? terra : steel)
    sign(x + dx, y, 1)
    if (i === 1) {
      line(x - 5, 44, x + 4, 51, scarlet, 2)
      line(x + 4, 44, x - 5, 51, scarlet, 2)
    }
    if (i === 2) {
      line(x - 6, 48, x + 6, 48, glow, 2)
      line(x + 3, 45, x + 6, 48, glow, 2)
    }
    if (i === 0 && f > 0.68) a.star(x + 8, 37, 2, glow)
  }
}

function gathering(a: Art, e: CivicEvent, f: number, owner: string, peer: string) {
  const { r, box, stage, pole, flag, scroll, star, line } = a
  const sick = e.kind === '疫病',
    herald = e.kind === '结社' || e.kind === '推举'
  const done = e.state === 'done',
    cancelled = e.state === 'withdrawn'
  const accent = sick ? scarlet : e.kind === '迁入' ? wood : pine
  stage(86)
  for (const [i, x] of [20, 72].entries()) {
    pole(x, 10, 57)
    const color = i && (e.kind === '合并' || e.kind === '公投') ? peer : owner
    const retiring = cancelled || (sick && done)
    const fold = retiring ? step(f, 0.5, 0.98) : 0
    if (fold < 1)
      flag(x + 2, 12 + lerp(0, 17, fold), sick ? '#974759' : color, 20, step(f, 0.01, 0.42) * (1 - fold))
  }
  const h = lerp(8, 33, step(f, 0.05, 0.54))
  box(32, 11, 40, 44, accent)
  box(35, 13, 34, 38, dark)
  scroll(38, 15, 28, h)
  if (herald && f > 0.48) {
    box(44, 18, 16, 17, owner)
    if (e.kind === '推举') {
      for (let j = 0; j < 3; j++) r(glow, 47 + j * 4, 22, 2, 7)
      r(straw, 47, 27, 10, 4)
    } else a.sign(52, 26, 0)
    a.sparks(52, 12, step(f, 0.57, 0.98))
  }
  if (sick && f > 0.4) {
    box(45, 20, 14, 14, done ? pine : '#9e4052')
    r(paper, 50, 22, 4, 10)
    r(paper, 47, 25, 10, 4)
  }
  if (!herald) {
    for (let j = 0; j < 4; j++) {
      const x = 28 + 16 * j,
        on = j < (e.steps ?? 0)
      box(x, 45, 12, 10, ink)
      r(on ? (sick && !done ? '#fa8562' : mint) : '#675b61', x + 2, 47, 8, 5)
      if (on) r(white, x + 3, 47, 5, 1)
    }
    if (f > 0.6) {
      if (cancelled) {
        line(45, 23, 57, 35, scarlet, 3)
        line(45, 35, 57, 23, scarlet, 3)
      } else if (done && !sick) {
        box(47, 25, 12, 12, e.winner === 1 ? scarlet : pine)
        star(52, 30, 3)
      }
    }
  }
}

function launchpad(a: Art, e: CivicEvent, f: number) {
  const { r, o, box, stage, line, poly, star } = a
  const building = e.state === 'active',
    offline = e.state === 'idle' || e.state === 'withdrawn'
  const flight = e.kind === '启航',
    light = offline ? '#b1484e' : sky
  const height = building ? 10 + 8 * (e.steps ?? 0) : 43
  stage(92, true)
  box(20, 43, 72, 11, steel)
  for (const x of [30, 81]) {
    const top = 46 - height
    box(x - 6, top, 12, height, '#33405c')
    for (let i = 0; i < height - 7; i += 8) {
      line(x - 4, 42 - i, x + 3, 36 - i, pewter, 2)
      line(x + 4, 42 - i, x - 4, 36 - i, steel, 1)
    }
    box(x - 7, top, 14, 6, pewter)
    r(white, x - 5, top + 1, 9, 1)
    r(light, x - 2, top - 2, 4, 3)
    if (!offline) box(x - 4, 35, 8, 8, light)
    if (!building) box(x === 30 ? 35 : 66, top + 9, 11, 5, pewter)
  }
  if (building) {
    box(24, 44 - height, 54, 5, wood)
    for (let j = 0; j < 5; j++) r(dark, 34 + 8 * j, 45 - height, 4, 3)
    line(59, 49 - height, 59, 51 - height * 0.53, ink)
    box(53, 50 - height * 0.53, 13, 8, pewter)
    for (let j = 0; j < 4; j++) box(35 + j * 11, 48, 9, 6, j < (e.steps ?? 0) ? mint : steel)
    return
  }
  const up = flight ? step(f, 0.16, 0.97) : 0
  const incoming = flight && e.delta === -1
  const y = lerp(43, -39, incoming ? 1 : up)
  if (flight && !incoming) {
    for (let j = 0; j < 5; j++) {
      const x = 56 + (j - 2) * (6 + 7 * up)
      o('#d9e6da99', x, 43 - up * 7 + Math.sin(j) * 3, 4 + up * 4, 6)
    }
    if (up < 0.8) {
      poly(straw, 51, y, 62, y, 56, y + 10 + up * 9)
      poly(white, 53, y, 60, y, 56, y + 6 + up * 7)
    }
  }
  if (y >= -9 && !offline) {
    for (const d of [-1, 1]) {
      poly(ink, 56 + d * 3, y - 17, 56 + d * 12, y - 6, 56 + d * 12, y, 56 + d * 5, y - 2)
      poly(lilac, 56 + d * 4, y - 15, 56 + d * 10, y - 5, 56 + d * 10, y - 2, 56 + d * 4, y - 5)
    }
    box(49, y - 23, 15, 21, pewter)
    r(ice, 50, y - 22, 10, 19)
    r(white, 51, y - 21, 4, 16)
    poly(ink, 49, y - 23, 56, y - 35, 64, y - 23, 64, y - 18, 49, y - 18)
    poly('#ed7762', 50, y - 23, 56, y - 33, 63, y - 23, 63, y - 19, 50, y - 19)
    box(52, y - 18, 9, 9, steel)
    r(sky, 54, y - 16, 5, 5)
    r(white, 54, y - 16, 2, 2)
    box(50, y - 5, 13, 6, steel)
  }
  if (incoming) {
    star(55, 17, 3)
    star(65, 12, 2, ice)
    star(48, 24, 2, glow)
  }
  const charge =
    e.chargeFrom !== undefined ? lerp(e.chargeFrom, e.delta ?? 0, step(f, 0.08, 0.88)) : (e.delta ?? 0)
  if (e.chargeFrom !== undefined && f > 0.04 && f < 0.97) {
    for (let k = 0; k < 3; k++) {
      const q = (f * 2 + k / 3) % 1
      for (const x of [30, 81]) star(x, lerp(14, 44, q), k === 0 ? 2 : 1, k === 0 ? ice : straw)
    }
  }
  for (let j = 0; j < 12; j++) {
    const energy = (flight ? 60 * (1 - step(f, 0, 0.38)) : charge) - 5 * j
    box(19 + j * 6, 47, 7, 9, ink)
    if (energy > 0)
      r(offline ? pewter : j < 9 ? sky : mint, 21 + j * 6, 49, Math.max(1, Math.round(4 * cut(energy / 5))), 5)
  }
}

function colony(a: Art, e: CivicEvent, f: number) {
  const { box, stage, r, line, star, poly, o } = a
  const done = e.state === 'done',
    steps = e.steps ?? 0
  stage(96, true)
  box(8, 7, 96, 48, steel)
  box(11, 10, 90, 41, '#1b3150', pewter)
  for (let i = 0; i < 16; i++) r(i % 3 === 0 ? ice : pewter, 13 + ((i * 17) % 84), 12 + ((i * 11) % 22), 1, 1)
  star(20, 16, 2)
  star(83, 20, 1, sky)
  poly(terra, 12, 39, 25, 32, 32, 36, 48, 31, 71, 36, 87, 32, 100, 39, 100, 49, 12, 49)
  r(wood, 12, 39, 88, 10)
  r(straw, 17, 41, 12, 1)
  r(terra, 69, 46, 23, 1)
  o(ice, 33, 40, 12, 10)
  o(sky, 33, 40, 10, 9)
  r(white, 29, 33, 5, 2)
  r(pewter, 22, 40, 22, 5)
  r(steel, 28, 40, 6, 5)
  box(43, 40, 16, 4, steel)
  const height = done ? 23 : 4 + 4 * steps
  box(57, 45 - height, 24, height, pewter)
  r(steel, 58, 46 - height, 4, height - 2)
  for (let j = 0; j < Math.floor(height / 6); j++) r(done && f > 0.3 ? ice : steel, 65, 42 - j * 5, 12, 2)
  if (!done) {
    box(83, 16, 4, 28, wood)
    box(55, 15, 37, 5, straw)
    line(66, 20, 66, 40 - height, dark)
    box(62, 40 - height, 9, 4, wood)
  } else {
    r(steel, 65, 16, 3, 7)
    r(straw, 63, 15, 7, 3)
    if (f > 0.5) star(66, 15, 3, glow)
  }
  for (let j = 0; j < 4; j++) r(j < steps ? mint : steel, 31 + j * 13, 47, 10, 2)
}

function flightChart(a: Art, e: CivicEvent, f: number) {
  const { r, o, box, stage, star, poly, line } = a
  const v = e.voyage!,
    landed = e.kind === '到港'
  const dir = v.incoming ? -1 : 1
  const progress = landed ? 0.93 + 0.07 * step(f, 0.04, 0.55) : v.progress
  const x = lerp(56 - 32 * dir, 56 + 32 * dir, progress)
  const y = lerp(35, 17, lift(progress))
  stage(96, true)
  box(6, 6, 100, 48, steel)
  box(9, 9, 94, 42, '#1d3052', pewter)
  for (let i = 0; i < 24; i++) r(i % 4 ? pewter : ice, 11 + ((i * 29) % 88), 11 + ((i * 31) % 38), 1, 1)
  for (let j = 0; j <= 12; j++) {
    const t = j / 12
    r(t <= progress ? ice : pewter, lerp(56 - 32 * dir, 56 + 32 * dir, t) - 1, lerp(35, 17, lift(t)), 3, 2)
  }
  o('#266690', 23, 36, 10, 10)
  o(sky, 22, 34, 9, 8)
  r(leaf, 17, 30, 6, 3)
  r(mint, 20, 31, 5, 3)
  r(pine, 24, 35, 5, 3)
  r(leaf, 23, 36, 4, 4)
  r(white, 18, 28, 5, 1)
  r(ice, 15, 34, 5, 1)
  o('#9c514f', 89, 36, 10, 10)
  o(wood, 88, 34, 9, 8)
  r(straw, 83, 29, 6, 3)
  r(terra, 90, 33, 5, 3)
  r(umber, 84, 37, 4, 3)
  r(terra, 86, 40, 5, 2)
  r(glow, 84, 27, 6, 1)
  if (!landed || f < 0.58) {
    poly(ink, x - 9 * dir, y - 7, x + 10 * dir, y, x - 9 * dir, y + 8, x - 6 * dir, y)
    poly(white, x - 7 * dir, y - 5, x + 8 * dir, y, x - 7 * dir, y + 6, x - 3 * dir, y)
    line(x - 3 * dir, y, x + 3 * dir, y, sky, 2)
    line(x - 9 * dir, y, x - 13 * dir, y, straw, 2)
  } else {
    const b = 56 + 32 * dir
    star(b, 20, 4)
    star(b - 7, 14, 2, glow)
    o(ice, b, 36, 8, 6)
    r(steel, b - 8, 36, 17, 5)
    r(white, b - 4, 32, 3, 2)
    r(sky, b - 5, 37, 10, 2)
  }
  for (let j = 0; j < 12; j++) {
    const i = v.incoming ? 11 - j : j
    r((j + 1) / 12 <= progress ? mint : steel, 15 + i * 7, 47, 5, 2)
  }
}

export function paintCivic(c: C, e: CivicEvent, fraction: number, owner: string, peer: string, sender = false) {
  const a = props(c),
    f = cut(fraction)
  switch (e.kind) {
    case '议政':
    case '机器议会':
      return assembly(a, e, f)
    case '公学':
      return school(a, e, f)
    case '口粮':
      return meals(a, e, f)
    case '社员变动':
      return guildHall(a, e, f, owner)
    case '晨星':
      return colony(a, e, f)
    case '义仓':
    case '储备':
    case '粮援':
      return store(a, e, f, sender)
    case '星港':
    case '启航':
      return launchpad(a, e, f)
    case '航行':
    case '到港':
      return flightChart(a, e, f)
    default:
      return gathering(a, e, f, owner, peer)
  }
}
