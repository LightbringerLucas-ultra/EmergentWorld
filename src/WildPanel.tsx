import { useState, useMemo } from 'react'
import { Droplets, FlaskConical, Leaf, MapPin } from 'lucide-react'
import { costs, maxTick } from './core/rules'
import {
  size,
  resources,
  trialRegion,
  ideals,
  fitness,
  total,
  experiment,
  regionOf,
  type Pop,
  type Patch,
} from './core/wild'
import type { World, Town, Action } from './core/types'
import './wild.css'
import { surface } from './map/draw'
import { moth } from './map/avenue'

const color = (p: Patch) =>
  p.pollution > 30 ? '#a684bd' : p.water < 30 ? '#e5aa5d' : p.water >= 70 ? '#51bdc5' : '#8ac481'
function Chart({ w, p, go }: { w: World; p: Patch; go: (i: number) => void }) {
  const { width, height, tiles } = w.map,
    { patches: ps, order, cols } = w.wild
  const y0 = Math.min(...order.map((i) => Math.floor(i / cols))) * size
  const y1 = (Math.max(...order.map((i) => Math.floor(i / cols))) + 1) * size
  const cx = (j: number) => ((j % cols) + 0.5) * size
  const cy = (j: number) => (Math.floor(j / cols) + 0.5) * size
  const image = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const t = tiles[y * width + x]
        const q = ps[regionOf(w, x, y)]
        ctx.fillStyle = ['#16364e', '#266482', '#e8d38d', '', '', '', '', '#dfebee', '#499edd'][t] || color(q)
        ctx.fillRect(x, y, 1, 1)
        if (t >= 4 && t <= 6) {
          ctx.fillStyle = t === 4 ? '#14304567' : t === 5 ? '#71524340' : '#392e5266'
          ctx.fillRect(x, y, 1, 1)
        }
      }
    return canvas.toDataURL()
  }, [w])
  return (
    <svg
      className="wildMap"
      role="group"
      aria-label="流域地图"
      viewBox={'0 ' + y0 + ' ' + cols * size + ' ' + (y1 - y0)}
    >
      <image href={image} x="0" y="0" width={width} height={height} />
      {w.towns
        .filter((t) => t.pop > 0)
        .map((t) => (
          <rect key={t.id} x={t.x - 2} y={t.y - 2} width="4" height="4" fill="#ffce80" stroke="#112534" />
        ))}
      {order.map((i) => {
        const j = ps[i].down
        const active = p.id === i || p.id === j
        if (j < 0) return null
        const angle = j === i + 1 ? 0 : j === i - 1 ? 180 : j > i ? 90 : -90
        return (
          <g
            key={i}
            transform={'translate(' + cx(i) + ' ' + cy(i) + ') rotate(' + angle + ')'}
            opacity={active ? 1 : 0.57}
          >
            <path d="M4 0h15m-4-3 4 3-4 3" fill="none" stroke="#172843" strokeWidth="2.5" />
            <path d="M4 0h15m-4-3 4 3-4 3" fill="none" stroke={active ? '#fffce6' : '#9ee7ff'} />
          </g>
        )
      })}
      {order.map((i) => (
        <g key={i} onClick={() => go(i)} className="catchment">
          <title>
            生境 #{i} · 水分 {ps[i].water} · 污染 {ps[i].pollution}
          </title>
          <rect
            x={cx(i) - 12}
            y={cy(i) - 12}
            width={size}
            height={size}
            stroke={ps[i].isolated ? '#ff9178' : '#16364e44'}
            strokeWidth={ps[i].isolated ? 1.2 : 0.4}
          />
          {ps[i].source !== 0 && (
            <circle
              fill={ps[i].source > 0 ? '#3eeecc' : '#ff7f63'}
              stroke="#142431"
              strokeWidth=".6"
              cx={cx(i) + 8}
              cy={cy(i) - 8}
              r="2.1"
            />
          )}
        </g>
      ))}
      <g pointerEvents="none" transform={'translate(' + cx(p.id) + ' ' + cy(p.id) + ')'}>
        <rect x="-11" y="-11" width="22" height="22" fill="none" stroke="#ffffdf" strokeWidth="1.4" />
        <rect x="-6" y="-4" width="12" height="8" fill="#16293b" />
        <text x="0" y="2" textAnchor="middle" fill="white" fontSize="6">
          {p.id}
        </text>
      </g>
    </svg>
  )
}
function Census({ w, p, m }: { w: World; p: Patch; m: Pop }) {
  const root = w.wild.species[0],
    s = w.wild.species[m.species]
  const kind = s.parent < 0 ? 0 : s.dry ? 1 : 2
  const url = useMemo(() => {
    const c = surface(40, 26)
    c.translate(20, 12)
    moth(c, kind)
    return c.canvas.toDataURL()
  }, [kind])
  return (
    <article>
      <strong>
        <img src={url} width="60" style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} alt="" />
        {s.name} · {total(m.traits)} 只
      </strong>
      <div className="wildBars">
        {m.traits.map((n, i) => (
          <div key={i}>
            {n}
            <span style={{ width: (100 * n) / (Math.max(...m.traits) || 1) + '%' }} />
            <small>偏好 {ideals[i]}</small>
          </div>
        ))}
      </div>
      <p>
        累计　初始 {m.initial} ＋ 出生 {m.born} − 死亡 {m.died} ＋ 迁入 {m.in} − 迁出 {m.out}{' '}
        {m.split > 0 ? '＋ 分入 ' + m.split : m.split < 0 ? '− 分出 ' + -m.split : ''}
      </p>
      <p>
        本代　出生 {m.eggs} → 适应环境 {m.fit} → 取得草料 {m.fed}
      </p>
      {s.id > 0 && (
        <p>
          祖先 {root.name} · 第 {s.tick} 季分化于 #{s.region}。水分 {s.water}，隔绝 {s.alone} 代，分化时各档{' '}
          {s.traits.join(' / ')} 只。事件 #{s.event}。
        </p>
      )}
      <p>
        按偏好从旱到湿排列，当前环境存活率 {ideals.map((_, j) => fitness(p, s, j)).join(' / ')} %。
        {s.id > 0 && '原种同环境 ' + ideals.map((_, j) => fitness(p, root, j)).join(' / ') + ' %。'}
      </p>
    </article>
  )
}

