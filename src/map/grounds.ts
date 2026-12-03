import type { Town } from '../core/types'
import { colors, pen, rng, surface, tree, type C } from './draw'
import { building } from './building'
import { neonGround, beacon } from './neon'

import { sail, oldSquare } from './historic'
import { hubs } from './walking'
export function places(t: Town) {
  const e = t.eco,
    s = e.stock
  const has = (k: string) => e.tech[k] !== undefined
  return [
    [
      t.era === 4 ? '生态田庄' : has('耕作') ? '田庄' : '采集营',
      '粮食 ' + t.food + ' · 季产 ' + t.harvest,
      '林木 ' + e.trees + ' · 鹿群 ' + e.animals,
    ],
    [
      ['工棚', '手工坊', has('冶炼') ? '熔炉' : '手工坊', '发电厂', '机械工坊'][t.era],
      '木材 ' + s.木材 + ' · 矿石 ' + s.矿石 + ' · 金属 ' + s.金属,
      t.era < 3
        ? '石料 ' + s.石料 + ' · 草药 ' + s.草药
        : '能量 ' + s.能量 + ' · 机械运转 ' + e.active + ' / ' + t.machines,
    ],
    [
      t.era === 4 ? '演算塔' : has('灵术') ? '灵晶塔' : t.era === 0 ? '观星台' : '学堂',
      '知识 ' + e.knowledge + ' · 季增 ' + e.gained,
      '已知技术 ' + Object.keys(e.tech).length + ' · 灵晶 ' + s.灵晶,
    ],
    [t.era === 0 ? '集市' : '商站', '金库 ' + e.cash, '最近的交易记录 ' + e.deals.length + ' 笔'],
    ['哨所', t.polity.system + ' · 团结 ' + t.polity.unity, '首领 ' + t.polity.name],
    [
      t.era === 0 ? '篝火' : '广场',
      '人口 ' + t.pop + ' · ' + t.site,
      t.weather + ' · 肥力 ' + t.fertility + '%',
    ],
    [
      '居所',
      '居民在此休整和照料亲属',
      '未成年居民 ' + t.people.alive.filter((p) => p.age < 64).length + ' 人',
    ],
    [
      '鹿群',
      '现存 ' + e.animals + ' 只 · 容量 ' + e.herdMax + ' 只',
      has('驯养') ? '已掌握驯养' : '依靠自然繁殖',
    ],
    [
      '机械',
      '运转 ' + e.active + ' / ' + t.machines + ' 台 · 退役 ' + e.retired + ' 台',
      e.units
        .slice(0, 4)
        .map((u) => '#' + u.id + ' ' + u.task)
        .join(' · ') || '此处暂无机械',
    ],
    [
      '料场',
      '库存木材 ' + s.木材 + ' · 林木 ' + e.trees + ' / ' + e.forestMax,
      '矿脉余量 ' + e.ore + ' · 煤层余量 ' + e.coal,
    ],
    ['粮仓', '储粮 ' + t.food + ' · 本季需求 ' + t.need, e.foodNote || '尚未结算'],
  ]
}
export function ground(t: Town, seed: string, season: number, treeLevel: number) {
  const c = surface(1200, 560)
  c.translate(600, 280)
  const { r, o, p } = pen(c),
    hue = t.pop ? t.polity.nation : t.id,
    rand = rng(seed + t.id),
    snow = season === 3
  const grass = ['#92be60', '#77ad58', '#b9b257', '#d5e1da'][season]
  r(grass, -600, -280, 1200, 560)
  for (let j = 0; j < 170; j++)
    o(
      rand() < 0.5 ? '#2e623326' : '#ffe18138',
      rand() * 820 - 410,
      rand() * 460 - 230,
      rand() * 35 + 6,
      rand() * 16 + 6,
    )
  for (let j = 0; j < 25000; j++) {
    const x = Math.round(rand() * 1080 - 540),
      y = Math.round(rand() * 520 - 260)
    r(snow ? '#afbdcc' : '#43683c60', x, y, 2, 1)
    r('#ffffb256', x + 1, y - 1, rand() * 5 + 1, 1)
    if (!snow && rand() < 0.09) {
      r('#487742', x, y - 2, 1, 3)
      r(['#f79a70', '#fbec86', '#fff1db'][j % 3], x - 1, y - 3, 3, 2)
    }
  }
  // Flattened ellipses and broken edges make worn paths through the grass.
  function path(x: number, y: number, tx: number, ty: number, span: number) {
    const k = Math.hypot(tx - x, ty - y) / 4
    for (let layer = 0; layer < 2; layer++)
      for (let i = 0; i <= k; i++) {
        const a = x + ((tx - x) * i) / k,
          b = y + ((ty - y) * i) / k + Math.sin((i * 4) / k) * 6
        if (!layer) o(snow ? '#b9b9b4' : '#d6aa66', a, b, span + rand() * 4, span * 0.61 + rand() * 3)
        else o(snow ? '#d1cabe' : '#e8c57f', a, b, span - 2 + rand() * 3, span * 0.6 + rand() * 2)
      }
  }
  path(-450, -5, 450, -3, 12)
  path(-30, 250, 4, 12, 10)
  for (const { x, y } of hubs.slice(0, 6)) path(0, 15, x, y + 3, 13)
  path(133, 2, 145, 58, 9)
  o(snow ? '#d1cabe' : '#e3b973', 0, 9, 40, 23)
  for (let i = 0; i < 1700; i++)
    r(i % 3 ? '#5a342427' : '#ffffd74c', rand() * 310 - 155, rand() * 120 - 58, rand() * 4, 1)
  function fence(x: number, y: number, n: number) {
    r('#473643', x, y - 4, n * 10, 3)
    r('#e09853', x, y - 4, n * 10, 1)
    for (let i = x; i <= x + n * 10; i += 10) {
      r('#513e36', i - 1, y - 8, 3, 9)
      r('#bb7446', i - 1, y - 7, 2, 7)
      r('#ffe1a1', i - 1, y - 8, 2, 2)
    }
  }
  fence(-150, -73, 10)
  fence(47, -73, 10)
  fence(-115, 78, 8)
  fence(38, 78, 7)
  if (t.eco.tech.耕作 !== undefined) {
    r('#795034', -88, -56, 44, 24)
    for (let x = -87; x < -46; x += 6) {
      r('#ad723f', x, -56, 5, 24)
      for (let y = -54; y < -31 && !snow; y += 4) {
        r(season === 2 ? '#deb052' : '#4e752f', x + 1, y - 5, 3, 7)
        r(season === 2 ? '#fee479' : '#a7c847', x, y - 4, 3, 2)
        r('#f0dc70', x + 2, y - 5, 1, 2)
      }
    }
  }
  const river = t.site === '河谷' || t.site === '海湾'
  if (river) {
    for (let x = -600; x < 600; x += 2) {
      const y = 97 + Math.sin(x / 38) * 6 + Math.cos(x / 9) * 2 + rand() * 2
      r('#907955', x, y, 2, 44)
      r('#adf0db', x, y + 2, 2, 40)
      r('#42b6bc', x, y + 4, 2, 37)
      r('#2286a6', x, y + 10, 2, 26)
    }
    for (let i = 0; i < 340; i++) r('#a7ebee92', rand() * 1160 - 580, rand() * 23 + 109, rand() * 12 + 3, 1)
    r('#543d40', -25, 91, 27, 57)
    for (let i = 0; i < 14; i++) r(i % 3 ? '#be7947' : '#dd9f61', -23, 91 + i * 4, 23, 3)
    for (const x of [-25, 0]) r('#ffd298', x, 91, 2, 57)
  }
  for (let y = -274; y < 260; y += 4)
    for (let x = -575; x < 575; x += 8) {
      const a = x + rand() * 8
      if (
        (Math.abs(a) < 166 && y > -79 && y < 116) ||
        Math.abs(y) < 21 ||
        (river && y > 88 && y < 150) ||
        (y > 0 && Math.abs(a + 16) < 27)
      )
        continue
      if (rand() > 0.07 * treeLevel) continue
      c.save()
      c.translate(a, y)
      c.scale(1.9, 1.85)
      tree(c, 0, 0, snow ? 4 : rand() < 0.4 ? 1 : season === 2 ? 3 : rand() < 0.7 ? 0 : 2, rand)
      c.restore()
    }
  if (t.era === 4) neonGround(c, hue, river)
  if (t.era >= 2 && t.era < 4) oldSquare(c, t.era, hue)
  // Stacks of cut timber, sacks and the merchant's awning.
  if (t.era !== 4) {
    for (let i = 0; i < 7; i++) {
      const x = 70 + (i % 3) * 5,
        y = -31 - Math.floor(i / 3) * 4
      p('#723e31', x, y, x + 6, y - 11, x + 11, y - 10, x + 5, y + 2)
      o('#e5aa60', x + 2, y, 2, 2)
    }
    for (let j = 0; j < 5; j++) {
      o('#543339', -147 + (j % 3) * 6, -20 - Math.floor(j / 3) * 4, 4, 4)
      o('#ba7842', -148 + (j % 3) * 6, -21 - Math.floor(j / 3) * 4, 3, 4)
    }
  }
  c.save()
  c.translate(hubs[6].x, hubs[6].y)
  c.scale(0.67, 0.65)
  building(c, 0, 0, t.era, hue, t.era ? 6 : 0)
  c.restore()
  for (const [i, { x, y }] of hubs.slice(0, 5).entries()) {
    building(c, x, y, t.era, hue, i)
    if (t.era === 4) continue
    if (i === 2 && t.eco.tech.灵术 !== undefined) {
      p('#694dad', x - 24, y - 2, x - 29, y - 25, x - 23, y - 32, x - 18, y - 19)
      p('#aaefff', x - 24, y - 3, x - 29, y - 25, x - 23, y - 32)
    }
    if (i === 3) {
      r('#583644', x - 17, y - 17, 34, 17)
      for (let j = 0; j < 7; j++) {
        r(j % 2 ? '#fff3c7' : colors[hue], x - 17 + j * 5, y - 20, 5, 9)
        r('#84364e50', x - 17 + j * 5, y - 14, 5, 3)
        r(['#eb7755', '#79bf56', '#edbe64'][j % 3], x - 16 + j * 5, y - 7, 4, 3)
      }
      r('#d79257', x - 17, y - 4, 34, 4)
    }
  }
  if (t.era === 4) return c.canvas
  o('#665358', 0, 14, 11, 5)
  o(t.era ? '#989995' : '#64362e', 0, 12, 10, 5)
  if (t.era) {
    o('#359abe', 0, 11, 8, 4)
    o('#a0b6ac', 0, 7, 4, 5)
  }
  return c.canvas
}

