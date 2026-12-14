import type { Town } from '../core/types'
import { districtObject, paveTown, streetBuilding, streetCart, streetFixtures } from './urbanArt'
import { riverside } from './riverfront'
import { brokenSite } from './fieldArt'
import type { WarSite } from '../core/warSites'
import { details, detailStrength } from './cityCostume'
import { worksite, layCourses } from './worksite'
import { builtFraction } from './buildRoute'
import { barrier, cart, crate, premises } from './avenue'
import { building } from './building'
import { colors, pen, peak, rng, surface, tree, type C } from './draw'
import type { City } from '../core/industry'
import { machine } from './grounds'
import { animal, herd } from './wildlife'
import { flag } from './sprites'
import { personSprite, pigment } from './resident'
import type { Body } from './cityPeople'
import { parcelPos, water, type Lot, type Plan } from './cityPlan'

const moss = ['#f7e990', '#93ce76', '#759454', '#afd26b']
function texture(c: C, key: number, era: number) {
  const sheet = surface(84, 84),
    { r } = pen(sheet),
    q = rng('cobbles' + key)
  const waterline = key === 1,
    road = key === 9
  const hue = waterline
    ? '#bb824c'
    : road
      ? ['#ddbb73', '#e4c27c', '#c5b9a1', '#788997', '#314562'][era]
      : ['', '', '#dec06d', '#9ab957', '#729954', '#97ad62', '#a0a67b', '#bee0d8', '', '', '#ceaa59'][key]
  r(hue, 0, 0, 84, 84)
  if (waterline || (road && era >= 2)) {
    const metal = era === 4 && !waterline
    const dark = metal ? '#70ddff40' : waterline ? '#654137' : '#32274360'
    const step = waterline ? 42 : 14
    for (let y = 0; y < 84; y += 7) {
      r(dark, 0, y, 84, 1)
      for (let x = (y % 2) * 7; x < 84; x += step) {
        r(dark, x, y, 1, 7)
        r('#fffbe145', x + 1, y + 1, step - 1, 1)
        if (waterline) r('#462840', x + 3, y + 3, 1, 1)
      }
    }
  }
  for (let j = 0; j < 90; j++)
    r(q() < 0.5 ? '#1e473618' : '#fffaad26', q() * 84, q() * 84, q() * (road ? 6 : 15) + 1, q() * 3 + 1)
  if (!waterline && !road)
    for (let j = 0; j < 9; j++) {
      const x = q() * 84,
        y = q() * 84
      r('#31604454', x, y, 5, 2)
      r('#597457', x, y - 2, 2, 2)
      r(moss[j % 4], x + 1, y - 3, 3, 2)
      r('#678448', x + 4, y - 1, 2, 2)
    }
  return c.createPattern(sheet.canvas, 'repeat')!
}
function barrel(c: C, x: number, y: number) {
  const { r, o } = pen(c, x, y)
  o('#492c32', 0, 0, 6, 3)
  r('#965938', -6, -13, 12, 13)
  r('#cf8e4a', -4, -12, 6, 13)
  r('#563849', -6, -4, 12, 2)
  o('#523747', 0, -12, 7, 4)
  o('#dfac61', 0, -13, 5, 2)
}
function field(c: C, era: number, arid: boolean) {
  const { r, p } = pen(c),
    green = era === 4 ? '#6cfbb0' : arid ? '#d79044' : '#789b42'
  r('#745247', -34, -28, 68, 55)
  r('#995934', -32, -26, 64, 51)
  for (let y = -20; y <= 22; y += 8) {
    r('#542e32', -31, y + 3, 62, 3)
    for (let x = -26; x <= 28; x += 6) {
      p(green, x - 4, y - 4, x, y + 3, x + 4, y - 5, x, y - 2)
      r(arid ? '#c48443' : era === 4 ? '#e9fff0' : '#fbd452', x - 1, y - 5, 2, 6)
    }
  }
  for (const x of [-35, 34]) {
    r('#502938', x - 1, -32, 4, 62)
    r('#ffc467', x, -33, 1, 62)
    for (let j = -32; j < 28; j += 15) r('#c2844b', x - 2, j, 5, 4)
  }
}
function lamp(c: C, x: number, y: number, era: number) {
  const { r, o } = pen(c, x, y)
  o('#38283665', 3, 0, 8, 3)
  r('#483448', -2, -18, 4, 19)
  r('#866548', -1, -18, 1, 18)
  o(era === 4 ? '#4bffff59' : '#ffda5e50', 0, -18, 10, 10)
  r('#482d36', -5, -22, 10, 9)
  r(era === 4 ? '#89fff8' : '#feac53', -4, -20, 8, 6)
  r('#fff9c0', -2, -21, 3, 6)
}
function garden(c: C, id: number) {
  const { r, o } = pen(c)
  for (const dx of [-1, 1]) {
    for (let a = 15; a < 44; a += 8) {
      o('#45643f', a * dx, 32, 7, 5)
      o('#7ba843', a * dx - 1, 29, 6, 4)
      r(a % 3 ? colors[id] : '#fff8da', a * dx - 1, 26, 3, 3)
      r('#bcec5b', a * dx + 2, 30, 2, 1)
    }
  }
}

