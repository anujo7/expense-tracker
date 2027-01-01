import type { SplitItem, SplitPerson, SplitBalance, Settlement, SplitPayment, SplitBill } from '../types'

// All math here is done in integer paise to avoid floating point drift, then
// converted back to rupees at the edges.

export function allocate(total: number, weights: number[]): number[] {
  if (weights.length === 0) return []

  const sum = weights.reduce((a, b) => a + b, 0)
  const w = sum > 0 ? weights : weights.map(() => 1)
  const W = sum > 0 ? sum : weights.length

  const bases = w.map((wi) => Math.floor((total * wi) / W))
  const remainders = w.map((wi, i) => ({ i, frac: (total * wi) / W - bases[i] }))
  let rem = total - bases.reduce((a, b) => a + b, 0)

  remainders.sort((a, b) => b.frac - a.frac || a.i - b.i)
  const shares = [...bases]
  for (let k = 0; k < remainders.length && rem > 0; k++, rem--) {
    shares[remainders[k].i]++
  }
  return shares
}

export function itemShares(item: SplitItem): Record<string, number> {
  const total = Math.round(item.amount * 100)
  const participants = [...new Set(item.participant_ids)]

  if (participants.length === 0) {
    return item.payer_id ? { [item.payer_id]: total } : {}
  }

  const weights =
    item.mode === 'exact'
      ? participants.map((id) => Math.max(0, Math.round((item.exact[id] ?? 0) * 100)))
      : participants.map(() => 1)

  const shares = allocate(total, weights)
  const result: Record<string, number> = {}
  participants.forEach((id, i) => {
    result[id] = shares[i]
  })
  return result
}

export function billTotal(items: SplitItem[]): number {
  return items.reduce((sum, item) => sum + item.amount, 0)
}

export function billBalances(people: SplitPerson[], items: SplitItem[]): SplitBalance[] {
  const paid: Record<string, number> = {}
  const owed: Record<string, number> = {}
  for (const p of people) {
    paid[p.id] = 0
    owed[p.id] = 0
  }

  for (const item of items) {
    const totalPaise = Math.round(item.amount * 100)
    if (item.payer_id in paid) paid[item.payer_id] += totalPaise

    const shares = itemShares(item)
    for (const [personId, share] of Object.entries(shares)) {
      if (personId in owed) owed[personId] += share
    }
  }

  return people.map((p) => ({
    person_id: p.id,
    paid: paid[p.id] / 100,
    owed: owed[p.id] / 100,
    net: (paid[p.id] - owed[p.id]) / 100,
  }))
}

export function settle(balances: SplitBalance[], payments: SplitPayment[] = []): Settlement[] {
  const debtors = balances
    .filter((b) => b.net < 0)
    .map((b) => ({ id: b.person_id, amount: -Math.round(b.net * 100) }))
    .sort((a, b) => b.amount - a.amount)
  const creditors = balances
    .filter((b) => b.net > 0)
    .map((b) => ({ id: b.person_id, amount: Math.round(b.net * 100) }))
    .sort((a, b) => b.amount - a.amount)

  // Money already handed over, in paise, keyed by "from>to".
  const settledPaise: Record<string, number> = {}
  for (const p of payments) {
    const key = `${p.from_id}>${p.to_id}`
    settledPaise[key] = (settledPaise[key] || 0) + Math.round(p.amount * 100)
  }

  const settlements: Settlement[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]
    const creditor = creditors[j]
    const amount = Math.min(debtor.amount, creditor.amount)

    if (amount >= 1) {
      const key = `${debtor.id}>${creditor.id}`
      // Clamped at 0: a correction can push the running total negative.
      const paid = Math.max(0, Math.min(settledPaise[key] || 0, amount))
      settledPaise[key] = (settledPaise[key] || 0) - paid
      settlements.push({
        from_id: debtor.id,
        to_id: creditor.id,
        amount: amount / 100,
        paid: paid / 100,
        remaining: (amount - paid) / 100,
      })
    }

    debtor.amount -= amount
    creditor.amount -= amount
    if (debtor.amount === 0) i++
    if (creditor.amount === 0) j++
  }

  return settlements
}