export function life(c: C, t: Town, time: number) {
  const { r, o, p } = pen(c)
  if (t.era === 0) {
    const flicker = Math.sin(time * 9) * 2
    o('#ffc7534a', 0, 9, 18, 13)
    p('#ef642d', -7, 12, -5, 4, -2, 7, 1, -4 + flicker, 7, 9, 5, 14)
    p('#ffde62', -4, 11, -2, 5, 0, 8, 3, 1 - flicker, 3, 12)
  } else if (t.era === 4) {
    beacon(c, time)
  } else {
    sail(c, time, t.era)
    r('#97eceb', -1, -2, 2, 8)
    for (let i = 0; i < 3; i++) r('#dbffef', -5 + 5 * i, (time * 10 + i * 3) % 10, 1, 2)
  }
  for (let i = 0; i < Math.min(3, t.eco.animals); i++) {
    const x = -152 + Math.sin(time * 0.64 + i * 2) * 8,
      y = 23 + i * 14
    o('#33434643', x + 2, y, 8, 2)
    for (const a of [-3, -1, 2, 4]) r('#533930', x + a, y - 5, 1, 6)
    r('#915842', x - 5, y - 8, 10, 5)
    r('#bf7e51', x - 5, y - 9, 10, 4)
    r('#a96843', x + 3, y - 11, 3, 6)
    r('#ae7156', x + 3, y - 11, 6, 3)
    r('#3d2d2f', x + 6, y - 10, 1, 1)
    r('#604136', x + 4, y - 14, 1, 4)
    r('#ffe1a0', x - 3, y - 8, 2, 1)
    r('#ffe1a0', x, y - 7, 1, 1)
  }
  t.eco.units.slice(0, 4).forEach((u, i) => {
    const x = 135 + 14 * (i % 2),
      y = -16 + Math.floor(i / 2) * 12
    o('#1f30424d', x + 1, y, 6, 2)
    const h = y - 10 + (u.task === '休眠' ? 3 : Math.sin(time * 3 + i))
    r('#304356', x - 5, h, 10, 7)
    r('#adcef0', x - 4, h - 1, 8, 3)
    r(u.task === '休眠' ? '#607788' : '#5af8de', x - 3, h + 3, 6, 1)
  })
}
