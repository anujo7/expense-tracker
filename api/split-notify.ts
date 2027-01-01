import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { sendEmail } from './utils/email.js'

// Shapes are declared locally on purpose: anything imported from ../src is not
// part of this function's bundle, so it cannot be referenced at runtime. The
// money math stays client-side and arrives as `computed`.
interface SplitPerson {
  id: string
  name: string
  email?: string
}
interface SplitBill {
  id: string
  user_id: string
  title: string
  bill_date: string
  trip: string | null
  people: SplitPerson[]
  payments?: { id: string; from_id: string; to_id: string; amount: number }[]
}
interface PaymentRef {
  billId: string
  paymentId: string
  left?: number // still unpaid on that bill afterwards; computed client-side like `computed`
}
interface PaymentRow {
  title: string
  trip: string | null
  youPaid: boolean
  amount: number // negative when a payment was undone or edited down
  left?: number
  bySender: boolean // the other side of this payment is whoever recorded it
}
interface Computed {
  total: number
  balances: { person_id: string; paid: number; owed: number; net: number }[]
  settlements: { from_id: string; to_id: string; amount: number; paid: number; remaining: number }[]
  items: { label: string; amount: number; payer_id: string; shares: Record<string, number> }[]
}

const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
// Set APP_URL to the real domain. VERCEL_URL is the per-deployment host, which
// answers with a login wall whenever deployment protection is on — hence last
// resort. A bare host (no scheme) is not a link any mail client will open, so
// the scheme is filled in here.
export function appBaseUrl(env: Record<string, string | undefined>): string {
  const raw = (env.APP_URL || env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL || '').trim()
  if (!raw) return ''
  return (/^https?:\/\//.test(raw) ? raw : `https://${raw}`).replace(/\/+$/, '')
}

const appUrl = appBaseUrl(process.env)
const splitUrl = appUrl ? `${appUrl}/split` : ''

function formatINR(amount: number): string {
  const abs = Math.abs(amount)
  const [intPart, decPart] = abs.toFixed(2).split('.')
  let formatted: string
  if (intPart.length <= 3) {
    formatted = intPart
  } else {
    const last3 = intPart.slice(-3)
    formatted = `${intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`
  }
  const result = `₹${formatted}.${decPart}`
  return amount < 0 ? `-${result}` : result
}

function esc(s: string): string {
  return s.replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c] as string)
}

