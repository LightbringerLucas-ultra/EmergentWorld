import type { Person } from './core/people'
import type { School } from './core/apprenticeship'
import type { World } from './core/types'

const time = (n: number) => '第 ' + (Math.floor(n / 24) + 1) + ' 季 · ' + (n % 24) + ' 刻'

export function familyStudies(w: World) {
  if (!w.flow?.community) return []
  return w.towns.flatMap(town => (town.eco.lines ?? []).flatMap(line => {
    return [...(line.alumni??[]),line.school].flatMap(school =>
      school?.student !== undefined ? [{ town, kind: line.kind, school, student: school.student }] : [])
  }))
}

type Study = ReturnType<typeof familyStudies>[number]
type Props = { members: Person[]; studies: Study[]; follow?: (id: number) => void }

function sample(value: NonNullable<School['oldSample']>, width: number) {
  const where = '地块（' + (value.tile % width) + '，' + Math.floor(value.tile / width) + '）'
  if (value.asset) return where + ' · ' + value.asset + '取用 ' + value.taken + '，余 ' + value.left
  return where + (value.taken ? ' · 使用运到现场的原料 ×' + value.taken : ' · 已使用领出的试样')
}

export function FamilyWork({ members, studies, follow, width }: Props & { width: number }) {
  const matching = studies.filter(study => members.some(p => p.id === study.student))
  if (!matching.length) return null
  return <details className="hh-school">
    <summary>这户人家的学艺与转业</summary>
    {matching.map(({ town, kind, school: s, student }) => <section key={town.id + kind + '-' + student}>
      <h4>{s.studentName} · {town.name}{kind}</h4>
      <p>师傅 {s.teacherName} · {s.qualified === undefined
        ? (s.fromJob ?? '原岗位') + '，在学' + s.job
        : (s.fromJob ?? '原岗位') + ' → ' + s.job}　{s.result}</p>
      {follow && <button type="button" onClick={() => follow(student)}>跟到地图 · {s.studentName} #{student}</button>}
      <ol>{s.notes.map((item, i) => <li key={i}><small>{time(item.at)}</small>　{item.text}</li>)}</ol>
      {s.oldSample && <p>旧法试样　{sample(s.oldSample, width)}</p>}
      {s.newSample && <p>新法复做　{sample(s.newSample, width)}</p>}
      {s.firstReceipt && <p>首班入仓　{time(s.firstReceipt.at)} · {Object.entries(s.firstReceipt.goods)
        .map(([good, count]) => good + ' ×' + count).join('、') || '待验机体'} · 实收 {s.firstReceipt.paid} / 应得 {s.firstReceipt.due} 铜</p>}
    </section>)}
  </details>
}
