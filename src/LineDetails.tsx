import type { World } from './core/types'
import { methodName, type School } from './core/apprenticeship'
import { designs, lineRequirements, type ProductionLine } from './core/productionLines'
import { findLine } from './map/lineSite'
import type { ProcessTarget } from './map/processData'
import { stockAt } from './core/resources'
import { equipment, machineStep } from './core/equipment'
import { fieldOperations, ripeness } from './core/terraces'

export const manifestText = (goods: ProductionLine['cargo']) =>
  Object.entries(goods).filter(([,n])=>n>0).map(([name,n])=>name+' ×'+n).join('、') || '无'
const when = (n:number)=>'第 '+(Math.floor(n/24)+1)+' 季 '+n%24+' 刻'

function FamilyTraining({line,school,follow,family}:{line:ProductionLine;school:School;follow:(id:number)=>void;family?:(id:number)=>void}) {
  const s=school
  const local=(test:School['oldSample'])=>test ? (test.asset ? test.asset+' ×'+test.taken+'，取后余 '+test.left : test.taken?'使用已运到试台的来料 ×'+test.taken:'使用已领的实物试样') : '尚未完成'
  return <section className="family-training" aria-label="试制与学艺">
    <p><strong>{methodName(line)}</strong> · {s.stage==='已归'?'师徒完成试制':s.result}</p>
    {s.student!==undefined && <button onClick={()=>follow(s.student!)}>跟随学徒 {s.studentName} #{s.student}</button>}
    {s.teacher!==undefined && <button onClick={()=>follow(s.teacher!)}>跟随师傅 {s.teacherName} #{s.teacher}</button>}
    <details><summary>这一户的试制与转业</summary>
      {s.handover && <p>本次传授给{s.handover}。师徒仍需在同一地块完成示范和复做。</p>}
      {line.alumni?.map(a=><p key={a.graduate}>上届工人 {a.studentName} #{a.graduate} ·
        {a.firstReceipt ? when(a.firstReceipt.at)+' 首次交付' : ''}</p>)}
      <dl>
        <dt>原岗位 / 学习岗位</dt><dd>{s.fromJob??'待选'} / {s.job}</dd>
        <dt>同场示范 / 独立练习</dt><dd>{s.contact} 刻 / {s.practice} 刻</dd>
        <dt>原法对照</dt><dd>{local(s.oldSample)}</dd>
        <dt>新法复做</dt><dd>{local(s.newSample)}</dd>
        <dt>学费</dt><dd>{s.tuition??'尚未结清'}</dd>
        <dt>新岗位首批交付</dt><dd>{s.firstReceipt?when(s.firstReceipt.at)+'，实收 '+s.firstReceipt.paid+' / '+s.firstReceipt.due+' 铜；'+manifestText(s.firstReceipt.goods):'尚未交货'}</dd>
        {s.firstReceipt?.natural && <><dt>首班实际取用</dt><dd>{s.firstReceipt.natural.kind} ×{s.firstReceipt.natural.amount}，取后余 {s.firstReceipt.natural.left}</dd></>}
      </dl>
      {s.notes.map((entry,i)=><p key={i}>{when(entry.at)} · {entry.text}</p>)}
      {family && s.student!==undefined && <button onClick={()=>family(s.student!)}>看学徒这一户</button>}
    </details>
  </section>
}

function SeasonDetails({line, follow, world}: {line: ProductionLine; follow:(id:number)=>void; world: World}) {
  const fit = line.fitting, crop = line.crop ?? line.lastCrop
  const workplace = fit?.model ?? line.upgrades?.at(-1)?.model
  const resident = (id:number) => world.towns.some(t=>t.people.alive.some(p=>p.id===id))
  const person = (id:number) => resident(id)
    ? <button onClick={()=>follow(id)}>跟随 #{id}</button> : <>居民 #{id}</>
  return <>
    {crop && <details>
      <summary>{line.crop ? (crop.mature !== undefined ? '谷穗已熟' : '梯田长势') : '上一茬收成'}</summary>
      <dl>
        <dt>播种</dt><dd>{when(crop.sown)} · {person(crop.planter)} · {crop.ploughed?'铁犁':'手耕'}</dd>
        <dt>地力 / 积温</dt><dd>{crop.soil} 份 · {crop.heat} / {ripeness}</dd>
        <dt>田间墒情</dt><dd>湿度指数 {crop.moisture}，冷、热、旱、涝累计胁迫 {crop.stress}</dd>
        <dt>夏季照料</dt><dd>{crop.tender !== undefined
          ? <>{person(crop.tender)} · {crop.pump?'泵灌':'人力'}</>
          : line.crop ? '尚未完工' : '未完成' } · 实际取水 {crop.irrigated}</dd>
        <dt>成熟</dt><dd>{crop.mature === undefined ? '未达到所需积温' : when(crop.mature)}</dd>
        {crop.cut !== undefined && <><dt>脱粒装袋</dt><dd>{when(crop.cut)} · {person(crop.reaper!)} · {crop.grain} 份粮</dd></>}
        {crop.grain === 0 && <><dt>失收</dt><dd>入冬仍未收割</dd></>}
      </dl>
    </details>}
    {workplace && <details>
      <summary>{fit ? '正在改装' : '已装设备'} · {workplace}</summary>
      {[...(line.upgrades??[]),...(fit?[fit]:[])].map(entry => {
        const kit = equipment[entry.model]
        return <section key={entry.model}>
          <p><strong>{entry.model}</strong> · {entry.tech} · {person(entry.installer)}</p>
          <p>{manifestText(kit.cost)} · {entry.issued === undefined ? '尚未领用' : when(entry.issued)+' 领出'}</p>
          <p>{kit.parts.join(' → ')} → 校准</p>
          <p>{entry.accepted !== undefined ? when(entry.accepted)+' 验收' : line.operation} · {kit.effect}</p>
        </section>
      })}
    </details>}
  </>
}

export function LineDetails({world,target,follow,family,supply}:{
  world:World;target:ProcessTarget;follow:(id:number)=>void;family?:(id:number)=>void
  supply?:(topic:'粮情'|'矿源',town:number)=>void
}) {
  const line=findLine(world,target)
  if(!line) return null
  const town=world.towns[target.town], design=designs.find(d=>d.kind===line.kind)!
  const hand=town.people.alive.find(p=>p.id===line.person)
  const x=line.tile%world.map.width, y=Math.floor(line.tile/world.map.width)
  const dep=line.natural
  const deposit=dep && (dep.kind==='林木'||dep.kind==='矿石'||dep.kind==='煤炭'||dep.kind==='地力')
    ? stockAt(world,dep.tile,dep.kind) : undefined
  return <div className="line-details">
    <p>{line.tech} · {line.built?'设施已投用':'设施筹建中'} · 地块（{x}, {y}）</p>
    {world.macro?.provision && supply && (line.kind==='炭炉'||line.kind==='梯田') &&
      <button onClick={()=>supply(line.kind==='炭炉'?'矿源':'粮情',town.id)}>
        {line.kind==='炭炉'?'查看本城矿源':'查看本城粮情'}
      </button>}
    {line.school && <FamilyTraining line={line} school={line.school} follow={follow} family={family} />}
    {hand && <button onClick={()=>follow(hand.id)}>跟随工人 {hand.name} #{hand.id}</button>}
    {world.flow?.seasons && <SeasonDetails line={line} follow={follow} world={world} />}
    <details><summary>工序与收货 · 已入仓 {line.delivered} 批</summary>
      <p>{line.fitting ? equipment[line.fitting.model].parts.join(' → ')
        : fieldOperations(line)?.map(s=>s[0]).join(' → ') ??
          (world.flow?.seasons && line.kind === '梯田' ? '春播 → 夏灌 → 秋收 → 休耕'
            : design.steps.map((task,i)=>machineStep(line.drive,i)??task).join(' → '))}</p>
      <dl>
        <dt>建设用料</dt><dd>{manifestText(design.cost)}</dd>
        <dt>下次领料需求</dt><dd>{manifestText(lineRequirements(world,town,line))}</dd>
        <dt>工人手上</dt><dd>{line.chassis?'待验机体 ×1':manifestText(line.cargo)}</dd>
        {dep && <><dt>地块取用</dt><dd>{dep.kind} ×{dep.amount}，当时余 {dep.left}{deposit ? '，现余 '+deposit.after : ''}</dd></>}
        <dt>最近投料</dt><dd>{manifestText(line.lastInput)}</dd>
        <dt>最近制成</dt><dd>{line.kind==='机体装配线' && line.cycles ? '待验机体 ×1' : manifestText(line.lastOutput)}</dd>
        {line.lastMachine!==undefined && <><dt>最近验收</dt><dd>机体 #{line.lastMachine}</dd></>}
        {line.wage && <><dt>{world.flow?.seasons?'最近工钱':'交货计件'}</dt><dd>居民 #{line.wage.person}，实收 {line.wage.paid} / 应得 {line.wage.due} 铜</dd></>}
        {line.practice && <><dt>实践熟练</dt><dd>{line.practice.job}　{line.practice.before} → {line.practice.after}</dd></>}
        <dt>最近卸毕</dt><dd>{line.lastDelivered===undefined?'尚无入仓批次':when(line.lastDelivered)}</dd>
      </dl>
    </details>
  </div>
}
