import { pen, type C } from './draw'
import type { Town } from '../core/types'
import type { grainView, grainTrade, oreView } from '../provisionView'

type Grain = ReturnType<typeof grainView>
type Ore = ReturnType<typeof oreView>
const ink='#1b2d3a', night='#102131', shade='#16243760', bark='#603d38', wood='#af633c',
  beam='#d78c4c', straw='#ffc662', glint='#ffeca1', rice='#fff7cf', brass='#e5a04b',
  spruce='#215360', jade='#33837d', mint='#81d9ba', stone='#40596f', steel='#728da3',
  edge='#afcacd', rust='#ab4836', red='#fd7552', cyan='#78d6ee', lilac='#c4b5ff'

function flame(c:C, x:number,y:number,time:number,scale=1) {
  const { r,p }=pen(c,x,y)
  const h=Math.round(3*Math.sin(time*7)),d=Math.round(2*Math.cos(time*6))
  const aura=c.createRadialGradient(x,y,0,x,y,22*scale)
  aura.addColorStop(0,'#fff498b0')
  aura.addColorStop(.47,'#ff9e4170')
  aura.addColorStop(1,'#f9582600')
  c.fillStyle=aura
  c.fillRect(x-22*scale,y-22*scale,44*scale,44*scale)
  p('#ff6c31',-6,2,-5,-9+h,-2,-5,d,-14-h,3,-6,5,-9+d,6,2)
  p('#ffbc39',-4,2,-4,-5+h,-1,-4,d,-10-h,4,-2,4,2)
  r('#fff7a4',-2,-2,4,4)
}
function bag(c:C,x:number,y:number,fresh:boolean) {
  const { r,p,o } = pen(c,x,y)
  o(shade,1,1,7,2)
  p(ink,-5,0,-6,-5,-3,-9,-4,-12,3,-12,2,-9,5,-6,5,0)
  r(bark,-5,-6,9,6)
  r(fresh?jade:brass,-4,-7,8,6)
  r(fresh?mint:glint,-3,-8,5,6)
  r(rice,-3,-7,2,2)
  r(wood,-3,-10,6,2)
  r(straw,-2,-11,4,1)
  r(bark,-1,-6,1,4)
  r(wood,-2,-5,3,1)
}
function bowl(c:C,x:number,y:number,level:number) {
  const {p,r}=pen(c,x,y)
  const full=level>=1
  r(ink,-3,0,6,2)
  p(ink,-6,-5,6,-5,4,0,-4,0)
  p(full?'#d4d8b9':rust,-5,-4,5,-4,3,-1,-3,-1)
  r(ink,-5,-5,10,2)
  r(full?glint:'#622e2b',-4,-5,8,1)
  if (level>0) {
    r(rice,-4,-6,full?8:Math.max(1,Math.floor(level*8)),2)
    if (full) r('#fffdf3',-2,-7,4,2)
  } else {
    r(red,-4,-3,2,1)
    r(red,2,-3,2,1)
  }
}
function stonePile(c:C,x:number,y:number,n:number,sky=false) {
  const {r,p}=pen(c,x,y)
  for(let i=0;i<Math.min(n,10);i++) {
    const a = i<4?i*6-9:i<7?(i-5)*6:i<9?(i-7)*6-3:0
    const b = i<4?0:i<7?-4:i<9?-8:-12
    p(ink,a-4,b,a-3,b-5,a+1,b-7,a+4,b-3,a+3,b+1)
    r(sky?'#796dba':steel,a-2,b-4,5,4)
    r(sky?lilac:edge,a-2,b-5,3,3)
    r(sky?'#f4e3ff':cyan,a-1,b-5,2,1)
  }
}
function hallRoof(c:C,x:number,y:number,modern:boolean) {
  const {r,p}=pen(c,x,y)
  r(ink,-37,0,74,5)
  p(ink,-40,2,-29,-13,26,-13,40,2)
  p(modern?spruce:bark,-37,1,-28,-11,25,-11,37,1)
  for (let i=0;i<4;i++) {
    const a=-28-i*3,b=-10+i*3,width=54+i*6
    r(modern?jade:wood,a,b,width,3)
    r(modern?'#63bfa9':beam,a,b,width,1)
    for(let j=0;j<width-1;j+=6) r(modern?spruce:bark,a+j,b+1,1,2)
  }
  r(ink,-29,-15,56,5)
  r(modern?mint:straw,-28,-14,54,2)
  r(ink,-40,0,80,3)
  r(modern?mint:straw,-39,0,78,1)
  for(const a of [-37,35]) {
    r(ink,a-2,-4,6,5)
    r(straw,a-1,-3,4,3)
  }
}

