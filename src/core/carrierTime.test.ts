import { describe, expect, it } from 'vitest'
import { advancePhase, create, replay } from './index'
import { defaults, encode } from './rules'
import { advanceCarriers, hasCarrierWork } from './extraction'
import { stockAt } from './resources'
import { cityPlan, squared } from '../map/cityPlan'
import { citizenMotion } from '../map/citizenMotion'

const start = () => create('AURORA-01', { ...defaults, flow: true, personal: true })

describe('居民按自己的到达时刻交仓', () => {
  it('同一地块逐人扣料，交货、卸载和仓库位置对齐；每人只入账一次', () => {
    const w = start()
    advancePhase(w, 0)
    const task = w.landUse!.find((x) => x.town === 0 && x.kind === '伐木')!
    const town = w.towns[0],
      plan = cityPlan(w, town),
      crew = task.crew!
    const initial = stockAt(w, task.tile, '林木')!
    expect(crew.map((m) => [m.person, m.schedule!.pickup, m.schedule!.arrive])).toEqual([
      [768, 8, 12],
      [736, 5, 9],
      [704, 9, 13],
      [672, 8, 12],
    ])
    let received = 0
    for (let phase = 1; phase <= 16; phase++) {
      const deposited = crew.filter((m) => m.schedule!.arrive === phase)
      const pickedUp = crew.filter((m) => m.schedule!.pickup === phase)
      if (deposited.length || pickedUp.length) expect(hasCarrierWork(w, phase)).toBe(true)
      // Use only cargo transitions here so unrelated house/industry withdrawals cannot mask a double delivery.
      w.flow!.phase = phase
      advanceCarriers(w, phase)
      received += deposited.length
      expect(town.eco.stock.木材).toBe(received)
      expect(stockAt(w, task.tile, '林木')!.after).toBe(
        initial.after - crew.filter((m) => m.schedule!.pickup <= phase).length,
      )
      for (const m of crew) {
        const p = town.people.alive.find((p) => p.id === m.person)!
        const { pickup, arrive, home } = m.schedule!
        const pose = citizenMotion(w, town, plan, p, phase)
        expect(m.status).toBe(phase < pickup ? '待采' : phase < arrive ? '在途' : '已交')
        expect(pose.cargo?.[0].amount ?? 0).toBe(phase >= pickup && phase < arrive ? 1 : 0)
        if (phase === pickup)
          expect(Math.round(pose.x) + town.x + (Math.round(pose.y) + town.y) * w.map.width).toBe(task.tile)
        if (phase === arrive) {
          expect(pose.label).toBe('交货')
          expect(squared(pose, plan.hubs[10])).toBeLessThan(1.7)
          const previous = citizenMotion(w, town, plan, p, phase - 0.00001)
          expect(squared(pose, previous)).toBeLessThan(1e-7)
        }
        if (phase >= home) expect(pose).toMatchObject({ x: pose.home.x, y: pose.home.y })
      }
      advanceCarriers(w, phase)
      expect(town.eco.stock.木材).toBe(received)
    }
    expect(task.detail).toContain('已到仓 4 人')
  })

  it('缺席者不扣资源，仓满到货进栈房，重复处理不会增发库存', () => {
    const w = start()
    advancePhase(w, 0)
    const t = w.towns[0],
      x = w.landUse!.find((x) => x.town === 0 && x.kind === '伐木')!
    const first = x.crew!.find((m) => m.person === 736)!
    t.people.alive = t.people.alive.filter((p) => p.id !== first.person)
    t.eco.stock.木材 = 120
    for (let phase = 1; phase <= 16; phase++) {
      w.flow!.phase = phase
      advanceCarriers(w, phase)
      advanceCarriers(w, phase)
    }
    expect(first).toMatchObject({ status: '取消', cargo: [] })
    expect(stockAt(w, x.tile, '林木')!.taken).toBe(3)
    expect(x.amount).toBe(3)
    expect(t.eco.stock.木材).toBe(120)
    expect(w.flow!.depot.find((b) => b.town === 0 && b.good === '木材')!.quantity).toBe(3)
  })

  it('海鱼与猎物抵仓前不进粮仓，田地结算后仍保持每份食物只入账一次', () => {
    const w = start()
    // A lean opening season prompts hunting in addition to the normal fishing outings.
    for (const t of w.towns) t.food = 0
    advancePhase(w, 0)
    const hunts = w.landUse!.filter((x) => x.kind === '狩猎')
    expect(hunts.length).toBeGreaterThan(0)
    for (const x of hunts) for (const m of x.crew!) expect(m.cargo[0].amount % 3).toBe(0)
    const firstHerd = w.towns.map((t) => t.eco.animals)
    for (let phase = 1; phase <= 15; phase++) {
      advancePhase(w, phase)
      for (const t of w.towns) {
        const outings = w.landUse!.filter((x) => x.town === t.id && (x.kind === '狩猎' || x.kind === '捕鱼'))
        const food = outings
          .flatMap((x) => x.crew ?? [])
          .filter((m) => m.status === '已交')
          .flatMap((m) => m.cargo)
          .reduce((n, c) => n + c.amount, 0)
        const deer = outings
          .filter((x) => x.kind === '狩猎')
          .flatMap((x) => x.crew!)
          .filter((m) => m.status === '在途' || m.status === '已交')
          .flatMap((m) => m.cargo)
          .reduce((n, c) => n + c.amount / 3, 0)
        expect(t.eco.animals).toBe(firstHerd[t.id] - deer)
        const crops = phase < 12 ? 0 : Number(t.eco.foodNote.match(/田地产粮 (\d+)/)![1])
        expect(t.harvest).toBe(crops + food)
        expect(t.food).toBe(crops + food)
      }
    }
  })

  it('开季、分批到仓与收工时刻都可从保存的种子与动作重建', () => {
    const w = start()
    for (const phase of [0, 5, 9, 12, 13, 16, 22, 24]) {
      advancePhase(w, phase)
      const copy = replay(encode(w))
      expect(JSON.stringify(copy)).toBe(JSON.stringify(w))
    }
  })
})
