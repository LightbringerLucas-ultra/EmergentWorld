import { fund, paid, personal } from './lifeEvents'
import type { Job, Town, World } from './types'
import type { People, Person } from './people'

// Copper is a closed, integer currency, unrelated to the towns' gold balance.
export const issuance = 640
export const reasons = [
  '创村分配',
  '迁入安置',
  '生育赠与',
  '继承',
  '有偿休整',
  '交付报酬',
  '公共分摊',
  '亲友支援',
  '购药',
  '学费',
  '相助',
  '互济补贴',
  '旧档折算',
  '街区建造',
  '工坊入股',
  '工坊计件',
  '股东分配',
  '工艺计件',
  '采运计件',
]
export const pay: Record<Job, number> = { 采集: 3, 生产: 4, 研究: 3, 贸易: 5, 守护: 3 }
export const dose = 3
export function blankBudget() {
  return {
    tick: -1,
    before: 0,
    after: 0,
    due: 0,
    paid: 0,
    supported: 0,
    bought: 0,
    tuition: 0,
    dues: 0,
    relief: 0,
    grant: 0,
    donor: -1,
  }
}
export function sumGold(w: World) {
  return (
    w.towns.reduce((n, t) => n + t.eco.cash, w.orbit?.colony?.eco.cash ?? 0) +
    w.trips.reduce((n, r) => n + r.cash, 0) +
    (w.flow?.shipments.reduce((n, s) => n + s.escrow, 0) ?? 0) +
    (w.orbit?.flights.reduce((n, f) => n + f.cash, 0) ?? 0)
  )
}
export function sumMoney(w: World) {
  let sum = 0
  for (const t of w.towns) {
    sum += t.people.bank
    for (const p of t.people.alive) sum += p.wealth
  }
  for (const r of w.trips) {
    sum += r.bank
    for (const p of r.people) sum += p.wealth
  }
  for (const city of w.industry?.cities ?? []) {
    sum += city.bank + (city.firm?.cash ?? 0)
    for (const o of city.orders) sum += o.escrow
  }
  const colony = w.orbit?.colony
  if (colony) {
    sum += colony.people.bank
    for (const p of colony.people.alive) sum += p.wealth
  }
  for (const r of w.orbit?.flights ?? []) {
    sum += r.bank
    for (const p of r.people) sum += p.wealth
  }
  return sum
}

// Each posting is [season, signed amount, counterparty, reason].
// Negative counterparty IDs identify village funds, -1 being village zero.
function post(p: Person, tick: number, delta: number, other: number, reason: number) {
  p.wealth += delta
  if (delta > 0) p.earned += delta
  else p.spent -= delta
  const book = p.journal
  if (book.length === 20) {
    for (let i = 4; i < 20; i++) book[i - 4] = book[i]
    book.length = 16
  }
  book.push(tick, delta, other, reason)
}

// Null on either side denotes this town's copper fund. Never round, create
// money, or silently turn a rejected payment into a negative balance.
export function transfer(
  w: World,
  t: Town,
  from: Person | null,
  to: Person | null,
  amount: number,
  reason: number,
  pool: People = t.people,
  firmId?: number, // Public ledger clears this payment on behalf of this firm.
) {
  if (!amount) return
  if (!Number.isSafeInteger(amount) || amount < 0 || from === to || amount > (from ? from.wealth : pool.bank))
    throw Error('铜币转账金额无效')
  if (from) post(from, w.tick, -amount, to?.id ?? -1 - t.id, reason)
  else pool.bank -= amount
  if (to) post(to, w.tick, amount, from?.id ?? -1 - t.id, reason)
  else pool.bank += amount
  if (w.living) personal(w, t, from, to, amount, reason, reasons[reason], firmId)
}

// Compact bequests are local to avoid scanning entire worlds on every death.
export function bequest(w: World, t: Town, p: Person, locals: Map<number, Person>) {
  const heir =
    locals.get(p.grownChild) ?? locals.get(p.coParent) ?? locals.get(p.mother) ?? locals.get(p.father)
  transfer(w, t, p, heir ?? null, p.wealth, 3)
}

