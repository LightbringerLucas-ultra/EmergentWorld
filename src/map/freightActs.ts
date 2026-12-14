import type { LandUse } from '../core/landUse'
import type { World } from '../core/types'
import type { Shipment } from '../core/freight'

export type FreightAct = LandUse & { shipment: Shipment }

// A display adapter only. Never write these virtual activities to landUse:
// freight has its own IDs and persists past the season boundary.
export function freightActs(w: World): FreightAct[] {
  const f = w.flow
  if (!f) return []
  const base = (w.tick - 1) * 24
  const items = [
    ...f.shipments,
    ...f.receipts.filter(
      (r) => r.end != null && (r.end > base || base + f.phase - r.end < 5) && r.end <= base + 24,
    ),
  ]
  return items.map((s) => {
    const k = s.route[s.cursor]
    const status =
      s.status === '在途' ? '在途 · 已行 ' + s.cursor + '/' + (s.route.length - 1) + ' 格' : s.status
    return {
      tick: w.tick,
      id: 'freight' + s.id,
      shipment: s,
      town: s.from,
      event: s.id,
      kind: s.sea ? '海贸' : '陆运',
      amount: s.n,
      unit: '份' + s.good,
      route: s.route,
      tile: k,
      dock: s.boarding > 0 ? s.route[s.boarding - 1] : undefined,
      detail:
        (s.purpose==='济粮' ? '无偿济粮 · ' : '') + w.towns[s.from].name +
        ' → ' +
        w.towns[s.to].name +
        ' · ' +
        s.n +
        ' 份' +
        s.good +
        ' · ' +
        status +
        (s.reason ? ' · ' + s.reason : ''),
    }
  })
}