export function WildPanel({
  w,
  t,
  apply,
  busy,
  tile,
  advance,
}: {
  w: World
  t: Town
  apply: (a: Action) => void
  busy?: boolean
  tile?: [number, number] | null
  advance?: (n: number) => void
}) {
  const d = w.wild,
    ps = d.patches
  const [id, select] = useState(() => (tile ? regionOf(w, ...tile) : regionOf(w, t.x, t.y)))
  const [sample, setSample] = useState<{ tick: number; rows: ReturnType<typeof experiment> }>()
  function go(j: number) {
    select(j)
    setSample(undefined)
  }
  if (!d.order.length) return <p>当前大陆没有陆地生境。</p>
  const p = ps[id]?.land ? ps[id] : ps[trialRegion(w)]
  const towns = w.towns.filter((a) => a.pop && regionOf(w, a.x, a.y) === p.id)
  const stocks = resources(p, w.tick)
  const link = (i: number) => (
    <button key={i} onClick={() => go(i)}>
      #{i} · 水 {ps[i].water}
    </button>
  )
  const moves = d.moves.filter((m) => m.from === p.id || m.to === p.id)
  const powers: Action['power'][] = ['断源', '复育', p.isolated ? '连通' : '隔离']
  return (
    <div className="wildPanel">
      <div className="wildRow">
        <MapPin />
        <select aria-label="切换生境" value={p.id} onChange={(e) => go(+e.target.value)}>
          {ps
            .filter((p) => p.land)
            .map((p) => (
              <option key={p.id} value={p.id}>
                生境 #{p.id}
              </option>
            ))}
        </select>
        <button onClick={() => go(trialRegion(w))}>试验流域</button>
        <span>
          第 {w.tick} 季 · 已繁衍 {d.generation} 代
        </span>
        {advance && (
          <button disabled={busy || maxTick - w.tick < 48} onClick={() => advance(48)}>
            推进 12 年
          </button>
        )}
      </div>
      <div className="wildGrid">
        <div>
          <Chart w={w} p={p} go={go} />
          <small>
            箭头指向下游，方点为聚落。黄褐干旱、绿色适中、蓝绿湿润、紫色污染。圆点标红为断源、标绿为复育。
          </small>
        </div>
        <article>
          <strong>
            <Droplets /> #{p.id} · {towns.map((a) => a.name).join('、') || '无人区'} · {p.land} 格
          </strong>
          <p>
            水分 {p.water}　地力 {p.soil}　污染 {p.pollution}
          </p>
          <p>
            林木 {stocks.trees} / {p.forestMax}　草料 {stocks.grass} / {p.grassMax}
          </p>
          <small>
            {p.source === -1
              ? '断源'
              : p.source === 1
                ? '蓄水池 #' + p.id + ' · 储水 ' + stocks.pond
                : '自然水源'}{' '}
            · {p.isolated ? '通道关闭' : '通道开放'} · {towns.length ? '逐季结算' : '远区批算'}
          </small>
          <div className="wildRow">
            上游 {p.up.length ? p.up.map(link) : '无'} · 水分影响 {p.flow}
          </div>
          <div className="wildRow">下游 {p.down < 0 ? (p.coast ? '出海口' : '内流区') : link(p.down)}</div>
          <div className="wildRow">
            {powers.map((power) => {
              const cost = w.setup.faith ? costs[power] : 0
              return (
                <button
                  key={power}
                  disabled={
                    busy ||
                    cost > w.devotion ||
                    (power === '断源' && p.source === -1) ||
                    (power === '复育' && p.source === 1)
                  }
                  onClick={() => apply({ town: t.id, power, target: p.id })}
                >
                  {power}
                  {cost ? ' −' + cost : ''}
                </button>
              )
            })}
          </div>
          <small>以上操作改写当前世界。断源削减补水，复育修塘净土。春季更新水土。隔离只阻止草蛾迁移。</small>
        </article>
      </div>
      <article>
        <div className="wildRow">
          <FlaskConical />
          <strong>对照实验</strong>
          <button disabled={busy} onClick={() => setSample({ tick: w.tick, rows: experiment(w, p.id) })}>
            对照 24 代
          </button>
        </div>
        <small>复制当前原野，固定城镇和排污。复育组开放通道，第 12 代后恢复水源。当前世界保持不变。</small>
        {sample && (
          <>
            <p>
              生境 #{p.id} · 从第 {sample.tick} 季试算 96 季。偏旱指偏好 10 或 30 的个体。
            </p>
            <div className="wildScroll">
              <table>
                <thead>
                  <tr>
                    {['分组', '水分', '下游', '地力', '迁入出', '偏旱 / 总数', '现存物种'].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sample.rows.map((a) => (
                    <tr key={a.name}>
                      {[a.name, a.water, a.down ?? '—', a.soil, a.flows, a.dry + ' / ' + a.n, a.species].map(
                        (v, i) => (
                          <td key={i}>{v}</td>
                        ),
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </article>
      <article>
        <strong>
          <Leaf /> 草蛾分化 · 已连续 {p.still} 代无交流
        </strong>
        <p>一春一代。幼虫继承水分偏好，少数偏移一档。适合当地水分的幼虫存活更多，所有物种争用草料。</p>
        <p>
          分化需要 12 代无迁入迁出，至少 20 只原种。水分 ≤ 28 或 ≥ 72，且对应的两档偏好占比 ≥
          75%。每区最多分化一次。
        </p>
        {d.species.length > 1 && (
          <details>
            <summary>大陆谱系 · {d.species.length} 种</summary>
            <div className="wildRow">
              {d.species.slice(1).map((s) => (
                <button key={s.id} onClick={() => go(s.region)}>
                  {s.name} · #{s.region}
                </button>
              ))}
            </div>
          </details>
        )}
        {moves.length > 0 && (
          <details>
            <summary>本代迁移 · {moves.length} 批</summary>
            {moves.map((m, i) => (
              <p key={i}>
                {d.species[m.species].name} · #{m.from} → #{m.to} · {m.n} 只
              </p>
            ))}
          </details>
        )}
      </article>
      {p.moths
        .slice()
        .reverse()
        .map((m) => (
          <Census w={w} p={p} m={m} key={m.species} />
        ))}
    </div>
  )
}
