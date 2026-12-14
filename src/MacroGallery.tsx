import { ArrowLeft, Save, Factory, Tent, Sailboat, Store, Landmark, Handshake, Wheat, Sprout, Pickaxe, Route, Orbit, Flame, DoorClosed } from 'lucide-react'
import { macroCases, storyTitles } from './macroSamples'
import { allScenes, everyStory, supplyTitles } from './supplySamples'

const files = import.meta.glob('../scenarios/2.14/*.json', { eager: true, import: 'default' })
const available = new Map(
  Object.entries(files).map(([file, data]) => [Number(file.split('/').at(-1)!.slice(0, 2)) - 1, data]),
)
export const sceneData = (index: number) => available.get(index)
const extra = import.meta.glob('../scenarios/2.15/*.json', { eager: true, import: 'default' })
for (const [file,data] of Object.entries(extra)) available.set(macroCases.length+Number(file.split('/').at(-1)!.slice(0,2))-1,data)
const icons = [Factory, Tent, Store, Landmark, Handshake, Sailboat, Wheat, Sprout, Pickaxe, Route, Orbit, Flame, DoorClosed]
const titles = [...storyTitles,...supplyTitles]
type Props = { select: (index: number) => void; back?: () => void; save: () => void; busy: boolean }

export function MacroGallery({ select, back, save, busy }: Props) {
  return (
    <div className="civicGallery macroGallery">
      <p>
        实景均来自无人干预的世界。粮情与矿源可选「连看」依次看关键时刻，也可点「跟拍」再播放，沿途观察每一刻。原世界仅在本页临时保留，刷新、建档或另行读档前请保存。
      </p>
      <div className="line">
        {back && (
          <button className="accent" onClick={back} disabled={busy}>
            <ArrowLeft />
            返回原世界
          </button>
        )}
        <button onClick={save} disabled={busy}>
          <Save />
          保存当前进度
        </button>
      </div>
      {/* Keep the two expeditions side by side without changing file numbers. */}
      {[6, 8, 10, 7, 12, 9, 11, 0, 1, 5, 2, 3, 4].map((j) => {
        const Icon = icons[j],
          group = everyStory[j]
        return (
          <section key={j}>
            <h3>
              <Icon size={18} />
              {titles[j]}
              <small>{group[0].seed ?? 'AURORA-01'}{group[0].climate?' · '+group[0].climate:''}</small>
            </h3>
            <div>
              {group.map((s) => {
                const i = allScenes.indexOf(s)
                return (
                  <button key={s.title} disabled={busy || !sceneData(i)} onClick={() => select(i)}>
                    <b>{s.title}</b>
                    <small>
                      第 {s.tick} 季 · {s.phase} 刻
                    </small>
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