// Vacant sites have closed shutters, a locking bar and no working crew.
export function vacantStore(c:C,t:Town,time:number) {
  const {r,o,p}=pen(c)
  const modern=t.era>=3
  o(shade,4,19,52,14)
  r(ink,-38,8,76,12)
  r('#736658',-36,9,72,8)
  for(let x=-35;x<35;x+=10) {
    r('#968773',x,10,9,2)
    r('#4c4842',x,14,1,3)
  }
  r(ink,-34,-26,68,41)
  r(modern?stone:'#724b3c',-32,-24,64,36)
  for(const x of [-29,3]) {
    r(night,x,-20,26,31)
    for(let i=0;i<5;i++) {
      r(modern?'#627484':'#855b44',x+1+5*i,-19,4,29)
      r(modern?'#7b8d9a':'#ad7a52',x+1+5*i,-18,1,27)
    }
    for(const y of [-17,5]){
      r(ink,x+1,y,24,4)
      r('#515d64',x+2,y,21,2)
      for(const dx of [3,21])r(edge,x+dx,y,1,1)
    }
  }
  hallRoof(c,0,-25,modern)
  r('#202d3a50',-37,-25,74,4)
  r(ink,-33,-8,66,7)
  r('#845c48',-32,-7,64,5)
  r('#cca273',-32,-7,64,1)
  for(const dx of [-29,-23,22,28]) r(ink,dx,-5,2,2)
  r(ink,-4,-10,8,11)
  r(steel,-2,-9,4,7)
  r(ink,-6,-6,12,10)
  r('#c18e50',-5,-5,10,7)
  r('#ecc77c',-4,-5,7,2)
  r(night,-1,-3,2,4)
  for(const [x,y] of [[-33,23],[-15,27],[28,25],[40,13]]) {
    o(shade,x,y,8,2)
    p('#616947',x-6,y,x-2,y-3,x+4,y-3,x+6,y)
    for(let i=0;i<4;i++) {
      const a=x-4+3*i, h=4+(i*7+x*x)%6
      r('#7f8b52',a,y-h,1,h)
      r('#d2b169',a+Math.round(Math.sin(time*1.6+x+i)),y-h-2,2,4)
    }
  }
}

