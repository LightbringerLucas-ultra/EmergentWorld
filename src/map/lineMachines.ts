import type { ProductionLine } from '../core/productionLines'
import type { Equipment } from '../core/equipment'
import { ripeness } from '../core/terraces'
import { pen, type C } from './draw'
import { operatorAt, sweepPlot, workFraction } from './lineWork'

const dark = '#393837', oak = '#955b39', brass = '#e0b052', sun = '#ffe79b', steel = '#8da6ad', glint = '#e5efe4'
const clamp = (n: number) => Math.min(1, Math.max(0, n))
function plough(c: C, x: number, y: number, built: number) {
  const { r, p } = pen(c,x,y)
  r(dark,-3,-1,6,2);r(oak,-3,-1,6,1)
  if (built >= .4) {
    p(dark,-1,0,4,0,0,4,-1,2)
    p(steel,0,0,3,0,0,3)
  }
  if (built >= .75) {r(oak,-2,-3,1,3);r(brass,-4,-4,3,2)}
}

export function terrace(c: C, l: ProductionLine, clock: number) {
  const { r } = pen(c)
  const phase = workFraction(l,clock), sweep = sweepPlot(phase).fraction
  const job = l.stage === '加工' ? l.fieldJob : undefined
  const crop = l.crop
  const grown = (crop?.heat ?? 0) / ripeness
  const dry = crop !== undefined && crop.moisture < 16
  const sowing = job === '春播', reaping = job === '秋收'
  const progress = (work: number) => l.work === work ? sweep : Number(l.work > work)
  const heads = reaping ? progress(0) : 0
  const irrigating = job === '夏灌' && l.work === 1 && (crop?.irrigated ?? 0) > 0
  r('#4b4a35',-11,-7,22,14)
  for (let row = 0; row < 3; row++) {
    const y = row * 4 - 5
    r(dry?'#b58650':'#805533',-10,y-1,20,4)
    r('#b8844f',-10,y,19,1)
    r(crop && crop.moisture >= 35 ? '#558c86' : '#69462d',-10,y+2,19,1)
    if (irrigating) {
      r('#78cdc3',-10,y+2,Math.max(0,Math.round(19 * phase)),1)
      r('#d8f9d8',-10+18*phase,y+2,1,1)
    }
    for(let j = 0; j < 6; j++) {
      const x = (row % 2 ? 5-j : j)*3 - 8
      const position = (row * 6 + j + .5) / 18
      if (sowing && progress(0) > position) {
        r('#5b392a',x-1,y-1,3,2)
        if (progress(1) > position && progress(2) < position) r(sun,x,y,1,1)
      }
      if (!crop || position < heads) continue
      if (grown < .08) { r('#5c4026',x,y,1,1); continue }
      const h = Math.max(1, Math.round(grown * (4 + (j+row)%3)))
      const gold = grown > .72 + (j%3)*.07
      const leaf = dry ? '#b98238' : gold ? '#e0ae38' : '#8ebc4d'
      r(dry ? '#875427' : '#51762e',x,y-h+1,1,h)
      r(leaf,x-1,y-h+1,1,1)
      if (h>=3) r(leaf,x+1,y-h+2,1,2)
      if (gold) { r('#f3c253',x,y-h,1,2); r(sun,x+1,y-h,1,1) }
    }
  }
  if (reaping) {
    const loose = Math.max(0, Math.round(5 * (heads - progress(1))))
    const bound = Math.max(0, Math.round(4 * (progress(1) - progress(2))))
    for(let j=0;j<loose;j++) { r('#d7a637',-10+j,4-j%2,5,1);r(sun,-9+j,3-j%2,2,1) }
    for(let j=0;j<bound;j++) {
      r('#edbf58',-10+j*2,0,2,5);r('#945627',-10+j*2,2,2,1)
    }
    const h = Math.round(5*progress(2))
    if (h) {r(oak,4,5-h,5,h);r('#dba66b',5,5-h,3,h);r(sun,5,4-h,3,1)}
  }
  if (sowing && l.drive==='铁犁' && l.work===0) {
    const pt = operatorAt(l,clock)
    plough(c, pt.x+2,pt.y-2,1)
  }
}

