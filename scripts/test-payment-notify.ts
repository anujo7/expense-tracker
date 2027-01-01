// Payment emails in api/split-notify.ts, against a fake Supabase and mail provider.
// Usage: npx tsx scripts/test-payment-notify.ts
import assert from 'node:assert/strict'

for (const k of ['RESEND_API_KEY', 'GMAIL_USER', 'GMAIL_APP_PASSWORD']) delete process.env[k]
Object.assign(process.env, { SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'fake', BREVO_API_KEY: 'fake' })
const { default: handler } = await import('../api/split-notify')

const people = [
  { id: 'a', name: 'Anuj', email: 'me@x.com' },
  { id: 'r', name: 'Rahul <b>', email: 'Rahul@x.com' },
  { id: 'n', name: 'NoMail' },
]
const pay = (id: string, from_id: string, to_id: string, amount: number) => ({ id, from_id, to_id, amount })
const bills = [
  { id: 'b1', user_id: 'u-me', title: 'Dinner', trip: 'Goa', people, payments: [pay('p1', 'a', 'r', 500), pay('p2', 'r', 'a', 200), pay('p3', 'a', 'r', -500), pay('p4', 'a', 'n', 50)] },
  { id: 'b2', user_id: 'u-other', title: 'Cab', trip: null, people, payments: [pay('q1', 'a', 'r', 100)] },
]
let caller = { id: 'u-me', email: 'me@x.com' }
let mails: { to: { email: string }[]; subject: string; htmlContent: string }[] = []
let mailOk = true

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } })
  if (url.host === 'api.brevo.com') {
    if (!mailOk) return json({}, 401)
    mails.push(JSON.parse(String(init?.body)))
    return json({})
  }
  assert.equal(url.host, 'fake.supabase.co')
  if (url.pathname.endsWith('/auth/v1/user')) return json(caller)
  return json(bills.filter(b => url.searchParams.get('id')?.includes(b.id)))
}

async function call(payments: unknown) {
  mails = []
  let out = { code: 0, sent: 0, error: '' }
  await handler({ method: 'POST', headers: { authorization: 'Bearer t' }, body: { payments } as never },
    { status: code => ({ json: b => { out = { ...out, ...(b as object), code } } }) })
  return out
}

// Part payment: only the other person is mailed, with the amount and what is left.
assert.equal((await call([{ billId: 'b1', paymentId: 'p1', left: 300 }])).sent, 1)
assert.deepEqual(mails.map(m => [m.to[0].email, m.subject]), [['rahul@x.com', 'Anuj paid you ₹500.00']])
assert.match(mails[0].htmlContent, /₹300\.00 left to come/)
assert.match(mails[0].htmlContent, /Rahul &lt;b&gt;/)

// A lump sum over two bills is one email; the amount comes from the database.
await call([{ billId: 'b1', paymentId: 'p1', left: 0, amount: 9 }, { billId: 'b2', paymentId: 'q1', left: 0 }])
assert.deepEqual(mails.map(m => m.subject), ['Anuj paid you ₹600.00'])
assert.match(mails[0].htmlContent, /fully settled/)

await call([{ billId: 'b1', paymentId: 'p2' }])
assert.equal(mails[0].subject, 'Anuj received ₹200.00 from you')
await call([{ billId: 'b1', paymentId: 'p3', left: 800 }])
assert.equal(mails[0].subject, 'Anuj corrected a payment by -₹500.00')

// Owner who is not on the bill recording for two others: both hear about it.
caller = { id: 'u-me', email: 'owner@x.com' }
await call([{ billId: 'b1', paymentId: 'p1' }])
assert.deepEqual(mails.map(m => m.subject), Array(2).fill('owner@x.com recorded a payment of ₹500.00'))

caller = { id: 'u-x', email: 'stranger@x.com' }
assert.equal((await call([{ billId: 'b1', paymentId: 'p1' }])).code, 403)
assert.equal(mails.length, 0)

caller = { id: 'u-me', email: 'me@x.com' }
assert.equal((await call([{ billId: 'b1', paymentId: 'nope' }])).code, 404)
assert.equal((await call([])).code, 400)
assert.match((await call([{ billId: 'b1', paymentId: 'p4' }])).error, /no email saved for NoMail/)
mailOk = false
assert.equal((await call([{ billId: 'b1', paymentId: 'p1' }])).code, 502)

console.log('payment emails OK')