// The grain bins are measured in seasons of demand, capped visually at four.
// The bowls encode proportions, never a second count of individual residents.
export function granary(c:C,t:Town,v:Grain,time:number) {
  const {o,r,p}=pen(c)
  const modern=t.era>=3, full=Math.max(0,Math.min(1,v.stock/4))
  const wall=modern?stone:bark, post=modern?steel:wood
  o(shade,2,21,53,15)
  r(ink,-43,4,87,23)
  r(wall,-41,5,83,20)
  r(modern?'#718795':'#c49358',-41,4,83,17)
  for(let j=-40;j<42;j+=9) r(wall,j,4,1,17)
  r(ink,-34,-27,68,40)
  r(wall,-32,-25,64,37)
  r(post,-30,-24,60,33)
  for(let j=0;j<2;j++) {
    const x=-29+31*j
    r(ink,x,-22,27,29)
    r('#382f33',x+1,-21,25,27)
    for (let k=0;k<5;k++) r('#56403b',x+1,-19+k*5,25,1)
    const h=Math.round(full*24)
    if (h>0) {
      r('#c07a35',x+1,6-h,25,h)
      r('#e3a644',x+2,6-h,23,Math.max(1,h-1))
      r(glint,x+1,6-h,25,2)
      r(straw,x+6,4-h,15,2)
      for(let i=0;i<h*2;i++) r(i%3?straw:glint,x+2+(i*17)%22,6-h+(i*7)%h,1+i%2,1)
    }
    for(let j=0;j<4;j++) r(creamColor(j,full),x+2,-2-j*6,3,1)
  }
  for(const x of [-34,-2,30]) {
    r(ink,x,-25,5,37)
    r(post,x+1,-25,3,35)
    r(modern?edge:straw,x+1,-24,1,31)
    r(ink,x,4,5,3)
    r(brass,x+1,4,3,1)
  }
  hallRoof(c,0,-25,modern)
  // Sheaf over the lintel.
  r(ink,-8,-31,16,13)
  r(spruce,-7,-30,14,11)
  r(glint,0,-29,1,9)
  for(let j=0;j<3;j++) {
    r(straw,-3,-29+j*3,3,2)
    r(glint,1,-28+j*3,3,2)
  }
  const sealed=t.eco.receivingPaused
  if(sealed) for(let i=0;i<13;i++) r(i%2?ink:straw,-30+i*5,-9,5,5)
  const count=Math.min(8,Math.ceil(full*8))
  for(let i=0;i<count;i++) bag(c, -40+10*(i%4),i<4?11:20,false)
  if (v.row && (v.row.relief||v.row.federal||v.row.charity||v.row.bought) && t.food)
    bag(c,-40,22,true)
  r(ink,-18,16,63,12)
  r(wood,-17,17,61,7)
  r(beam,-17,17,61,3)
  r(straw,-16,17,60,1)
  for(const x of [-15,38]) { r(ink,x,24,5,9); r(bark,x+1,25,3,7) }
  if (v.ration?.need) {
    const n = v.ration.served / v.ration.need * 5
    for(let j=0;j<5;j++) bowl(c,-11+j*12,19,n-j)
    if(v.shortage) {
      r(ink,32,-19,3,35)
      for(let i=0;i<7;i++) {
        const k=Math.round(Math.sin(time*3-i*.62))
        r(ink,35+2*i,-20+k,2,12)
        r(rust,35+2*i,-19+k,2,10)
        if (i>0&&i<6) r(rice,35+2*i,-15+k,2,i===1||i===5?1:3)
      }
    }
  }
  if (!full) {
    p(shade,-27,10,-19,7,-5,8,-9,12,-25,13)
    for(let i=0;i<6;i++) r(beam,-23+(i*7)%14,8+i%3,2,1)
  }
}
function creamColor(i:number,percent:number) {
  return percent*4>=i+1 ? rice : '#a98360'
}

// The two counters show historic orders, not stock that residents can eat.
// A counter holds up to three tokens. The labels give the exact volume.
export function grainCounters(c:C, town:number, trade:ReturnType<typeof grainTrade>, v:Grain, px:number) {
  const {r,o}=pen(c)
  for (const buy of [true,false]) {
    const x=buy?-25:25
    const value=buy?trade.bought:trade.sold
    const count=Math.min(3,trade.orders.filter(s=>(s.to===town)===buy).length)
    const tint=buy?'#87f2d6':'#ffb286'
    r(ink,x-13,25,26,14)
    r(buy?jade:rust,x-12,26,24,12)
    r(buy?mint:'#fd9075',x-12,26,24,1)
    for(let j=0;j<count;j++) {
      c.save()
      c.translate(x+8*j-4*(count-1),28)
      c.scale(.73,.8)
      bag(c,0,0,buy)
      c.restore()
    }
    r(ink,x-12,29,24,8)
    if(px<190) continue
    c.save()
    c.translate(x,33)
    c.scale(.25,.25)
    c.font='bold 17px "Microsoft YaHei",sans-serif'
    c.fillStyle=tint
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillText((buy?'买粮 ':'卖粮 ')+value,0,0,88)
    c.restore()
  }
  if(!v.ration?.need)return
  const full=5*v.ration.served/v.ration.need
  o(shade,0,54,37,4)
  for(const x of [-26,22]) { r(ink,x,48,5,8); r(bark,x+1,48,3,7) }
  r(ink,-32,43,65,8)
  r(wood,-31,44,63,5)
  r(straw,-31,44,63,2)
  for(let j=0;j<5;j++)bowl(c,-24+12*j,45,full-j)
}

