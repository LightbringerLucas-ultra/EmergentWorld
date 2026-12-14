import { ArrowLeft, Save } from 'lucide-react'
import { civicCases } from './civicSamples'

const files = import.meta.glob('../scenarios/2.13/*.json', { eager: true, import: 'default' })
const available = new Map(
  Object.entries(files).map(([path, data]) => [
    path
      .split('/')
      .at(-1)!
      .replace(/^\d+-|\.json$/g, ''),
    data,
  ]),
)
const groups = [
  { label: '议政、办学与结社', items: [0, 4, 17, 18, 19] },
  { label: '粮食储备、调拨与救济', items: [1, 3, 5, 6, 7, 22] },
  { label: '落户、疫病与城邦归属', items: [2, 15, 12, 13, 14, 16] },
  { label: '机器议会、星港与晨星', items: [8, 9, 10, 11, 20, 21] },
]
type Props = {
  select: (title: string, data: unknown) => void
  back?: () => void
  save: () => void
  busy: boolean
}
export function CivicGallery({ select, back, save, busy }: Props) {
  return (
    <div className="civicGallery">
      <p>从真实存档打开现场，可继续推演。当前世界会临时保留，关闭页面或另行建档、读档前请保存。</p>
      <div className="line">
        {back && (
          <button onClick={back} disabled={busy}>
            <ArrowLeft />
            返回原世界
          </button>
        )}
        <button onClick={save} disabled={busy}>
          <Save />
          保存当前进度
        </button>
      </div>
      {groups.map((g) => (
        <section key={g.label}>
          <h3>{g.label}</h3>
          <div>
            {g.items.map((i) => {
              const item = civicCases[i],
                data = available.get(item.title)
              return (
                <button key={item.title} disabled={busy || !data} onClick={() => select(item.title, data)}>
                  <b>{item.title}</b>
                  <small>
                    第 {item.tick} 季 · {item.phase ?? 22} 刻
                  </small>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
