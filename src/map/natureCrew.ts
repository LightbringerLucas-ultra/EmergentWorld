import { detailStrength, details } from './cityCostume'
import { personSprite } from './resident'
import { pen, type C } from './draw'
import { type Activity, type ActionFrame } from './natureTrace'
import { ink } from './natureGoods'
import { loadArt, wagon } from './natureFreight'
import { tool } from './natureLand'
import { skiff, raft } from './natureSea'

function barrow(c: C, a: Activity, f: ActionFrame) {
  const { r, p, o } = pen(c)
  o('#24304160', -21, 10, 22, 6)
  r(ink, -21, 0, 30, 4)
  r('#d69052', -20, 0, 29, 2)
  p(ink, -37, -7, -4, -7, -7, 7, -34, 7)
  r('#ad6545', -34, -6, 28, 10)
  r('#f1b861', -34, -4, 29, 3)
  c.save()
  c.translate(-20, -8)
  loadArt(c, a)
  c.restore()
  for (const i of [-29, -13]) r('#ffce88', i, -6, 2, 10)
  for (const x of [-30, -12]) {
    o(ink, x, 6, 6, 6)
    o('#c08755', x, 6, 4, 4)
    c.save()
    c.translate(x, 6)
    c.rotate(f.step * 20)
    r('#ffd38b', -3, -1, 7, 1)
    r('#e4a862', 0, -3, 1, 7)
    c.restore()
    o('#3b3541', x, 6, 1.5, 1.5)
  }
}
export function worker(c: C, a: Activity, f: ActionFrame, px: number, showPerson: boolean) {
  const ship = f.sailing,
    flip = f.harvesting ? a.fishLeft : f.dx < 0
  c.save()
  if (flip) c.scale(-1, 1)
  if (!ship && a.river[Math.round(f.step)]) raft(c, f.p)
  if (ship) skiff(c, a, f, false)
  else if (a.shipment) wagon(c, a, f.step)
  else if (f.loaded && !f.harvesting) barrow(c, a, f)
  const p = showPerson ? a.representative : undefined
  if (p) {
    const s = ship ? 1.45 : 1.94
    const foot = f.moving && !ship ? 1 + (Math.floor(f.step * 12) % 2) : 0
    const back = !ship && f.moving && f.dy < 0
    const { o } = pen(c),
      x = ship ? 16 : f.harvesting ? -8 : f.loaded ? 12 : 0,
      y = ship ? 1 : 10
    c.save()
    c.translate(x, y)
    o('#24253375', 1, 0, s * 6, s * 2.5)
    if (f.harvesting) {
      if (ship) {
        const pull = Math.sin(Math.PI * f.work * 2)
        c.rotate(0.12 * pull)
      } else if (f.work < 0.72) {
        const blow = Math.cos((f.work * 4.2 - 0.68) * Math.PI * 2)
        c.rotate(0.1 * blow)
        c.scale(1, 1 - 0.035 * blow)
      }
    }
    c.scale(s, s)
    personSprite(c, p, foot, back, false)
    const detail = detailStrength(px * s * 0.15)
    if (detail > 0)
      details(
        c,
        p,
        ['out', p.sex, p.species, p.id % 5, (p.id >> 5) % 4, p.age > 240, p.job, foot, back].join('/'),
        back,
        false,
        foot,
        0,
        -8,
        1,
        detail,
      )
    c.restore()
  }
  if (f.harvesting && !ship) tool(c, a, f.work)
  c.restore()
}