// Each bed has a persistent footprint. Water level and exposed soil vary
// continuously, independent of the amount already in the town's warehouse.
export function irrigate(c:C,t:Town,rx:number,ry:number,time:number,detailed:boolean) {
  const {r,p}=pen(c)
  const w=t.eco.nature.water
  const drought=Math.max(0,Math.min(1,(58-w)/54))
  const wet=Math.round((ry*2-6)*w/100)
  const earth=w<15?'#bb7c42':w<32?'#975933':'#734631'
  r('#583d35',-rx,-ry,rx*2,ry*2)
  r('#ce9950',-rx+1,-ry+1,rx*2-2,ry*2-2)
  r(earth,-rx+3,-ry+3,rx*2-7,ry*2-6)
  for(let y=-ry+7,row=0;y<ry-2;y+=7,row++) {
    r('#60362d',-rx+3,y+1,rx*2-12,2)
    r('#d09b55',-rx+3,y+3,rx*2-12,1)
    for (let x=-rx+6;x<rx-9;x+=6) {
      const k=Math.abs((x+131)*17+row*37+t.id*11)%29
      const bad = k < drought*24
      if (k < drought*11) {
        r('#704432',x-1,y-1,4,1)
        r('#613f32',x+1,y-3,1,2)
        r('#784831',x-2,y,1,1)
        continue
      }
      const h=bad?2:4+k%3
      const shift = detailed && !bad ? Math.round(.7*Math.sin(x*.22+time*1.6+row)) : 0
      const green=bad?'#a67235':w<40?'#919940':'#51813b'
      p(green,x,y+2,x-3,y-h+2,x,y-1,x+3+shift,y-h+1,x+1,y+2)
      r(bad?'#d09a48':k%3?'#becf4d':'#dee976',x+shift,y-h,1,h+1)
      r(bad?'#e1a649':'#f7d867',x-1+shift,y-h,2,2)
      if(!bad && w>=45) r('#fff1a1',x+shift,y-h-1,1,2)
    }
  }
  r('#4a3935',rx-8,-ry+2,7,ry*2-4)
  r('#785439',rx-7,-ry+3,5,ry*2-6)
  if (wet) {
    r('#3d8181',rx-7,ry-3-wet,5,wet)
    r('#69cbb3',rx-6,ry-3-wet,3,wet)
    r('#c8f8cf',rx-7,ry-3-wet,5,1)
    for(let j=0;j<wet-2;j+=8) r('#b6efd2',rx-6,ry-4-((j+Math.floor(time*3))%wet),2,1)
  }
  for(let j=-ry+4;j<ry-3;j+=5) r(straw,rx-2,j,2,1)
  if (detailed) {
    for(let x=-rx+1;x<rx-7;x+=10) {
      r(bark,x,-ry-3,3,7)
      r(glint,x,-ry-3,2,2)
      r(wood,x,-ry,9,2)
    }
    if(w<24) for(let i=0;i<9;i++){
      const x=-rx+4+Math.round((i*11+time*5)%(rx*2-15))
      r('#ffe0a47a',x,ry-9-(i*13%(ry*2-11)),4+i%4,1)
    }
  }
}

