import { type C, pen, rng, peak } from './draw'
import { building } from './building'
import { ship } from './sprites'
import type { Town } from '../core/types'
import { conditions } from './environment'

export function homes(t: Town) {
  return t.pop < 12 ? 0 : t.pop < 40 ? 3 : t.pop < 100 ? 6 : t.pop < 250 ? 11 : 17
}

const bank = (x: number) => 93 + Math.cos(x / 47) * 5 + Math.sin(x / 11) * 2
export const wetSite = (t: Town) => t.site === '海湾' || t.site === '河谷'
export function waters(c: C, t: Town, seed: string) {
  const { r, p, o } = pen(c),
    rand = rng(seed + 'water' + t.id)
  const { dry, smog } = conditions(t),
    bay = t.site === '海湾'
  const deep = smog ? '#625986' : '#2677a6'
  const light = smog ? '#82969a' : '#38c7bb'
  if (!wetSite(t)) {
    o('#44323b61', 46, -43, 13, 5)
    r('#665058', 36, -52, 18, 9)
    o('#ddd0b0', 45, -52, 11, 6)
    o('#473f47', 45, -53, 7, 4)
    o(dry ? '#463638' : light, 45, -51, dry ? 3 : 6, 2)
    for (const x of [36, 53]) r('#964f37', x, -68, 2, 16)
    r('#69423f', 36, -66, 19, 2)
    r('#e3ac64', 45, -65, 1, 12)
    r('#956136', 43, -59, 5, 5)
    return
  }
  const thin = dry && !bay
  for (let x = -600; x < 600; x += 2) {
    const y = bank(x) + rand() * 2,
      w = bay ? 250 : 48,
      bed = thin ? 12 : 0
    r(bay ? '#efd293' : '#8f755e', x, y - 5, 2, w + 6)
    r('#c29665', x, y - 2, 2, w)
    r('#afeed8', x, y + bed, 2, w - bed * 2)
    r(light, x, y + bed + 2, 2, w - bed * 2 - 4)
    r(smog ? '#739593' : '#279cbb', x, y + bed + 5, 2, w - bed * 2 - 9)
    r(deep, x, y + bed + (thin ? 7 : 14), 2, thin ? 9 : w - 23)
    if (rand() < 0.42) r('#ceeff1b0', x, y + bed + 6, 3, 1)
  }
  for (let i = 0; i < (bay ? 640 : 210); i++) {
    const x = rand() * 970 - 485,
      y = bank(x) + (thin ? 14 : 4) + rand() * (bay ? 122 : thin ? 18 : 42)
    r('#a3e9da7f', x, y, rand() * 12 + 2, 1)
  }
  // A bridge crosses a river. In a bay the same road ends at a pier.
  const end = bay ? 121 : 147
  r('#373d4b', -26, 88, 27, end - 84)
  for (let i = 88; i < end; i += 4) r(i % 3 ? '#d88b4c' : '#e9ad71', -24, i, 23, 3)
  for (const x of [-26, 0]) {
    r('#ffc489', x, 88, 2, end - 88)
    for (let i = 91; i < end; i += 14) {
      r('#573a38', x - 1, i, 4, 5)
      r('#bf8152', x - 1, i - 1, 4, 2)
    }
  }
  if (bay) {
    const boat = ship()
    c.drawImage(boat, 40, 81)
    c.drawImage(boat, -123, 108, 58, 60)
    for (let i = 0; i < 3; i++) {
      const x = i * 10 + 9
      r('#734641', x, 78, 9, 9)
      r('#a86939', x, 77, 8, 7)
      r('#ffe091', x + 1, 77, 7, 1)
    }
  } else
    for (let i = 0; i < 85; i++) {
      const x = rand() * 720 - 360
      if (x > -29 && x < 5) continue
      const y = bank(x) + (thin ? 12 : 2) + rand() * 3
      o('#3d4d5180', x + 2, y, 6, 2)
      if (rand() < 0.35) {
        o('#827963', x, y - 3, 4, 4)
        r('#cfbb8d', x - 3, y - 6, 5, 2)
      } else {
        p('#697043', x, y, x - 4, y - 8, x + 1, y - 3, x + 3, y - 9, x + 4, y)
        r('#b27a45', x, y - 10, 2, 7)
        r('#fac762', x, y - 10, 1, 2)
      }
    }
}

