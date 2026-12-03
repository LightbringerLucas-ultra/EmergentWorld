import { useMemo, useState, useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight, Crown } from 'lucide-react'
import { atlasAt } from './core/atlas'
import type { World } from './core/types'
import { colors } from './palette'
import { date } from './Observatory'
const land = [
  '#163246',
  '#25536a',
  '#b4a275',
  '#586c55',
  '#355447',
  '#79644e',
  '#766f68',
  '#cedadb',
  '#498ca2',
]
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const base = land.map(rgb),
  flags = colors.map(rgb)
export function Atlas({ w }: { w: World }) {
  const frames = useMemo(() => w.history.filter((e) => e.borders), [w])
  const [cursor, set] = useState(frames.length - 1)
  const e = frames[cursor]
  const { map, claims, towns } = useMemo(() => atlasAt(w, e), [w, e])
  const surface = useRef<HTMLCanvasElement>(null)

  const nations = Array.from(new Set(towns.filter((t) => t.pop).map((t) => t.polity.nation)))
  const [seat, focus] = useState(-1)
  const nation = seat < 0 || !nations.includes(seat) ? -1 : seat
  const prev = frames[cursor - 1]?.borders
  function jump(id: number) {
    set(id)
    focus(-1)
  }
  useEffect(() => {
    const canvas = surface.current!
    const c = canvas.getContext('2d')!
    const { width, height, tiles } = map
    const owner = (i: number) => towns[claims[i]]?.polity.nation ?? -1
    const temp = document.createElement('canvas')
    temp.width = width
    temp.height = height
    const bc = temp.getContext('2d')!,
      im = bc.createImageData(width, height)
    for (let k = 0; k < tiles.length; k++) {
      const id = owner(k)
      const edge =
        id !== owner(k - 1) || id !== owner(k + 1) || id !== owner(k - width) || id !== owner(k + width)
      const show = nation < 0 || id === nation
      const a = id < 0 ? 0 : !show ? 0.12 : edge ? 0.95 : 0.54
      const bg = base[tiles[k]],
        fg = flags[id] ?? bg
      for (let j = 0; j < 3; j++) im.data[k * 4 + j] = Math.round(bg[j] * (1 - a) + fg[j] * a)
      im.data[k * 4 + 3] = 255
    }
    bc.putImageData(im, 0, 0)
    // Fit all settlements, keeping the same geographical scale between frames.
    const margin = Math.min(54, ...w.towns.map((t) => Math.min(t.y, height - t.y) - 15))
    const pad = Math.max(0, margin),
      scale = 4
    canvas.width = width * scale
    canvas.height = (height - pad * 2) * scale
    c.imageSmoothingEnabled = false
    c.drawImage(temp, 0, pad, width, height - 2 * pad, 0, 0, canvas.width, canvas.height)
    c.textAlign = 'center'
    c.lineWidth = 5
    c.strokeStyle = '#101d28'
    for (const t of towns)
      if (t.pop && (nation < 0 || t.polity.nation === nation)) {
        const x = t.x * scale,
          y = (t.y - pad) * scale,
          id = t.polity.nation
        const symbol = id === t.id ? '◆' : '●'
        c.font = 'bold 24px sans-serif'
        c.fillStyle = colors[id]
        c.strokeText(symbol, x, y)
        c.fillText(symbol, x, y)
        c.font = 'bold 22px sans-serif'
        c.fillStyle = '#fff'
        c.strokeText(t.name, x, y + 24)
        c.fillText(t.name, x, y + 24)
      }
  }, [w, claims, map, towns, nation])
  return (
    <div>
      <div className="line">
        <button title="上一张版图" disabled={!cursor} onClick={() => jump(cursor - 1)}>
          <ChevronLeft />
        </button>
        <input
          aria-label="版图时间轴"
          type="range"
          value={cursor}
          min={0}
          max={frames.length - 1}
          onChange={(ev) => jump(+ev.target.value)}
        />
        <button title="下一张版图" disabled={cursor === frames.length - 1} onClick={() => jump(cursor + 1)}>
          <ChevronRight />
        </button>
        <small>
          {cursor + 1} / {frames.length}
        </small>
      </div>
      <h3>
        {date(e.tick)}　{cursor ? e.text : '四座城邦初立'}
      </h3>
      <div className="atlasGrid">
        <canvas ref={surface} role="img" aria-label="当时的国家疆域" />
        <div>
          <small>◆ 首都　● 成员城</small>
          {nations.map((id) => {
            const members = towns.filter((t) => t.pop && t.polity.nation === id)
            return (
              <button
                key={id}
                className="plain"
                aria-pressed={nation === id}
                onClick={() => focus(nation === id ? -1 : id)}
              >
                <Crown color={colors[id]} />
                {towns[id].name}
                {members.length > 1 ? '联邦' : '城邦'} · {members.length} 城
              </button>
            )
          })}
        </div>
      </div>
      {cursor > 0 && (
        <>
          <p>{e.cause}</p>
          <small>
            {towns
              .filter((t) => t.pop && prev?.[t.id]?.[0] !== t.polity.nation)
              .map(
                (t) =>
                  t.name +
                  ' ' +
                  (prev?.[t.id] ? towns[prev[t.id][0]].name : '新建') +
                  ' → ' +
                  towns[t.polity.nation].name,
              )
              .join('　')}
          </small>
        </>
      )}
      <p>拖动时间轴查看国家变更时的版图，点国名突出它的领地。这里不会改变游戏进度。</p>
    </div>
  )
}