export function oreYard(c:C,v:Ore,stars:boolean,time:number) {
  const {r,p,o}=pen(c)
  const n=stars?v.customs:v.warehouse
  o(shade,4,22,51,13)
  r(ink,-43,-1,86,30)
  r(stone,-41,1,82,26)
  for(let i=0;i<4;i++) {
    r(steel,-39+20*i,3,18,20)
    r(edge,-39+20*i,3,18,2)
  }
  r(ink,-35,-23,70,32)
  r(stone,-33,-21,66,28)
  for(let j=0;j<3;j++){
    const x=-30+21*j
    r(night,x,-18,18,24)
    for(let i=0;i<5;i++) r(stone,x+1,-16+i*4,16,1)
    // Four loose pieces fit on the apron. Additional ore fills the bins,
    // individually for small loads, then as a stepped bulk level.
    const units=Math.max(0,n-4)
    const pieces=units<=12?Math.max(0,Math.min(4,units-j*4)):
      Math.min(10,4+Math.ceil((units-12)/6))
    if (pieces) {
      c.save()
      c.translate(x+9,4)
      c.scale(.64,1)
      stonePile(c,0,0,pieces,stars)
      c.restore()
    }
    r(edge,x-2,-21,2,28)
  }
  hallRoof(c,0,-23,true)
  r(ink,-11,-29,22,11)
  r(stars?'#563c83':spruce,-10,-28,20,9)
  if(stars) {
    p(lilac,0,-31,2,-26,8,-24,2,-23,0,-17,-2,-22,-8,-24,-2,-26)
    r(rice,-1,-25,3,3)
  } else {
    p(cyan,-6,-22,-2,-27,4,-26,6,-21,-5,-21)
    r(rice,-3,-25,3,2)
  }
  if (n>0) stonePile(c,-24,21,Math.min(4,n),stars)
  for(let x=0;x<3;x++) {
    const a=5+x*12
    r(ink,a,7,4,19)
    r(edge,a+1,8,1,17)
    r(stars?lilac:brass,a,10,4,3)
  }
  const locked=stars ? n>0 : !!v.depot
  if(locked) {
    r(ink,-39,8,42,4)
    r(stars?lilac:brass,-38,9,40,2)
    for(let i=0;i<6;i++) r(ink,-39+i*7,10,2,16)
    r(ink,1,12,37,6)
    for(let i=0;i<6;i++) p(i%2?brass:ink,1+i*6,17,4+i*6,13,10+i*6,13,7+i*6,17)
    r(ink,15,8,10,13)
    r(glint,16,13,8,7)
    r(brass,17,8,1,5)
    r(brass,22,8,1,5)
    r(brass,18,8,5,1)
    r(ink,19,15,2,3)
  }
  if(stars) {
    for(let i=0;i<3;i++) {
      r(ink,-40,-29+i*8,6,8)
      r(v.star && Math.floor(time*4)%3===i?rice:lilac,-39,-28+i*8,4,4)
    }
    if(v.star) {
      // One beacon per actual season of flight. The marker cannot move
      // forward during a pause or arrive early on the last morning.
      const span=v.star.due-v.star.departed
      const altitude=(u:number)=>-48-Math.round(9*Math.sin(Math.PI*u))
      for(let i=0;i<=span;i++){
        const u=i/span,x=-42+84*u,y=altitude(u)
        r(ink,x-2,y-2,5,5)
        r(u<=v.flight?lilac:steel,x-1,y-1,3,3)
        if(u<=v.flight)r(rice,x,y,1,1)
      }
      c.save()
      c.translate(-42+v.flight*84,altitude(v.flight))
      c.scale(.82,.82)
      p(ink,-17,-5,6,-5,17,0,5,6,-17,6)
      p(ink,-15,-10,-8,-10,0,-3,-14,0)
      r('#8275ba',-15,-4,21,8)
      r(lilac,-15,-4,19,3)
      p(edge,5,-4,14,0,5,3)
      r(cyan,5,-2,5,3)
      r(ink,-11,-2,11,7)
      for(let i=0;i<Math.min(v.star.cargo.矿石??0,4);i++)r(lilac,-10+i*3,0,2,3)
      r('#74bbff',-21,0,6,3)
      r('#eeebff',-21+Math.round(2*Math.sin(time*11)),0,6,1)
      c.restore()
    }
  }
}

