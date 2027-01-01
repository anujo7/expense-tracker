// Framework-free correctness check for src/utils/split.ts money math.
// Usage: npx tsx scripts/test-split-math.ts
import assert from 'node:assert/strict'
import { itemShares, billBalances, settle, personPosition, findSelf, myTotalPosition, myPeopleTotals, paymentDelta, spreadPayment, paymentHistory, reduceExpenses } from '../src/utils/split'
import type { SplitPerson, SplitItem, SplitPayment } from '../src/types'
import { appBaseUrl } from '../api/split-notify'

// 1. Equal ₹100 among 3
{
  const item: SplitItem = {
    id: 'i1',
    label: 'lunch',
    amount: 100,
    payer_id: 'a',
    mode: 'equal',
    participant_ids: ['a', 'b', 'c'],
    exact: {},
  }
  const shares = itemShares(item)
  const values = ['a', 'b', 'c'].map((id) => shares[id])
  assert.equal(values.reduce((a, b) => a + b, 0), 10000)
  assert.deepEqual(values, [3334, 3333, 3333])
}

// 2. Exact mode summing to total -> unchanged
{
  const item: SplitItem = {
    id: 'i2',
    label: 'dinner',
    amount: 120,
    payer_id: 'a',
    mode: 'exact',
    participant_ids: ['a', 'b'],
    exact: { a: 50, b: 70 },
  }
  const shares = itemShares(item)
  assert.equal(shares.a, 5000)
  assert.equal(shares.b, 7000)
}

// 3. Exact mode NOT summing to total -> shares still sum exactly
{
  const item: SplitItem = {
    id: 'i3',
    label: 'snacks',
    amount: 120,
    payer_id: 'a',
    mode: 'exact',
    participant_ids: ['a', 'b'],
    exact: { a: 50, b: 50 },
  }
  const shares = itemShares(item)
  assert.equal(shares.a + shares.b, 12000)
}

// 4. Empty participant_ids -> whole amount lands on payer
{
  const item: SplitItem = {
    id: 'i4',
    label: 'misc',
    amount: 45.5,
    payer_id: 'a',
    mode: 'equal',
    participant_ids: [],
    exact: {},
  }
  const shares = itemShares(item)
  assert.deepEqual(shares, { a: 4550 })
}

// 5. FUZZ with a seeded deterministic PRNG (mulberry32)
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rand = mulberry32(42)
const randInt = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1))

for (let iter = 0; iter < 200; iter++) {
  const peopleCount = randInt(1, 6)
  const people: SplitPerson[] = Array.from({ length: peopleCount }, (_, i) => ({
    id: `p${i}`,
    name: `Person ${i}`,
  }))

  const itemCount = randInt(1, 6)
  const items: SplitItem[] = Array.from({ length: itemCount }, (_, i) => {
    const amount = Math.round(rand() * 10000) / 100 // random 2dp amount up to ~100
    const payer = people[randInt(0, peopleCount - 1)]
    const mode = rand() < 0.5 ? 'equal' : 'exact'

    // random participant subset, including possibly empty
    const participant_ids = people.filter(() => rand() < 0.6).map((p) => p.id)

    const exact: Record<string, number> = {}
    if (mode === 'exact') {
      for (const id of participant_ids) {
        exact[id] = Math.round(rand() * amount * 100) / 100
      }
    }

    return {
      id: `item${iter}-${i}`,
      label: `item ${i}`,
      amount,
      payer_id: payer.id,
      mode,
      participant_ids,
      exact,
    } as SplitItem
  })

  // every item's shares sum to exactly Math.round(amount*100)
  for (const item of items) {
    const shares = itemShares(item)
    const sum = Object.values(shares).reduce((a, b) => a + b, 0)
    assert.equal(sum, Math.round(item.amount * 100), `iter ${iter} item ${item.id} shares mismatch`)
  }

  const balances = billBalances(people, items)
  const totalPaise = items.reduce((a, item) => a + Math.round(item.amount * 100), 0)
  const paidPaise = balances.reduce((a, b) => a + Math.round(b.paid * 100), 0)
  const owedPaise = balances.reduce((a, b) => a + Math.round(b.owed * 100), 0)
  assert.equal(paidPaise, totalPaise, `iter ${iter} paid != total`)
  assert.equal(owedPaise, totalPaise, `iter ${iter} owed != total`)

  const settlements = settle(balances)
  const settlementPaise = settlements.reduce((a, s) => a + Math.round(s.amount * 100), 0)
  const positiveNetsPaise = balances
    .filter((b) => b.net > 0)
    .reduce((a, b) => a + Math.round(b.net * 100), 0)
  assert.equal(settlementPaise, positiveNetsPaise, `iter ${iter} settlement sum mismatch`)

  // applying settlements to nets zeroes every person out
  const netsPaise: Record<string, number> = {}
  for (const b of balances) netsPaise[b.person_id] = Math.round(b.net * 100)
  for (const s of settlements) {
    const amt = Math.round(s.amount * 100)
    netsPaise[s.from_id] += amt
    netsPaise[s.to_id] -= amt
  }
  for (const b of balances) {
    assert.equal(netsPaise[b.person_id], 0, `iter ${iter} person ${b.person_id} not zeroed`)
  }
}