// One person's standing in a bill, after payments: what they still owe out of
// their share, and what is still coming back to them.
export function personPosition(settlements: Settlement[], personId: string) {
  const sum = (xs: Settlement[], key: 'amount' | 'paid' | 'remaining') =>
    xs.reduce((a, s) => a + s[key], 0)
  const owes = settlements.filter((s) => s.from_id === personId)
  const owed = settlements.filter((s) => s.to_id === personId)

  return {
    owes: sum(owes, 'amount'),
    paid: sum(owes, 'paid'),
    remaining: sum(owes, 'remaining'),
    getsBack: sum(owed, 'amount'),
    received: sum(owed, 'paid'),
    toReceive: sum(owed, 'remaining'),
  }
}

// Which person in this bill is the signed-in user, matched on email.
export function findSelf(people: SplitPerson[], email?: string | null): SplitPerson | undefined {
  if (!email) return undefined
  const target = email.trim().toLowerCase()
  return people.find((p) => p.email?.trim().toLowerCase() === target)
}

export interface MyPosition {
  share: number      // what this bill costs you
  fronted: number    // what you paid out for the bill itself
  owes: number       // your side of the settlements, before payments
  paid: number       // settled so far
  remaining: number  // still to pay
  getsBack: number
  received: number
  toReceive: number  // still coming back to you
}

const ZERO: MyPosition = {
  share: 0, fronted: 0, owes: 0, paid: 0, remaining: 0, getsBack: 0, received: 0, toReceive: 0,
}

// Your standing on one bill, or null when you are not on it.
export function myBillPosition(bill: SplitBill, email?: string | null): MyPosition | null {
  const self = findSelf(bill.people, email)
  if (!self) return null

  const balances = billBalances(bill.people, bill.items)
  const mine = balances.find((b) => b.person_id === self.id)
  return {
    ...personPosition(settle(balances, bill.payments ?? []), self.id),
    share: mine?.owed ?? 0,
    fronted: mine?.paid ?? 0,
  }
}

// Same, summed across bills — the whole list, or one trip's worth.
export function myTotalPosition(bills: SplitBill[], email?: string | null): MyPosition {
  return bills.reduce<MyPosition>((acc, bill) => {
    const pos = myBillPosition(bill, email)
    if (!pos) return acc
    return {
      share: acc.share + pos.share,
      fronted: acc.fronted + pos.fronted,
      owes: acc.owes + pos.owes,
      paid: acc.paid + pos.paid,
      remaining: acc.remaining + pos.remaining,
      getsBack: acc.getsBack + pos.getsBack,
      received: acc.received + pos.received,
      toReceive: acc.toReceive + pos.toReceive,
    }
  }, ZERO)
}

// What to append for a payment of `typed` against a debt of `max`, when
// `already` has been paid: clamped into [0, max], then expressed as the delta
// off what stands — so editing a settle-up down posts a negative correction.
export function paymentDelta(typed: string, max: number, already = 0): number {
  const value = Math.max(0, Math.min(parseFloat(typed) || 0, max))
  return value - already
}

// An undone or reduced payment has to come back out of the expenses it created.
// Takes `amount` off `rows` (newest first): null means delete that expense.
export function reduceExpenses(rows: { id: string; amount: number }[], amount: number): { id: string; amount: number | null }[] {
  let left = Math.round(amount * 100)
  const changes: { id: string; amount: number | null }[] = []
  for (const row of rows) {
    if (left <= 0) break
    const paise = Math.round(row.amount * 100)
    const take = Math.min(left, paise)
    left -= take
    changes.push({ id: row.id, amount: take === paise ? null : (paise - take) / 100 })
  }
  return changes
}

// People are matched across bills by email, or name when they have none,
// because person ids are only unique within a bill.
const keyOf = (p: SplitPerson) => p.email?.trim().toLowerCase() || p.name.trim().toLowerCase()

export interface PersonBillShare {
  billId: string
  title: string
  trip: string | null
  net: number      // signed like PersonTotal.net
  from_id: string  // ids as they are in that bill, so a payment can be posted
  to_id: string
}

