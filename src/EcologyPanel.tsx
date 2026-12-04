import { useState } from 'react'
import { Droplets, Sprout, Factory, Trees, Leaf, PawPrint } from 'lucide-react'
import { costs } from './core/rules'
import type { World, Town, Action } from './core/types'
import type { EcoPower } from './core/ecology'

const keys = ['water', 'soil', 'pollution', 'trees', 'grass', 'deer', 'wolves'] as const
type Metric = (typeof keys)[number]
const labels = ['水分', '地力', '污染', '林木', '草料', '鹿群', '狼群']
function Deer() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 12h8l-1 7-3 3-3-3z M8 12L5 7V2 M5 7L2 5 M6 9L9 5 M16 12l3-5V2 M19 7l3-2 M18 9l-3-4 M8 14l-4-2 M16 14l4-2" />
    </svg>
  )
}
const icons = [Droplets, Sprout, Factory, Trees, Leaf, Deer, PawPrint]
const colors = ['#73cdf8', '#d4ae7e', '#e29ba3', '#69c79b', '#afdb7a', '#f0c77f', '#bbadf1']
const date = (tick: number) => '第 ' + (Math.floor(tick / 4) + 1) + ' 年' + '春夏秋冬'[tick % 4]
const css = `
.nature {font-variant-numeric:tabular-nums;line-height:1.6;font-size:14px}
.nature p {font-size:13px;color:#b3c9d7;margin:8px 0;line-height:1.7}
.nature h3 {font-size:16px;margin:18px 0 6px}
.nature .nk {display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.nature .nk button {display:grid;justify-items:center;gap:4px;font-size:14px;padding:9px 4px 7px;background:#101e2a;height:auto}
.nature .nk button[aria-pressed=true]{border-color:currentColor}
.nature .nk b{color:#eef7fb;font-size:17px}
.nature .nk small{font-size:12px;color:#9cb5c3;font-weight:400}
.nature .nk svg{width:16px;height:16px;vertical-align:middle}
.nature .nc {margin-top:8px;border:1px solid var(--line);padding:12px 16px;border-radius:8px;background:#101e2a}
.nature .nt {display:flex;justify-content:space-between;flex-wrap:wrap;gap:5px;color:#c8d8e0}
.nature .nc svg {width:100%;height:94px;display:block;touch-action:pan-y;cursor:crosshair}
.nature .nc input {width:100%;height:16px;min-height:0;padding:0;border:none}
.nature .nb {display:grid;grid-template-columns:repeat(4,1fr);gap:7px}
.nature .nb button {display:flex;flex-wrap:wrap;justify-content:center;height:auto;gap:4px;padding:8px;font-size:14px}
.nature .nb small{font-size:12px;white-space:normal}
.nature .nf {display:grid;grid-template-columns:60px 126px 1fr;gap:8px;border-bottom:1px solid var(--line);padding:8px 0}
.nature .nf span {color:#b8cdd8;font-size:13px}
@media(max-width:760px){
.nature .nk{grid-template-columns:repeat(4,1fr)}
.nature .nk b{font-size:14px}
.nature .nf {grid-template-columns:60px 1fr;gap:2px}
.nature .nf span {grid-column:span 2}
.nature .nb{grid-template-columns:repeat(2,1fr)}
.nature .nc {padding:10px}
}
@media(max-width:440px){.nature .nk small{display:none}.nature .nk button {font-size:13px}}
`
const powers: EcoPower[] = ['祈雨', '放鹿', '引狼', '净化']
export function EcologyPanel({
  w,
  t,
  apply,
  busy = false,
}: {
  w: World
  t: Town
  apply: (a: Action) => void
  busy?: boolean
}) {
  const [selected, select] = useState<Metric>('water')
  const [cursor, point] = useState<number>()
  const e = t.eco,
    n = e.nature,
    f = n.flow
  const values = [n.water, n.soil, n.pollution, e.trees, n.grass, e.animals, n.wolves]
  const limits = [100, 100, 100, e.forestMax, n.grassMax, e.herdMax, n.wolfMax]
  const p = keys.indexOf(selected),
    rows = n.trend,
    last = rows.length - 1,
    at = Math.min(last, cursor ?? last)
  const max = Math.max(limits[p], ...rows.map((r) => r[selected]))
  const x = (i: number) => (last ? (i * 588) / last + 6 : 300)
  const y = (i: number) => 86 - (76 * rows[i][selected]) / max
  const line = rows.map((_, i) => x(i) + ',' + y(i)).join(' ')
  const moves = [
    `降水 +${f.rain} · 补水 +${f.spring} · 流失及用水 −${f.drain} · 溢流 −${f.runoff}（含流域影响 ${f.basinWater ?? 0}）`,
    `恢复 +${f.soilGain} · 退化 −${f.erosion} · 本季地力趋向 ${f.soilTarget}（含流域影响 ${f.basinSoil ?? 0}）`,
    `污染增加 +${f.smog}（其中流域 ${f.drift ?? 0}）· 自净 −${f.dispersed} · 设施 −${f.filtered} · 休养政策 −${f.protected} · 超出量表 −${f.spill}`,
    `生长 +${f.treeGrowth} · 采伐 −${f.wood} · 啃食 −${f.browsed} · 地貌损失 −${f.lostTrees}`,
    `生长 +${f.grassGrowth} · 鹿群采食 −${f.grazed} · 地貌损失 −${f.lostGrass}`,
    `出生 +${f.deerBorn} · 饿死 −${f.deerStarved} · 其他死亡 −${f.deerDied} · 狼捕 −${f.predation} · 狩猎 −${f.hunt} · 净迁入 ${f.deerMoves - f.lostDeer}`,
    `出生 +${f.wolfBorn} · 饿死 −${f.wolfStarved} · 其他死亡 −${f.wolfDied} · 净迁入 ${f.wolfMoves - f.lostWolves}`,
  ]
  const effects = ['结束干旱 · 补水 4 季', '最多放归 12 只', '最多引入 3 匹', '降污染 · 恢复地力']
  const unavailable = [
    '',
    e.animals === e.herdMax ? '鹿群已满' : '',
    n.wolves === n.wolfMax ? '狼群已满' : '',
    n.pollution === 0 && n.soil === 100 ? '已完全恢复' : '',
  ]
  return (
    <section className="nature">
      <style>{css}</style>
      <h3>{t.name} · 城郊生态</h3>
      <p>
        {t.site} · {w.setup.climate}气候 · {t.weather}。周围 11 × 11 格有森林 {n.woods}、草原 {n.meadow}、河流{' '}
        {n.river}。改变地貌后，下季重算栖息地。
      </p>
      <div className="nk">
        {keys.map((key, i) => {
          const Icon = icons[i]
          return (
            <button
              key={key}
              style={{ color: colors[i] }}
              aria-pressed={key === selected}
              onClick={() => {
                select(key)
                point(undefined)
              }}
            >
              <span>
                <Icon /> {labels[i]}
              </span>
              <b>
                {values[i]}
                <small> / {limits[i]}</small>
              </b>
            </button>
          )
        })}
      </div>
      <div className="nc">
        <div className="nt">
          <b style={{ color: colors[p] }}>
            {labels[p]} · {date(rows[at].tick)}　{rows[at][selected]}
          </b>
          <small>
            近 {rows.length} 次记录 · 刻度 0–{max}
          </small>
        </div>
        <svg
          viewBox="0 0 600 96"
          preserveAspectRatio="none"
          aria-label={labels[p] + '变化曲线'}
          onPointerMove={(ev) => {
            const rect = ev.currentTarget.getBoundingClientRect()
            point(
              Math.min(
                last,
                Math.max(0, Math.round((last * (((ev.clientX - rect.left) * 600) / rect.width - 6)) / 588)),
              ),
            )
          }}
        >
          {[10, 48, 86].map((k) => (
            <line x1="6" x2="594" y1={k} y2={k} stroke="#304755" key={k} />
          ))}
          <polygon points={x(0) + ',86 ' + line + ' ' + x(last) + ',86'} fill={colors[p]} opacity=".1" />
          <polyline
            points={line}
            stroke={colors[p]}
            strokeWidth="2.5"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
          <line x1={x(at)} x2={x(at)} y1={10} y2={86} stroke="#d2e3e9" strokeDasharray="3 3" />
          <circle cx={x(at)} cy={y(at)} r="4" fill={colors[p]} />
        </svg>
        {!!last && (
          <input
            aria-label="选择曲线季节"
            style={{ accentColor: colors[p] }}
            type="range"
            min="0"
            max={last}
            value={at}
            onChange={(ev) => point(+ev.target.value)}
          />
        )}
        <div className="nt">
          <small>{date(rows[0].tick)}</small>
          <small>{date(rows[last].tick)}</small>
        </div>
      </div>
      <p>点选指标，可查看最近 16 次季末记录。神迹立即更新上方库存，曲线与收支在下季更新。</p>
      <h3>生态神迹{w.setup.faith ? ' · 神力 ' + w.devotion : ''}</h3>
      <div className="nb">
        {powers.map((power, i) => (
          <button
            key={power}
            aria-label={power}
            disabled={busy || !!unavailable[i] || (w.setup.faith && costs[power] > w.devotion)}
            onClick={() => apply({ town: t.id, power })}
          >
            {power}
            {w.setup.faith ? ' ' + costs[power] : ''} <small>{unavailable[i] || effects[i]}</small>
          </button>
        ))}
      </div>
      {n.wet > 0 && <p>额外降雨还剩 {n.wet} 季。</p>}
      <h3>田地与治理</h3>
      <div className="nc">
        <b>
          农田生态系数 {n.multiplier}%　·　狩猎产粮 {f.hunt * 3}　·　生态知识 +{f.study}
        </b>
        <p>
          水分不足 45
          会减产。林草覆盖改善地力，污染和过度开采会减产。鹿吃草，缺草时啃树。狼与猎人争夺鹿，鹿群减少可缓解过度采食。
        </p>
        <p>
          燃煤 {f.coal} · 采矿 {f.extraction} · 冶炼 {f.foundry}。
          {n.treatment < 0
            ? '进入工业时代后，污染达到 35 且有 16 知识时自主建设净化设施。'
            : '已建净化设施 #' + n.treatment + '。污染达到 10 时，耗能 1 清除污染 7。'}
        </p>
        <p>
          {f.conserved ? '本季执行休养山林。' : '本季未执行休养山林。'}这项政策限制狩猎与采伐，每季最多清除 3
          点污染，并促进地力恢复。
        </p>
        <p>春季有研究者，且保有草料、4 只鹿、2 匹狼、污染低于 35 时，观察食物链可获得 1 知识。</p>
        <p>
          缺少繁殖对时，85
          格内的动物可能在春季迁入。海水或雪峰阻挡直接通路，干燥、污染或食物不足也会阻止迁入。
        </p>
      </div>
      <h3>{f.tick < 0 ? '尚未结算' : date(f.tick) + ' · 生态收支'}</h3>
      {f.tick >= 0 &&
        keys.map((key, i) => (
          <div key={key} className="nf">
            <b style={{ color: colors[i] }}>{labels[i]}</b>
            <b>
              {n.open[key]} → {rows[last][key]}
            </b>
            <span>{moves[i]}</span>
          </div>
        ))}
    </section>
  )
}