// 6. Regression: ₹0.05 split equally among 3 -> 5 paise total, no lost paise
{
  const item: SplitItem = {
    id: 'i6',
    label: 'tiny',
    amount: 0.05,
    payer_id: 'a',
    mode: 'equal',
    participant_ids: ['a', 'b', 'c'],
    exact: {},
  }
  const shares = itemShares(item)
  const sum = Object.values(shares).reduce((a, b) => a + b, 0)
  assert.equal(sum, 5)
}

// 7. Largest-remainder tie-break: uneven weights so fractional parts differ.
// ₹10.00 among a/b/c with exact weights 1/2/3 -> paise weights 100/200/300,
// W=600, raw shares 166.67/333.33/500.0, bases 166/333/500 (sum 999), rem=1.
// Largest fractional part is a's (0.667), so the odd paise goes to a.
{
  const item: SplitItem = {
    id: 'i7',
    label: 'remainder',
    amount: 10.0,
    payer_id: 'a',
    mode: 'exact',
    participant_ids: ['a', 'b', 'c'],
    exact: { a: 1, b: 2, c: 3 },
  }
  const shares = itemShares(item)
  assert.deepEqual(shares, { a: 167, b: 333, c: 500 })
}

console.log('split math OK')

// 8. Partial payments: A owes B ₹1000, has handed over ₹400 -> ₹600 left.
{
  const people = [
    { id: 'a', name: 'Anuj' },
    { id: 'b', name: 'Charchit' },
  ]
  const items: SplitItem[] = [
    { id: 'i8', label: 'dinner', amount: 2000, payer_id: 'b', mode: 'equal', participant_ids: ['a', 'b'], exact: {} },
  ]
  const balances = billBalances(people, items)
  const none = settle(balances)
  assert.deepEqual(none, [{ from_id: 'a', to_id: 'b', amount: 1000, paid: 0, remaining: 1000 }])

  const partial = settle(balances, [{ id: 'p1', from_id: 'a', to_id: 'b', amount: 400, paid_on: '2026-08-24' }])
  assert.deepEqual(partial, [{ from_id: 'a', to_id: 'b', amount: 1000, paid: 400, remaining: 600 }])

  // Overpayment never goes negative.
  const over = settle(balances, [{ id: 'p2', from_id: 'a', to_id: 'b', amount: 1500, paid_on: '2026-08-24' }])
  assert.deepEqual(over, [{ from_id: 'a', to_id: 'b', amount: 1000, paid: 1000, remaining: 0 }])

  // A payment in the wrong direction does not cancel the debt.
  const wrongWay = settle(balances, [{ id: 'p3', from_id: 'b', to_id: 'a', amount: 400, paid_on: '2026-08-24' }])
  assert.equal(wrongWay[0].remaining, 1000)
}

