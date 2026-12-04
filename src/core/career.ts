import { replay } from './index'
import { captureCareer, type Career } from './people'
import { recipe } from './rules'
import { stride, type World } from './types'

// The birth-town counter is monotonic even after migration, departure for
// another planet, death or eviction from the recent dead list.
function knownPerson(w: World, id: number) {
  const origin = id % stride
  const t = w.towns[origin] ?? (w.orbit.colony?.id === origin ? w.orbit.colony : undefined)
  return !!t && Math.floor(id / stride) < t.people.next
}
export function traceCareer(
  data: ReturnType<typeof recipe>,
  id: number,
  progress?: (n: number) => void,
): Career {
  if (!Number.isSafeInteger(id) || id < stride) throw Error('居民编号无效')
  return captureCareer(id, (result) => {
    let imported = !!data.source
    const w = replay(
      data,
      data.tick,
      progress,
      imported
        ? (w) => {
            if (!imported) return
            imported = false
            result.since = w.tick
            result.inherited = knownPerson(w, id)
            result.last = null
          }
        : undefined,
    )
    if (!knownPerson(w, id)) throw Error('这个季节尚无此居民')
    if (w.rng !== data.check[0] || w.nextId !== data.check[1]) throw Error('重演结果与当季记录不一致')
  })
}
