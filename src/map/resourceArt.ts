import { pen, type C, tree, rng } from './draw'
import type { TileStock } from '../core/resources'

const palette = { 林木: '#9bef92', 矿石: '#97dbf9', 煤炭: '#e5cbfe', 鱼群: '#85eed6', 地力:'#e8ca77', 药草:'#dfb6f3', 野麻:'#ede08c' }
export const hue = (s: TileStock) => (s.after ? palette[s.kind] : '#ff9c73')
export function level(s: TileStock, n: number) {
  if (!s.after || !s.max) return 0
  if (s.after === s.max) return n
  return Math.min(n - 1, Math.max(1, Math.round((n * s.after) / s.max)))
}

// Stable specimen locations. As stock falls the outermost standing tree
// alternates with a stump; the same spots sprout again on recovery.
const pads = [
  [0, -1],
  [26, 20],
  [7, -30],
  [-36, 17],
  [38, -8],
  [2, 25],
  [-13, -22],
  [27, -22],
  [-22, 3],
  [13, 4],
  [32, 8],
  [-14, 19],
  [-30, -23],
  [-40, -5],
  [17, -12],
  [1, 11],
]
const sorted = pads.map(([x, y], i) => ({ x, y, i })).sort((a, b) => a.y - b.y)

function patch(c: C, seed: number, mine: boolean) {
  const { o, p, r } = pen(c)
  const q = rng('cut' + seed)
  o(mine ? '#7568599c' : '#79944bb5', 0, 0, 51, 48)
  p(
    mine ? '#a8916b' : '#8da64b',
    -42,
    -32,
    -19,
    -42,
    24,
    -40,
    43,
    -26,
    49,
    3,
    39,
    26,
    8,
    38,
    -31,
    34,
    -47,
    17,
    -49,
    -8,
  )
  o(mine ? '#b19d75' : '#95aa4e', -2, 0, 43, 33)
  for (let j = 0; j < 145; j++) {
    const a = j * 2.39,
      d = Math.sqrt(j / 142),
      x = 46 * Math.cos(a) * d,
      y = d * Math.sin(a) * 39
    r(q() < 0.5 ? '#513b4254' : '#f9ea7a72', x, y, q() * 4 + 1, 1)
    if (j > 110 && q() > 0.6) {
      r(mine ? '#8c7662' : '#749849', x - 1, y - 2, 4, 4)
      r(mine ? '#cdb594' : '#bed371', x - 1, y - 2, 3, 1)
    }
  }
}
function stump(c: C, x: number, y: number) {
  const { o, r, p } = pen(c, x, y)
  o('#35453473', 1, 0, 7, 3)
  p('#613f31', -5, 1, -3, -4, 3, -4, 6, 2)
  r('#a6633c', -3, -4, 4, 5)
  o('#ffc676', 0, -4, 4, 2)
  r('#8a4a2d', -1, -4, 2, 1)
}
function forest(c: C, tile: number, s: TileStock) {
  const count = level(s, 16),
    q = rng('grove' + tile)
  for (const { x, y, i } of sorted) {
    const height = 1.1 + q() * 0.25
    if (i >= count) {
      stump(c, x, y)
      continue
    }
    // Saplings indicate actual gains retained after withdrawal.
    const sapling = s.grew > s.taken && i >= count - Math.max(1, Math.ceil((16 * (s.grew - s.taken)) / s.max))
    c.save()
    c.translate(x, y)
    if (sapling) {
      const { p, o, r } = pen(c)
      o('#4b5433', 1, -1, 5, 2)
      r('#604334', -1, -11, 3, 12)
      p('#155542', 0, -8, 5, -14, 10, -14, 7, -7, 1, -5)
      p('#93ea65', 0, -9, 5, -14, 9, -14, 6, -9, 1, -7)
      p('#1b693c', 0, -10, -6, -15, -10, -15, -6, -9, 0, -7)
      p('#cefd7c', 0, -12, -6, -16, -10, -16, -6, -12, 0, -9)
      r('#fcffd0', 1, -11, 1, 4)
    } else {
      c.scale(height, height)
      tree(c, 0, 0, i % 3 === 0 ? 0 : 1, rng('trunk' + tile + i))
    }
    c.restore()
  }
}
function deposit(c: C, s: TileStock, combined: boolean) {
  const ore = s.kind === '矿石'
  const side = combined ? (ore ? -1 : 1) : 0
  const k = level(s, 8)
  const a = pen(c, side * 21, 5 * side)
  a.p('#967656', -20, -13, -11, -20, 19, -24, 14, -2, 19, 5, 5, 16, -17, 22, -11, 11, -22, 6)
  a.p('#6b5145', -18, 17, -12, -4, -15, -13, 17, -23, 11, -5, 16, 4, -2, 15)
  a.p('#4e4343', -15, 14, -2, -7, 12, -19, 6, -6, 9, 2, -4, 6)
  a.p('#c39973', -17, 18, 4, 10, 13, 2, 20, 7, 14, 6, 11, 11, -7, 17)
  a.p('#ddbc8e', -19, -14, -6, -21, 19, -24, 15, -22, -6, -19)
  for (let i = 7; i >= 0; i--) {
    const angle = i * 2.39
    const { r, p } = pen(
      c,
      side * 21 + Math.cos(angle) * Math.sqrt(i) * 5,
      5 * side + Math.sin(angle) * Math.sqrt(i) * 7,
    )
    if (i >= k) {
      r('#bba17b', 0, 2, 4, 2)
      continue
    }
    p('#363542', -9, 3, -5, -7, 0, -12, 10, -5, 9, 4, 3, 8)
    p(ore ? '#6894ac' : '#434758', -8, 3, -4, -7, 0, -11, 8, -5, 7, 3, 3, 6)
    p(ore ? '#b2e8f0' : '#818499', -7, 2, 0, -10, 6, -6, -1, -3)
    p(ore ? '#507283' : '#313343', -1, -2, 8, -6, 6, 3, 1, 5)
    r(ore ? '#fffadd' : '#b1abc0', 0, -9, 3, 2)
  }
}
function fish(c: C, s: TileStock) {
  const k = level(s, 16)
  for (const { x, y, i } of sorted) {
    const { r, o, p } = pen(c, x, y)
    if (i >= k) {
      r('#b6fbffc2', 0, 0, 5, 1)
      continue
    }
    o('#24618281', 2, 3, 6, 2)
    p('#135475', -6, -2, -3, -1, 0, -4, 7, -1, 2, 2, -4, 1, -6, 3)
    r(i % 2 ? '#5aacbb' : '#aff6ec', 0, -3, 4, 2)
    r('#edfff0', 2, -2, 2, 1)
  }
  // An unoccupied shoal still has its pair of survey buoys.
  for (const x of [-43, 42]) {
    const { o, r } = pen(c, x, 2)
    o('#55c3bb', 0, 1, 5, 2)
    o('#c85644', 0, -1, 3, 3)
    r('#ffe787', -1, -4, 2, 3)
  }
}

