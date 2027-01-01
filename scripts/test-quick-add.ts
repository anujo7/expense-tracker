// Checks api/quick-add.ts against a fake Supabase; never touches the real database.
// Usage: npx tsx scripts/test-quick-add.ts
import assert from 'node:assert/strict'
import handler from '../api/quick-add'

Object.assign(process.env, {
  SUPABASE_URL: 'https://fake.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'fake',
  QUICK_ADD_SECRET: 's3cret',
  QUICK_ADD_EMAIL: 'me@example.com',
})

let inserted: Record<string, unknown>[] = []
let budget: number | null = 5000
let insertFails = false
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  assert.equal(url.host, 'fake.supabase.co')
  if (url.pathname.endsWith('/admin/users')) {
    return reply({ users: [{ id: 'other', email: 'other@example.com' }, { id: 'u1', email: 'me@example.com' }] })
  }
  assert.ok(init?.method === 'POST' || url.searchParams.get('user_id') === 'eq.u1', 'reads must be scoped to the user')
  if (url.pathname.endsWith('/categories')) return reply([{ id: 'c1', name: 'Food' }, { id: 'c2', name: 'Smokes' }])
  if (url.pathname.endsWith('/budgets')) return reply(budget === null ? [] : [{ total_budget: budget }])
  if (init?.method === 'POST') {
    if (insertFails) return reply({ message: 'boom' }, 400)
    inserted.push(JSON.parse(String(init.body)))
    return new Response(null, { status: 201 })
  }
  return reply([{ amount: 1480 }, { amount: 20 }])
}

async function call(method: string, body?: unknown, secret = 's3cret') {
  let code = 0
  let json: { message?: string; categories?: string[] } = {}
  await handler(
    { method, body, headers: { authorization: `Bearer ${secret}` } },
    { setHeader() {}, status: c => ({ json: b => { code = c; json = b as typeof json } }) }
  )
  return { code, ...json }
}

assert.equal((await call('POST', { amount: 20 }, 'wrong')).code, 401)
assert.equal((await call('POST', { amount: 20 }, '')).code, 401)
assert.equal((await call('DELETE')).code, 405)
for (const amount of [0, -5, 'abc', undefined, 0.001, 1e10]) assert.equal((await call('POST', { amount })).code, 400)
assert.equal((await call('POST', '{bad')).code, 400)
assert.equal(inserted.length, 0)

assert.deepEqual((await call('GET')).categories, ['Food', 'Smokes'])

const ok = await call('POST', { amount: '20', category: 'smokes' })
assert.equal(ok.message, '₹20 saved to Smokes. ₹3,500 left of ₹5,000.')
assert.deepEqual(inserted, [{ user_id: 'u1', amount: 20, category_id: 'c2', note: '', payment_mode: 'online' }])

inserted = []
budget = 1000
assert.equal((await call('POST', { amount: 20, category: 'nope' })).message, '₹20 saved to Uncategorized. ₹500 over your ₹1,000.')
assert.equal(inserted[0].category_id, null)

budget = null
assert.equal((await call('POST', { amount: 20, category: 'Food' })).message, '₹20 saved to Food. ₹1,500 spent this month.')

insertFails = true
const failed = await call('POST', { amount: 20, category: 'Food' })
assert.equal(failed.code, 502)
assert.match(failed.message!, /^Not saved/)

console.log('quick-add: all checks passed')