function lotArt(c: C, t: Town, s: Lot, q: () => number) {
  const { r, o, p } = pen(c),
    site = s.site,
    era = t.era,
    team = t.polity.nation >= 0 ? t.polity.nation : t.id
  const timber = era < 3
  if (s.pending) return
  if (s.crates) {
    o('#41543988', 0, 6, 26, 12)
    for (const x of [-13, -3, 7]) crate(c, x, 8)
    crate(c, 2, -1)
    r('#725340', 8, -24, 2, 26)
    flag(c, 9, -24, colors[team], 0)
    return
  }
  if (s.tree) {
    o('#37574142', 11, 11, 27, 8)
    const height = 1.65 + q() * 0.95
    c.scale(height, height)
    tree(c, 0, 8, Math.floor(q() * 3), q)
    return
  }
  if (s.kind) {
    if (s.kind === '道路') {
      r(timber ? '#674a36' : '#202940', -25, -18, 50, 36)
      r(timber ? '#e6be76' : '#596875', -25, -16, 50, 32)
      for (let k = 0; k < 19; k++) r('#673f4538', q() * 49 - 24, q() * 27 - 13, 4, 1)
      if (era > 2) for (let i = -22; i < 22; i += 17) r(era === 4 ? '#80ffda' : '#ffe391', i, -1, 11, 2)
      for (const y of [-16, 15]) r(timber ? '#ffe697' : '#bbc6da', -25, y, 50, 1)
    } else {
      c.scale(0.72, 0.72)
      premises(c, 0, 16, era, team, s.kind)
    }
    return
  }
  if (s.field) {
    if (t.era === 0) {
      for (let k = 0; k < 6; k++) {
        const x = (k % 3) * 20 - 19,
          y = k < 3 ? -5 : 15
        c.save()
        c.translate(x, y)
        c.scale(1.5, 1.5)
        tree(c, 0, 0, 2, q)
        pen(c).r('#fa673c', 2, -7, 2, 2)
        c.restore()
      }
    } else field(c, t.era, t.eco.nature.water < 28)
    return
  }
  if (site < 5 || site === 6 || site === 10) {
    c.scale(s.hx * 2, s.hy * 2)
    o('#32404769', 9, 15, 54, 27)
    o(era < 3 ? '#97734b' : '#395166', 0, 11, 48, 25)
    o(era < 3 ? '#d4b677' : '#718795', 0, 8, 47, 24)
    for (const side of [-1, 1]) {
      r('#563c41', 46 * side, -22, 3, 53)
      r('#ffca76', 46 * side, -25, 1, 54)
      for (const y of [-23, 4, 25]) {
        r('#603840', 46 * side - 1, y, 6, 6)
        r('#eea25d', 46 * side - 1, y - 2, 5, 3)
      }
      if (era < 2) {
        o('#552d30', 37 * side, -10, 13, 5)
        r('#3c303c', 37 * side, -22, 2, 12)
        r('#996440', 37 * side, -20, 12 * side, 2)
        p(colors[team], 38 * side, -21, 49 * side, -21, 41 * side, -14)
      }
    }
    if (site === 2 || site === 4 || site === 6) garden(c, team)
    c.save()
    c.scale(1.48, 1.38)
    if (site === 10) premises(c, 0, 16, era, team, '仓库')
    else building(c, 0, 16, era, team, site)
    c.restore()
    if (site === 0 || site === 3) {
      barrel(c, -36, 26)
      barrel(c, -25, 29)
      crate(c, 30, 28)
      crate(c, 20, 27)
      crate(c, 25, 19)
    }
    if (site === 1) {
      for (let j = 0; j < 5; j++) {
        r('#6b4243', -39, 27 - j * 4, 20, 4)
        r('#d98e42', -38, 27 - j * 4, 17, 2)
      }
    }
    if (site === 2 && t.eco.tech.灵术 != null) {
      p('#723b86', -36, 16, -45, -13, -35, -26, -29, -12)
      p('#abebff', -36, 14, -44, -12, -35, -24)
    }
    if (site <= 4 && site !== 3) lamp(c, 39, 18, era)
  } else if (site === 5) {
    o('#583f38', 0, 6, 48, 34)
    o(era === 4 ? '#6da6cb' : '#f2cb89', 0, 3, 47, 34)
    for (const i of [-1, 1]) {
      lamp(c, 32 * i, -5, era)
      r('#643341', i * 21 - 7, 24, 14, 5)
      r('#c1753d', i * 21 - 8, 23, 16, 4)
      r('#ffd076', i * 21 - 8, 22, 16, 2)
    }
    o('#473b42', 0, 9, 31, 17)
    o(era === 4 ? '#52b8ce' : '#deb472', 0, 6, 31, 17)
    o(era === 0 ? '#753d36' : '#397681', 0, 6, 26, 14)
    o(era === 0 ? '#4b3040' : '#55afbf', 0, 7, 22, 10)
    if (era === 0) {
      for (let j = 0; j < 7; j++) o('#f59d42', j * 4 - 12, 9, 3, 5)
    } else {
      r('#25435b', -6, -17, 12, 25)
      r('#a5e2d8', -4, -18, 6, 24)
      o('#386387', 0, -14, 15, 5)
      o('#5ed5df', 0, -17, 15, 5)
      p('#edffff', 0, -20, -4, -26, 0, -33, 4, -26)
    }
  } else if (site === 14) {
    o('#2c384c', 0, 12, 16, 7)
    r('#8c7c71', -15, 0, 30, 13)
    o('#ffdea2', 0, 0, 16, 7)
    o('#265471', 0, 0, 13, 5)
    o('#43bfcb', 0, 3, 10, 2)
    for (const dx of [-15, 13]) r('#6d4330', dx, -13, 3, 16)
    p('#663749', -19, -10, -10, -23, 10, -23, 20, -10)
    p('#d98545', -16, -11, -9, -21, 7, -21, 10, -11)
  } else if (site === 12) {
    for (let j = 0; j < 8; j++) tree(c, q() * 50 - 25, -19 + j * 6, 1, q)
  } else if (site === 9) {
    for (const x of [-11, 0, 11]) {
      crate(c, x, 7)
      crate(c, x, -3)
    }
    barrel(c, -15, 14)
  } else if (site === 8) {
    o('#233044', 0, 3, 26, 17)
    o(timber ? '#bf975c' : '#47788e', 0, 1, 25, 16)
    if (!t.machines) {
      barrel(c, 0, 5)
      crate(c, 10, 9)
    }
  } else {
    const w = s.hx * 92,
      h = s.hy * 82
    o('#88a84d', 0, 0, w, h)
    for (let j = 0; j < 65; j++) {
      const a = q() * 6.28
      r(j % 2 ? '#d2d95f' : '#53874a', q() * w * Math.cos(a), q() * h * Math.sin(a), 3, 2)
    }
  }
}