function plants(c: C, s: TileStock) {
  const herb = s.kind === '药草'
  const visible = level(s, 12)
  for (const {x, y, i} of sorted) {
    if (i >= 12) continue
    const {r, p, o} = pen(c, x, y)
    o('#485b3d88', 1, 1, 6, 2)
    if (i >= visible) {
      r('#a69257', -2, -1, 4, 2)
    } else if (herb) {
      p('#326f4b', -5, -3, -7, -8, -3, -8, 0, -3, 3, -9, 6, -9, 4, -2, 0, 0)
      r('#7caa63', -1, -9, 2, 9)
      r('#ba81bd', -4, -12, 6, 4)
      r('#edd4ef', -3, -12, 2, 2)
      r('#f4df84', -1, -10, 2, 2)
    } else {
      for (let j = 0; j < 3; j++) {
        r('#748e49', -3 + j*3, -10 - j, 2, 11 + j)
        p('#9bb151', -3+j*3, -7, -7+j*3, -12, -4+j*3, -12, -2+j*3, -8)
        r('#d6b975', -3+j*3, -14-j, 3, 4)
      }
    }
  }
}

export function habitat(c: C, tile: number, stocks: TileStock[]) {
  const land = stocks.filter((s) => s.kind !== '鱼群' && s.kind !== '地力')
  if (land.length) patch(c, tile, land[0].kind === '矿石' || land[0].kind === '煤炭')
  const combined = land.filter((s) => s.kind === '矿石' || s.kind === '煤炭').length > 1
  for (const stock of stocks) {
    if (stock.kind === '林木') forest(c, tile, stock)
    else if (stock.kind === '鱼群') fish(c, stock)
    else if (stock.kind === '药草' || stock.kind === '野麻') plants(c, stock)
    else if(stock.kind === '地力') {
      const {r}=pen(c)
      const rows=level(stock,6)
      r('#65513a',-30,-19,60,39)
      for(let i=0;i<6;i++) {
        const y=-16+i*6
        r(i<rows?'#af9259':'#796044',-27,y,54,3)
        r(i<rows?'#d2b575':'#957655',-25,y,49,1)
      }
    } else deposit(c, stock, combined)
  }
}