export function outskirts(c: C, t: Town, seed: string, season: number) {
  const { r, o, p } = pen(c),
    rand = rng(seed + 'country' + t.id),
    { dry, poor } = conditions(t)
  const valley = t.site === '河谷',
    open = t.site === '平原'
  if (valley) {
    for (let i = 0; i < 19; i++) {
      const x = (rand() - 0.5) * 670,
        y = -109 - rand() * 65
      peak(c, x, y, season === 3, rand)
    }
  }
  const hue = t.pop ? t.polity.nation : t.id
  if (t.era !== 4) {
    const offset = Math.floor(rand() * 11)
    for (let i = 0; i < homes(t); i++) {
      const ordinal = (offset + i * 5) % 11
      c.save()
      c.translate(-165 + ordinal * 32 + rand() * 9, -78 - rand() * 21 - (i >= 11 ? 32 : 0))
      const z = 0.44 + rand() * 0.21
      c.scale(z, z)
      building(c, 0, 0, t.era, hue, 6)
      c.restore()
    }
  }
  // Ground cover in the clearing tracks remaining grass in four bands.
  const lush = Math.ceil((t.eco.nature.grass * 4) / Math.max(t.eco.nature.grassMax, 1))
  const grass = dry ? '#a08b44' : poor ? '#728940' : '#58934a'
  o(season === 3 ? '#adb38775' : dry ? '#e7b76d' : '#b2c350', -156, 48, 43, 37)
  for (let i = 0; i < 72 * lush; i++) {
    const x = (rand() - 0.5) * 76 - 155,
      y = rand() * 65 + 17
    r(grass, x, y, 2, 3)
    r(dry ? '#f4d07b' : '#e3da61', x + 1, y - 1, 1, 3)
    if (!dry && i % 14 === 0) r('#ffecac', x - 2, y - 1, 2, 2)
  }
  if (open && !dry && season !== 3) {
    for (let j = 0; j < 1100; j++) {
      const x = (rand() - 0.5) * 540,
        y = 93 + rand() * 57
      if (Math.abs(x + 13) < 16) continue
      r('#578442', x, y - 4, 2, 6)
      r(['#ffdd62', '#fff087', '#ff9883'][j % 3], x - 2, y - 5, 4, 3)
    }
  }
  if (dry) {
    for (let i = 0; i < 71; i++) {
      const x = rand() * 425 - 212,
        y = rand() * 166 - 80
      p(
        '#663c3470',
        x - 3,
        y - 3,
        x + 1,
        y,
        x + 6,
        y - 1,
        x + 2,
        y + 1,
        x + 5,
        y + 4,
        x,
        y + 1,
        x - 6,
        y + 2,
        x,
        y,
      )
    }
  }
}

export function weather(c: C, t: Town, time: number, season: number) {
  const { r, o, p } = pen(c),
    { smog, storm, dry, frost } = conditions(t)
  if (smog) {
    r('#69305928', -600, -280, 1200, 560)
    for (let j = 0; j < 11; j++) {
      const d = (time * 7 + j * 9) % 96
      o('#7644713e', 104 - d * 0.71, -61 - d, 9 + d * 0.31, 5 + d * 0.18)
    }
  }
  if (storm) {
    r('#1e316449', -600, -280, 1200, 560)
    for (let i = 0; i < 155; i++) {
      const y = ((time * 139 + i * 171) % 292) - 135,
        x = ((i * 113) % 640) - 306 - y * 0.25
      p('#cbecff82', x, y, x + 2, y - 9, x - 1, y)
    }
  } else if (frost || season === 3) {
    for (let i = 0; i < 110; i++) {
      const x = ((i * 821) % 530) - 265 + Math.sin(time + i) * 4
      r('#ffffffa0', x, ((time * 30 + i * 233) % 295) - 145, 2, 2)
    }
  } else if (dry) {
    for (let i = 0; i < 56; i++)
      r('#ffc77996', ((time * 35 + i * 51) % 453) - 226, -100 + ((i * 53) % 188), 3, 1)
  } else if (t.site === '林间' && t.eco.trees) {
    for (let i = 0; i < 45; i++) {
      const x = ((i * 157) % 400) - 200 + Math.sin(time + i) * 12
      r('#fffaa399', x, ((time * 17 + i * 81) % 250) - 145, 3, 2)
    }
  }
}
