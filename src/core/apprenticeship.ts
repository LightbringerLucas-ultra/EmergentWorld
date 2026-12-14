import type { Good } from './economy'
import { transfer } from './household'
import { remember, type Person } from './people'
import { stockAt, withdraw, type Deposit } from './resources'
import type { LineKind, ProductionLine } from './productionLines'
import type { Emit, Job, Town, World } from './types'
import { disabledSite } from './warSites'

type Goods = Partial<Record<Good, number>>
type Place = '家' | '公仓' | '现场'
export type SchoolLeg = { from: Place; to: Place; start: number; end: number }
type Sample = { tile: number; asset?: Deposit; taken: number; left?: number; at: number }
export type SchoolStage = '待人' | '领样' | '运样' | '对照试制' | '师傅示范' | '独立复做' | '返家' | '已归'
export type School = {
  stage: SchoolStage
  handover?: '子女' | '同族' | '同乡'
  shiftTick?: number
  since: number
  result: string
  student?: number
  studentName?: string
  teacher?: number
  teacherName?: string
  family?: number
  fromJob?: Job
  job: Job
  sample: Goods
  issued?: number
  oldSample?: Sample
  newSample?: Sample
  contact: number
  practice: number
  failures: number
  studentLeg?: SchoolLeg
  teacherLeg?: SchoolLeg
  qualified?: number
  graduate?: number
  tuition?: string
  firstReceipt?: { at: number; paid: number; due: number; tile: number; natural?: ProductionLine['natural']; goods: Goods }
  notes: { at: number; text: string }[]
}

const samples: Record<LineKind, Goods> = {
  梯田: { 粮食: 1 }, 炭炉: { 木材: 1 }, 灵圃: { 草药: 1 }, 蒸汽工场: { 金属: 1 },
  灵能工场: { 灵晶: 1 }, 风场: { 纤维: 1 }, 芯片工坊: { 石料: 1 }, 机体装配线: { 机件: 1 }, 循环工场: { 能量: 1 },
}
export function sampleRecipe(kind: LineKind): Readonly<Goods> {
  return samples[kind]
}
const trials: Partial<Record<LineKind, Deposit>> = { 梯田: '地力', 炭炉: '矿石', 蒸汽工场: '煤炭' }
const prototype: Partial<Record<LineKind, string>> = {
  梯田: '分畦保墒', 炭炉: '分选矿料', 蒸汽工场: '回收余热', 灵圃: '林下分株',
  风场: '迎风调桨', 芯片工坊: '分步检测', 机体装配线: '分段校验', 灵能工场: '晶阵校准', 循环工场: '分拣弃渣',
}
export const methodName = (line: ProductionLine) => prototype[line.kind]!
export const activeSchool = (s?: School) => !!s && s.stage !== '已归' && s.stage !== '待人'
export function schoolHands(t: Town, ids: Set<number>, tick: number) {
  for (const line of t.eco.lines ?? []) {
    const s=line.school
    if (s && (activeSchool(s) || s.shiftTick===tick)) {
      if (s.student !== undefined) ids.add(s.student)
      if (s.teacher !== undefined) ids.add(s.teacher)
    }
  }
}
export function schoolWorker(t: Town, p: number) {
  return t.eco.lines?.find(l => activeSchool(l.school) && (l.school!.teacher === p || l.school!.student === p))
}
export const trainedShift = (l: ProductionLine) =>
  l.person !== undefined && ((l.school?.qualified !== undefined && l.school.graduate === l.person) ||
    !!l.alumni?.some(s => s.graduate === l.person))

function note(s: School, now: number, text: string) {
  if(s.notes.at(-1)?.text !== text) {
    if(s.notes.length >= 14) s.notes.shift()
    s.notes.push({at:now,text})
  }
}
const leg = (from: Place, to: Place, start: number, time: number):SchoolLeg => ({from,to,start,end:start+time})
const dwell = (node: Place, now: number) => leg(node,node,now,0)
const travel = (line: ProductionLine) => Math.max(3, Math.ceil((line.route.length-1)/2)+1)
const timeAt = (w: World, p: number) => (w.tick-1)*24+p