console.log('split payments OK')

// 9. Personal position: my ₹10,000 share, ₹8,000 handed over, ₹2,000 left.
{
  const people: SplitPerson[] = [
    { id: 'me', name: 'Anuj', email: 'Anuj@Example.com' },
    { id: 'c', name: 'Charchit', email: 'c@example.com' },
  ]
  const items: SplitItem[] = [
    { id: 'i9', label: 'trip', amount: 20000, payer_id: 'c', mode: 'equal', participant_ids: ['me', 'c'], exact: {} },
  ]
  const settlements = settle(billBalances(people, items), [
    { id: 'p1', from_id: 'me', to_id: 'c', amount: 8000, paid_on: '2026-08-24' },
  ])
  const mine = personPosition(settlements, 'me')
  assert.equal(mine.owes, 10000)
  assert.equal(mine.paid, 8000)
  assert.equal(mine.remaining, 2000)

  const theirs = personPosition(settlements, 'c')
  assert.equal(theirs.getsBack, 10000)
  assert.equal(theirs.toReceive, 2000)
  assert.equal(theirs.remaining, 0)

  // Self-match is case- and whitespace-insensitive, and absent email matches nobody.
  assert.equal(findSelf(people, ' anuj@example.com ')?.id, 'me')
  assert.equal(findSelf(people, 'nobody@example.com'), undefined)
  assert.equal(findSelf(people, undefined), undefined)
}

console.log('personal position OK')

// 10. The "Kasa in @ goa" case: ₹10,500 share, ₹9,800 handed over. Every figure
// the email and the app show must be ₹700 left — never the untouched ₹10,500.
{
  const people: SplitPerson[] = [
    { id: 'me', name: 'Anuj', email: 'anujparashar07@gmail.com' },
    { id: 'c', name: 'Charchit' },
  ]
  const items: SplitItem[] = [
    { id: 'i10', label: 'goa', amount: 42000, payer_id: 'c', mode: 'exact', participant_ids: ['me', 'c'], exact: { me: 10500, c: 31500 } },
  ]
  const balances = billBalances(people, items)
  const settlements = settle(balances, [
    { id: 'p1', from_id: 'me', to_id: 'c', amount: 9800, paid_on: '2026-08-19' },
  ])
  const me = personPosition(settlements, 'me')

  assert.equal(me.owes, 10500)   // the share itself is unchanged
  assert.equal(me.paid, 9800)
  assert.equal(me.remaining, 700) // what "You owe" must say
  assert.equal(balances.find(b => b.person_id === 'me')?.net, -10500) // raw balance still ignores payments...
  assert.notEqual(me.remaining, -(balances.find(b => b.person_id === 'me')?.net ?? 0)) // ...so never headline it
}

console.log('paid-down balance OK')

// 11. The "everything says settled" trap: an item nobody is split between is
// charged entirely to its payer, so every balance nets to zero. The editor now
// prevents saving one, but the math is pinned here so the behaviour is explicit.
{
  const people: SplitPerson[] = [
    { id: 'me', name: 'Anuj' },
    { id: 'c', name: 'Charchit' },
  ]
  const orphan: SplitItem = {
    id: 'i11', label: 'dinner', amount: 4000, payer_id: 'me', mode: 'equal', participant_ids: [], exact: {},
  }
  const balances = billBalances(people, [orphan])
  assert.deepEqual(balances.map(b => b.net), [0, 0])
  assert.deepEqual(settle(balances), []) // nothing to settle -> the UI reads "settled"

  // With participants set, the same item splits properly.
  const shared = { ...orphan, participant_ids: ['me', 'c'] }
  const fixed = settle(billBalances(people, [shared]))
  assert.deepEqual(fixed, [{ from_id: 'c', to_id: 'me', amount: 2000, paid: 0, remaining: 2000 }])
}

console.log('unsplit item trap OK')