// Founding changes the roster at 22. Tie the initial camp's visual
// assembly to the same world clock through the following season.
export function campStage(founded: number, tick: number, phase: number) {
  if (!founded) return 1
  return Math.max(0, Math.min(1, ((tick - founded) * 24 + phase - 22) / 4))
}
const campLot = (s: Lot) =>
  !s.pending && !s.kind && !s.tree && !s.field && !s.crates && (s.site < 5 || s.site === 6)

export function pitchCamp(c: C, t: Town, g: Plan, stage: number) {
  c.save()
  c.scale(0.01, 0.01)
  const lots = g.lots.filter(campLot).sort((a, b) => a.y - b.y)
  for (const s of lots) {
    const delay = 0.12 + (s.site === 6 ? 0.05 : 0.16) + 0.014 * (s.y + g.R)
    const progress = Math.max(0, Math.min(1, (stage - delay) / 0.52))
    if (!progress) continue
    c.save()
    c.translate(Math.round(s.x * 100), Math.round(s.y * 100))
    if (progress < 1) {
      const { r } = pen(c)
      const dx = Math.round(s.hx * 76),
        height = Math.round(s.hy * 82 * Math.min(1, progress * 3))
      for (const x of [-dx, dx]) {
        r('#66443b', x, 9 - height, 4, height)
        r('#ffd695', x, 9 - height, 2, height)
      }
      if (progress > 0.21) r('#e7b578', -dx, 9 - height, dx * 2, 2)
      c.beginPath()
      c.rect(-80, (42 - 120 * progress) * 2 * s.hy, 160, 200)
      c.clip()
    }
    lotArt(c, t, s, rng(t.name))
    c.restore()
  }
  c.restore()
}