function wheel(c:C,x:number,y:number,radius:number,angle:number) {
  const { r, o } = pen(c)
  c.save()
  c.translate(x,y)
  o(dark,0,0,radius,radius)
  o('#52737b',0,0,radius-1,radius-1)
  c.rotate(angle)
  for (let i=0;i<4;i++) {
    r(brass,0,-radius,1,radius)
    c.rotate(Math.PI/2)
  }
  o(glint,0,0,1,1)
  c.restore()
}

function machine(c:C,l:ProductionLine, model:Equipment, clock:number, build:number, running:boolean) {
  const { r, p } = pen(c)
  const progress = workFraction(l,clock)
  const f = running ? (l.stage === '试作' ? progress : (l.work+progress)/l.need) : 0
  const angle = f * Math.PI * 4
  const stroke = Math.round(2*(1-Math.cos(angle)))
  if (model === '铁犁') {
    if (!(l.fieldJob==='春播' && l.stage==='加工' && l.work===0)) plough(c,-12,2,build)
    return
  }
  c.save()
  // Pieces are laid from the foundations upwards while the old site remains.
  if (build < 1) {
    c.beginPath(); c.rect(-22,7-22*build,44,22*build); c.clip()
  }
  r('#3c5347',9,4,8,2)
  if (model === '灌溉泵') {
    r(steel,7,2,9,2);r(glint,7,2,9,1)
    r(dark,11,-3,6,7);r('#537276',12,-2,4,5)
    r(steel,8,-5,6,2);r(steel,8,-4,2,4)
    wheel(c,14,0,3,angle)
    if (running && l.fieldJob==='夏灌' && l.work===1 && l.crop?.irrigated) {
      r('#68cfc2',8,0,2,3)
      r('#d6f0dc',8,Math.floor(clock*4)%3,1,1)
    }
  } else if (model === '鼓风箱' || model === '热交换器' || model === '余热炉') {
    r(dark,8,-3,9,7);r(steel,9,-2,7,5)
    if (model === '鼓风箱') {
      r(brass,7,-1,6,2);r(oak,10,-6+stroke,5,2)
      wheel(c,15,0,3,angle)
    } else {
      r(dark,8,-10,4,8);r(steel,9,-10,2,7)
      for(let i=0;i<4;i++) {
        r(oak,10,-7+2*i,6,2)
        r(running && i<=stroke ? sun : brass,10,-7+2*i,6,1)
      }
      if (model==='余热炉') {
        r('#7c4c39',11,-3,5,7)
        r(running ? '#f8a245' : dark,12,0,3,3)
      }
    }
  } else if (model==='育苗架' || model==='储晶槽') {
    r(dark,9,-1,8,5);r(model==='育苗架' ? oak : steel,10,0,6,3)
    r('#6fc9b3',10,0,6,1)
    for (const x of [10,13,15]) {
      const h = (model==='育苗架' ? 4 : 6) + ((x+stroke)%2)
      p(model==='育苗架'?'#98c757':'#91bff1',x,0,x-1,-h+2,x,-h,x+2,-h+3)
      r('#dfeb9e',x,-h,1,1)
    }
    r(oak,9,-4,8,1)
  } else if (model==='变桨器') {
    r(dark,10,-12,2,16);r(steel,10,-11,1,14)
    r(dark,7,-11,9,2)
    p('#f4c15b',10,-11,15,-14,14,-11+stroke,15,-8)
    r('#69999d',9,0,6,4);r(glint,10,1,3,1)
  } else {
    r(dark,12,-10,4,14);r(steel,13,-9,2,11)
    r(dark,5,-12,11,3);r(brass,6,-12,9,2)
    r(steel,6,-10,2,3+stroke)
    if (model==='装配臂') {
      r(brass,4,-8+stroke,6,1)
      r(oak,4,-7+stroke,1,2);r(oak,9,-7+stroke,1,2)
    } else {
      r(running?'#b6f7e0':'#8da6ad',5,-7+stroke,5,2)
      if (running) r('#b6f7e088',6,-5+stroke,3,6-stroke)
    }
  }
  c.restore()
}

export function lineMachines(c:C,l:ProductionLine,clock:number) {
  for (const part of l.upgrades??[]) {
    machine(c,l,part.model,clock,1,l.stage==='加工' && l.drive===part.model && !l.reason)
  }
  const fit=l.fitting
  if (fit?.started===undefined) return
  const build=fit.testing!==undefined ? 1 : clamp((l.work+workFraction(l,clock))/l.need)
  machine(c,l,fit.model,clock,build,l.stage==='试作' && !l.reason)
}