export function buildHtml(
  bill: SplitBill,
  person: SplitPerson,
  sender: string,
  invite: boolean,
  hasAccount: boolean,
  c: Computed
): string {
  const nameOf = (id: string) => bill.people.find(p => p.id === id)?.name || '—'
  const mine = c.balances.find(b => b.person_id === person.id)
  const share = mine?.owed ?? 0
  const fronted = mine?.paid ?? 0

  // Everything below is *after* recorded payments: the headline has to agree
  // with the transfer rows, so both come from the same settlement figures.
  const sum = (rows: Computed['settlements'], key: 'amount' | 'paid' | 'remaining') =>
    rows.reduce((a, r) => a + r[key], 0)
  const outgoing = c.settlements.filter(s => s.from_id === person.id)
  const incoming = c.settlements.filter(s => s.to_id === person.id)
  const stillOwe = sum(outgoing, 'remaining')
  const alreadyPaid = sum(outgoing, 'paid')
  const stillOwed = sum(incoming, 'remaining')
  const alreadyGot = sum(incoming, 'paid')

  const line = (label: string, value: string, color = '#e5e5e5') =>
    `<tr><td style="padding:6px 0;color:#9a9a9a;font-size:14px">${label}</td>
     <td style="padding:6px 0;text-align:right;color:${color};font-size:14px;font-weight:600">${value}</td></tr>`

  const items = c.items
    .map(item => {
      const share = item.shares[person.id] || 0
      return line(
        `${esc(item.label || 'Item')} <span style="color:#666">(${formatINR(item.amount)}, paid by ${esc(nameOf(item.payer_id))})</span>`,
        share > 0 ? `your share ${formatINR(share)}` : '—',
        share > 0 ? '#e5e5e5' : '#666'
      )
    })
    .join('')

  const owed = c.settlements
    .filter(s => s.from_id === person.id || s.to_id === person.id)
    .map(s => {
      const youPay = s.from_id === person.id
      const label = youPay ? `You → ${esc(nameOf(s.to_id))}` : `${esc(nameOf(s.from_id))} → you`
      const status =
        s.remaining < 0.005
          ? `<span style="color:#34d399">settled (${formatINR(s.amount)} paid)</span>`
          : `${formatINR(s.remaining)} left${s.paid > 0 ? ` <span style="color:#666">of ${formatINR(s.amount)}, ${formatINR(s.paid)} paid</span>` : ''}`
      return line(label, status, youPay ? '#f87171' : '#34d399')
    })
    .join('')

  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#0a0a0b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <div style="max-width:520px;margin:0 auto;background:#111113;border:1px solid #222;border-radius:16px;padding:24px">
    <p style="margin:0 0 4px;color:#8b5cf6;font-size:12px;letter-spacing:.08em;text-transform:uppercase">${invite ? 'You were added to a split' : 'Split bill'}</p>
    <h1 style="margin:0 0 4px;color:#fff;font-size:22px">${esc(bill.title)}${
      bill.trip ? ` <span style="color:#8b5cf6;font-size:15px;font-weight:500">· ${esc(bill.trip)}</span>` : ''
    }</h1>
    <p style="margin:0 0 20px;color:#666;font-size:13px">
      ${bill.bill_date} · total ${formatINR(c.total)} · shared by ${esc(sender)}
    </p>

    <p style="margin:0 0 8px;color:#9a9a9a;font-size:13px">Hi ${esc(person.name)}, here's your part:</p>
    <div style="background:#18181b;border-radius:12px;padding:14px;margin-bottom:16px">
      <p style="margin:0;color:${stillOwe >= 0.005 ? '#f87171' : stillOwed >= 0.005 ? '#34d399' : '#34d399'};font-size:20px;font-weight:700">
        ${
          stillOwe >= 0.005
            ? `You owe ${formatINR(stillOwe)}`
            : stillOwed >= 0.005
              ? `You get back ${formatINR(stillOwed)}`
              : 'All settled'
        }
      </p>
      <p style="margin:4px 0 0;color:#666;font-size:12px">
        your share ${formatINR(share)}${alreadyPaid >= 0.005 ? ` · ${formatINR(alreadyPaid)} already settled` : ''}${
          fronted >= 0.005 ? ` · you paid ${formatINR(fronted)} of the bill` : ''
        }${alreadyGot >= 0.005 ? ` · ${formatINR(alreadyGot)} received back` : ''}
      </p>
    </div>

    ${owed ? `<table style="width:100%;border-collapse:collapse;margin-bottom:16px">${owed}</table>` : ''}

    <p style="margin:0 0 4px;color:#666;font-size:12px;text-transform:uppercase;letter-spacing:.06em">Items</p>
    <table style="width:100%;border-collapse:collapse">${items}</table>

    ${
      appUrl
        ? `<div style="margin-top:22px;padding-top:18px;border-top:1px solid #222">
             <p style="margin:0 0 12px;color:#9a9a9a;font-size:13px">
               ${
                 hasAccount
                   ? 'Open the app to see this split and mark what you have paid.'
                   : `Create an account with <strong style="color:#e5e5e5">${esc(person.email || '')}</strong> and this split shows up automatically — you can see what is left and tick off payments as you settle.`
               }
             </p>
             <a href="${splitUrl}" style="display:inline-block;background:#8b5cf6;color:#fff;font-size:14px;font-weight:600;padding:11px 26px;border-radius:10px;text-decoration:none">
               ${hasAccount ? 'Open Expense Tracker' : 'Join Expense Tracker'}
             </a>
           </div>`
        : ''
    }

    <p style="margin:20px 0 0;color:#444;font-size:11px">Sent from Expense Tracker</p>
  </div>
</body></html>`
}

export function buildPaymentEmail(rows: PaymentRow[], name: string, sender: string): { subject: string; html: string } {
  const total = rows.reduce((a, r) => a + r.amount, 0)
  const oneWay = rows.every(r => r.youPaid === rows[0].youPaid)
  const headline = rows.some(r => r.amount < 0)
    ? `${sender} corrected a payment${oneWay ? ` by ${formatINR(total)}` : ''}`
    : !rows.every(r => r.bySender)
      ? `${sender} recorded a payment${oneWay ? ` of ${formatINR(total)}` : ''}`
      : !oneWay
        ? `${sender} settled up with you`
        : rows[0].youPaid
          ? `${sender} received ${formatINR(total)} from you`
          : `${sender} paid you ${formatINR(total)}`

  const lines = rows
    .map(r => {
      const left =
        r.left === undefined ? '' : r.left < 0.005 ? 'fully settled' : `${formatINR(r.left)} left ${r.youPaid ? 'to pay' : 'to come'}`
      return `<tr>
        <td style="padding:8px 0;color:#e5e5e5;font-size:14px">${esc(r.title)}${r.trip ? ` <span style="color:#666">· ${esc(r.trip)}</span>` : ''}
          <br><span style="color:#9a9a9a;font-size:12px">${r.youPaid ? 'you paid' : 'paid to you'}${left ? ` · ${left}` : ''}</span></td>
        <td style="padding:8px 0;text-align:right;vertical-align:top;color:#e5e5e5;font-size:14px;font-weight:600">${formatINR(r.amount)}</td>
      </tr>`
    })
    .join('')

  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#0a0a0b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif">
  <div style="max-width:520px;margin:0 auto;background:#111113;border:1px solid #222;border-radius:16px;padding:24px">
    <p style="margin:0 0 4px;color:#8b5cf6;font-size:12px;letter-spacing:.08em;text-transform:uppercase">Split payment</p>
    <h1 style="margin:0 0 12px;color:#fff;font-size:20px">${esc(headline)}</h1>
    <p style="margin:0 0 8px;color:#9a9a9a;font-size:13px">Hi ${esc(name)}, this was recorded in Expense Tracker:</p>
    <table style="width:100%;border-collapse:collapse">${lines}</table>
    <p style="margin:16px 0 0;color:#666;font-size:12px">Doesn't look right? Check with ${esc(sender)}.</p>
    ${splitUrl ? `<a href="${splitUrl}" style="display:inline-block;margin-top:16px;background:#8b5cf6;color:#fff;font-size:14px;font-weight:600;padding:11px 26px;border-radius:10px;text-decoration:none">Open Expense Tracker</a>` : ''}
  </div>
</body></html>`
  return { subject: headline, html }
}

