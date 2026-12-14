import { hash } from './random'
import type { Setup, Power, Action, World } from './types'
export const defaults: Setup = { limit: 1000, start: 100, climate: '温和', magic: true, faith: false }
export const costs: Record<Power, number> = {
  启用粮矿演变: 0,
  启用全境演变: 0,
  启用进程: 0,
  启用城防与师徒采运: 0,
  启用街巷生长: 0,
  启用四季与舟运生产: 0,
  启用战役与工艺转型: 0,
  启用排队与补运: 0,
  启用个人交货与建村: 0,
  启用居民行动: 0,
  启用连续世界: 0,
  启用现场: 0,
  结盟: 3,
  解盟: 3,
  援粮: 10,
  暂缓收货: 0,
  恢复收货: 0,
  阻路: 8,
  修路: 4,
  断源: 12,
  复育: 14,
  隔离: 8,
  连通: 4,
  争端: 5,
  接济: 2,
  召集城防: 3,
  断交: 3,
  和谈: 5,
  磁暴: 9,
  复电: 5,
  封航: 5,
  通航: 3,
  赐粮: 10,
  祈雨: 16,
  放鹿: 12,
  引狼: 12,
  净化: 22,
  干旱: 20,
  繁荣: 25,
  迁入: 15,
  疫病: 30,
  矿脉: 20,
  灵泉: 20,
  植林: 8,
  开垦: 8,
  造山: 15,
  造陆: 15,
  水域: 15,
  相助: 0,
  结友: 0,
  切磋: 0,
  指派: 0,
}
export const names = [
  '云汀',
  '望舒',
  '青岚',
  '鹿鸣',
  '栖霞',
  '松风',
  '临渊',
  '竹溪',
  '星野',
  '迟川',
  '白露',
  '扶桑',
  '清晖',
  '墨泉',
  '枫桥',
  '沧浪',
]
export const maxTick = 40000
export const maxActions = 10000
export const brushes: Power[] = ['植林', '开垦', '造陆', '造山', '水域']
export function parseOrder(text: string): Action {
  const clean = text
    .trim()
    .replace(/[，。！\s]/g, '')
    .replace(/^(请)?(在|给|让|向)?/, '')
  const town = names.findIndex((name) => clean.startsWith(name))
  if (town < 0) throw Error('请以聚落名开头，例如「给云汀赐粮」')
  const verb = clean.slice(names[town].length)
  const words: Record<string, Power> = {
    丰收: '繁荣',
    下雨: '繁荣',
    降雨: '繁荣',
    种树: '植林',
    植树: '植林',
    旱灾: '干旱',
    送粮: '赐粮',
    瘟疫: '疫病',
    移民: '迁入',
  }
  const power = Object.hasOwn(words, verb) ? words[verb] : (verb as Power)
  if (power === '援粮') throw Error('请点地图上的队伍，再点援粮')
  if (!Object.hasOwn(costs, power) || costs[power] === 0) throw Error('未知指令，请使用聚落名和下列神迹名')
  return { town, power }
}
export function summary(w: World) {
  return w.towns.map((t) => ({
    id: t.id,
    x: t.x,
    y: t.y,
    founded: t.founded,
    nation: t.polity.nation,
    pop: t.pop,
    food: t.food,
    era: t.era,
    machines: t.machines,
    system: t.polity.system,
    cash: t.eco.cash,
    loyalty: t.polity.loyalty,
    departures: t.departures,
    arrivals: t.arrivals,
    water: t.eco.nature.water,
    pollution: t.eco.nature.pollution,
    bank: t.people.bank,
  }))
}
export function recipe(w: World) {
  return {
    version: w.version,
    ...(w.source ? { source: w.source } : {}),
    seed: w.seed,
    tick: w.tick,
    ...(w.flow && w.flow.phase !== 24 ? { phase: w.flow.phase } : {}),
    setup: w.setup,
    actions: w.actions,
    check: [w.rng, w.nextId],
    summary: summary(w),
  }
}
export function encode(w: World) {
  return { ...recipe(w), actions: w.actions.slice(), digest: hash(JSON.stringify(w)).toString(16) }
}
export type RecordFile = ReturnType<typeof encode>
