import { siteTarget } from './map/lineSite'
import type { World } from './core/types'
import type { ProcessTarget } from './map'
export type Kind = '战事' | '外交' | '迁徙' | '建筑' | '研究' | '工艺' | '政事' | '星际' | '疫病'
export type Entry = { tick: number; text: string; until?: number }
export type Flow = {
  key: string
  kind: Kind
  town: number
  other?: number
  id: number
  title: string
  start: number
  stage: string
  stages: string[]
  done: boolean
  notes: Entry[]
  brief: string
  map?: ProcessTarget
  trip?: number
  progress?: [number, number, string]
  people?: number[]
}
export const stamp = (n: number) => Math.floor(n / 4) + 1 + ' 年' + '春夏秋冬'[n % 4]
export function flows(w: World): Flow[] {
  const rows: Flow[] = []
  const name = (n: number) => w.towns[n]?.name ?? (n === 16 ? '曙港' : '新址')
  for (const c of w.society.cases) {
    const [a, b] = c.sides,
      g = c.campaign
    const field = g?.field
    const stage = field && field.stage !== '已归' ? field.stage : g?.phase ?? c.stage
    rows.push({
      kind: '战事',
      key: 'a' + c.id,
      id: c.id,
      town: a.town,
      other: b.town,
      title: name(a.town) + ' · ' + name(b.town),
      start: g?.notes[0]?.tick ?? c.start,
      done: stage === '结束',
      stage,
      stages:
        g && stage === '结束' && !g.route.length
          ? ['交涉', '结束']
          : field
            ? ['交涉','整队','出征','野外交锋',...(field.lead >= 0 ? ['向城行进','城内争夺'] : []),'撤回','解散','重建','结束']
          : g
            ? ['交涉', '集结', '行军', '交锋', '重建', '结束']
            : ['交涉', '战事', '重建', '结束'],
      notes: g?.notes ?? [],
      people: g?.sides.flatMap((s) => s.enlisted ?? s.ids),
      map: g ? { kind: 'army', id: c.id, town: a.town } : undefined,
      brief:
        (field && field.stage !== '已归' ? ({
          '整队': '居民正从家门走向集合处',
          '出征': '两支队伍正在赶路',
          '野外交锋': '会合地块 #' + g!.route[field.battle] + ' · 已交锋 ' + g!.round + ' 轮',
          '向城行进': field.lead >= 0 ? '两队正在前往' + name(c.sides[1-field.lead].town) : '队伍向城门前进',
          '城内争夺': field.street ? name(field.street.town)+' · '+field.street.stage+(field.site?' · '+field.site.kind+' #'+field.site.tile:'') : field.site ? name(field.site.town) + ' · ' + field.site.kind + ' #' + field.site.tile : '两队正在城门驻留',
          '撤回': field.reason || '在队居民沿路返乡',
          '解散': '居民离开集合处，各自返回家门',
        })[field.stage] : '') || c.outcome ||
        (c.peace
          ? '正在和谈'
          : stage === '交涉'
            ? c.cut
              ? '断交 · 可在开战前和谈'
              : '双方仍有机会和解'
            : g?.round
              ? '第 ' + g.round + ' 回合 · 战果 ' + a.score + ' ∶ ' + b.score
              : stage === '交锋'
                ? '两军已接近，下季开始首轮攻守'
                : stage === '行军' && g
                  ? '两军相距 ' + (g.sides[1].cursor - g.sides[0].cursor) + ' 格'
                  : '双方集结守护力量'),
    })
  }
  for (const m of w.society.missions ?? []) {
    rows.push({
      key: 'd' + m.id,
      id: m.id,
      town: m.from,
      other: m.to,
      kind: '外交',
      title: name(m.from) + ' → ' + name(m.to) + ' · ' + m.goal,
      start: m.start,
      done: m.phase === '结束',
      stage: m.phase,
      stages: ['出访', '磋商', '返程', '结束'],
      notes: m.notes,
      brief: m.outcome || m.cancelled || '代表 #' + m.envoy,
      people: [m.envoy],
      map: { kind: 'envoy', id: m.id, town: m.from },
      progress: m.phase === '出访' ? [m.cursor, m.route.length - 1, '格'] : undefined,
    })
  }
  for (const r of w.trips) {
    const stage = r.returning ? '返程' : r.musterThrough ? '集结' : r.survey !== undefined ? '落脚' : r.cursor ? '在途' : '启程'
    rows.push({
      kind: '迁徙',
      key: 'm' + r.id,
      id: r.id,
      town: r.from,
      other: r.to,
      title: name(r.from) + ' → ' + name(r.to) + ' · ' + r.tag,
      start: r.departed,
      done: false,
      stage,
      stages: r.returning ? ['启程', '在途', '返程', '返抵'] :
        [...(r.musterThrough ? ['集结'] : []), '启程', '在途', '落脚', '定居'],
      notes: r.notes ?? [
        { tick: r.departed, text: r.reason },
        { tick: w.tick, text: r.note },
      ],
      trip: r.id,
      people: r.people.map((p) => p.id),
      brief: r.mode + ' · ' + r.leaderName + '一行 ' + r.people.length + ' 人 · 余粮 ' + r.food,
      progress: [r.cursor, r.route.length - 1, '格'],
    })
  }
  for (const r of w.moves) {
    const stage = r.returned ? '返抵' : '定居'
    rows.push({
      kind: '迁徙',
      key: 'm' + (r.departure ?? r.id),
      id: r.departure ?? r.id,
      town: r.to,
      other: r.from,
      title: name(r.from) + ' → ' + name(r.to),
      start: r.departed ?? r.tick,
      done: true,
      stage,
      stages: ['启程', '在途', stage],
      notes: r.notes ?? [{ tick: r.tick, text: r.reason ?? stage }],
      brief: r.count + ' 人' + stage + name(r.to),
      people: r.cohort?.map((p) => p.id),
    })
  }
  for (const t of w.towns) {
    const c = w.industry.cities[t.id]
    if (!c) continue
    for (const p of [...(c.project ? [c.project] : []), ...(c.projects ?? [])]) {
      const target = p.sites[0]?.tile ?? c.sites.find((s) => s.project === p.id)?.tile
      rows.push({
        kind: '建筑',
        key: 'b' + t.id + '-' + p.id,
        id: p.id,
        town: t.id,
        title: t.name + ' · ' + p.title,
        start: p.id,
        done: p.stage === '启用',
        stage: p.pause ? '停工' : p.stage,
        stages: ['选址', '备料', '施工', '启用'],
        notes: p.log,
        people: c.shift?.project === p.id ? c.shift.people : p.builder > 0 ? [p.builder] : [],
        map: target === undefined ? undefined : { kind: 'construction', id: target, town: t.id },
        brief:
          p.pause || '木材 ' + p.wood + ' · 石料 ' + p.stone + ' · 已付 ' + p.paid + '/' + p.cost + ' 铜',
        progress: [p.done, p.total, '工'],
      })
    }
  }
  for (const t of w.towns) for (const line of t.eco.lines ?? []) {
    const map = siteTarget(t.id, line)
    const school = line.school?.stage !== '已归' ? line.school : undefined
    rows.push({
      kind:'工艺', key:keyFor(w,map), id:map.id, town:t.id, title:t.name+' · '+line.kind,
      start: Math.floor(line.opened/24)+1, stage:school?.stage ?? line.stage, stages:[], done:false,
      brief:school?.result || line.reason || line.operation, notes:[],
      people:school ? [school.student,school.teacher].filter((id):id is number=>id!==undefined) : line.person===undefined?[]:[line.person], map,
    })
  }
  for (const p of w.plans ?? []) {
    const kind =
      p.kind === '迁入'
        ? '迁徙'
        : p.kind === '疫病'
          ? '疫病'
          : p.kind === '研究'
            ? '研究'
            : p.kind === '合并' || p.kind === '公投'
              ? '政事'
              : p.kind === '星港'
                ? '建筑'
                : '星际'
    const stages =
      p.kind === '迁入'
        ? ['登记', '分批落户', '落户结束']
        : p.kind === '疫病'
          ? ['初发', '流行中', '疫病结束']
          : p.kind === '研究'
            ? ['投入', '试验', '推广']
            : kind === '政事'
              ? ['提案', '公示', '复核']
              : ['投料', '建设', '验收']
    const done = p.end !== undefined
    const stage = done
      ? p.result?.startsWith('撤回')
        ? '撤回'
        : stages[2]
      : w.tick === p.start
        ? stages[0]
        : w.tick < p.due
          ? stages[1]
          : '待条件'
    const who = p.kind === '晨星' ? '曙港' : name(p.town)
    rows.push({
      kind,
      id: p.id,
      town: p.town,
      key: 'p' + p.id,
      title:
        who +
        ' · ' +
        (p.kind === '公投'
          ? '独立公投'
          : p.subject + (p.kind === '星港' ? '星港' : p.kind === '合并' ? '合并议案' : '')),
      start: p.start,
      done,
      stage,
      stages,
      notes: [
        { tick: p.start, text: p.reason },
        ...(p.notes?.filter((n) => n.tick > p.start) ?? []),
        ...(done ? [{ tick: p.end!, text: p.result! }] : []),
      ],
      brief:
        p.result ??
        (p.batch
          ? '累计 ' + p.batch.done + ' 人 · 计划 ' + stamp(p.due) + '结束'
          : w.tick < p.due
            ? '预计 ' + stamp(p.due) + '复核'
            : '仍在等待 · ' + p.reason),
      progress: [Math.min(p.due, p.end ?? w.tick) - p.start, p.due - p.start, '季'],
    })
  }
  for (const f of w.orbit.flights) {
    rows.push({
      kind: '星际',
      town: w.orbit.port,
      id: f.id,
      key: 'f' + f.id,
      title: name(f.from) + ' → ' + name(f.to) + ' · ' + f.purpose,
      start: f.departed,
      done: false,
      stage: w.tick === f.departed ? '起航' : '航行',
      stages: ['起航', '航行', '抵达'],
      notes: [
        {
          tick: f.departed,
          text:
            f.people.length +
            ' 人，载货 ' +
            Object.entries(f.cargo)
              .map(([k, n]) => k + ' ' + n)
              .join('、'),
        },
      ],
      brief: '预计 ' + stamp(f.due) + '抵达 · 余粮 ' + f.food,
      progress: [w.tick - f.departed, f.due - f.departed, '季'],
    })
  }
  // Recover recent arrivals / failed trips from their permanent causal links.
  // The entire chronicle is sorted by id, so avoid scanning a long game's history.
  for (const e of w.history.slice(-160)) {
    const flight = e.kind === '星殖' || (e.kind === '星贸' && e.cause.startsWith('航班 #'))
    const lost = e.kind === '返程' && e.text.endsWith('收回旅团公款')
    if (!flight && !lost) continue
    const id = e.parents[0]
    let lo = 0,
      hi = w.history.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (w.history[mid].id < id) lo = mid + 1
      else hi = mid
    }
    const start = w.history[lo]
    if (!start || start.id !== id) continue
    const stage = flight ? '抵达' : '中止'
    rows.push({
      kind: flight ? '星际' : '迁徙',
      key: (flight ? 'f' : 'm') + id,
      id,
      town: e.town,
      title: start.text,
      start: start.tick,
      done: true,
      stage,
      stages: flight ? ['起航', '航行', stage] : ['启程', '在途', stage],
      brief: e.text,
      notes: [
        { tick: start.tick, text: start.cause },
        { tick: e.tick, text: e.cause },
      ],
    })
  }
  return rows
}
export const keyFor = (w: World, t: ProcessTarget) =>
  t.kind === 'production' ? 'line'+t.town+'-'+t.id : t.kind === 'construction'
    ? 'b' + t.town + '-' + w.industry.cities[t.town]?.project?.id
    : (t.kind === 'army' ? 'a' : 'd') + t.id