// An experienced operator may take a successor in the fallow season.
// Candidates must be present and free, and consume the same physical samples
// as their predecessor. Skill never passes by kinship alone.
export function handDown(w: World, t: Town, l: ProductionLine, occupied: () => Set<number>) {
  const prior = l.school
  if (w.tick % 4 !== 3 || !l.built || l.crop || l.person !== undefined || l.stage !== '待工' ||
      prior?.stage !== '已归' || !prior.firstReceipt || timeAt(w,0) - prior.firstReceipt.at < 96) return
  const teacher = t.people.alive.find(p => p.id === prior.graduate)
  if (!teacher || teacher.age < 200 || teacher.order > w.tick) return
  const busy = occupied()
  if (busy.has(teacher.id) || disabledSite(w.industry.cities[t.id],'仓库')) return
  const free = t.people.alive.filter(p => p.age >= 64 && p.age <= 160 && p.order <= w.tick &&
    !busy.has(p.id) && !l.alumni?.some(s => s.graduate === p.id))
  const offspring = free.find(p => p.mother === teacher.id || p.father === teacher.id)
  const learner = offspring ?? free.find(p => p.clan === teacher.clan) ?? free[0]
  if (!learner) return
  const asset = trials[l.kind]
  if (asset) {
    const amount = stockAt(w,l.tile,asset)?.after ?? 0
    if (asset==='地力' && amount<3) return
    if (asset==='矿石' && Math.min(t.eco.ore,amount)<3 && t.eco.stock.矿石<3) return
    if (asset==='煤炭' && Math.min(t.eco.coal,amount)<3 && t.eco.stock.煤炭<3) return
  }
  for (const [g,n] of Object.entries(samples[l.kind]) as [Good,number][])
    if ((g==='粮食' ? t.food : t.eco.stock[g]) < n) return
  const graduates = l.alumni ??= []
  if (graduates.length >= 3) graduates.shift()
  graduates.push(prior)
  delete l.school
  prepareSchool(w,t,l,prior.job,busy,{teacher,learner})
}

export function prepareSchool(w: World, t: Town, l: ProductionLine, job: Job, busy: Set<number>,
  pair?: { teacher: Person; learner: Person }) {
  const now=timeAt(w,0)
  const s=l.school ??= { stage:'待人', since:now, job, result:'等候试制班组', sample:{}, contact:0, practice:0, failures:0, notes:[] }
  if(activeSchool(s)) s.shiftTick=w.tick
  if(s.stage!=='待人') return
  // Protect explicit player job assignments. Prefer a learner adopting a different trade.
  const free=t.people.alive.filter(p=>p.age>=64 && p.order<=w.tick && !busy.has(p.id))
  const teacher=pair?.teacher ?? free.find(p=>p.job===job) ?? free.find(p=>p.job==='研究') ?? free[0]
  const candidates=free.filter(p=>p!==teacher)
  const learner=pair?.learner ?? candidates.find(p=>p.job!==job && (p.grownChild>=0 || p.coParent>=0 || p.mother>=0))
    ?? candidates.find(p=>p.job!==job) ?? candidates[0]
  if(!teacher || !learner) { s.result='需要两名能离岗的成年人';return }
  s.stage='领样';s.shiftTick=w.tick;s.since=now;s.student=learner.id;s.teacher=teacher.id
  s.studentName=learner.name;s.teacherName=teacher.name;s.family=learner.clan;s.fromJob=learner.job
  s.studentLeg=leg('家','公仓',now,2);s.teacherLeg=leg('家','现场',now,travel(l)+2)
  s.result='学徒去仓库领试样，师傅先到地块布置试台'
  if (pair) {
    s.handover = learner.mother === teacher.id || learner.father === teacher.id ? '子女' :
      learner.clan === teacher.clan ? '同族' : '同乡'
    note(s,now,teacher.name+'亲授'+s.handover+learner.name+'，先领样，再复做')
  }
  note(s,now,learner.name+'（'+learner.job+'）跟随'+teacher.name+'试制'+methodName(l))
}

