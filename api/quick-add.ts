import { createHash, timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

// Called by an iOS Shortcut that runs when a UPI app closes.
//   GET  -> { categories: string[] }
//   POST { amount, category?, note? } -> { message }
// Every response carries `message`, so the Shortcut can show failures too.
// ponytail: one secret bound to one account (QUICK_ADD_EMAIL); per-user tokens table if others need it

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000
const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const sha = (s: string) => createHash('sha256').update(s).digest()

export default async function handler(
  req: {
    method?: string
    headers?: Record<string, string | string[] | undefined>
    body?: unknown
  },
  res: {
    status: (code: number) => { json: (body: unknown) => void }
    setHeader: (name: string, value: string) => void
  }
) {
  res.setHeader('Cache-Control', 'no-store')
  const fail = (code: number, message: string) => res.status(code).json({ message })

  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, QUICK_ADD_SECRET, QUICK_ADD_EMAIL } = process.env
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !QUICK_ADD_SECRET || !QUICK_ADD_EMAIL) {
    return fail(500, 'Not saved: quick add is not configured')
  }
  const token = String(req.headers?.['authorization'] || '').replace('Bearer ', '')
  if (!timingSafeEqual(sha(token), sha(QUICK_ADD_SECRET))) return fail(401, 'Not saved: wrong secret')
  if (req.method !== 'GET' && req.method !== 'POST') return fail(405, 'Method not allowed')

  let amount = 0
  let category = ''
  let note = ''
  if (req.method === 'POST') {
    try {
      const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) || {}
      amount = Math.round(Number(body.amount) * 100) / 100
      category = String(body.category || '').trim()
      note = String(body.note || '').trim().slice(0, 500)
    } catch {
      return fail(400, 'Not saved: invalid JSON')
    }
    if (!(amount > 0 && amount < 1e10)) return fail(400, 'Not saved: enter an amount above 0')
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: users, error: usersError } = await supabase.auth.admin.listUsers({ perPage: 1000 })
  if (usersError) return fail(502, 'Not saved: could not reach the database')
  const user = users.users.find(u => u.email?.toLowerCase() === QUICK_ADD_EMAIL.toLowerCase())
  if (!user) return fail(500, 'Not saved: QUICK_ADD_EMAIL has no account')

  const { data: categories, error: catError } = await supabase
    .from('categories')
    .select('id, name')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
  if (catError) return fail(502, 'Not saved: could not load categories')
  if (req.method === 'GET') return res.status(200).json({ categories: categories.map(c => c.name) })

  // An unknown category still saves: losing the payment is worse than losing the label.
  const match = categories.find(c => c.name.toLowerCase() === category.toLowerCase())
  const { error: insertError } = await supabase.from('expenses').insert({
    user_id: user.id,
    amount,
    category_id: match?.id ?? null,
    note,
    payment_mode: 'online',
  })
  if (insertError) return fail(502, 'Not saved: database error')

  const saved = `${inr(amount)} saved to ${match?.name ?? 'Uncategorized'}`
  const ist = new Date(Date.now() + IST_OFFSET_MS)
  const monthStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - IST_OFFSET_MS)
  const [spentRes, budgetRes] = await Promise.all([
    supabase.from('expenses').select('amount').eq('user_id', user.id).gte('expense_date', monthStart.toISOString()),
    supabase.from('budgets').select('total_budget').eq('user_id', user.id).eq('month', ist.toISOString().slice(0, 7)).maybeSingle(),
  ])
  if (spentRes.error || budgetRes.error) return res.status(200).json({ message: saved })

  const spent = spentRes.data.reduce((sum, e) => sum + Number(e.amount), 0)
  const budget = Number(budgetRes.data?.total_budget ?? 0)
  const left = budget - spent
  const status = !budget
    ? `${inr(spent)} spent this month`
    : left >= 0
      ? `${inr(left)} left of ${inr(budget)}`
      : `${inr(-left)} over your ${inr(budget)}`
  return res.status(200).json({ message: `${saved}. ${status}.` })
}