export function townArt(t: Town, g: Plan, hi: boolean, unpaved = false, camp = false, damage?: WarSite[], exchange = false) {
  const { R, terrain, paths, lots, paved } = g
  const density = hi ? 100 : 28
  const side = Math.ceil(R * density)
  const c = surface(side * 2, side * 2),
    q = rng(t.name)
  c.translate(side, side)
  c.scale(side / (100 * R), side / (100 * R))
  c.imageSmoothingEnabled = false
  const patterns = new Map<number, CanvasPattern>()
  function pavement(k: number) {
    let p = patterns.get(k)
    if (!p) {
      p = texture(c, k, t.era)
      patterns.set(k, p)
    }
    return p
  }
  const deck: XYPoint[] = [],
    N = Math.ceil(R) * 2
  for (let y = -N; y < N; y++)
    for (let x = -N; x < N; x++) {
      const u = x / 2 + 0.25,
        v = y / 2 + 0.25,
        kind = terrain(u, v)
      if (u * u + v * v > (R + 0.3) ** 2) continue
      if (water(kind)) {
        if (g.district || !paved(u, v)) continue
        deck.push({ x: u, y: v })
      }
      c.fillStyle = pavement(water(kind) ? 1 : t.eco.nature.water < 28 ? 10 : kind)
      c.fillRect(50 * x, 50 * y, 51, 51)
    }
  // Ragged grass margins avoid square seams between forest and meadow.
  if (t.eco.nature.water >= 28)
    for (let y = -N; y < N; y++)
      for (let x = -N; x < N; x++) {
        const u = x / 2 + 0.25,
          v = y / 2 + 0.25,
          kind = terrain(u, v)
        if (water(kind)) continue
        for (let side = 0; side < 2; side++) {
          const other = terrain(u + 0.5 * side, v + 0.5 * (1 - side))
          if (water(other) || other === kind) continue
          for (let i = 0; i < 50; i += 4) {
            const a = i % 50,
              b = (Math.cos((x + y) * 3.3 + i * 0.08) * 11 + q() * 12 - 6) | 0
            c.fillStyle = pavement(b > 0 ? kind : other)
            if (side) c.fillRect(x * 50 + 50, y * 50 + a, b, 5)
            else c.fillRect(x * 50 + a, y * 50 + 50, 5, b)
          }
        }
      }
  if (g.district) riverside(c,g,pavement(1))
  // Feather the transition into the underlying terrain. No opaque square backdrop.
  c.globalCompositeOperation = 'destination-in'
  const mask = c.createRadialGradient(0, 0, 100 * (R - 1), 0, 0, 100 * R)
  mask.addColorStop(0, '#000')
  mask.addColorStop(1, 'transparent')
  c.fillStyle = mask
  c.fillRect(-100 * R, -100 * R, 200 * R, 200 * R)
  c.globalCompositeOperation = 'source-over'
  if (unpaved) c.clearRect(-R * 100, -R * 100, 2 * R * 100, 2 * R * 100)
  else
    for (let j = -5; j <= 5; j++)
      for (let i = -5; i <= 5; i++) {
        const k = terrain(i, j)
        if ((k === 6 || k === 7) && i * i + j * j < 30) {
          const rock = rng('ridge' + i + '-' + j)
          peak(c, i * 100 - 8, j * 100, k === 7, rock)
          peak(c, i * 100 + 18, j * 100 + 17, false, rock, true)
        }
      }
  for (const { x, y } of deck) {
    const { r } = pen(c, x * 100, y * 100)
    for (const h of [-1, 1]) {
      const v = h * 0.5
      if (water(terrain(x + v, y)) && !paved(x + v, y)) {
        r('#503a3a', 24 * h, -25, 3, 50)
        r('#ebbc72', 24 * h, -25, 1, 50)
        r('#5a3a3e', 24 * h - 2, -20, 6, 7)
        r('#e0aa60', 24 * h - 2, -21, 5, 3)
      }
      if (water(terrain(x, y + v)) && !paved(x, y + v)) {
        r('#503a3a', -25, 24 * h, 50, 4)
        r('#ffcf84', -25, 24 * h, 50, 1)
      }
    }
  }
  if (g.district) {
    paveTown(c,t,g)
    streetFixtures(c,t,g)
  } else {
  c.lineCap = 'round'
  for (const rim of [4, 1, 0])
    for (const path of paths) {
      c.beginPath()
      c.moveTo(path.a.x * 100, path.a.y * 100)
      c.quadraticCurveTo(path.control.x * 100, path.control.y * 100, path.b.x * 100, path.b.y * 100)
      c.lineWidth = 100 * path.wide + rim
      c.strokeStyle =
        rim === 4 ? '#614b3b60' : rim === 1 ? (t.era === 4 ? '#63cade' : '#f8cb7a') : pavement(9)
      c.stroke()
    }
  const { r, o } = pen(c)
  for (const { a, b, control, wide } of paths) {
    for (let i = 0; i < 6; i++) {
      const t = q(),
        u = 1 - t,
        angle = Math.atan2(a.y - b.y, a.x - b.x) + ((i % 2 ? 1 : -1) * Math.PI) / 2
      const dist = wide / 2 + 0.04 + 0.06 * q()
      const x = 100 * (a.x * t * t + 2 * control.x * u * t + b.x * u * u + Math.cos(angle) * dist)
      const y = 100 * (a.y * t * t + 2 * control.y * u * t + b.y * u * u + Math.sin(angle) * dist)
      const field = terrain(x / 100, y / 100)
      if (water(field)) continue
      o('#28463365', x + 1, y, 8, 3)
      o('#436d41', x, y - 3, 6, 5)
      o('#7eaa46', x - 1, y - 4, 5, 4)
      r(['#ffe089', '#b5ce5b', '#ff9e8a'][i % 3], x - 2, y - 7, 3, 2)
    }
  }
  }
  const order = lots
    .slice()
    .sort((a, b) => Number(b.kind === '道路') - Number(a.kind === '道路') || a.y - b.y)
  for (const s of order) {
    if (g.district && (s.pending || s.use==='生产')) continue
    if (exchange && s.site===3 && !s.kind && !s.field) continue
    if (camp && campLot(s)) continue
    if (t.housing && campLot(s)) {
      // Pioneer workshops and market stalls begin as outdoor activity areas.
      if (s.site < 5) {
        c.save()
        c.translate(Math.round(s.x * 100), Math.round(s.y * 100))
        const { r, p } = pen(c)
        crate(c, -8, 6)
        r('#715344', 5, -12, 2, 20)
        p(colors[t.polity.nation >= 0 ? t.polity.nation : t.id], 7, -12, 17, -10, 7, -5)
        c.restore()
      }
      continue
    }
    c.save()
    c.translate(Math.round(100 * s.x), Math.round(100 * s.y))
    const scar = s.parcel === undefined ? undefined : damage?.find(site => site.tile === s.parcel && site.kind === s.kind && site.damage > 0)
    if (!scar?.ruined) {
      if (g.district) {
        const rand = rng(t.name + '/' + (s.parcel ?? s.x+','+s.y))
        if (s.kind) streetBuilding(c,s,t,rand)
        else if (!districtObject(c,t,g,s,rand)) lotArt(c,t,s,rand)
      } else lotArt(c, t, s, s.parcel === undefined || !g.homes.length ? q : rng(t.name + s.parcel))
    }
    if (scar) brokenSite(c, !!scar.ruined, scar.kind === '道路', scar.damage / scar.max)
    c.restore()
  }
  return c.canvas
}
type XYPoint = { x: number; y: number }