// One email per person for a batch of payments just recorded. Who paid whom and
// how much is read from the database, never taken from the request.
async function notifyPayments(
  supabase: SupabaseClient,
  user: { id: string; email?: string },
  refs: PaymentRef[]
): Promise<{ code: number; body: { sent: number; error?: string } }> {
  const fail = (code: number, error: string) => ({ code, body: { sent: 0, error } })
  const { data, error } = await supabase.from('split_bills').select('*').in('id', [...new Set(refs.map(r => r.billId))])
  if (error) return fail(502, 'could not load the bill')
  const bills = (data ?? []) as SplitBill[]

  const callerEmail = (user.email || '').toLowerCase()
  const emailOf = (p?: SplitPerson) => (p?.email || '').trim().toLowerCase()
  const byEmail = new Map<string, { name: string; rows: PaymentRow[] }>()
  const noEmail = new Set<string>()
  let sender = user.email || 'A friend'

  for (const ref of refs) {
    const bill = bills.find(b => b.id === ref.billId)
    const payment = bill?.payments?.find(p => p.id === ref.paymentId)
    if (!bill || !payment) return fail(404, 'payment not found')
    // Service role bypasses RLS, so re-check access: owner, or listed on the bill.
    const self = callerEmail ? bill.people.find(p => emailOf(p) === callerEmail) : undefined
    if (bill.user_id !== user.id && !self) return fail(403, 'not your bill')
    if (self) sender = self.name

    const parties = [payment.from_id, payment.to_id].map(id => bill.people.find(p => p.id === id))
    for (const person of parties) {
      if (!person || person.id === self?.id) continue
      const email = emailOf(person)
      if (!email.includes('@')) {
        noEmail.add(person.name)
        continue
      }
      const entry = byEmail.get(email) ?? { name: person.name, rows: [] }
      entry.rows.push({
        title: bill.title,
        trip: bill.trip,
        youPaid: payment.from_id === person.id,
        amount: Number(payment.amount),
        left: typeof ref.left === 'number' && ref.left >= 0 ? ref.left : undefined,
        bySender: parties.some(p => p && p.id === self?.id),
      })
      byEmail.set(email, entry)
    }
  }

  if (byEmail.size === 0) return fail(400, `no email saved for ${[...noEmail].join(', ') || 'the other person'}`)
  const results = await Promise.all(
    [...byEmail].map(([email, { name, rows }]) => {
      const { subject, html } = buildPaymentEmail(rows, name, sender)
      return sendEmail(email, subject, html)
    })
  )
  const sent = results.filter(r => r.ok).length
  return sent ? { code: 200, body: { sent } } : fail(502, 'the email provider refused it')
}

