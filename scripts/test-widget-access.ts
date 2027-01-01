import assert from 'node:assert/strict'
Object.assign(process.env, {
  WIDGET_SECRET: 'fake', WIDGET_EMAIL: 'me@example.com',
  SUPABASE_URL: 'https://fake.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'fake',
})
const { default: handler } = await import('../api/widget-data')
let fail = false
let reads = 0
globalThis.fetch = async input => {
  reads++
  const path = String(input)
  const users = path.includes('/admin/users')
  const data = users ? { users: [{ email: 'me@example.com', id: '1' }] }
    : fail ? { message: 'database unavailable' } : path.includes('/budgets') ? [] : [{ amount: 25 }]
  return Response.json(data, { status: fail && !users ? 500 : 200 })
}
async function call(email: string, token = 'fake') {
  let status = 0
  let cache = ''
  await handler({ method: 'GET', url: '/?email=' + email, headers: { authorization: 'Bearer ' + token } }, {
    setHeader(name, value) { if (name === 'Cache-Control') cache = value },
    status(code) { status = code; return { json() {} } },
  })
  assert.match(cache, /no-store/)
  return status
}
assert.equal(await call('me@example.com', 'wrong'), 401)
assert.equal(await call('someone@example.com'), 403)
assert.equal(reads, 0)
assert.equal(await call('me@example.com'), 200)
fail = true
assert.equal(await call('me@example.com'), 502)
console.log('widget access OK')