function wheel(c:C,x:number,y:number,angle:number,size:number) {
  const {o,r}=pen(c,x,y)
  o(ink,0,0,size+1,size+1)
  o(beam,0,0,size-1,size-1)
  o(bark,0,0,size-2,size-2)
  for(let j=0;j<6;j++) for(let i=0;i<size;i++){
    const a=angle+j*Math.PI/3
    r(beam,Math.cos(a)*i-1,Math.sin(a)*i-1,2,2)
  }
  r(glint,-1,-1,3,3)
}
export function mineshaft(c:C,left:number,active:boolean,time:number) {
  const {r,p,o}=pen(c)
  o(shade,0,21,48,13)
  p(ink,-45,18,-41,-6,-23,-24,-6,-30,9,-18,20,-24,37,-9,44,22)
  p(stone,-43,15,-39,-6,-21,-23,-6,-27,10,-14,20,-21,35,-8,42,20)
  p(steel,-40,5,-37,-6,-20,-21,-7,-26,-13,-16,-20,-11,-26,8)
  p(edge,-38,-4,-22,-21,-8,-26,-14,-20,-24,-15)
  p(steel,9,-5,20,-20,35,-8,23,-9,17,3)
  p(edge,20,-20,33,-9,22,-12,14,-8)
  r(ink,-27,-12,39,33)
  r(night,-23,-7,30,25)
  for(const a of [-27,7]) {
    r(wood,a+1,-10,4,30)
    r(straw,a+1,-10,1,25)
    for (const y of [-4,11]) r(ink,a,y,6,4)
  }
  r(ink,-30,-14,45,7)
  r(beam,-28,-13,41,4)
  r(glint,-27,-13,39,1)
  for(let j=0;j<6;j++){
    const y=9+j*4
    r(bark,-17-j*2,y,19+j*4,3)
    r(beam,-17-j*2,y,19+j*4,1)
  }
  for(const k of [-1,1]) {
    p(ink,-8+k*4,8,-6+k*4,8,-6+k*13,31,-10+k*13,31)
    p(edge,-8+k*4,8,-7+k*4,8,-7+k*13,31,-9+k*13,31)
  }
  for(let j=0;j<20;j++){
    r(bark,25-j*.46,12-j*2,3,3)
    r(beam,38-j*.61,12-j*2,3,3)
  }
  wheel(c,22,-27,active?time*2:0,10)
  r(ink,32,-27,1,23)
  const y=active?Math.round(Math.sin(time*1.7)*6):5
  r(ink,27,y-7,11,7)
  r(steel,28,y-6,9,4)
  if (left) {
    for(let j=0;j<Math.min(5, Math.ceil(left/6));j++) {
      r(cyan,-21+j*6,-2+(j*3)%5,3,3)
      r(rice,-21+j*6,-2+(j*3)%5,1,1)
    }
  } else for(let i=0;i<14;i++){
    r(bark,-23+i*2,-6+i*1.35,3,5)
    r(beam,-23+i*2,14-i*1.4,3,5)
    r(straw,-23+i*2,14-i*1.4,2,1)
  }
}

