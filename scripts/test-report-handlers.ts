/**
 * Offline regression test for the report routes: fetch is stubbed, .env is not
 * loaded, nothing leaves the machine. Usage: npx tsx scripts/test-report-handlers.ts
 */
import assert from 'node:assert/strict'

for (const k of ['BREVO_API_KEY', 'GMAIL_USER', 'GMAIL_APP_PASSWORD', 'OPENROUTER_API_KEY', 'TEST_EMAIL_OVERRIDE', 'TEST_TO_EMAIL', 'CRON_SECRET']) delete process.env[k]
Object.assign(process.env, { SUPABASE_URL: 'https://stub.invalid', SUPABASE_SERVICE_ROLE_KEY: 'stub', RESEND_API_KEY: 'stub' })
console.error = () => {}

let calls = 0
let reads = 0
let emails = 0
let failRead = 0 // 1-based index of the table read that errors
let failUsers = false
let mail: 'ok' | 'refuse' | 'throw' = 'ok'
const users = [{ id: 'u1', email: 'private@example.com' }, { id: 'u2' }]
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

globalThis.fetch = async input => {
  const url = String(input instanceof Request ? input.url : input)
  calls++
  if (url.includes('/auth/v1/admin/users')) return failUsers ? reply({ message: 'secret detail' }, 400) : reply({ users })
  if (url.includes('/rest/v1/')) return ++reads === failRead ? reply({ message: 'read failed' }, 400) : reply([])
  if (url.startsWith('https://api.resend.com/')) {
    emails++
    if (mail === 'throw') throw new Error('network down')
    return reply({}, mail === 'ok' ? 200 : 403)
  }
  if (url.startsWith('https://meme-api.com/')) return reply({}, 500)
  throw new Error(`unexpected network call: ${url}`)
}

for (const kind of ['daily', 'weekly', 'monthly']) {
  const { default: handler } = await import(`../api/${kind}-report`)
  const run = async (authorization: string | undefined = 'Bearer s3cret', method = 'GET') => {
    calls = reads = emails = 0
    let out = { code: 0, body: {} as unknown }
    await handler({ method, headers: { authorization } }, { status: (code: number) => ({ json: (body: unknown) => { out = { code, body } } }) })
    return out
  }

  delete process.env.CRON_SECRET
  for (const header of [undefined, 'Bearer ', 'Bearer undefined']) assert.equal((await run(header)).code, 401)
  assert.equal(calls, 0)
  process.env.CRON_SECRET = 's3cret'
  assert.equal((await run('Bearer wrong!')).code, 401)
  assert.equal((await run('s3cret')).code, 401)
  assert.equal((await run('Bearer s3cret', 'POST')).code, 405)
  assert.equal(calls, 0)

  assert.deepEqual(await run(), { code: 200, body: { attempted: 2, sent: 1, failed: 0, skipped: 1 } })
  assert.equal(emails, 1)
  const total = reads
  assert.ok(total > 0)

  // Any single failed read must block the email.
  for (failRead = 1; failRead <= total; failRead++) {
    assert.deepEqual(await run(), { code: 500, body: { attempted: 2, sent: 0, failed: 1, skipped: 1 } }, `${kind} read ${failRead}`)
    assert.equal(emails, 0, `${kind} read ${failRead}`)
  }
  failRead = 0

  for (mail of ['refuse', 'throw'] as const) {
    assert.deepEqual(await run(), { code: 500, body: { attempted: 2, sent: 0, failed: 1, skipped: 1 } })
  }
  mail = 'ok'

  failUsers = true
  assert.deepEqual(await run(), { code: 500, body: { error: 'Report run failed' } })
  failUsers = false

  process.env.TEST_TO_EMAIL = 'me@example.com'
  assert.equal((await run()).code, 500)
  assert.equal(calls, 0)
  process.env.TEST_EMAIL_OVERRIDE = 'nobody@example.com'
  assert.equal((await run()).code, 404)
  assert.equal(emails, 0)
  process.env.TEST_EMAIL_OVERRIDE = 'Private@example.com'
  assert.deepEqual(await run(), { code: 200, body: { attempted: 1, sent: 1, failed: 0, skipped: 0 } })
  delete process.env.TEST_TO_EMAIL
  delete process.env.TEST_EMAIL_OVERRIDE

  console.log(`ok ${kind} (${total} reads)`)
}
