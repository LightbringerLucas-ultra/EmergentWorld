import { linePeopleTowns } from './core/productionLines'
import { civicLog, unpackLocal, withCivicLog } from './core/civic'
import { nextCivic } from './civicEvents'
import { nextMacro } from './macroView'
import { isSupply } from './provisionView'
import { stepSupply } from './supplyWatch'
import { recallMoment, recallSupply } from './macroRecall'
import { fieldRosterDirty } from './core/fieldCampaign'
import { observeLineages } from './core/people'
import { botanicalPayees, hasCarrierWork } from './core/extraction'
import { housingDue } from './core/housing'
import { beforeRosterBeat, comparedRosterBeat, packResidentBeat, type RosterEdit } from './residentBeat'
import { shifting } from './core/earth'
import { traceLife } from './core/biography'
import { traceCareer } from './core/career'
import { capturePayments } from './core/lifeEvents'
import { watch, change } from './core/watch'
import {
  advancePhase,
  settlementPhase,
  create,
  step,
  replay,
  intervene,
  resumeLocal,
  type World,
} from './core'
import { packSeason, seasonStart } from './delta'
import { encode, recipe, maxTick, brushes } from './core/rules'
import type { Request, Reply } from './protocol'
import { captureBallots } from './core/referendum'
import { captureBallots as oldCapture } from './v13/referendum'
import { replay as oldReplay } from './v13'
// This path belongs only to the bundled, action-free scene picker. Continue
// the displayed world on an isolated copy. Require the same full digest as
// a replay from the seed, and use the normal reader for all other cases.
function continueSample(w:World,data:unknown,progress:(n:number)=>void) {
  const file=data as ReturnType<typeof encode>
  if(!w.macro||!w.flow||!file?.setup?.macro||file.version!==6||w.seed!==file.seed||
    w.actions.length||file.actions?.length!==0||JSON.stringify(w.setup)!==JSON.stringify(file.setup)||
    !Number.isInteger(file.tick)||file.tick<w.tick||file.tick>maxTick)return
  const target=file.phase??24, start=w.tick
  if(file.tick===w.tick && target<w.flow.phase)return
  if(w.tick<file.tick&&w.flow.phase!==24)step(w)
  while(w.tick<file.tick-1){
    step(w)
    if((w.tick-start)%40===0)progress(Math.floor(100*(w.tick-start)/(file.tick-start)))
  }
  if(w.tick!==file.tick||w.flow.phase!==target)advancePhase(w,target)
  if(JSON.stringify(encode(w))===JSON.stringify(data))return w
}
let world: World | undefined
self.onmessage = ({ data: { id, command, seasonDelta, displayed, displayedNotes } }: MessageEvent<Request>) => {
  // Never let a prefetched action leak into the notes of the displayed world.
  if (displayed) world = withCivicLog(displayed, displayedNotes)
  const priorNotes = world && civicLog(world)
  const send = (reply: Reply, transfer: ArrayBuffer[] = []) => {
    if (world && (reply.type === 'world' ||
      ((reply.type === 'update' || reply.type === 'residentBeat') && civicLog(world) !== priorNotes)))
      reply.civic = civicLog(world)
    self.postMessage(reply, { transfer })
  }
  const progress = (percent: number) => send({ id, type: 'progress', percent })
  // Player input always starts at the beat visible when the command was issued.
  const previous = world
  try {
    switch (command.type) {
      case 'payments': {
        const file = command.data
        const payments = capturePayments(file.tick, () => {
          const result = replay(file, file.tick, progress)
          if (result.rng !== file.check[0] || result.nextId !== file.check[1])
            throw Error('重演结果与当前进度不符')
          return result
        })
        send({ id, type: 'payments', payments })
        return
      }
      case 'career':
        send({ id, type: 'career', career: traceCareer(command.data, command.person, progress) })
        return
      case 'life':
        send({ id, type: 'life', bio: traceLife(command.data, command.person, progress) })
        return
      case 'ballots': {
        const source = command.data.source
        const poll =
          source?.version === 5 && command.poll.id < source.check[1]
            ? oldCapture(command.poll, () => oldReplay(source, command.poll.tick, progress))
            : captureBallots(command.poll, () => replay(command.data, command.poll.tick, progress))
        send({ id, type: 'ballots', poll })
        return
      }
      case 'create':
        world = create(command.seed, command.setup)
        if (world.flow) advancePhase(world, 0)
        break
      case 'pulse': {
        if (!world?.flow) throw Error('此世界未启用连续模拟')
        const f = world.flow,
          oldMap = world.map,
          before = world.nextId,
          p = f.phase === 24 ? 0 : f.phase + 1,
          buildShift =
            f.individual && world.industry.cities.some((c) => c.shift?.jobs.some((j) => j.phase === p)),
          // A supply shift moves stock. Labour shifts can pay or tire workers.
          labourShift =
            buildShift &&
            world.industry.cities.some(
              (c) => c.shift && !c.shift.supply && c.shift.jobs.some((j) => j.phase === p),
            ),
          fieldDirty = !!f.transitions && fieldRosterDirty(world, p),
          fieldActive = !!f.transitions && (world.society.cases.some(c => c.campaign?.field && c.campaign.phase !== '结束') || world.industry.cities.some(c => c.warSites?.some(s => s.damage > 0 || s.repair !== undefined))),
          lineTowns = f.transitions ? linePeopleTowns(world, p) : [],
          payees = f.community ? botanicalPayees(world, p) : [],
          lineActive = !!f.transitions && world.towns.some(t => t.eco.lines?.some(l => !!l.crop ||
            l.person !== undefined || (l.school && l.school.stage !== '已归' && l.school.stage !== '待人'))),
          rosterStable =
            !fieldDirty && !labourShift &&
            ((p > 0 && p < 24 && (p < 16 || p === 21 || p === 23) && p !== 2) || (p === 2 && !world.trips.length && !world.society.missions?.length)),
          localSettlement = p >= 16 && p <= 20 && !labourShift && !fieldDirty,
          silent =
            !(f.urban && p === 6 && world.industry.cities.some(c => c.orders.at(-1)?.escrow)) &&
            !fieldActive && !lineActive && !lineTowns.length && !payees.length &&
            (!f.individual || (p !== 2 && !buildShift)) &&
            !(f.personal && (hasCarrierWork(world, p) || housingDue(world, p))) &&
            p > 0 &&
            p !== 8 &&
            p !== 12 &&
            (p < 16 || p > 20) &&
            p !== 22 &&
            p !== 24 &&
            !f.depot.length
        const beforeResidents = seasonDelta && f.personal && !rosterStable && !localSettlement &&
          (fieldDirty || p === 22 || p === 24) && world.towns.reduce((n,t)=>n+t.pop,0) >= 1000
          ? beforeRosterBeat(world) : undefined
        const partialRosters = localSettlement || (rosterStable && (lineTowns.length > 0 || payees.length > 0))
        const touched = partialRosters || beforeResidents ? new Set<number>() : undefined
        observeLineages(world,touched)
        try {
          advancePhase(world, p)
          if (p === 24 && world.tick < maxTick) advancePhase(world, 0)
        } finally {
          observeLineages(world)
        }
        if (world.map !== oldMap) break
        if (silent && world.nextId === before)
          send({
            id,
            type: 'beat',
            phase: f.phase,
            shipments: f.shipments,
            ...(f.individual ? { trips: world.trips, missions: world.society.missions } : {}),
          })
        else if (beforeResidents) {
          send({ id, type: 'residentBeat', incrementalClans: true, ...comparedRosterBeat(world, beforeResidents,touched) })
        } else if (seasonDelta && f.personal && (rosterStable || localSettlement)) {
          const current = world
          const fullRoster = (t: World['towns'][number]) =>
            (localSettlement && settlementPhase(current, t.id) === p) || lineTowns.includes(t.id)
          // Harvest pay changes the carrier's purse and town accounts. A full
          // census is only needed for a simultaneous settlement or factory shift.
          const edits: RosterEdit[][] = []
          for (const { town, id: person } of payees) {
            const t = current.towns[town]
            if (fullRoster(t)) continue
            const i = t.people.alive.findIndex(r => r.id === person)
            if (i >= 0) (edits[town] ??= []).push([i, t.people.alive[i]])
          }
          send({
            id,
            type: 'residentBeat',
            ...(edits.length ? { edits } : {}),
            incrementalClans: !!touched,
            state: packResidentBeat(
              current,
              partialRosters ? fullRoster : undefined,
              touched,
            ),
          })
        } else {
          const { map, ...state } = world
          send({ id, type: 'update', state })
        }
        return
      }
      case 'restore': {
        let saved: World | undefined
        if(command.sample && displayed && world) {
          try { saved=continueSample(world,command.data,progress) } catch { /* verify from seed */ }
        }
        if (command.snapshot) {
          try {
            const cached = unpackLocal(command.snapshot, (command.data as { digest: string }).digest)
            // A pre-2.13 continuous snapshot lacks public receipts. Rebuild
            // those from its verified history instead of showing empty sites.
            if (cached && (!cached.flow || command.snapshot.mapNotes)) saved = resumeLocal(command.data, cached)
          } catch {
            /* Invalid cache. Verify by replay. */
          }
        }
        world = saved ?? replay(command.data, undefined, progress)
        break
      }
      case 'recall':
        world = 'supply' in command
          ? recallSupply(command.data, command.supply, progress)
          : recallMoment(command.data, command.event, progress)
        break
      case 'rewind':
        if (!world && !command.data) throw Error('请先创建世界')
        world = replay(command.data ?? recipe(world!), command.tick, progress)
        break
      case 'act': {
        if (!world) throw Error('请先创建世界')
        const next = withCivicLog(structuredClone(world), civicLog(world))
        intervene(next, command.action)
        world = next
        if (brushes.includes(command.action.power)) break
        const { map, ...state } = world
        send({ id, type: 'update', state })
        return
      }
      case 'advance': {
        const n = command.count
        if (!world || !Number.isInteger(n) || n < 1 || n > maxTick - world.tick + Number(!!world.flow && world.flow.phase < 24))
          throw Error('最多推演至第 10,001 年春')
        const watched =
          command.until === 'person' ? watch(world, command.person ?? -1, command.family) : undefined
        if (watched && !watched.alive) throw Error('请选择仍在世的居民')
        // A compact deterministic rollback point avoids cloning every resident before each season.
        const checkpoint = recipe(world)
        try {
          const oldMap = world.map
          if (
            seasonDelta &&
            !world.flow &&
            !shifting(world) &&
            !command.until &&
            n === 1 &&
            world.setup.limit >= 1000
          ) {
            const start = seasonStart(world)
            step(world)
            const delta = packSeason(world, start)
            send(
              { id, type: 'season', delta },
              delta.towns.map((t) => t.rows.buffer),
            )
            return
          }
          const departure = world.orbit.flights[0]?.id,
            trade = world.orbit.trade
          const eras = world.towns.map((t) => t.era),
            history = world.history.length
          const startTick = world.tick, startPhase = world.flow?.phase ?? 24
          for (let i = 0; i < n; i++) {
            const first = world.nextId
            if (command.until === 'macro' && command.macro && isSupply(command.macro.topic) && world.macro?.provision) {
              if (stepSupply(world,command.macro)) break
              if (n >= 80 && i % 20 === 0) progress(Math.floor((i * 100) / n))
              continue
            }
            step(world)
            if (command.until === 'civic' && nextCivic(world, command.civicTopic ?? '全部', startTick, startPhase)) break
            if (command.until === 'macro' && command.macro && nextMacro(world, command.macro, startTick, startPhase)) break
            if (command.until === 'ocean' && world.landUse?.some((e) => e.kind === '海贸')) break
            if (command.until === 'birth' && world.life?.births.some((b) => b.town < 16)) break
            if (
              command.until === 'elder' &&
              world.life?.deaths.some((d) => d.town < 16 && d.cause.includes('年老'))
            )
              break
            if (watched && change(watched, watch(world, watched.id, command.family))) break
            if (command.until === 'starship' && world.orbit.flights.length) break
            if (command.until === 'starvote' && world.orbit.poll?.tick === world.tick) break
            if (command.until === 'dawn' && !world.orbit.flights.some((f) => f.id === departure)) break
            if (command.until === 'startrade' && world.orbit.trade > trade) break
            if (command.until === 'trip' && world.trips.some((r) => r.id >= first)) break
            if (command.until === 'sea' && world.trips.some((r) => r.mode === '渡海')) break
            if (command.until === 'vote' && world.polls.at(-1)?.tick === world.tick) break
            if (command.until === 'era' && world.towns.some((t, j) => t.era > (eras[j] ?? (eras[j] = t.era))))
              break
            if (command.until === 'frontier' && world.towns.length > eras.length) break
            if (command.until === 'move' && world.moves.at(-1)?.tick === world.tick) break
            if (command.until === 'nation' || command.until === 'split') {
              const kinds =
                command.until === 'split' ? ['分裂'] : ['建国', '扩张', '分裂', '迁都', '废城', '复居']
              if (world.history.slice(history).some((e) => e.tick === world!.tick && kinds.includes(e.kind)))
                break
            }
            if (command.until === 'milestone' && world.history.length > history) break
            if (n >= 80 && i % 40 === 0) progress(Math.floor((i * 100) / n))
          }
          if (world.map !== oldMap) break
          const { map, ...state } = world
          send({ id, type: 'update', state })
          return
        } catch (e) {
          world = replay(checkpoint, checkpoint.tick)
          throw e
        }
      }
      default:
        throw Error('未知请求')
    }
    send({ id, type: 'world', world })
  } catch (e) {
    if (command.type !== 'advance') world = previous
    send({ id, type: 'error', message: e instanceof Error ? e.message : '模拟失败' })
  }
}
