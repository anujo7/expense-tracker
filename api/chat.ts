import { createClient } from '@supabase/supabase-js'
import { chatCompletion } from './utils/openrouter.js'

const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

type Msg = { role: 'user' | 'assistant'; content: string }

const SYSTEM = `You are the assistant inside the user's personal expense tracker app (amounts in INR).
Answer questions about their spending, budgets, categories and split bills using ONLY the data below.
If the data doesn't cover the question, say so. Do the arithmetic carefully. Be concise and friendly; plain text or short lists.
You can't change data. For changes, tell them where in the app to do it: Expenses page (add/edit/delete, + button), Split page (bills, settle up), Summary page (charts), Settings (budgets, categories).`

export default async function handler(
  req: {
    method?: string
    headers?: Record<string, string | string[] | undefined>
    body?: { messages?: Msg[]; context?: string } | string
  },
  res: { status: (code: number) => { json: (body: unknown) => void } }
) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (!supabaseUrl || !supabaseServiceKey) return res.status(500).json({ error: 'Supabase not configured' })

  // Login gate only, so strangers can't burn the OpenRouter quota. The data
  // context comes from the client, which already read it under RLS.
  const token = String(req.headers?.['authorization'] || '').replace('Bearer ', '')
  if (!token) return res.status(401).json({ error: 'Unauthorized' })
  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: auth, error: authError } = await supabase.auth.getUser(token)
  if (authError || !auth?.user) return res.status(401).json({ error: 'Unauthorized' })

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {}
  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m: Msg) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
    .slice(-12)
    .map((m: Msg) => ({ role: m.role, content: m.content.slice(0, 2000) }))
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'messages required' })
  }
  const context = String(body.context || '').slice(0, 40000)

  const reply = await chatCompletion(
    [{ role: 'system', content: `${SYSTEM}\n\nToday: ${new Date().toISOString().slice(0, 10)}\n\nDATA:\n${context}` }, ...messages],
    { maxTokens: 1500, timeoutMs: 25000 }
  )
  if (!reply) return res.status(502).json({ error: 'The AI is unavailable right now. Try again in a bit.' })
  return res.status(200).json({ reply })
}
