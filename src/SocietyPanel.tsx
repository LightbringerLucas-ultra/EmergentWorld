import { useState } from 'react'
import type { World, Town, Action } from './core/types'
import { aspirations, canDispute, pending, customs, type Dispute } from './core/social'
import { jobs } from './core/people'
import { costs } from './core/rules'
import './referendum.css'
const date = (tick: number) => '第 ' + (1 + Math.floor(tick / 4)) + ' 年' + '春夏秋冬'[tick % 4]
type Props = { w: World; t: Town; apply: (a: Action) => void; busy: boolean; inspect: (id: number) => void }
function Case({ w, c, inspect }: { w: World; c: Dispute; inspect: Props['inspect'] }) {
  const name = c.sides.map((v) => w.towns[v.town].name).join('与')
  return (
    <article className="ref-card">
      <b>
        {name}　·　{c.campaign?.field?.stage ?? c.campaign?.phase ?? c.stage}{' '}
        {c.stage === '结束'
          ? ''
          : c.campaign && c.stage === '战事'
            ? '动员后 ' + (w.tick - c.since) + ' 季，已交锋 ' + c.campaign.round + ' 轮'
            : c.campaign && c.stage === '重建' && w.tick - c.since >= 8
              ? '等待队伍返乡'
              : w.tick - c.since + ' / ' + (c.stage === '交涉' ? 4 : 8) + ' 季'}
      </b>
      <p>
        {date(c.start)}　事件 #{c.id}　
        {c.end >= 0 ? date(c.end) + '结束' : c.peace ? '议会同意和谈' : c.cut ? '曾宣布断交' : ''}
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit,minmax(min(230px,100%),1fr))',
          gap: 8,
        }}
      >
        {c.sides.map((s, i) => (
          <section key={s.town}>
            <strong>
              {w.towns[s.town].name}　{c.campaign ? '战果' : '累计支持'} {s.score}
            </strong>
            <p>
              耗粮 {s.food}　欠粮 {s.short}　重建用木材 {s.wood}
            </p>
            <div className="ref-tools">
              {c.campaign?.sides[i].ids
                .filter((id) => !s.hurt.includes(id))
                .map((id) => (
                  <button key={id} onClick={() => inspect(id)}>
                    随队 #{id}
                  </button>
                ))}
              {s.lost.map((id) => (
                <button key={id} onClick={() => inspect(id)}>
                  遇难 #{id}
                </button>
              ))}
              {s.hurt.map((id) => (
                <button key={id} onClick={() => inspect(id)}>
                  受伤 #{id}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
      <p>
        粮援 {c.gift} 份　赔款 {c.transfer} 金币{c.flag >= 0 ? '　易帜事件 #' + c.flag : ''}　{c.outcome}
      </p>
      {c.campaign && (
        <details>
          <summary>逐季战报</summary>
          {c.campaign.notes.map((n, i) => (
            <p key={i}>
              {date(n.tick)}　{n.text}
            </p>
          ))}
        </details>
      )}
    </article>
  )
}
export function SocietyPanel({ w, t, apply, busy, inspect }: Props) {
  const [page, setPage] = useState('外交危机')
  const [target, setTarget] = useState(-1),
    [index, choose] = useState(-1),
    [shown, show] = useState(16)
  const { guilds, cases } = w.society
  const others = w.towns.filter((v) => v.pop && t.polity.nation !== v.polity.nation)
  const b = others.find((v) => v.id === target) ?? others.find((v) => pending(w, t, v)) ?? others[0]
  const c = b ? pending(w, t, b) : undefined
  const modern = c ? !!c.campaign : w.progressive
  function order(power: Action['power'], enabled: boolean) {
    const price = w.setup.faith ? costs[power] : 0
    return (
      <button
        disabled={busy || !t.pop || !enabled || price > w.devotion}
        onClick={() => apply({ power, town: t.id, target: b.id })}
      >
        {power}
        {price ? ' · ' + price + '神力' : ''}
      </button>
    )
  }
  const count = guilds.map(() => 0)
  for (const p of t.people.alive) if (p.creed >= 0) count[p.creed]++
  const active = index < 0 ? count.indexOf(Math.max(...count)) : index
  const g = guilds[active]
  const all = w.towns.concat(w.orbit.colony ? [w.orbit.colony] : [])
  const people = all
    .flatMap((x) => x.people.alive)
    .concat(...[...w.trips, ...w.orbit.flights].map((r) => r.people))
  const local = t.people.alive.filter((x) => x.creed === active)
  return (
    <div className="ref">
      <nav className="ref-tools">
        {['外交危机', '信仰社团'].map((x) => (
          <button key={x} aria-pressed={x === page} onClick={() => setPage(x)}>
            {x}
          </button>
        ))}
      </nav>
      {page === '外交危机' ? (
        <>
          <h3>{t.name}的对外交涉</h3>
          {b ? (
            <div className="ref-tools">
              <select aria-label="交涉城市" value={b.id} onChange={(e) => setTarget(+e.target.value)}>
                {others.map((o) => (
                  <option value={o.id} key={o.id}>
                    {o.name} · 首都{w.towns[o.polity.nation].name} · 关系 {t.polity.relations[o.id]}
                  </option>
                ))}
              </select>
              {order('争端', canDispute(w, t) && canDispute(w, b))}
              {order('接济', !!c && !c.peace && t.food >= Math.ceil(b.pop / 4))}
              {order('断交', c?.stage === '交涉' && !c.cut && !c.peace)}
              {order('和谈', !!c && !c.peace)}
            </div>
          ) : (
            <p>尚无其他国家可交涉。</p>
          )}
          {b && (
            <p>
              接济从{t.name}公仓拨出 {Math.ceil(b.pop / 4)} 份粮，现有 {t.food} 份。
              {!c && (!canDispute(w, t) || !canDispute(w, b)) ? '已有争端、空城或仍处停战期。' : ''}
              {w.setup.faith ? '神力余 ' + w.devotion + '。' : ''}
            </p>
          )}
          <p>
            关系降至 −78
            {modern
              ? '可自然发生争端。四季交涉中若至少三季信仰相同，且两城储粮都够一季，议会会自行和解。断交阻止自行和解并禁运。两军集结后沿路接近，再逐季轮流攻守。停战前仍可接济或和谈，下季生效。'
              : '可自然发生争端。四季内可接济或和谈，下季生效。断交会阻止自行和解并禁运。战事持续最多八季，随后重建八季。'}
          </p>
          <details>
            <summary>停战与易帜怎么算</summary>
            <p>
              {w.flow?.transitions
                ? '整队后，双方沿路线分批出发，在本场选中的地点会合。交锋后可能撤回，也可能推进到败方城内。工坊、仓库或道路逐步受损。城内交接完成才改变归属，受损建筑需要居民运料修复。'
                : modern
                ? '出征者暂停工作。攻守取决于参战居民、士气、技术、援助、物资、地形与临场变数。缺粮使士气和攻守各减 12。每轮按双方实力分配战果，扣除对方等量士气。交锋最多五轮，一方士气耗尽或无人能战可提前结束。按战果结算时，败方移交公库金币的一成。胜方战果高出至少四分之一可使败方城址易帜，多城国家首都除外。和谈免赔款。两军沿路返城，重建八季，每城每季可耗一份木材恢复凝聚力。'
                : '每季支持取决于守护居民、机体、人口、时代、国内协防与工料。缺粮时当季支持减半。自然停战时，弱方支付一成公库金币。支持差达四分之一时弱方城址可能易帜，多城国家首都除外。重建每季可耗一份木材恢复凝聚力。'}
            </p>
          </details>
          {c && <Case inspect={inspect} c={c} w={w} />}
          <h4>各国最近的争端</h4>
          {!cases.length && <p>还没有边境争端。可先存档，再对同一次争端尝试接济和断交。</p>}
          {cases
            .slice()
            .reverse()
            .filter((v) => v !== c)
            .map((v) => (
              <Case inspect={inspect} key={v.id} c={v} w={w} />
            ))}
        </>
      ) : (
        <>
          <h3>{t.name}的信仰社团</h3>
          <p>
            成年居民会按亲友、志向和生计加入或退出。孩子沿家系承袭习俗。成员超过全城三分之二时可改变本城信仰。
          </p>
          <select
            aria-label="选择社团"
            value={active}
            onChange={(e) => {
              choose(+e.target.value)
              show(16)
            }}
          >
            {guilds.map((o, i) => (
              <option value={i} key={i}>
                {o.name} · 本城 {count[i]} 人
              </option>
            ))}
          </select>
          {g && (
            <section className="ref-card">
              <strong>
                {g.name}　{customs[g.rite]}　{jobs[g.rite]}动机 +2
              </strong>
              <p>
                {date(g.since)}
                {g.root < 0 ? '建立记录' : '从' + guilds[g.root].name + '分出'}。全球在世{' '}
                {people.filter((x) => x.creed === active).length} 人，累计主动入社 {g.joined}、退出 {g.left}{' '}
                人次。
              </p>
              <h4>公仓与义仓</h4>
              <p>
                各地累计捐粮 {g.given} − 救济 {g.relief} = 义仓余粮 {g.given - g.relief}{' '}
                份，分城保管。公仓超过两季口粮时捐粮，不足一季时受援。
              </p>
              <div className="ref-tools">
                {all.map((x) => {
                  const living = x.people.alive.filter((p) => p.creed === active).length
                  return living || g.stores[x.id] ? (
                    <span key={x.id}>
                      {x.name} {living} 人 / {g.stores[x.id]} 份
                    </span>
                  ) : null
                })}
              </div>
              <h4>本城成员与志向</h4>
              <div className="ref-tools">
                {local.slice(0, shown).map((x) => (
                  <button key={x.id} onClick={() => inspect(x.id)}>
                    {x.name} #{x.id} · {aspirations[x.calling] ?? '未立愿'}
                  </button>
                ))}
              </div>
              {local.length > shown && <button onClick={() => show(shown + 24)}>展开更多成员</button>}
            </section>
          )}
        </>
      )}
    </div>
  )
}
