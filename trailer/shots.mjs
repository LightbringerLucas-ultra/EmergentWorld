// Shot list for the trailer. Every shot is real, unmodified gameplay: a sample save
// or the default world, played by the simulation worker. Only the camera is chosen.
import { setRate, play, pause, wheel } from './harness.mjs'

const S = (n) => 'scenarios/' + n
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
// Smooth wheel zoom during recording: `units` wheel steps spread over frames [a, b).
const zoomRamp = (x, y, units, a, b, curve = ease) => async (i, p) => {
  if (i < a || i >= b) return
  const t0 = (i - a) / (b - a),
    t1 = (i + 1 - a) / (b - a)
  const d = units * (curve(t1) - curve(t0))
  if (i === a) await p.mouse.move(x, y)
  await p.mouse.wheel(0, -100 * d)
}
const playing = (rate, ticks = 0, x = 960, y = 540) => async (p) => {
  if (ticks) await wheel(p, x, y, Math.abs(ticks), ticks > 0 ? -100 : 100)
  await setRate(p, rate)
  await play(p)
}

export const shots = [
  // ── Opening ─────────────────────────────────────────────
  {
    id: 'A1-continent',
    open: { kind: 'default' },
    prep: async (p) => {
      await wheel(p, 960, 540, 14, 100, 110)
      await setRate(p, 1)
      await play(p)
    },
    seconds: 9,
  },
  {
    // recorded as a zoom-out from the street with the world paused; reversed in the edit
    id: 'A2-descent',
    open: { kind: 'default' },
    prep: async (p) => {},
    seconds: 8,
    each: zoomRamp(960, 540, -9, 10, 230),
  },
  { id: 'A3-yunting-day1', open: { kind: 'default' }, prep: playing(1, 1, 960, 470), seconds: 9 },
  { id: 'A4-yunting-close', open: { kind: 'default' }, prep: playing(1, 2, 900, 520), seconds: 9 },

  // ── Life ────────────────────────────────────────────────
  { id: 'B1-forest', open: { kind: 'file', file: S('2.6/01-入林运木-736.json'), follow: 736 }, prep: playing(1, 3), seconds: 7 },
  { id: 'B2-fishing', open: { kind: 'file', file: S('2.6/02-渔船返航-673.json'), follow: 673 }, prep: playing(1), seconds: 6 },
  { id: 'B3-terrace', open: { kind: 'hist', label: '梯田春耕与秋收' }, prep: playing(4, 1), seconds: 9 },
  { id: 'B4-build', open: { kind: 'hist', label: '云汀筑街' }, prep: playing(2, 2), seconds: 7 },
  { id: 'B5-market', open: { kind: 'hist', label: '河岸市集与码头' }, prep: playing(1, 1), seconds: 6 },
  { id: 'B6-era400', open: { kind: 'hist', label: '百年云汀' }, prep: playing(1), seconds: 6 },
  { id: 'B7-era140', open: { kind: 'hist', label: '河岸市集与码头' }, prep: playing(1), seconds: 4 },
  { id: 'B8-era8', open: { kind: 'hist', label: '云汀筑街' }, prep: playing(1), seconds: 4 },
  { id: 'B9-apprentice', open: { kind: 'hist', label: '一家人的试制与学艺' }, prep: playing(2, 2), seconds: 6 },

  // ── Expansion ───────────────────────────────────────────
  { id: 'C1-to-camp', open: { kind: 'macro', title: '分批到营' }, prep: playing(1), seconds: 7 },
  { id: 'C2-eight', open: { kind: 'macro', title: '八人集结' }, prep: playing(1), seconds: 6 },
  { id: 'C3-twentyfour', open: { kind: 'macro', title: '二十四人到营' }, prep: playing(1), seconds: 6 },
  { id: 'C4-four-boats', open: { kind: 'macro', title: '四艇渡海' }, prep: playing(2), seconds: 7 },
  { id: 'C5-ship', open: { kind: 'file', file: S('2.6/06-迁民渡海-1153.json'), follow: 1153 }, prep: playing(1), seconds: 6 },
  { id: 'C6-settle', open: { kind: 'file', file: S('2.6/07-栖霞定居-1153.json'), follow: 1153 }, prep: playing(1), seconds: 6 },
  { id: 'C7-qixia-founded', open: { kind: 'macro', title: '栖霞建村' }, prep: playing(1), seconds: 6 },
  { id: 'C8-xingye-founded', open: { kind: 'macro', title: '星野建村' }, prep: playing(1), seconds: 6 },
  { id: 'C9-camp-tent', open: { kind: 'macro', title: '城外立棚' }, prep: playing(1), seconds: 5 },

  // ── Trade & polity ──────────────────────────────────────
  { id: 'D1-bazaar', open: { kind: 'macro', title: '望舒街市' }, prep: playing(1), seconds: 7 },
  { id: 'D2-trade-lines', open: { kind: 'macro', title: '云汀兴市' }, prep: playing(1), seconds: 6 },
  { id: 'D3-ten-thousand', open: { kind: 'civic', title: '四城万人领粮' }, prep: playing(1), seconds: 7 },
  { id: 'D4-assembly', open: { kind: 'civic', title: '青岚议政与公学' }, prep: playing(1, 1), seconds: 6 },
  { id: 'D5-merge-notice', open: { kind: 'civic', title: '鹿鸣与望舒合并公示' }, prep: playing(1), seconds: 5 },
  { id: 'D6-merged', open: { kind: 'civic', title: '鹿鸣与望舒完成合并' }, prep: playing(1), seconds: 5 },
  { id: 'D7-vote-split', open: { kind: 'civic', title: '松风与望舒分别表决' }, prep: playing(1), seconds: 5 },
  { id: 'D8-relief-arrow', open: { kind: 'civic', title: '青岚拨粮给栖霞' }, prep: playing(1), seconds: 5 },

  // ── War ─────────────────────────────────────────────────
  { id: 'E1-border', open: { kind: 'macro', title: '边境交涉' }, prep: playing(1), seconds: 5 },
  { id: 'E2-mobilise', open: { kind: 'macro', title: '两城动员' }, prep: playing(1), seconds: 5 },
  { id: 'E3-march', open: { kind: 'hist', label: '边境整队与出征' }, prep: playing(2, 2), seconds: 8 },
  { id: 'E4-field-battle', open: { kind: 'hist', label: '会战与撤军' }, prep: playing(4, 3), seconds: 8 },
  { id: 'E5-street-fight', open: { kind: 'hist', label: '青岚街口迎战' }, prep: playing(2, 3), seconds: 8 },
  { id: 'E6-evacuate', open: { kind: 'hist', label: '街坊撤离与工坊受损' }, prep: playing(2, 3), seconds: 8 },
  { id: 'E7-handover', open: { kind: 'hist', label: '城内争夺与易帜' }, prep: playing(2, 3), seconds: 8 },
  { id: 'E8-truce', open: { kind: 'macro', title: '停战重建' }, prep: playing(1), seconds: 5 },
  { id: 'E9-reconcile', open: { kind: 'macro', title: '达成和解' }, prep: playing(1), seconds: 5 },
  { id: 'E10-defend', open: { kind: 'hist', label: '街坊支援守城' }, prep: playing(2, 3), seconds: 8 },

  // ── Crisis ──────────────────────────────────────────────
  { id: 'F1-drought-near', open: { kind: 'macro', title: '长旱将至' }, prep: playing(1), seconds: 5 },
  { id: 'F2-dry-fields', open: { kind: 'macro', title: '田渠干涸' }, prep: playing(1), seconds: 6 },
  { id: 'F3-short-ration', open: { kind: 'macro', title: '配给短缺' }, prep: playing(1), seconds: 6 },
  { id: 'F4-flee', open: { kind: 'macro', title: '离乡避旱' }, prep: playing(1), seconds: 6 },
  { id: 'F5-plague', open: { kind: 'civic', title: '云汀疫病流行' }, prep: playing(1), seconds: 6 },
  { id: 'F6-relief-ship', open: { kind: 'macro', title: '海上济粮' }, prep: playing(1), seconds: 7 },
  { id: 'F7-relief-in', open: { kind: 'macro', title: '救济到仓' }, prep: playing(1), seconds: 6 },
  { id: 'F8-nobody', open: { kind: 'macro', title: '无人领粮' }, prep: playing(1), seconds: 6 },
  { id: 'F9-ghost', open: { kind: 'macro', title: '退粮空城' }, prep: playing(1), seconds: 6 },
  { id: 'F10-green-again', open: { kind: 'macro', title: '田地复绿' }, prep: playing(1), seconds: 6 },
  { id: 'F11-second-ship', open: { kind: 'macro', title: '第二船济粮' }, prep: playing(1), seconds: 6 },

  // ── Industry ────────────────────────────────────────────
  { id: 'G1-mine-empty', open: { kind: 'macro', title: '矿点采空' }, prep: playing(1), seconds: 6 },
  { id: 'G2-full-load', open: { kind: 'macro', title: '满负荷运转' }, prep: playing(1), seconds: 6 },
  { id: 'G3-blackout', open: { kind: 'macro', title: '全城停摆' }, prep: playing(1), seconds: 5 },
  { id: 'G4-relight', open: { kind: 'macro', title: '重新点火' }, prep: playing(1), seconds: 6 },
  { id: 'G5-assembly', open: { kind: 'hist', label: '首台机体从装配到验收' }, prep: playing(1, 2), seconds: 8 },
  { id: 'G6-recover', open: { kind: 'macro', title: '部分复工' }, prep: playing(1), seconds: 5 },
  { id: 'G7-roast', open: { kind: 'macro', title: '焙烧矿料' }, prep: playing(1), seconds: 6 },
  { id: 'G8-recycle', open: { kind: 'hist', label: '工艺转产与弃渣复用' }, prep: playing(1, 2), seconds: 7 },

  // ── Stars ───────────────────────────────────────────────
  { id: 'H1-machine-council', open: { kind: 'civic', title: '机器议会选择远航' }, prep: playing(1, 2, 790, 520), seconds: 6 },
  { id: 'H2-starport-build', open: { kind: 'civic', title: '光帆星港施工' }, prep: playing(1, 2, 790, 520), seconds: 6 },
  { id: 'H3-starport-charge', open: { kind: 'civic', title: '光帆星港充能' }, prep: playing(1, 2, 790, 520), seconds: 6 },
  { id: 'H4-launch', open: { kind: 'civic', title: '二十人启航' }, prep: playing(1, 2, 790, 520), seconds: 8 },
  { id: 'H5-star-ore', open: { kind: 'macro', title: '星矿启航' }, prep: playing(1, 1, 790, 500), seconds: 8 },
  { id: 'H6-dawnport', open: { kind: 'civic', title: '曙港工厂施工' }, prep: playing(1, 2, 790, 520), seconds: 6 },
  { id: 'H7-independence', open: { kind: 'civic', title: '晨星独立公投' }, prep: playing(1, 2, 790, 520), seconds: 6 },
  { id: 'H8-customs', open: { kind: 'macro', title: '星矿通关' }, prep: playing(1), seconds: 6 },

  // ── Finale ──────────────────────────────────────────────
  {
    id: 'I1-pullback',
    open: { kind: 'hist', label: '百年云汀' },
    prep: async (p) => {
      await setRate(p, 1)
      await play(p)
    },
    seconds: 9,
    each: zoomRamp(960, 540, -8.5, 20, 250),
  },
  { id: 'I2-yunting-441', open: { kind: 'macro', title: '云汀出城' }, prep: playing(1), seconds: 6 },
]
