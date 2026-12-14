import founding from '../scenarios/2.12/01-云汀筑街.json'
import riverMarket from '../scenarios/2.12/02-河岸市集与码头.json'
import direct from '../scenarios/2.12/03-青岚直送.json'
import diversion from '../scenarios/2.12/04-青岚封路绕行.json'
import centenary from '../scenarios/2.12/05-百年云汀.json'
import river from '../scenarios/2.11/01-使者备筏渡河.json'
import terrace from '../scenarios/2.11/02-梯田春耕与秋收.json'
import plough from '../scenarios/2.11/03-工人改装铁犁.json'
import muster from '../scenarios/2.9/01-边境整队与出征.json'
import city from '../scenarios/2.9/02-城内交接与建筑受损.json'
import retreat from '../scenarios/2.9/06-会战与撤军.json'
import agriculture from '../scenarios/2.9/03-云汀初学耕作.json'
import harvest from '../scenarios/2.9/04-云汀梯田首茬.json'
import assembly from '../scenarios/2.9/07-首台机体从装配到验收.json'
import recycling from '../scenarios/2.9/05-工艺转产与弃渣复用.json'

// These are exported seed-and-action histories. The ordinary save reader
// reconstructs them exactly as it does a player's imported world.
export const urbanExamples = {
  云汀筑街: founding,
  河岸市集与码头: riverMarket,
  青岚直送: direct,
  青岚封路绕行: diversion,
  百年云汀: centenary,
}
export function urbanView(label: string) {
  if (!Object.hasOwn(urbanExamples, label)) return
  return {
    town: label.includes('云汀') ? 0 : 2,
    mode: label.startsWith('青岚') ? '货路' as const : '街景' as const,
  }
}

export const seasonExamples = { 使者备筏渡河: river, 梯田春耕与秋收: terrace, 工人改装铁犁: plough }

export const liveExamples = {
  边境整队与出征: muster,
  城内争夺与易帜: city,
  会战与撤军: retreat,
  云汀初学耕作: agriculture,
  云汀梯田首茬: harvest,
  工艺转产与弃渣复用: recycling,
  首台机体从装配到验收: assembly,
}


// File names are the menu labels. The prefix also groups the observation sites.
const communityFiles = import.meta.glob('../scenarios/2.10/*.json', { eager: true, import: 'default' })
export const communityExamples: Record<string, unknown> = {}
export const communitySceneNumbers: Record<string, number> = {}
for (const [path, data] of Object.entries(communityFiles).sort(([a], [b]) => a.localeCompare(b))) {
  const match = path.match(/(\d+)-([^/]+)\.json$/)
  if (!match) throw Error('场景文件需要数字序号和名称：' + path)
  const [, order, name] = match
  communityExamples[name] = data
  communitySceneNumbers[name] = Number(order)
}