export function forge(c:C,v:Ore,time:number) {
  const {r,o,p}=pen(c)
  const l=v.line!, hot=v.feed && !l.reason
  o(shade,2,18,47,15)
  r(ink,-40,2,80,23)
  r(stone,-38,3,76,20)
  for(let i=0;i<6;i++) r(steel,-36+i*12,6,11,12)
  // Kiln, two flues, bellows and casting bed. The charge lives in the
  // process only after plotInput succeeds. The ash and bars follow output.
  for (const a of [-23,7]) {
    const tall=a<0?8:0
    r(ink,a,-32-tall,14,26+tall)
    r(wood,a+2,-30-tall,10,26+tall)
    r(beam,a+3,-30-tall,3,26+tall)
    for(let j=0;j<3;j++) {
      r(bark,a+2,-30-tall+6*j,10,2)
      r(glint,a+2,-29-tall+6*j,10,1)
    }
    r(ink,a-2,-35-tall,18,6)
    r(steel,a,-34-tall,14,3)
    r(edge,a,-34-tall,10,1)
    if(hot) for(let j=0;j<4;j++) {
      const step=(time*.85+j*.25+(a>0?.18:0))%1
      o('#fff3cb6e',a+7+Math.round(Math.sin(step*4)*4),-37-tall-step*23,2+step*4,2+step*3)
    }
  }
  p(ink,-30,15,-28,-6,-18,-20,16,-20,25,-7,27,15)
  p('#804435',-28,13,-26,-6,-17,-18,15,-18,23,-6,25,13)
  for(let j=0;j<6;j++) {
    const left=Math.max(-25,-17-j*4)
    for(let k=left;k<13+(j>1?4:0);k+=8) r((j+k)%3?wood:beam,k+(j%2),-16+j*5,7,4)
  }
  r(ink,-27,-7,52,6)
  r(edge,-26,-6,50,1)
  r(stone,-25,-5,49,2)
  p(ink,-15,14,-15,2,-9,-5,5,-5,12,2,12,14)
  r(night,-11,0,19,13)
  if(hot) {
    r(rust,-11,4,19,8)
    r(brass,-10,8,18,4)
    flame(c,-2,10,time)
    for(let j=0;j<7;j++) {
      const age=(time*1.4+j/7)%1
      r(j%2?glint:red,Math.round(Math.cos(j*8+age)*8),6-age*15,1,2)
    }
  } else {
    r(stone,-11,10,18,2)
    r(steel,-9,9,6,1)
    r(steel,1,8,4,2)
  }
  r(ink,-31,12,59,5)
  r(steel,-30,13,57,2)
  r(edge,-29,13,51,1)
  r(ink,20,-12,18,27)
  r(stone,22,-10,14,23)
  const powered=hot && l.drive==='鼓风箱'
  wheel(c,29,-7,powered?time*2.2:0,9)
  for(let i=0;i<3;i++) {
    const k=powered?Math.round(Math.cos(time*4)):0
    r(ink,21,3+i*3,15,3)
    r(powered?brass:steel,22+k,4+i*3,11,2)
  }
  if(powered || v.row?.powerMiss) {
    r(ink,28,-30,13,14)
    r(powered?spruce:rust,29,-29,11,12)
    p(powered?cyan:straw,34,-28,38,-28,35,-24,38,-24,32,-18,34,-22,31,-22)
  }
  if(hot && l.lastInput.木材===2) {
    for(let j=0;j<2;j++) {
      const x=31+3*j,y=12-j*5
      r(ink,x,y,14,6)
      r(wood,x+1,y+1,11,4)
      r(beam,x+2,y+1,9,1)
      o(ink,x+12,y+3,4,4)
      o(straw,x+12,y+3,3,3)
      r(wood,x+11,y+2,2,2)
    }
  }
  r(ink,-42,12,21,11)
  r(wood,-41,13,19,7)
  r(beam,-40,14,16,2)
  // Baskets are the batch on the floor, not a duplicate warehouse.
  if(hot) stonePile(c,-32,13,Math.min(4,l.natural?.amount||l.lastInput.矿石||0))
  if(v.wait) {
    r(ink,-38,-7,3,22)
    r(ink,-40,-10,14,12)
    r(rust,-39,-9,12,10)
    r(glint,-34,-8,2,5)
    r(glint,-34,-2,2,2)
  }
  const casting=hot && l.operation.includes('浇铸')
  for(let j=0;j<3;j++){
    r(ink,-14+j*11,16,10,7)
    r(casting?straw:stone,-13+j*11,17,8,4)
    if(casting) r(rice,-13+j*11,17,8,1)
  }
}

