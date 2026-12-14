import { useState } from 'react'
import { duration } from './core/freightProgress'
import { embargo } from './core/social'
import { closed } from './core/industry'
import {
  Wheat,
  Trees,
  Mountain,
  Leaf,
  Flower2,
  Pickaxe,
  Flame,
  Anvil,
  Gem,
  Zap,
  Cog,
  Cpu,
  Check,
  BookOpen,
  Coins,
  Star,
  Bot,
  LockKeyhole,
} from 'lucide-react'
import {
  costLabel,
  discoveries,
  productionEffect,
  goods,
  interest,
  known,
  materials,
  purposes,
  requirements,
  type Discovery,
} from './core/economy'
import { eras, type Town, type World } from './core/types'
import './economy.css'
import type { Action } from './core/types'
import { SupplyGate } from './SupplyGate'

const icons = [Wheat, Trees, Mountain, Leaf, Flower2, Pickaxe, Flame, Anvil, Gem, Zap, Cog, Cpu]
const colors = [
  '#edc77a',
  '#7bd6a4',
  '#adc0cc',
  '#d8d182',
  '#91c890',
  '#dc977b',
  '#a9a0d1',
  '#a7c5e2',
  '#cd9cfa',
  '#f7cf62',
  '#70d7c4',
  '#86bdff',
]
const date = (tick: number) => `第 ${Math.floor(tick / 4) + 1} 年 · ${'春夏秋冬'[tick % 4]}`
const unlocked = (t: Town, d: Discovery) => known(t.eco, d.name)
const linked = (t: Town, d: Discovery) =>
  d.requires.every((part) => part.split('|').some((name) => known(t.eco, name)))