// 12. Personal totals across bills, and per trip.
{
  const people: SplitPerson[] = [
    { id: 'me', name: 'Anuj', email: 'me@x.com' },
    { id: 'c', name: 'Charchit', email: 'c@x.com' },
  ]
  const bill = (id: string, trip: string | null, amount: number, payer: string, payments: SplitPayment[] = []) =>
    ({
      id, user_id: 'u', title: id, bill_date: '2026-08-01', trip, people, payments, created_at: '',
      items: [{ id: `${id}-i`, label: id, amount, payer_id: payer, mode: 'equal' as const, participant_ids: ['me', 'c'], exact: {} }],
    })

  // Goa: I owe 1000, already paid 400. Manali: Charchit owes me 500.
  const goa = bill('goa1', 'Goa', 2000, 'c', [{ id: 'p', from_id: 'me', to_id: 'c', amount: 400, paid_on: '2026-08-02' }])
  const manali = bill('man1', 'Manali', 1000, 'me')
  const loose = bill('loose', null, 600, 'c')

  const all = myTotalPosition([goa, manali, loose], 'ME@x.com')
  assert.equal(all.share, 1000 + 500 + 300)  // my slice of every bill
  assert.equal(all.remaining, 600 + 300)     // goa 1000-400, loose 300
  assert.equal(all.toReceive, 500)           // manali
  assert.equal(all.paid, 400)

  // Per trip, the same helper over a filtered list.
  const goaOnly = myTotalPosition([goa], 'me@x.com')
  assert.equal(goaOnly.share, 1000)
  assert.equal(goaOnly.remaining, 600)
  assert.equal(goaOnly.toReceive, 0)

  // Someone not on the bills has no position at all.
  assert.deepEqual(myTotalPosition([goa, manali], 'stranger@x.com').share, 0)

  // Per person, netted across every bill: 600 + 300 out, 500 back = I pay 400,
  // with every open tab listed behind the total.
  const [charchit] = myPeopleTotals([goa, manali, loose], 'ME@x.com')
  assert.equal(charchit.net, -400)
  assert.deepEqual(charchit.bills.map(b => [b.title, b.net]),
    [['goa1', -600], ['man1', 500], ['loose', -300]])
  // Each tab carries that bill's own ids, in the direction it is owed.
  assert.deepEqual(charchit.bills.map(b => `${b.from_id}>${b.to_id}`),
    ['me>c', 'c>me', 'me>c'])

  // Settling all tabs (one payment per bill, as the UI posts them) clears them.
  const settled = charchit.bills.map(b =>
    bill(b.billId, null, b.billId === 'man1' ? 1000 : b.billId === 'goa1' ? 2000 : 600,
      b.billId === 'man1' ? 'me' : 'c',
      [...(b.billId === 'goa1' ? [{ id: 'p', from_id: 'me', to_id: 'c', amount: 400, paid_on: '2026-08-02' }] : []),
       { id: `s-${b.billId}`, from_id: b.from_id, to_id: b.to_id, amount: Math.abs(b.net), paid_on: '2026-08-10' }]))
  assert.deepEqual(myPeopleTotals(settled, 'me@x.com'), [])

  // Two tabs that cancel out net to zero but stay listed — each bill is still
  // unsettled on its own, so they are there to be settled.
  const wash = myPeopleTotals([manali, bill('x', null, 1000, 'c')], 'me@x.com')
  assert.equal(wash[0].net, 0)
  assert.equal(wash[0].bills.length, 2)
  assert.deepEqual(myPeopleTotals([goa], 'stranger@x.com'), [])
}

console.log('trip + personal totals OK')