export function animateTown(
  c: C,
  t: Town,
  p: Plan,
  street: City | undefined,
  time: number,
  season: number,
  phase?: number,
  managed = false,
) {
  c.save()
  c.scale(0.01, 0.01)
  c.save()
  const { x, y } = p.hubs[5],
    { r, p: poly } = pen(c, 100 * x, 100 * y)
  if (p.district) { c.translate(x*100,y*100);c.scale(.49,.5);c.translate(-x*100,-y*100) }
  if (t.era === 0) {
    const a = Math.sin(time * 8) * 3
    poly('#ff692c', -13, 9, -5, -10, 0, 0, 3, -18 + a, 12, 9)
    poly('#fff477', -8, 10, 0, -10 - a, 7, 10)
  } else {
    for (let i = 0; i < 4; i++) r('#b6fff1', i * 7 - 9, -12 + ((i * 11 + time * 15) % 17), 2, 4)
  }
  r('#583c42', -20, -48, 3, 52)
  r('#ffcd79', -19, -51, 1, 50)
  flag(c, 100 * x - 19, 100 * y - 48, colors[t.pop ? t.polity.nation : t.id], time)
  c.restore()
  for (const a of herd(t, time)) {
    const hub = p.hubs[a.site]
    animal(c, { ...a, x: 100 * hub.x + a.x + 150, y: 100 * hub.y + a.y - (a.site === 7 ? 39 : 68) }, false)
  }
  if (!managed) t.eco.units
    .slice(0, 4)
    .forEach((u, i) =>
      machine(
        c,
        100 * p.hubs[8].x - 11 + 22 * (i % 2),
        100 * p.hubs[8].y - 6 + Math.floor(i / 2) * 17,
        u.task,
        3 * time + i,
      ),
    )
  if (street) {
    const build = street.project
    if (build)
      for (const s of build.sites) {
        const a = parcelPos(s.tile)
        if (phase === undefined) worksite(c, a.x * 100, a.y * 100, s, build.stage, !!build.pause)
        else {
          c.save()
          c.translate(a.x * 100, a.y * 100)
          if(p.district && s.type==='道路') c.scale(.67,.68)
          layCourses(c, s, builtFraction(street, s, phase), build, t.era, () => {
            if(p.district) {
              if(s.type==='道路') {
                const {o}=pen(c)
                o('#c7a061',0,0,18,14);o('#e5c480',0,-1,16,12)
              } else {
                const lot = p.lots.find(l=>l.parcel===s.tile)
                if(lot) streetBuilding(c,{...lot,builtEra:t.era},t,rng(t.name+'/'+s.tile))
              }
              return
            }
            lotArt(c, t, { ...a, site: 0, kind: s.type, hx: 0, hy: 0 }, rng(t.name + s.tile))
          })
          c.restore()
        }
      }
    if (street.block >= 0) {
      const a = parcelPos(street.block)
      barrier(c, a.x * 100, a.y * 100 + 4)
    }
    const order = street.orders.at(-1)
    if (p.district) streetCart(c,street,t.era,phase??24)
    else if (order?.escrow) {
      const a = parcelPos(order.cell)
      cart(c, a.x * 100, a.y * 100 + 11, t.era)
    }
  }
  if (t.pop && t.era >= 1 && t.era < 4 && t.eco.nature.flow.smog) {
    const shop = p.hubs[1]
    for (let i = 0; i < 5; i++) {
      const phase = (time * 0.42 + i * 0.2) % 1
      pen(c).o(
        'rgba(239,229,204,' + 0.56 * (1 - phase) + ')',
        shop.x * 100 + 23 + 22 * phase,
        shop.y * 100 - 36 - 46 * phase,
        4 + 9 * phase,
        4 + 6 * phase,
      )
    }
  }
  // In continuous climates the shared, world-space weather layer supplies
  // leaves, flowers and snow right across the edge of town.
  if (season >= 0) for (let i = 0; i < 48; i++) {
    const a = 2.4 * i,
      d = Math.sqrt((i + 1) / 48) * (p.R - 0.3) * 100
    const z = pen(
      c,
      d * Math.cos(a) + 6 * Math.sin(time + i),
      d * Math.sin(a) + 14 * Math.sin(time * 0.7 + i),
    )
    z.r(['#ffcad3', '#fffa9e', '#ffbd52', '#ffffffcc'][season], 0, 0, 3, 2)
  }
  c.restore()
}

