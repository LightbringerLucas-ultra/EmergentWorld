import { jobs, steps, route, type Person } from '../core/people'
import type { Town } from '../core/types'

// Read the simulator's planned action, including recovery and skilled shortcuts.
export function intention(p: Person, t?: Town) {
  const job = jobs.indexOf(p.job)
  if (p.age < 64) return { label: '成长中', site: 5, work: false }
  const label = route(p).path[0]?.name ?? steps[p.job][p.phase]
  const [prep, work, deliver] = steps[p.job]
  if (label === work || label === '熟练' + work) return { label, site: job, work: true }
  let site = 6
  if (label === prep) site = [7, 9, 2, 3, 4][job]
  if (site === 7 && t && !t.eco.animals) site = 0
  if (label === deliver) site = job === 0 ? 10 : 5
  if (label.endsWith('学艺')) site = job
  if (label === '有偿休整') site = 3
  return { label, site, work: false }
}
export const activity = (p: Person) => intention(p).label