export function grainIcon(c:C,g:Grain,time:number,compact=false) {
  const {r,o,p}=pen(c)
  o(shade,0,8,24,8)
  const hue=g.dry?'#ce8046':jade
  if (!compact && (g.dry || g.shortage || g.water<30)) {
    // Outer beds change colour before the bin runs out. Drought and
    // rationing remain independent cues when a well-supplied town dries.
    for(let i=0;i<3;i++) {
      const x=-33+i*4,y=-5+i*6
      p(ink,x,y,x+13,y-4,x+22,y-1,x+8,y+5)
      p(g.water<25?'#d19242':g.water<45?'#cda14d':'#8aa74c',x+2,y,x+13,y-3,x+20,y-1,x+8,y+4)
      r(g.water<25?bark:'#bce05b',x+7,y-1,6,1)
    }
  }
  for (let i=0;i<5;i++){
    r(ink,-22+i*4,-3,4,15)
    r(g.water<25?'#d48541':'#86ad4c',-21+i*4,-5-(i%2),2,13)
    r(g.water<25?brass:glint,-21+i*4,-6-i%2,2,4)
  }
  r(ink,-12,-12,31,25)
  r(wood,-10,-11,27,21)
  r(night,-8,-7,23,16)
  const h=Math.min(13,Math.ceil(g.stock*3.25))
  if (h) {
    r(brass,-7,8-h,21,h)
    r(glint,-7,8-h,21,2)
  }
  p(ink,-16,-7,-6,-18,12,-18,23,-7)
  p(hue,-12,-9,-5,-16,11,-16,19,-9)
  r(glint,-7,-17,20,2)
  r(ink,1,-7,3,18)
  if(g.shortage){
    r(ink,7,-3,18,16)
    r(rust,8,-2,16,14)
    const b=pen(c,16,7)
    b.p(rice,-6,-4,6,-4,3,1,-3,1)
    b.r(ink,-5,-4,10,2)
  } else if(!compact && g.dry) {
    o(glint,19,-16,4,4)
    for(let i=0;i<4;i++) r(straw,15+i*3,-10+Math.round(Math.cos(time*3+i)),2,2)
  }
}
export function oreIcon(c:C,v:Ore,time:number) {
  const {r,p,o}=pen(c)
  o(shade,0,9,25,7)
  p(ink,-24,9,-19,-6,-10,-15,1,-3,15,8)
  p(v.local?steel:'#725443',-22,7,-18,-4,-10,-13,-2,-1,10,7)
  r(ink,-16,-3,10,12)
  r(beam,-18,-5,14,3)
  if(!v.local)for(let j=0;j<9;j++) {
    r(straw,-16+j,-2+j,2,2)
    r(straw,-16+j,6-j,2,2)
  }
  if(v.line?.built) {
    r(ink,5,-16,10,19)
    r(wood,7,-15,6,12)
    r(edge,7,-12,6,2)
    r(ink,3,-17,14,4)
    p(ink,-3,10,0,-5,16,-5,21,11)
    r(brass,2,-3,14,12)
    r(night,5,0,9,10)
    if(v.feed&&!v.line.reason) flame(c,9,7,time,.8)
    else if(v.wait || v.row?.powerMiss) {
      r(rust,4,-3,12,14)
      if(v.row?.powerMiss)p(straw,10,-2,14,-2,10,3,14,3,7,10,9,5,6,5)
      else {r(glint,9,-2,2,7);r(glint,9,7,2,2)}
    }
  }
  if(v.star||v.customs) {
    p(ink,18,-27,21,-20,29,-17,21,-14,18,-6,14,-14,6,-17,14,-20)
    p(lilac,18,-24,20,-19,25,-17,20,-15,18,-10,16,-15,11,-17,16,-19)
  } else if(v.warehouse) stonePile(c,-1,12,Math.min(4,Math.ceil(v.warehouse/4)))
}
