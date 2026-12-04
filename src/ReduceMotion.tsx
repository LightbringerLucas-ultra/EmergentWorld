import { useEffect, useState } from 'react'
import { Waves } from 'lucide-react'
import { reducedMotion } from './map/motion'
export function ReduceMotion() {
  const [on, set] = useState(() => reducedMotion().matches)
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => set(reducedMotion().matches)
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])
  return (
    <button
      className="plain motionBtn"
      aria-label="减少动态效果"
      aria-pressed={on}
      title={on ? '已减少动态效果 · 点击开启动画' : '减少动态效果'}
      onClick={() => {
        document.documentElement.dataset.motion = on ? 'full' : 'reduce'
        set(!on)
      }}
    >
      <Waves />
    </button>
  )
}