export function annualBudget(w: World, t: Town, kin: Map<number, Person>) {
  const pool = t.people,
    all = pool.alive,
    b = (pool.budget = blankBudget()),
    n = all.length
  b.tick = w.tick
  b.before = pool.bank
  const peers: Partial<Record<Job, Person[]>> = {}
  const mutual = t.polity?.council?.policy === '邻里互济'
  // Assess contributions before payroll. A delivery earns a share of the
  // available wage pool, not a debt to be settled with newly minted coins.
  for (const p of all) {
    b.due += p.claim
    const levy = Math.max(0, Math.floor((p.wealth - 12) / 10))
    if (levy) {
      transfer(w, t, p, null, levy, 6)
      b.dues += levy
    }
    if (p.age >= 64 && p.skill >= 24) (peers[p.job] ??= []).push(p)
  }
  if (t.id !== 16 && t.polity && pool.bank < b.due) {
    let donor: Town | undefined,
      spare = 0
    for (const other of w.towns) {
      if (!other.pop || other.id === t.id || other.polity.nation !== t.polity.nation) continue
      const free = other.people.bank - 20 * other.pop
      if (free > spare) {
        donor = other
        spare = free
      }
    }
    if (donor) {
      b.donor = donor.id
      b.grant = Math.min(spare, b.due - pool.bank)
      donor.people.bank -= b.grant
      pool.bank += b.grant
      if (w.living) paid(w, fund(donor, '公账'), fund(t, '公账'), b.grant, '铜', '国内民生拨款')
    }
  }
  const available = Math.min(pool.bank, b.due)
  const year = Math.floor(w.tick / 4),
    start = year % Math.max(1, n)
  let due = 0
  for (let i = 0; i < n; i++) {
    const p = all[(i + start) % n]
    if (!p.claim) continue
    due += p.claim
    const amount = Math.floor((due * available) / b.due) - b.paid
    if (amount) transfer(w, t, null, p, amount, 5)
    b.paid += amount
    p.claim = 0
  }
  // Private transfers precede care. Rotate access to scarce herbs and lessons.
  const used: Partial<Record<Job, number>> = {}
  for (let i = 0; i < n; i++) {
    const p = all[(i + start) % n]
    if (p.wealth < 4) {
      const household = [p.mother, p.father, p.grownChild, p.coParent, p.friend]
      let donor: Person | undefined
      for (const id of household) {
        if (!id) continue
        const q = kin.get(id)
        if (q && q.age >= 64 && q.wealth >= 12 && (!donor || q.wealth > donor.wealth)) donor = q
      }
      if (donor) {
        const gift = 4 - p.wealth
        transfer(w, t, donor, p, gift, 7)
        b.supported += gift
      } else if (mutual && pool.bank > 0 && (p.health < 85 || p.age < 64 || p.hunger > 0)) {
        const grant = Math.min(4 - p.wealth, pool.bank)
        transfer(w, t, null, p, grant, 11)
        b.relief += grant
      }
    }
    // Emergency care raises health by 12 from at most 55. Only patients
    // ABOVE 67 can buy a dose, so no resident consumes two doses in a season.
    if (p.health > 67 && p.health <= 88 && p.wealth >= dose && t.eco.stock.草药 > 0) {
      transfer(w, t, p, null, dose, 8)
      t.eco.stock.草药--
      p.health += 12
      b.bought += dose
    }
    if (p.age < 64 || p.wealth < 10 || p.skill >= 22 || p.traits[2] < 42) continue
    const teachers = peers[p.job],
      index = used[p.job] ?? 0
    if (!teachers || index >= teachers.length) continue
    const mentor = teachers[(index + year) % teachers.length]
    used[p.job] = index + 1
    transfer(w, t, p, mentor, 3, 9)
    p.skill += 2
    b.tuition += 3
  }
  b.after = pool.bank
}

// Allocate one uninterrupted segment of the fixed money supply per town.
// Difference-of-floors preserves every coin even with very uneven populations.
export function upgradeAccounts(w: World, t: Town) {
  const total = w.setup.start * issuance
  const living = w.towns.reduce((s, v) => s + v.pop, 0)
  const weight = living || w.towns.length
  const offset = living ? w.towns.slice(0, t.id).reduce((s, v) => s + v.pop, 0) : t.id
  const end = offset + (living ? t.pop : 1)
  const pool = t.people
  pool.bank = Math.floor((total * end) / weight) - Math.floor((total * offset) / weight)
  pool.budget = blankBudget()
  const top = Math.min(100, Math.floor((total * 0.75) / weight))
  for (const p of pool.alive) {
    const share = Math.floor((p.wealth * top) / 100)
    p.wealth = p.claim = p.earned = p.spent = 0
    p.journal = []
    transfer(w, t, null, p, share, 12)
  }
}
