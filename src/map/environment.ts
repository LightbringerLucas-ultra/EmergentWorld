import type { Town } from '../core/types'

export const hues = {
  干旱: '#ffcc66',
  暴雨: '#79baff',
  严寒: '#b4edf6',
  污染: '#cd91ff',
  退化: '#ff9174',
  常态: '#74e3ad',
}
export function conditions(t: Town) {
  const n = t.eco.nature
  const dry = n.water < 30 || t.weather === '干旱' || t.drought > 0
  const smog = n.pollution >= 60,
    poor = n.soil < 55
  const storm = t.weather === '暴雨',
    frost = t.weather === '严寒'
  const label: keyof typeof hues = storm
    ? '暴雨'
    : frost
      ? '严寒'
      : dry
        ? '干旱'
        : smog
          ? '污染'
          : poor
            ? '退化'
            : '常态'
  return { dry, smog, poor, storm, frost, label, color: hues[label] }
}
export function readout(t: Town) {
  const n = t.eco.nature
  return [
    t.name + ' · ' + t.site + ' · ' + conditions(t).label,
    t.weather + ' · 水分 ' + n.water + ' · 地力 ' + n.soil + ' · 污染 ' + n.pollution,
    '林木 ' + t.eco.trees + ' · 草料 ' + n.grass + ' · 鹿 ' + t.eco.animals + ' · 狼 ' + n.wolves,
  ]
}