export interface PersonTotal {
  key: string
  name: string
  net: number  // > 0 they still owe you, < 0 you still owe them
  bills: PersonBillShare[]
}

// What is still unsettled between you and each other person, across bills,
// with the per-bill breakdown behind each total.
export function myPeopleTotals(bills: SplitBill[], email?: string | null): PersonTotal[] {
  const byPerson = new Map<string, { name: string; paise: number; bills: PersonBillShare[] }>()

  for (const bill of bills) {
    const self = findSelf(bill.people, email)
    if (!self) continue

    for (const s of settle(billBalances(bill.people, bill.items), bill.payments ?? [])) {
      const theyOweMe = s.to_id === self.id
      if (!theyOweMe && s.from_id !== self.id) continue
      if (s.remaining < 0.005) continue

      const other = bill.people.find((p) => p.id === (theyOweMe ? s.from_id : s.to_id))
      if (!other) continue

      const key = keyOf(other)
      const entry = byPerson.get(key) ?? { name: other.name, paise: 0, bills: [] }
      const paise = Math.round(s.remaining * 100) * (theyOweMe ? 1 : -1)
      entry.paise += paise
      entry.bills.push({
        billId: bill.id,
        title: bill.title,
        trip: bill.trip,
        net: paise / 100,
        from_id: s.from_id,
        to_id: s.to_id,
      })
      byPerson.set(key, entry)
    }
  }

  return [...byPerson]
    .map(([key, v]) => ({ key, name: v.name, net: v.paise / 100, bills: v.bills }))
    .filter((p) => p.bills.length > 0)
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
}

// Spread one lump sum over the open tabs that run the same way as the total,
// oldest first. Tabs running the other way are untouched, so the total drops by
// exactly `amount`. Bills arrive newest first, hence the reverse.
export function spreadPayment(person: PersonTotal, amount: number): PersonBillShare[] {
  const sign = Math.sign(person.net)
  let left = Math.min(Math.round(amount * 100), Math.round(Math.abs(person.net) * 100))
  const parts: PersonBillShare[] = []
  for (const tab of [...person.bills].reverse()) {
    if (left <= 0) break
    if (Math.sign(tab.net) !== sign) continue
    const paise = Math.min(left, Math.round(Math.abs(tab.net) * 100))
    left -= paise
    parts.push({ ...tab, net: (sign * paise) / 100 })
  }
  return parts
}

export interface PaymentDay {
  date: string
  iPaid: boolean
  amount: number  // negative when a correction outweighs that day's payments
  titles: string[]
}

// Money handed over between you and one person, newest first.
// ponytail: grouped per day and direction, which folds a lump sum back into one
// row and cancels same-day undos; store a batch id on payments if two separate
// payments on one day ever need their own rows.
export function paymentHistory(bills: SplitBill[], email: string | null | undefined, key: string): PaymentDay[] {
  const days = new Map<string, { date: string; iPaid: boolean; byBill: Map<string, { title: string; paise: number }> }>()

  for (const bill of bills) {
    const self = findSelf(bill.people, email)
    const other = bill.people.find(p => p.id !== self?.id && keyOf(p) === key)
    if (!self || !other) continue

    for (const p of bill.payments ?? []) {
      const iPaid = p.from_id === self.id && p.to_id === other.id
      if (!iPaid && !(p.from_id === other.id && p.to_id === self.id)) continue
      const dayKey = `${p.paid_on}|${iPaid}`
      const day = days.get(dayKey) ?? { date: p.paid_on, iPaid, byBill: new Map() }
      const entry = day.byBill.get(bill.id) ?? { title: bill.title, paise: 0 }
      entry.paise += Math.round(p.amount * 100)
      day.byBill.set(bill.id, entry)
      days.set(dayKey, day)
    }
  }

  return [...days.values()]
    .map(({ date, iPaid, byBill }) => {
      const kept = [...byBill.values()].filter(b => b.paise !== 0)
      return { date, iPaid, amount: kept.reduce((a, b) => a + b.paise, 0) / 100, titles: kept.map(b => b.title) }
    })
    .filter(d => d.titles.length > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
}
