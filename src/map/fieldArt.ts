import type { C } from './draw'
import { pen } from './draw'
import { personSprite } from './resident'
import type { FieldPose } from './fieldPose'
import { flag } from './sprites'

export function fieldScale(q: FieldPose, px: number) {
  return Math.max(0.085, Math.min(5.2, px * 0.012 * (q.boatScale ?? 1)))
}
export function fieldActor(c: C, q: FieldPose, x: number, y: number, px: number, hue: string) {
  const size = fieldScale(q, px)
  if (size < 0.42) {
    const dot = Math.max(1, Math.round(size * 9))
    c.fillStyle = '#20303b'
    c.fillRect(Math.round(x-dot/2)-1,Math.round(y-dot),dot+1,dot+1)
    c.fillStyle = hue
    c.fillRect(Math.round(x-dot/2),Math.round(y-dot),dot,dot)
    return
  }
  c.save()
  c.translate(x, y)
  c.scale(size, size)
  const { r, p, o } = pen(c)
  if (q.sailing) {
    o('#68c9bd', 0, 3, 10, 2)
    p('#734830', -10, -1, 10, -1, 6, 3, -7, 3)
    r('#e3b780', -9, -1, 18, 2)
  } else o('#24353b70', 1, 0, 6, 2)
  const frame = q.moving || q.strike > 0.06 ? 1 + (Math.floor(q.clock * 5 + q.ordinal) % 2) : 0
  if (q.face.x < 0) c.scale(-1, 1)
  if (!q.ordinal) {
    r('#4d4144', -8, -23, 2, 25)
    flag(c, -7, -23, hue, q.clock * 0.65)
  }
  personSprite(c, q.member, frame, q.face.y < -0.6 && !q.hurt, false)
  r('#273746', -4, -16-frame%2, 8, 4)
  r('#8198a5', -3, -16-frame%2, 6, 2)
  r(q.hurt ? '#fff0bf' : hue, -4, -13-frame%2, 8, 2)
  p('#273746', -7,-9,-1,-9,-1,-4,-4,-1,-7,-4)
  p(hue,-6,-8,-2,-8,-2,-5,-4,-3,-6,-5)
  if (!q.hurt) {
    c.translate(5,-5)
    c.rotate(q.strike * 1.43)
    r('#2a3641',-1,-9,3,13)
    r('#f5ead0',0,-9,1,8)
    r('#e6ae65',-2,-1,5,2)
    if (q.strike > 0.86) {
      r('#ffdc8f',0,-14,1,3)
      r('#fff5cb',3,-12,2,1)
    }
  }
  c.restore()
}

// The old standard comes down during the council handover. A new standard
// may rise only after the political ledger has recorded the new nation.
export function fieldStandard(c: C, x: number, y: number, px: number, hue: string, raised: number, clock: number) {
  const scale = Math.min(3, Math.max(.45,px/110))
  c.save()
  c.translate(x,y)
  c.scale(scale,scale)
  const { r, o }=pen(c)
  o('#2b3b3877',1,1,5,2)
  r('#5b4035',-1,-31,3,32)
  r('#edc782',0,-31,1,31)
  r('#ffe4ae',-1,-33,3,3)
  flag(c,2,-7-22*raised,hue,clock*.65)
  c.restore()
}

// Replace a ruined structure at its own town parcel. The same damage ledger controls its function.
export function brokenSite(c: C, ruined: boolean, road: boolean, severity: number) {
  const { r, p, o } = pen(c)
  if (ruined) {
    o('#66584d',0,10,23,9)
    p('#59463f',-22,9,-10,-8,-2,4,6,-6,18,7,23,12)
    if (!road) {
      p('#7c5947',-19,9,-16,-12,-12,-13,-12,8)
      p('#b2855d',-16,-12,-13,-14,-12,6,-15,8)
      p('#5b423c',-8,7,12,-6,16,-3,-4,11)
      p('#ab8366',-7,6,13,-7,15,-5,-6,9)
    }
    for (let k=0; k<Math.ceil(9*severity); k++) r(k%2?'#9f9585':'#c0af92', -18+(k*11)%35, 2+(k*7)%9, 3+k%3, 2+k%2)
    if (severity < 1) {
      if (road) {
        r('#ccae77',-18,6,13,4)
        if (severity < .5) r('#d2b882',-4,6,15,4)
      } else {
        for (const x of [-15,12]) {
          r('#80553c',x,-12,3,20)
          r('#d8a168',x,-11,1,18)
        }
        if (severity < .5) {
          p('#bc925c',-18,-12,-1,-22,16,-12,13,-10,-1,-18,-16,-9)
          r('#d6ac75',-14,-9,29,2)
        }
      }
    }
    return
  }
  const cracks = Math.ceil(3*severity)
  for (let i=0; i<cracks; i++) {
    const x = -10 + 9*i, y = road ? 3+i : -11+i*5
    p('#543f3d',x,y-7,x+3,y-2,x,y+1,x+4,y+7,x-2,y+2,x,y-2)
    r('#ac896a',x+2,y+8,3,2)
  }
}

