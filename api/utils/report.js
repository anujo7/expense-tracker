// Shared handler for the cron report routes. Plain .js: see ./email.js for why.
import { timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { sendEmail } from './email.js'

// supabase-js resolves with { error } instead of throwing; without this a failed
// read looks like "no rows" and the report goes out with zeros.
export function unwrap({ data, error }) {
  if (error) throw new Error(error.message)
  return data
}

export const unwrapAll = results => results.map(unwrap)

function authorized(header) {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const got = Buffer.from(header || '')
  const want = Buffer.from(`Bearer ${secret}`)
  return got.length === want.length && timingSafeEqual(got, want)
}

async function listAllUsers(supabase) {
  const users = []
  for (let page = 1; ; page++) {
    const data = unwrap(await supabase.auth.admin.listUsers({ page, perPage: 1000 }))
    users.push(...data.users)
    if (data.users.length < 1000) return users
  }
}

/** `send(supabase, userId, to)` builds one user's report and returns the sendEmail result. */
export function reportHandler(send) {
  return async function handler(req, res) {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
    if (!authorized(req.headers?.authorization)) return res.status(401).json({ error: 'Unauthorized' })

    try {
      const url = process.env.SUPABASE_URL
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY
      if (!url || !key) return res.status(500).json({ error: 'Supabase credentials not configured' })

      const only = process.env.TEST_EMAIL_OVERRIDE?.toLowerCase()
      const redirect = process.env.TEST_TO_EMAIL
      // A redirect without a single target would mail every user's report to one inbox.
      if (redirect && !only) return res.status(500).json({ error: 'TEST_TO_EMAIL requires TEST_EMAIL_OVERRIDE' })

      const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
      let users = await listAllUsers(supabase)
      if (only) users = users.filter(u => u.email?.toLowerCase() === only)
      if (only && users.length === 0) return res.status(404).json({ error: 'Target user not found' })

      const counts = { attempted: users.length, sent: 0, failed: 0, skipped: 0 }
      for (const user of users) {
        if (!user.email) {
          counts.skipped++
          continue
        }
        try {
          const result = await send(supabase, user.id, redirect || user.email)
          counts[result.ok ? 'sent' : 'failed']++
        } catch (err) {
          console.error('[report] user failed:', err)
          counts.failed++
        }
      }
      // Nothing delivered and something broke: show red in the cron logs.
      return res.status(counts.sent === 0 && counts.failed > 0 ? 500 : 200).json(counts)
    } catch (err) {
      console.error('[report] run failed:', err)
      return res.status(500).json({ error: 'Report run failed' })
    }
  }
}
