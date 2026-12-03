import { it, expect } from 'vitest'
import { connection } from './diplomacy'
import { create } from '../core'
it('distinguishes active treaties, trade direction and expired records', () => {
  const [a, b] = create().towns
  expect(connection(a, b, 7)).toBeUndefined()
  a.polity.contacts[b.id] = 1
  b.eco.deals.push({ partner: a.id, id: 10, price: 2, good: '木材', quantity: -3, tick: 5, woven: false })
  expect(connection(a, b, 7)).toEqual({ kind: 'contact', direction: -1 })
  a.polity.relations[b.id] = 60
  expect(connection(a, b, 9)).toEqual({ kind: 'allied', direction: 0 })
  a.polity.partner = b.id
  expect(connection(a, b, 7)?.kind).toBe('federal')
  a.polity.partner = -1
  a.polity.relations[b.id] = -51
  expect(connection(a, b, 7)).toEqual({ kind: 'embargo', direction: 0 })
  b.pop = 0
  expect(connection(a, b, 7)).toBeUndefined()
})