export default async function handler(
  req: {
    method?: string
    headers?: Record<string, string | string[] | undefined>
    body?: { billId?: string; personId?: string; invite?: boolean; computed?: Computed; payments?: PaymentRef[] } | string
  },
  res: { status: (code: number) => { json: (body: unknown) => void } }
) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ error: 'Supabase not configured' })
  }

  const token = String(req.headers?.['authorization'] || '').replace('Bearer ', '')
  if (!token) return res.status(401).json({ error: 'Unauthorized' })

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const billId = body.billId
  const onlyPersonId: string | undefined = body.personId
  const invite = Boolean(body.invite)
  const computed: Computed | undefined = body.computed
  const payments: PaymentRef[] | undefined = Array.isArray(body.payments) ? body.payments.slice(0, 100) : undefined
  if (payments && !payments.length) return res.status(400).json({ error: 'payments required' })
  if (!payments && !billId) return res.status(400).json({ error: 'billId required' })
  if (!payments && (!computed?.balances || !computed.settlements || !computed.items)) {
    // A cached PWA bundle from before the split was computed client-side. The
    // client surfaces this string verbatim, so make it something actionable.
    return res.status(409).json({
      error: 'Your app is out of date — close and reopen it (or reload the page), then try again.',
    })
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const { data: auth, error: authError } = await supabase.auth.getUser(token)
  if (authError || !auth?.user) return res.status(401).json({ error: 'Unauthorized' })

  if (payments) {
    const { code, body: result } = await notifyPayments(supabase, auth.user, payments)
    return res.status(code).json(result)
  }
  if (!computed) return // unreachable: checked above, narrows the type

  const { data: bill, error } = await supabase
    .from('split_bills')
    .select('*')
    .eq('id', billId)
    .single<SplitBill>()

  if (error || !bill) return res.status(404).json({ error: 'Bill not found' })

  // Service role bypasses RLS, so re-check access here: owner, or someone listed
  // on the bill by email.
  const callerEmail = (auth.user.email || '').toLowerCase()
  const onBill = bill.people.some(p => (p.email || '').toLowerCase() === callerEmail && callerEmail)
  if (bill.user_id !== auth.user.id && !onBill) return res.status(403).json({ error: 'Not your bill' })

  const sender = auth.user.email || 'a friend'
  const recipients = bill.people.filter(
    p => p.email && p.email.includes('@') && (!onlyPersonId || p.id === onlyPersonId)
  )
  if (recipients.length === 0) {
    return res.status(400).json({ error: onlyPersonId ? 'That person has no email' : 'No one on this bill has an email' })
  }

  // ponytail: first page of users is plenty at this scale; page through if the
  // account list ever outgrows it.
  const { data: userList } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 })
  const accounts = new Set((userList?.users ?? []).map(u => (u.email || '').toLowerCase()))

  const results = []
  for (const person of recipients) {
    const owes = computed.settlements
      .filter(s => s.from_id === person.id)
      .reduce((a, s) => a + s.remaining, 0)
    const owed = computed.settlements
      .filter(s => s.to_id === person.id)
      .reduce((a, s) => a + s.remaining, 0)
    const subject =
      owes >= 0.005
        ? `${bill.title} — you owe ${formatINR(owes)}`
        : owed >= 0.005
          ? `${bill.title} — you get back ${formatINR(owed)}`
          : `${bill.title} — you're all settled`
    const hasAccount = accounts.has((person.email as string).toLowerCase())
    const result = await sendEmail(
      person.email as string,
      invite ? `${sender} added you to "${bill.title}"` : subject,
      buildHtml(bill, person, sender, invite, hasAccount, computed)
    )
    results.push({ email: person.email, hasAccount, ...result })
  }

  const delivered = results.filter(r => r.ok).length
  const failed = results.filter(r => r.ok === false)
  if (delivered === 0 && failed.length > 0) {
    return res.status(502).json({
      sent: 0,
      attempted: results.length,
      error: `Email provider refused the send: ${String(failed[0].error).slice(0, 300)}`,
      results,
    })
  }
  return res.status(200).json({ sent: delivered, attempted: results.length, results })
}