function takeSample(t: Town, bill: Goods) {
  const all=Object.entries(bill) as [Good,number][]
  if(all.some(([g,n])=>(g==='粮食'?t.food:t.eco.stock[g])<n)) return false
  for(const [g,n] of all){if(g==='粮食') t.food-=n;else t.eco.stock[g]-=n}
  return true
}
function experiment(w: World,t: Town,l: ProductionLine, now: number, improved: boolean):Sample|undefined {
  const asset=trials[l.kind]
  if(!asset) return {tile:l.tile,taken:0,at:now}
  const amount=improved ? 1 : 2
  const raw=stockAt(w,l.tile,asset)
  if((asset==='矿石' || asset==='煤炭') && (l.school!.sample[asset]??0)>0) {
    // A workshop supplied by imports must issue a real sample from its carried kit.
    const g=asset==='矿石'?'矿石':asset==='煤炭'?'煤炭':undefined
    if(!g || (l.school!.sample[g]??0)<amount) return
    l.school!.sample[g]!-=amount
    return {tile:l.tile,taken:amount,at:now}
  }
  if(!raw || raw.after<amount || (asset==='矿石' && t.eco.ore<amount) || (asset==='煤炭' && t.eco.coal<amount)) return
  withdraw(w,l.tile,asset,amount)
  if(asset==='矿石') {t.eco.ore-=amount;t.eco.nature.flow.extraction+=amount}
  if(asset==='煤炭') {t.eco.coal-=amount;t.eco.nature.flow.extraction+=amount}
  return {tile:l.tile,asset,taken:amount,left:stockAt(w,l.tile,asset)!.after,at:now}
}
function returnPair(s: School,l: ProductionLine,now:number) {
  const studentAt=s.studentLeg?.to ?? '家', teacherAt=s.teacherLeg?.to ?? '家'
  s.studentLeg=leg(studentAt,'家',now,studentAt==='现场'?travel(l)+2:2)
  s.teacherLeg=leg(teacherAt,'家',now,teacherAt==='现场'?travel(l)+2:2)
  s.stage='返家';s.since=now
}
function qualify(w:World,t:Town,l:ProductionLine,s:School,student:Person,teacher:Person,now:number,emit:Emit) {
  s.qualified=now;s.graduate=student.id
  const original=student.job
  student.job=s.job;student.skill=Math.min(48,(original===s.job?student.skill:0)+s.practice*2)
  student.phase=0
  if(student.wealth>0 || t.people.bank>0) {
    const own=student.wealth>0
    transfer(w,t,own?student:null,teacher,1,9)
    s.tuition=own?'学徒向师傅付1铜':'公账代付1铜'
  } else s.tuition='师傅免收学费'
  remember(w,student,'向'+teacher.name+'学成'+methodName(l)+'，'+original+'转为'+s.job)
  remember(w,teacher,'教会'+student.name+methodName(l))
  s.result='完成独立复做，登记为'+s.job+'工人'
  note(s,now,s.result+'；'+s.tuition)
  emit(t,'生产',student.name+'学成'+methodName(l),teacher.name+'示范、学徒独立复做；原岗位'+original+'，新岗位'+s.job+'。',false,[])
  returnPair(s,l,now)
}
export function teachBeat(w:World,t:Town,l:ProductionLine,phase:number,emit:Emit) {
  const s=l.school
  if(!s || !activeSchool(s))return
  const now=timeAt(w,phase)
  const sl=s.studentLeg!,tl=s.teacherLeg!
  if(s.stage==='返家') {
    if(now>=Math.max(sl.end,tl.end)) {
      s.stage=s.qualified===undefined?'待人':'已归';s.since=now
      s.studentLeg=dwell('家',now);s.teacherLeg=dwell('家',now)
      if(s.handover && s.stage==='待人' && l.alumni?.length) {
        l.school=l.alumni.pop()!
        note(l.school,now,'接班试制中断，保留上届资格')
      }
    }
    return
  }
  // Resolve missing partners at a leg endpoint so a surviving resident can walk home.
  if(now<sl.end || (s.stage!=='领样' && now<tl.end))return
  if(s.handover && now>=tl.end && now-s.since>12) {
    s.result='本次接班缺料或工坊停用，师徒先回家'
    s.sample={}
    returnPair(s,l,now)
    return
  }
  const student=t.people.alive.find(p=>p.id===s.student),teacher=t.people.alive.find(p=>p.id===s.teacher)
  if(!student || !teacher || student.order>w.tick || teacher.order>w.tick) {
    if(now<tl.end)return
    s.result='师徒离开或收到另一项指派，本次试作中止；已领试样计入损耗';s.failures++
    note(s,now,s.result);s.sample={};s.contact=0;s.practice=0;delete s.oldSample;delete s.newSample
    returnPair(s,l,now);return
  }
  if(s.stage==='领样'){
    const recipe={...samples[l.kind]}
    for(const [asset,regional] of [['矿石',t.eco.ore],['煤炭',t.eco.coal]] as const)
      if(trials[l.kind]===asset && (regional<3 || (stockAt(w,l.tile,asset)?.after??0)<3))recipe[asset]=3
    if(disabledSite(w.industry.cities[t.id],'仓库') || !takeSample(t,recipe)){
      s.result='等公仓发出实物试样：'+Object.keys(recipe).join('、')
      return
    }
    s.sample=recipe;s.issued=now;s.stage='运样';s.since=now
    s.studentLeg=leg('公仓','现场',now,travel(l));s.result='学徒带试样去见师傅'
    note(s,now,'公仓实发'+Object.entries(recipe).map(([g,n])=>g+' ×'+n).join('、'));return
  }
  if(s.stage==='运样'){
    s.stage='对照试制';s.since=now;s.studentLeg=dwell('现场',now);s.teacherLeg=dwell('现场',now)
    s.result='两人会合，试做旧法样件';note(s,now,s.result);return
  }
  if(disabledSite(w.industry.cities[t.id],'工坊') && !['梯田','风场','灵圃'].includes(l.kind)) {
    s.result='试验工坊受损，师徒等待修复';return
  }
  if(s.stage==='对照试制' && now-s.since>=2) {
    const test=experiment(w,t,l,now,false)
    if(!test) {s.result='当地资源不足，旧法试样尚未完成';return}
    s.oldSample=test;s.stage='师傅示范';s.since=now
    s.result='师傅演示'+methodName(l)+'，学徒在场练习';note(s,now,s.result);return
  }
  if(s.stage==='师傅示范') {
    if(++s.contact<3)return
    s.stage='独立复做';s.since=now
    s.result='学徒独立复做，师傅观察手法';note(s,now,s.result);return
  }
  if(s.stage==='独立复做') {
    if(s.practice<3)s.practice++
    if(s.practice<3)return
    const test=experiment(w,t,l,now,true)
    if(!test){s.result='新法试样缺少实际地块资源';return}
    s.newSample=test;s.sample={}
    qualify(w,t,l,s,student,teacher,now,emit)
  }
}
export function schoolReceipt(l:ProductionLine,now:number) {
  const s=l.school
  if(s && trainedShift(l) && !s.firstReceipt && l.wage) {
    s.firstReceipt={at:now,paid:l.wage.paid,due:l.wage.due,tile:l.tile,goods:{...l.lastOutput},...(l.natural?{natural:{...l.natural}}:{})}
    note(s,now,'本人交到公仓，首班实收 '+l.wage.paid+' / '+l.wage.due+' 铜')
  }
}