const coords: Record<string, [number, number]> = {
  耕作: [58, 96],
  驯养: [194, 27],
  冶炼: [194, 73],
  文字: [194, 119],
  灵术: [194, 165],
  蒸汽动力: [350, 72],
  灵能机: [350, 144],
  风电: [506, 72],
  电子计算: [506, 144],
  机械生命: [642, 144],
}
function TechMap({ t, research }: { t: Town; research: Discovery[] }) {
  const [hover, setHover] = useState('')
  function jump(name: string) {
    document.getElementById('tech-' + name)?.scrollIntoView({ block: 'center' })
    document.getElementById('tech-' + name)?.focus({ preventScroll: true })
  }
  return (
    <>
      <div className="eco-schema">
        <svg viewBox="0 0 700 192" aria-label="技术前提连线图" onMouseLeave={() => setHover('')}>
          {research.map((d) =>
            d.requires.map((r) =>
              r.split('|').map((from) => {
                if (!research.some((x) => x.name === from)) return null
                const [a, b] = coords[from],
                  [x, y] = coords[d.name]
                const optional = r.includes('|')
                const current = from === hover || d.name === hover
                return (
                  <path
                    key={from + '-' + d.name}
                    strokeDasharray={optional ? '5 4' : undefined}
                    stroke={current ? '#f5cc86' : known(t.eco, from) ? '#66bcac' : '#697f91'}
                    opacity={!hover || current ? 1 : 0.35}
                    strokeWidth={current ? 3 : 1.5}
                    fill="none"
                    d={`M ${a + 46} ${b} C ${(a + x) / 2} ${b}, ${(a + x) / 2} ${y}, ${x - 46} ${y}`}
                  />
                )
              }),
            ),
          )}
          {research.map((d) => {
            const [x, y] = coords[d.name],
              done = unlocked(t, d)
            const color = done ? '#73e3bc' : linked(t, d) ? '#f6cb7b' : '#aabecb'
            return (
              <g
                key={d.name}
                role="button"
                tabIndex={0}
                aria-label={'查看' + d.name}
                onFocus={() => setHover(d.name)}
                onBlur={() => setHover('')}
                onMouseEnter={() => setHover(d.name)}
                onClick={() => jump(d.name)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    jump(d.name)
                  }
                }}
              >
                <rect
                  x={x - 46}
                  y={y - 16}
                  width="92"
                  height="32"
                  rx="7"
                  fill={done ? '#173f3d' : '#1b2e3e'}
                  stroke={color}
                  strokeWidth={hover === d.name ? 2 : 1}
                />
                <text x={x} y={y + 5} textAnchor="middle" fill={color}>
                  {d.name}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
      <p>
        <span className="eco-swipe">横向滑动查看全图。</span>
        从左向右阅读，实线条件全部必需，虚线条件任选一项。绿色已掌握，金色已有前提技术。点名称查看详情。
      </p>
    </>
  )
}

function Credit({ w, t }: { w: World; t: Town }) {
  const e = t.eco
  const due = e.loan?.left ?? 0
  const debtors = w.towns.filter((v) => v.eco.loan?.bank === t.id)
  const owed = debtors.reduce((n, v) => n + v.eco.loan!.left, 0)
  return (
    <>
      <h3>公库与信用</h3>
      <div className="eco-box">
        <b>
          现金 {e.cash}　应收 {owed}　应还 {due}　现金与净债权合计 {e.cash + owed - due} 币
        </b>
        {w.flow && (
          <p>
            另有 {w.flow.shipments.reduce((n, v) => n + (v.to === t.id ? v.escrow : 0), 0)}{' '}
            金托管在货运订单中。
          </p>
        )}
        {debtors.map((v) => (
          <p key={v.id}>
            {date(v.eco.loan!.due)} 应收 {v.name} {v.eco.loan!.left} 币。
          </p>
        ))}
        {e.loan && (
          <p>
            {date(e.loan.due)} 前应还 {w.towns[e.loan.bank].name} {due} 币。
          </p>
        )}
        <p>
          信用 {e.credit} / 100 · 借款 {e.borrowed} 次 · 违约 {e.defaults} 次 · 四年单利 {interest(t)}%
          {e.freeze > w.tick ? ' · 暂停借款至' + date(e.freeze) : ''}
          {e.credit < 50 ? ' · 低信用，运力减半' : ''}
        </p>
        <p>{e.creditNote}</p>
      </div>
      <p>
        现金不足 12 币且信用至少 55，可向有过 2 笔往来、关系至少 15 的富裕伙伴借款。四年基息为
        5%，信用离满分每差 5 分加 1 个百分点，不足 5 分按 5 分计。额度为近 16
        季内留存出口收入的一半，首笔救粮保底 24
        币。销售收入优先偿债，无债出口可恢复信用。逾期核销会损害信用、关系和凝聚力。
      </p>
    </>
  )
}

function Ecology({ t }: { t: Town }) {
  const e = t.eco
  return (
    <div className="eco-env">
      {(
        [
          ['林木', e.trees, e.forestMax],
          ['鹿群', e.animals, e.herdMax],
        ] as const
      ).map(([name, n, max]) => (
        <div key={name}>
          {name}{' '}
          <b>
            {n} / {max}
          </b>
          <div className="eco-bar">
            <div style={{ width: (100 * n) / max + '%' }} />
          </div>
        </div>
      ))}
      <div>
        地下矿石 <b>{e.ore}</b>
      </div>
      <div>
        地下煤炭 <b>{e.coal}</b>
      </div>
      <div>
        灵泉 <b>{e.spring}</b>
      </div>
    </div>
  )
}

export function EconomyPanel({ w, t, apply }: { w: World; t: Town; apply: (action: Action) => void }) {
  const [tab, setTab] = useState(0)
  const e = t.eco
  const items = ['粮食', ...goods] as const
  const research = discoveries.filter((d) => w.setup.magic || !d.arcane)
  const learnt = research.filter((d) => unlocked(t, d))
  const candidates = research.filter((d) => !unlocked(t, d) && linked(t, d))
  const next = candidates.find((d) => requirements(t, d).length === 0) ?? candidates[0]
  return (
    <div className="eco-panel">
      <div className="eco-road" aria-label={t.name + '的时代'}>
        {eras.map((era, i) => (
          <div key={era} className={i < t.era ? 'eco-past' : i === t.era ? 'eco-now' : ''}>
            <b>{i < t.era ? <Check /> : i === t.era ? <Star /> : i + 1}</b>
            {era}
          </div>
        ))}
      </div>
      <div className="eco-note">
        <div>
          <BookOpen />
          知识 <b>{e.knowledge}</b>
        </div>
        <div>
          <Coins />
          公库 <b>{e.cash}</b> 币
        </div>
        <div>
          <Bot />
          运转{' '}
          <b>
            {e.active} / {t.machines}
          </b>
        </div>
      </div>
      <div className="eco-tabs">
        {['资源与生产', '研究路径', '村际交易'].map((label, i) => (
          <button key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <>
          <div className="eco-items">
            {items.map((k, i) => {
              const Icon = icons[i]
              return (
                <div key={k}>
                  <Icon style={{ color: colors[i] }} />
                  {k}
                  <b>{k === '粮食' ? t.food : e.stock[k]}</b>
                </div>
              )
            })}
          </div>
          {w.flow?.community && (
            <details>
              <summary>{t.name}公仓 · {t.eco.receivingPaused ? '暂缓收货' : '正常收货'}</summary>
              <SupplyGate world={w} town={t} apply={apply} />
            </details>
          )}
          <h3>村域生态</h3>
          <Ecology t={t} />
          <p>
            采伐影响草药和鹿群恢复。草料、狼群和狩猎共同决定鹿群的变化，可在「生态」查看逐季账目。地下矿石和煤炭会耗尽。
          </p>
          <h3>本季生产</h3>
          <div className="eco-box">
            <b>
              粮食 +{t.harvest}　需求 {t.need}　供能 +{e.generated}
            </b>
            <p>{e.foodNote}</p>
            {t.era >= 2 && (
              <p>
                冶炼 1 金属消耗 1 木材和 1 矿石。每件机件消耗 1 金属和 2 能量。每枚芯片消耗 1 金属、1 石料和 3
                能量。
              </p>
            )}
            {t.era === 4 && (
              <>
                <p>
                  {['农务', '制造', '演算', '休眠']
                    .map((task) => task + ' ' + e.units.filter((u) => u.task === task).length)
                    .join(' · ')}
                </p>
                <p>
                  共装配 {e.assembled} 台，退役 {e.retired} 台。每台运转耗能 1，累计运转 320 季后回收{' '}
                  {e.inventions.回收炉 ? 6 : 5} 金属。
                </p>
                <p>装配需 2 芯片、4 机件和 10 能量，最多 48 台。新机下季启用。全部退役时村民可重启装配。</p>
              </>
            )}
          </div>
          <button className="eco-next" onClick={() => setTab(1)}>
            查看研究 · {next?.name ?? '组合发明'}
          </button>
        </>
      )}
      {tab === 1 && (
        <>
          <p>
            已掌握 {learnt.length} / {research.length} 项技术，本季本地研究增加 {e.gained}{' '}
            点知识。{w.flow?.transitions
              ? '满足条件的研究先投入知识和物资，试验后才能推广。新工艺还要在有合适自然条件的地块上建成设施并试作，具体班次可从地图上查看。'
              : '按下方基础技术清单的顺序，每季解锁第一项满足全部条件的技术。研发需有余粮，知识和材料会被消耗。'}
          </p>
          <TechMap t={t} research={research} />
          {!w.setup.magic && <p>此世界已关闭灵术与灵能机路线。</p>}
          <h3>组合发明</h3>
          <p>
            每种用途可研究一项发明。村民在石料、金属{w.setup.magic ? '、灵晶' : ''}
            中选择已有技术支持的材料，每次投入 64 知识、6 份材料和下列部件。
          </p>
          <div className="eco-designs">
            {(Object.keys(purposes) as (keyof typeof purposes)[]).map((key) => {
              const item = e.inventions[key],
                spec = purposes[key]
              return (
                <div className="eco-box" key={key}>
                  <b>{item ? item.name + '　#' + item.id : key}</b>
                  <p>
                    {item
                      ? spec.effect + '，' + materials[item.material].effect
                      : '需要' + spec.base + '、' + costLabel(spec.cost) + '。' + spec.effect + '。'}
                  </p>
                </div>
              )
            })}
          </div>
          <h3>基础技术</h3>
          <div className="eco-research">
            {research.map((d) => {
              const done = unlocked(t, d),
                ready = linked(t, d)
              const id = e.tech[d.name]
              const event = done ? w.history.find((item) => item.id === id) : undefined
              return (
                <div
                  key={d.name}
                  id={'tech-' + d.name}
                  tabIndex={-1}
                  className={done ? 'done' : ready ? 'ready' : ''}
                >
                  <div className="eco-title">
                    {done ? <Check /> : ready ? <BookOpen /> : <LockKeyhole />}
                    <b>{d.name}</b>
                    <span>{eras[d.era]}</span>
                  </div>
                  <div>{(w.flow?.transitions && t.id!==16 && productionEffect[d.name]) || d.effect}</div>
                  <p>
                    前提　{d.requires.map((r) => r.replace('|', '或')).join(' + ') || '无'} · 至少 {d.people}{' '}
                    人
                  </p>
                  <p>
                    投入　知识 {d.knowledge * (t.effort ?? 1)}、{costLabel(d.cost)}
                  </p>
                  <div className="eco-result">
                    {done
                      ? `已掌握　${event ? date(event.tick) : ''}　#${id}`
                      : requirements(t, d).length
                        ? '尚缺　' + requirements(t, d).join('、')
                        : '条件已齐备'}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
      {tab === 2 && (
        <>
          <p>
            聚落优先购买口粮，再购买研究或生产缺少的材料。价格随供需浮动，成交量受公库和双方运力限制。关系低于
            −50 时禁运。
          </p>
          <p>
            合织帆材剩余 {e.sails} 季。{w.flow ? '海路订单不要求文字，陆路订单须掌握文字。' : '掌握文字后，'}
            公库至少有 40 币才会订购异地纤维，与本地纤维各取 6 份合织。帆材提高农法和风电效率，每 8 季需更新。
          </p>
          {w.flow && (
            <>
              <h3>在途货运</h3>
              <p>
                每季第 12 刻下单。卖方装货，买方托管货款。陆路每刻走 1 格，水路最多 4
                格。货到才结算，路线中断或禁运时退回货款与物资。
                {w.macro?.provision && '邻城济粮由赠方承担运力，无需付款。'}
              </p>
              {!w.flow.shipments.some((v) => v.to === t.id || v.from === t.id) && <p>本城尚无在途订单。</p>}
              {w.flow.shipments
                .filter((v) => v.to === t.id || v.from === t.id)
                .map((v) => (
                  <div className="eco-box" key={v.id}>
                    <b>
                      #{v.id}　{w.towns[v.from].name} → {w.towns[v.to].name}　{v.good} {v.n} 份
                    </b>
                    <p>
                      {v.sea ? '海运' : '陆运'} · 已走 {v.cursor}/{v.route.length - 1} 格 · {v.cursor===v.route.length-1 ?
                        '抵城候收' : '预计还有 '+Math.max(0,duration(v) - ((w.tick - 1) * 24 + w.flow!.phase - v.start))+' 刻'} · {v.purpose==='济粮'?'无偿济粮':'托管 '+v.escrow+' 金'}
                      {v.woven ? '，买方另封存 6 份纤维' : ''}。
                    </p>
                  </div>
                ))}
              {w.flow.depot
                .filter((d) => d.town === t.id)
                .map((d) => (
                  <p key={d.good}>
                    栈房暂存{d.good} {d.quantity} 份。仓库腾出空位后自动入库。
                  </p>
                ))}
            </>
          )}
          <div className="eco-env">
            {w.towns
              .filter((v) => v.id !== t.id)
              .map((v) => (
                <div key={v.id}>
                  {v.name}
                  <b>{t.polity.contacts[v.id]} 笔</b>
                  <p>
                    关系 {t.polity.relations[v.id]} ·{' '}
                    {t.polity.relations[v.id] < -50 || v.polity.relations[t.id] < -50 || embargo(w, t, v)
                      ? '禁运'
                      : closed(w, t) || closed(w, v)
                        ? '道路封闭'
                        : !t.pop || !v.pop
                          ? '无人交接'
                          : w.flow
                            ? '按路线撮合'
                            : '可交易'}
                  </p>
                </div>
              ))}
          </div>
          <Credit w={w} t={t} />
          <h3>最近 8 笔交易</h3>
          {!e.deals.length ? (
            <p>还没有成交。双方需要可交易的余货和运力，买方需要足够的货币。</p>
          ) : (
            e.deals
              .slice()
              .reverse()
              .map((v) => (
                <div className="eco-deal" key={v.id}>
                  <span>
                    {date(v.tick)}　#{v.id}
                  </span>
                  <b>
                    {w.towns[v.partner].name} · {v.quantity > 0 ? '买入' : '售出'}
                    {v.good} {Math.abs(v.quantity)}
                    {v.woven ? '（合织）' : ''}
                  </b>
                  <span>单价 {v.price}</span>
                  <b className={v.quantity < 0 ? 'gain' : 'spend'}>
                    {v.quantity < 0 ? '+' : ''}
                    {-v.quantity * v.price} 币
                  </b>
                </div>
              ))
          )}
        </>
      )}
    </div>
  )
}
