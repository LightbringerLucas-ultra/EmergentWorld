import { pen, type C } from './draw'
import { cargo, ink, stone } from './natureGoods'
import type { Activity } from './natureTrace'

export function loadArt(c: C, a: Activity) {
  const good = a.shipment?.good
  const coal = good === '煤炭' || a.log.cargo?.some((v) => v.good === '煤炭' && v.amount > 0)
  if (coal) {
    if (a.log.cargo?.some((v) => v.good === '矿石' && v.amount > 0)) stone(c, -5, -4)
    const { p, r } = pen(c, 3, 0)
    p('#2c2836', -9, 5, -10, -5, -3, -9, 6, -7, 10, 1, 8, 6)
    p('#606376', -8, -5, -2, -8, 5, -6, 1, 0)
    p('#414459', 1, 0, 5, -6, 9, 1, 5, 4, -4, 5)
    r('#adb4c1', -2, -7, 3, 1)
  } else
    cargo(
      c,
      good === '木材' ? '伐木' : good === '矿石' || good === '石料' ? '采矿' : a.log.kind,
      a.hue,
      a.log.amount,
    )
}

// A covered wagon represents the collective consignment. Do not fabricate
// a driver or borrow an actor from the town roster.
export function wagon(c: C, a: Activity, k: number) {
  const { p, r, o } = pen(c)
  o('#28314266', 3, 13, 34, 7)
  r(ink, -31, -9, 60, 17)
  r('#864633', -29, -9, 57, 14)
  for (const y of [-8, -3, 2]) {
    r('#ba6640', -28, y, 55, 3)
    r('#df9555', -27, y, 52, 1)
  }
  p(ink, 1, -9, 6, -23, 21, -23, 26, -11, 31, -9, 31, 5, 6, 5)
  p(a.hue, 3, -8, 7, -21, 20, -21, 24, -10, 29, -8, 29, 1, 6, 1)
  p('#275470', 10, -19, 19, -19, 23, -10, 10, -10)
  r('#68c6d8', 11, -18, 6, 6)
  r('#c9feea', 12, -17, 3, 2)
  r(ink, 26, -5, 6, 5)
  r('#ffeb93', 28, -5, 4, 3)
  r('#5c4142', 6, -23, 15, 3)
  r('#ffe28e', 5, -24, 16, 1)
  r('#5e3d34', -30, -26, 31, 19)
  c.save()
  c.translate(-15, -12)
  loadArt(c, a)
  c.restore()
  p(ink, -33, -24, -28, -31, -5, -31, 4, -24, 3, -19, -32, -19)
  p('#ffd895', -31, -24, -26, -30, -6, -30, 2, -23)
  r('#fff4d7', -29, -24, 31, 4)
  for (const x of [-27, -11]) {
    p(a.hue, x, -24, x + 3, -30, x + 8, -30, x + 6, -24)
    r(a.hue, x, -24, 6, 4)
  }
  for (const x of [-30, 0]) {
    r(ink, x, -19, 3, 14)
    r('#fabe71', x + 1, -19, 1, 13)
  }
  for (const x of [-19, 18]) {
    o('#24293a', x, 7, 9, 9)
    o('#a97851', x, 7, 7, 7)
    c.save()
    c.translate(x, 7)
    c.rotate(k * 10)
    for (let i = 0; i < 4; i++) {
      r('#f8cc7f', -1, -6, 2, 12)
      c.rotate(Math.PI / 4)
    }
    c.restore()
    o('#3d2d39', x, 7, 3, 3)
    r('#fbe4a0', x - 1, 5, 2, 2)
  }
}