// 13. Correcting a settle-up: a negative payment takes a mistaken one back.
{
  const people: SplitPerson[] = [
    { id: 'me', name: 'Anuj' },
    { id: 'c', name: 'Charchit' },
  ]
  const items: SplitItem[] = [
    { id: 'i1', label: 'Dinner', amount: 1000, payer_id: 'c', mode: 'equal', participant_ids: ['me', 'c'], exact: {} },
  ]
  const balances = billBalances(people, items)
  const pay = (amount: number, id: string): SplitPayment =>
    ({ id, from_id: 'me', to_id: 'c', amount, paid_on: '2026-08-25' })

  // Settled the whole 500 by mistake...
  assert.deepEqual(settle(balances, [pay(500, 'p1')]),
    [{ from_id: 'me', to_id: 'c', amount: 500, paid: 500, remaining: 0 }])

  // ...corrected down to 200 (the UI posts the -300 delta).
  assert.deepEqual(settle(balances, [pay(500, 'p1'), pay(-300, 'p2')]),
    [{ from_id: 'me', to_id: 'c', amount: 500, paid: 200, remaining: 300 }])

  // Corrected all the way back to nothing paid, and no further.
  assert.deepEqual(settle(balances, [pay(500, 'p1'), pay(-500, 'p2')]),
    [{ from_id: 'me', to_id: 'c', amount: 500, paid: 0, remaining: 500 }])
  assert.deepEqual(settle(balances, [pay(500, 'p1'), pay(-900, 'p2')]),
    [{ from_id: 'me', to_id: 'c', amount: 500, paid: 0, remaining: 500 }])
}

console.log('settle-up correction OK')

// 14. The email's app link: a bare host still has to come out clickable.
{
  const url = (env: Record<string, string | undefined>) => appBaseUrl(env)
  assert.equal(url({ APP_URL: 'expense.example.com' }), 'https://expense.example.com')
  assert.equal(url({ APP_URL: 'https://expense.example.com/' }), 'https://expense.example.com')
  assert.equal(url({ APP_URL: 'http://localhost:5173' }), 'http://localhost:5173')
  // APP_URL wins over the per-deployment Vercel host, which can be login-walled.
  assert.equal(url({ APP_URL: 'https://a.com', VERCEL_URL: 'dep-xyz.vercel.app' }), 'https://a.com')
  assert.equal(url({ VERCEL_URL: 'dep-xyz.vercel.app' }), 'https://dep-xyz.vercel.app')
  assert.equal(url({}), '')  // no URL -> the button is left out entirely
}

console.log('email app link OK')

// 15. The pay-input math: clamped both ends, posted as a delta off what stands.
{
  assert.equal(paymentDelta('200', 500), 200)
  assert.equal(paymentDelta('900', 500), 500)   // never overpay the debt
  assert.equal(paymentDelta('-50', 500), 0)     // never negative from the input
  assert.equal(paymentDelta('abc', 500), 0)     // garbage reads as nothing typed
  assert.equal(paymentDelta('', 500, 200), -200) // cleared = take it all back
  assert.equal(paymentDelta('200', 500, 200), 0) // re-typing what stands is a no-op
  assert.equal(paymentDelta('120', 500, 200), -80) // editing down posts the difference
  assert.equal(paymentDelta('300', 500, 200), 100)
}

console.log('payment input math OK')

// 16. Undo is append-only and commutes: reversing my settle-up leaves a payment
// the other side made during the undo window exactly as it was.
{
  const people: SplitPerson[] = [
    { id: 'me', name: 'Anuj' },
    { id: 'c', name: 'Charchit' },
  ]
  const items: SplitItem[] = [
    { id: 'i1', label: 'Dinner', amount: 1000, payer_id: 'c', mode: 'equal', participant_ids: ['me', 'c'], exact: {} },
  ]
  const balances = billBalances(people, items)
  const pay = (amount: number, id: string): SplitPayment =>
    ({ id, from_id: 'me', to_id: 'c', amount, paid_on: '2026-09-15' })

  // I settle 500, they log 200 of their own, I undo my 500: only their 200 stands.
  assert.deepEqual(
    settle(balances, [pay(500, 'mine'), pay(200, 'theirs'), pay(-500, 'undo')]),
    settle(balances, [pay(200, 'theirs')]),
  )

  // Order of arrival does not matter — the ledger is a sum, not a sequence.
  assert.deepEqual(
    settle(balances, [pay(500, 'mine'), pay(-500, 'undo'), pay(200, 'theirs')]),
    settle(balances, [pay(200, 'theirs')]),
  )

  // Undoing with nothing else on the leg returns it to fully unpaid.
  assert.deepEqual(settle(balances, [pay(500, 'mine'), pay(-500, 'undo')]),
    [{ from_id: 'me', to_id: 'c', amount: 500, paid: 0, remaining: 500 }])
}

