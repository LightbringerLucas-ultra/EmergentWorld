import { type ProductionLine } from '../core/productionLines'
import type { World } from '../core/types'
import { pen, type C } from './draw'
import type { ProcessTarget } from './processData'
import { sitePoint, siteTarget } from './lineSite'
import type { XY } from './travel'

const ink = '#303845', wood = '#99663e', lightWood = '#d8a960', stone = '#83969a'
function structure(c: C, l: ProductionLine, clock: number) {
  const {r, p} = pen(c)
  const working = !l.reason && (l.stage === '加工' || l.stage === '试作')
  const pulse = working ? Math.floor(clock * 3) : 0
  r('#4e5846', -10, 4, 20, 3)
  const school=l.school
  if(school && school.stage!=='已归' && !l.built) {
    r(wood,-8,0,16,3);r(ink,-7,3,2,4);r(ink,5,3,2,4)
    if(l.kind==='梯田') {
      for(const x of [-7,1]) {
        r('#735338',x,-4,6,4)
        r('#82a7ae',x,-1,6,1)
      }
      if(school.oldSample)r('#90ac5a',-6,-5,3,2)
      if(school.newSample || school.stage==='独立复做')r('#a3c86b',2,-5,3,2)
    } else {
      r('#c6c8a8',-6,-4,5,4)
      if(school.oldSample)r('#929b9e',1,-5,4,4)
      if(school.stage==='师傅示范' || school.stage==='独立复做') {
        const lift=Math.floor(clock*3)%3
        r('#deb884',0,-7-lift,3,2);r('#637684',2,-8-lift,3,2)
      }
    }
    return
  }
  if (!l.built && l.stage !== '试作') {
    r(wood,-9,0,18,5)
    r('#bda57e',-8,0,16,2)
    for (const x of [-9,8]) {
      r(ink,x,-5,2,10)
      r(lightWood,x,-6,2,2)
    }
    if (l.work > 0) {
      const h=Math.round(9*Math.min(1,l.work/Math.max(1,l.need)))
      r(wood,-7,-h,2,h+3); r(wood,5,-h,2,h+3); r(lightWood,-7,-h,14,2)
    }
    return
  }
  if (l.kind === '梯田') {
    for (let row=0;row<3;row++) {
      const x=-10+row, y=-6+row*4
      r('#79573c',x,y,19,4); r('#6daca5',x,y+2,18,1)
      for (let j=0;j<5;j++) {
        const tall=l.stage==='加工' && l.operation.includes('割') ? 4 : 2
        r(tall===4?'#ddbc59':'#92af4f',x+j*3+1,y-tall+1,1,tall)
      }
    }
  } else if (l.kind==='风场') {
    r(ink,-2,-10,5,16); r('#b4c2b6',-1,-10,2,15)
    c.save(); c.translate(0,-10); c.rotate(working ? clock*0.8 : 0)
    for (let j=0;j<3;j++) { p('#e9dfb9',0,0,1,-11,4,-12,3,-4); c.rotate(2*Math.PI/3) }
    c.restore(); r('#926e4b',-2,-11,4,4)
  } else if (l.kind==='灵圃' || l.kind==='灵能工场') {
    r('#46575a',-9,1,18,4); r('#a7c3ac',-8,0,16,2)
    for (const [x,y] of [[-6,-2],[0,-4],[5,-1]]) {
      p('#4a827a',x-3,y,x-2,y-5,x,y-9,x+3,y-5,x+3,y)
      p(working && pulse%3===0?'#e7ffe2':'#9be2c9',x-2,y-5,x,y-9,x+1,y-4,x,y)
    }
    if(l.kind==='灵能工场') {r(wood,-10,-10,2,15);r(lightWood,-10,-11,19,2);r(wood,7,-10,2,15)}
  } else if(l.kind==='炭炉' || l.kind==='蒸汽工场') {
    p(ink,-9,4,-9,-3,-5,-7,6,-7,9,-2,9,4)
    r('#a66c53',-7,-3,14,7); r('#d79b69',-6,-5,12,3)
    r(ink,-3,-2,6,6); if(working) r(pulse%2?'#ffe286':'#e98847',-2,0,4,3)
    r(ink,3,-15,5,11); r('#c58d72',4,-15,3,9)
    if(l.kind==='蒸汽工场'){r(stone,-10,-7,5,6);r('#d0ddc2',-11,-9+(pulse%2),7,3)}
    if(working) {r('#b9b8a6',4+(pulse%3),-18-(pulse%3),3,3)}
  } else {
    r(ink,-10,-6,20,11);r('#799295',-9,-5,18,9);r('#bbcab8',-8,-5,16,2)
    r('#496974',-7,-9,14,3);r('#a7c7bc',-6,-10,12,2)
    if(l.kind==='机体装配线') {
      r(ink,-8,-13,2,11);r(stone,-8,-14,12,2);r(lightWood,3,-12,2,4)
      const y=working?pulse%3:0
      r(ink,-3,-4+y,6,6);r('#a8d5bf',-2,-3+y,4,2)
      r('#dab279',4,0,3,3)
    } else if(l.kind==='芯片工坊') {
      r(ink,-5,-3,10,6)
      for(let i=0;i<3;i++)r(working && (i+pulse)%3===0?'#dcf8af':'#77b7af',-4+3*i,-2,2,3)
    } else {
      for(let i=0;i<3;i++){const x=-6+5*i;r(ink,x,-3,4,7);r(working?'#76c799':'#7f9c87',x,-2+(i+pulse)%2,3,3)}
    }
  }
}

export function productionSites() {
  type Hit = { x: number; y: number; size: number; target: ProcessTarget; label: string }
  let marks: Hit[] = []
  return {
    draw(c:C,w:World,project:(x:number,y:number)=>XY,px:number,width:number,height:number,phase:number,focus:ProcessTarget|null) {
      marks=[]
      if(!w.flow?.transitions) return
      const clock=(w.tick-1)*24+phase
      for(const t of w.towns) for(const line of t.eco.lines??[]) {
        const pt=sitePoint(line,w.map.width), {x,y}=project(pt.x,pt.y)
        if(x < -65 || y < -65 || x > width+65 || y > height+65) continue
        const target=siteTarget(t.id,line)
        const selected=focus?.kind==='production' && focus.id===target.id && focus.town===t.id
        const s=Math.min(3.5,px/49)
        if(s<0.32){ c.fillStyle=line.built?'#ffe3a4':'#d9b986';c.fillRect(Math.round(x),Math.round(y),2,2);continue }
        marks.push({x,y:y-3*s,size:Math.max(5,11*s),target,label:line.kind+' · '+line.operation})
        c.save();c.translate(Math.round(x),Math.round(y));c.scale(s,s);structure(c,line,clock)
        if(selected){const {r}=pen(c);r('#fff1aa',-11,7,22,1);r('#fff1aa',-11,5,1,3);r('#fff1aa',10,5,1,3)}
        c.restore()
      }
    },
    hit(x:number,y:number) {
      for (let i=marks.length-1;i>=0;i--) {
        const m=marks[i]
        if(Math.abs(m.x-x)<=m.size && Math.abs(m.y-y)<=m.size) return m
      }
    },
  }
}

