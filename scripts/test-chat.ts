// Checks the on-device starter answers and what leaves the device.
// Usage: npx tsx scripts/test-chat.ts
import assert from 'node:assert/strict'
import { STARTERS, buildContext, localAnswer, modelHistory, type ChatData } from '../src/utils/chat'

const now = new Date(2027, 0, 10, 12)
const expense = (amount: number, date: Date, category_id: string | null) => ({
  id: String(amount), user_id: 'u', amount, category_id, note: 'SECRET-NOTE',
  expense_date: date.toISOString(), payment_mode: 'cash' as const, created_at: '',
})
const data: ChatData = {
  expenses: [
    expense(0.1, new Date(2027, 0, 1, 0, 5), 'f'), // just after local midnight: this month
    expense(0.2, new Date(2027, 0, 5), 'f'),
    expense(500, new Date(2026, 11, 31, 23, 55), 't'), // last month, within 30 days
    expense(9000, new Date(2026, 10, 1), 'f'),
  ],
  categories: ['Food', 'Travel'].map((name) => ({ id: name[0].toLowerCase(), name, user_id: 'u', color: '', icon: '', created_at: '' })),
  budget: { id: 'b', user_id: 'u', month: '2027-01', total_budget: 1000, created_at: '' },
  categoryBudgets: [{ id: 'c', user_id: 'u', category_id: 'f', month: '2027-01', budget_amount: 0.2, created_at: '' }],
  people: [
    { key: 'a', name: 'SECRET-NAME', net: 250, bills: [{ billId: '1', title: 'SECRET-TITLE', trip: null, net: 250, from_id: 'x', to_id: 'y' }] },
    { key: 'b', name: 'Other', net: -40, bills: [] },
  ],
}
const ask = (i: number, d = data) => localAnswer(STARTERS[i], d, now)!

assert.match(ask(0), /₹0\.30 in January 2027, across 2 expenses/)
assert.match(ask(1), /Travel, ₹500\.00/)
assert.match(ask(2), /^Yes[\s\S]*₹999\.70 left[\s\S]*₹322\.58[\s\S]*Food: over by ₹0\.10/)
assert.match(ask(2, { ...data, budget: null }), /No monthly budget/)
assert.match(ask(3), /₹250\.00 in total:\nSECRET-NAME: ₹250\.00$/)
assert.equal(localAnswer('anything else', data, now), null)

const safe = buildContext(data, false, now)
assert.doesNotMatch(safe, /SECRET|Other/)
assert.match(safe, /Person 1: 250/)
assert.match(buildContext(data, true, now), /SECRET-NAME[\s\S]*SECRET-TITLE[\s\S]*SECRET-NOTE/)

const history = [
  { role: 'assistant' as const, content: 'local', local: true },
  { role: 'assistant' as const, content: 'failed', error: true },
  { role: 'assistant' as const, content: 'named', private: true },
  { role: 'user' as const, content: 'hi' },
]
assert.deepEqual(modelHistory(history, false), [{ role: 'user', content: 'hi' }])
assert.equal(modelHistory(history, true).length, 2)

assert.equal(localAnswer('how much did i spend this month', data, now), ask(0))
assert.match(safe, /Current month total .calculated.: 0\.3/)
console.log('chat: all checks passed')