console.log('undo commutes OK')

// 17. Part-paying a person's total: ₹10,000 owed over two bills, ₹5,000 handed over.
{
  const people: SplitPerson[] = [
    { id: 'me', name: 'Anuj', email: 'me@x.com' },
    { id: 'c', name: 'Charchit' },
  ]
  const bill = (id: string, amount: number, payer: string, payments: SplitPayment[] = []) => ({
    id, user_id: 'u', title: id, bill_date: '2026-08-01', trip: null, people, payments, created_at: '',
    items: [{ id, label: id, amount, payer_id: payer, mode: 'equal' as const, participant_ids: ['me', 'c'], exact: {} }],
  })
  // Newest first, as fetched: I owe 7000 + 4000, and am owed 1000 -> net 10,000.
  const bills = [bill('new', 14000, 'c'), bill('mine', 2000, 'me'), bill('old', 8000, 'c')]
  const totals = (bs: typeof bills) => myPeopleTotals(bs, 'me@x.com')[0]
  assert.equal(totals(bills).net, -10000)

  const post = (amount: number, paid_on: string, bs: typeof bills) => {
    const parts = spreadPayment(totals(bs), amount)
    return bs.map(b => ({
      ...b,
      payments: [...b.payments, ...parts.filter(p => p.billId === b.id).map(p =>
        ({ id: `${b.id}-${paid_on}`, from_id: p.from_id, to_id: p.to_id, amount: Math.abs(p.net), paid_on }))],
    }))
  }

  assert.deepEqual(spreadPayment(totals(bills), 5000).map(p => [p.billId, p.net]), [['old', -4000], ['new', -1000]])
  const half = post(5000, '2026-09-01', bills)
  assert.equal(totals(half).net, -5000)
  assert.deepEqual(paymentHistory(half, 'me@x.com', 'charchit'),
    [{ date: '2026-09-01', iPaid: true, amount: 5000, titles: ['new', 'old'] }])

  // A second instalment gets its own row; overpaying stops at the net.
  const full = post(99999, '2026-09-05', half)
  assert.equal(totals(full).net, 0)
  assert.deepEqual(paymentHistory(full, 'me@x.com', 'charchit').map(h => h.amount), [5000, 5000])

  // Paise survive, an undone payment leaves no row, strangers see nothing.
  assert.equal(totals(post(0.07, '2026-09-01', bills)).net, -9999.93)
  const undone = half.map(b => ({ ...b, payments: b.payments.flatMap(p => [p, { ...p, id: 'u', amount: -p.amount }]) }))
  assert.deepEqual(paymentHistory(undone, 'me@x.com', 'charchit'), [])
  assert.deepEqual(paymentHistory(half, 'stranger@x.com', 'charchit'), [])
}

console.log('lump-sum part payment OK')

// Undoing or reducing a payment takes the same money back out of expenses.
{
  const rows = [{ id: 'new', amount: 200.1 }, { id: 'old', amount: 300 }]
  assert.deepEqual(reduceExpenses(rows, 200.1), [{ id: 'new', amount: null }])
  assert.deepEqual(reduceExpenses(rows, 50), [{ id: 'new', amount: 150.1 }])
  assert.deepEqual(reduceExpenses(rows, 250.1), [{ id: 'new', amount: null }, { id: 'old', amount: 250 }])
  assert.deepEqual(reduceExpenses(rows, 9999).map(c => c.amount), [null, null])
  assert.deepEqual(reduceExpenses([], 50), []) // paid before expenses were linked
}

console.log('split payment expenses OK')