// Cache posed actors in packed sheets. Crop in multiples of the atlas pixels.
type Sheet = { image: HTMLCanvasElement; x: number; y: number }
const atlas = new Map<string, Sheet>()
let current: C | undefined
export function actor(c: C, b: Body, time: number, s: number, working: boolean, px: number) {
  const moving = b.old !== b.cell,
    back = moving && b.back
  const f = moving || working ? 1 + (Math.floor(time * 7 + b.person.id) % 2) : 0
  const key = b.frameKey + (back ? 'b' : 'f') + f + (working ? 'w' : '')
  let src = atlas.get(key)
  if (!src) {
    if (atlas.size >= 20000) atlas.clear()
    const i = atlas.size % 1024,
      x = (i % 32) * 18,
      y = Math.floor(i / 32) * 20
    if (!i) current = surface(32 * 18, 32 * 20)
    const a = current!
    a.save()
    a.translate(x + 9, y + 17)
    pen(a).o('#25323e55', 0, -1, 6, 2)
    personSprite(a, b.person, f, back, working)
    a.restore()
    src = { image: a.canvas, x, y }
    atlas.set(key, src)
  }
  c.drawImage(src.image, src.x, src.y, 18, 20, b.x - 9 * s, b.y - 9 * s, 18 * s, 20 * s)
  const amount = detailStrength(15 * px * s)
  if (amount > 0) details(c, b.person, key, back, working, f, b.x, b.y, s, amount)
}

export function dots(size: number, R: number, members: Map<number, Body>, old?: HTMLCanvasElement) {
  const w = Math.ceil(R * size * 2)
  const c = old?.width === w ? old.getContext('2d')! : surface(w, w)
  const unit = w / (2 * R)
  c.clearRect(0, 0, w, w)
  const small = members.size > 650
  for (const b of members.values()) {
    const x = Math.round((R + b.x) * unit),
      y = Math.round((R + b.y) * unit)
    c.fillStyle = '#252033'
    c.fillRect(x - 1, y - 2, small ? 3 : 4, small ? 4 : 5)
    c.fillStyle = b.person.age < 64 ? '#ff908b' : pigment[b.person.job]
    c.fillRect(x, y, small ? 1 : 2, small ? 1 : 2)
    c.fillStyle = '#fff1c4'
    c.fillRect(x, y - 1, small ? 1 : 2, 1)
  }
  return c.canvas
}
