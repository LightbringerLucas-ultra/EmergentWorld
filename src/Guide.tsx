import { useState, useEffect } from 'react'
import { BookOpen, ChevronLeft, ChevronRight, Check, X } from 'lucide-react'
import './guide.css'

const lessons = [
  [
    'land',
    '读懂大陆',
    '旗帜同色属于同一国家，王冠表示首都。点击地图或右侧城名查看余粮、效忠和建城来源。',
    '选一座城',
  ],
  [
    'time',
    '观察一季',
    '每年四季。按 → 或「下一季」结算一次。空格连续播放或暂停。倍速改变播放速度。',
    '推进一季',
  ],
  [
    'village',
    '走进小镇',
    '把鼠标放在聚落上放大，或用「寻人」定位。点居民即可附身。用 WASD 或鼠标移动，E 查看附近地点。左侧「大陆」返回。',
    '进入小镇',
  ],
  ['people', '认识居民', '在「人物」查看职业、家系和记忆。点「民生」可看每户的收支。', '打开档案'],
  [
    'save',
    '留一个起点',
    '右上角「保存」仅在当前浏览器有效。跨设备或版本前，进入「存档」导出 JSON。',
    '保存此刻',
  ],
  [
    'act',
    '改变一个条件',
    '试着祈雨或赠粮，然后推进一季。去「生态」或「历史」核对影响。神迹会改变未来。',
    '选择神迹',
  ],
  [
    'trip',
    '跟随迁徙',
    '有队伍时追踪队伍，否则快进到下次出发。点「下一季」观察位置、食物和旅记。',
    '追踪或快进',
  ],
  [
    'sea',
    '观察渡海',
    '海路需要船只。快进到渡海时暂停，点「援粮」可补充口粮。跨季后继续观察靠岸与建城。',
    '快进到渡海',
  ],
  [
    'vote',
    '查阅公投',
    '低效忠会触发独立公投。展开家庭选票，看赞成或反对的理由。历史汇总见「国家」。',
    '查阅或快进',
  ],
  [
    'lab',
    '比较两条历史',
    '在「实验」输入过去的季数。回溯会先保存当前进度。更改一项条件再推进到同季，与原档比较。',
    '打开实验',
  ],
  [
    'industry',
    '一笔工资从哪来',
    '在城市地图找工坊，推进一季，展开订单。查看工人、纤维成本、工资和买方托管款，再点居民查收入。',
    '查看企业',
  ],
  [
    'repair',
    '断路与恢复',
    '先保存。有在途订单时阻路，逐季看货物与期限。修路可让新订单通行，已清算的订单不会重开。机器遭磁暴时也可在星际面板复电。',
    '进入街区',
  ],
  [
    'wild',
    '恢复流域',
    '在原野选一个生境，改变水源并推进。比较上游、下游和草蛾的数量，再修复环境。长期隔离可能形成新种。',
    '观察原野',
  ],
  [
    'society',
    '阻止冲突',
    '在社会中查组织和边境。遇到争端，存档后分别尝试接济或断交，查看停战、损失和重建。',
    '查外交',
  ],
  [
    'orbit',
    '离开母星',
    '工业和机器文明积累物资后可建星港。推演至起飞，再逐季观察口粮，抵达后查生产和公投。限期内未起飞，可查星港条件。',
    '看航线',
  ],
  [
    'restore',
    '恢复原档',
    '先保存，再导出 JSON。导入刚导出的文件核对日期，重新保存才会留在本机。重演可取消。存储不足时先导出备份，损坏文件无法覆盖当前世界。',
    '备份和恢复',
  ],
] as const
export type Lesson = (typeof lessons)[number][0]
export function Guide({
  done,
  act,
  busy,
  exit,
}: {
  done: Set<Lesson>
  act: (id: Lesson) => void
  busy: boolean
  exit: () => void
}) {
  const [index, go] = useState(() =>
    Math.max(
      0,
      lessons.findIndex(([k]) => !done.has(k)),
    ),
  )
  const [key, name, hint, button] = lessons[index]
  const isDone = done.has(key)
  const completed = lessons.filter(([k]) => done.has(k)).length
  useEffect(() => {
    if (completed === 0) go(0)
  }, [completed])
  return (
    <section className="guide panel" aria-label="新手引导">
      <div className="guide-title">
        <BookOpen />
        <b>新手引导</b>
        <small>
          已体验 {completed}/{lessons.length}
        </small>
      </div>
      <div className="guide-copy">
        <strong>
          {String(index + 1).padStart(2, '0')}　{name}
          {isDone && <Check />}
        </strong>
        <span>
          {hint}
          {['trip', 'sea', 'vote'].includes(key) && ' 快进至多一千年，建议先保存。'}
        </span>
      </div>
      <div className="guide-actions">
        <button title="前一课" onClick={() => go(index - 1)} disabled={!index}>
          <ChevronLeft />
        </button>
        <button className="guide-cta" disabled={busy} onClick={() => act(key)}>
          {button}
        </button>
        <button
          title={index === lessons.length - 1 ? '结束引导' : '下一课'}
          onClick={() => (index === lessons.length - 1 ? exit() : go(index + 1))}
        >
          {index === lessons.length - 1 ? <Check /> : <ChevronRight />}
        </button>
        <button className="plain" title="收起引导" onClick={exit}>
          <X />
        </button>
      </div>
    </section>
  )
}
