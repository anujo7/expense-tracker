import { useMemo, useRef, useState, useEffect } from 'react'
import { SendIcon, LoaderIcon, Sparkles } from 'lucide-react'
import { subDays } from 'date-fns'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useExpenses } from '../hooks/useExpenses'
import { useBudgets } from '../hooks/useBudgets'
import { useCategories } from '../hooks/useCategories'
import { useSplitBills } from '../hooks/useSplitBills'
import { myPeopleTotals } from '../utils/split'
import { getCurrentMonth } from '../utils/format'

type Msg = { role: 'user' | 'assistant'; content: string }

const SUGGESTIONS = [
  'How much did I spend this month?',
  'What is my biggest category lately?',
  'Am I on track with my budget?',
  'Who owes me money?',
]

export function ChatPage() {
  const { user } = useAuth()
  // ponytail: last 90 days sent as plain text; move to server-side tool calls if history needs to go further back
  const [since] = useState(() => subDays(new Date(), 90).toISOString())
  const { expenses } = useExpenses({ startDate: since })
  const { budget, categoryBudgets } = useBudgets()
  const { categories } = useCategories()
  const { bills } = useSplitBills()

  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  // Braces matter: scrollIntoView returns a Promise in newer browsers, and React would call it as a cleanup and crash.
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const context = useMemo(() => {
    const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? 'Uncategorized'
    const lines = [
      `Current month: ${getCurrentMonth()}`,
      `Monthly budget: ${budget ? budget.total_budget : 'not set'}`,
      'Category budgets: ' + (categoryBudgets.map((b) => `${catName(b.category_id)}=${b.budget_amount}`).join(', ') || 'none'),
      'Categories: ' + categories.map((c) => c.name).join(', '),
      '',
      'Expenses, last 90 days (date | amount | category | payment mode | note):',
      ...expenses.map((e) =>
        [e.expense_date.slice(0, 10), e.amount, e.category?.name ?? catName(e.category_id), e.payment_mode, e.note].join(' | ')
      ),
      '',
      'Split bills, unsettled balances (positive = they owe the user, negative = user owes them):',
      ...myPeopleTotals(bills, user?.email).map(
        (p) => `${p.name}: ${p.net} (bills: ${p.bills.map((b) => `${b.title} ${b.net}`).join('; ')})`
      ),
    ]
    return lines.join('\n')
  }, [expenses, budget, categoryBudgets, categories, bills, user?.email])

  const send = async (text: string) => {
    const content = text.trim()
    if (!content || sending) return
    const next: Msg[] = [...messages, { role: 'user', content }]
    setMessages(next)
    setInput('')
    setSending(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
        body: JSON.stringify({ messages: next, context }),
      })
      const json = await res.json().catch(() => ({}))
      const reply = res.ok ? json.reply : json.error || `Request failed (HTTP ${res.status})`
      setMessages([...next, { role: 'assistant', content: reply }])
    } catch {
      setMessages([...next, { role: 'assistant', content: 'Network error. Try again.' }])
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="p-4 sm:p-8 max-w-2xl mx-auto flex flex-col h-[calc(100dvh-6rem)] sm:h-[calc(100dvh-2rem)]">
      <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white/90 to-white/50 mb-4 flex items-center gap-2">
        <Sparkles size={18} className="text-violet-400" /> Ask AI
      </h1>

      <div className="flex-1 overflow-y-auto space-y-3 pb-4" aria-live="polite">
        {messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                className="px-3 py-2 bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] rounded-xl text-sm text-white/60 hover:text-white/90 transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap ${
              m.role === 'user'
                ? 'ml-auto bg-violet-500/20 text-white/90'
                : 'bg-white/[0.04] border border-white/[0.06] text-white/80'
            }`}
          >
            {m.content}
          </div>
        ))}
        {sending && <LoaderIcon className="w-4 h-4 text-white/50 animate-spin" />}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
        className="flex gap-2 backdrop-blur-xl bg-white/[0.03] border border-white/[0.06] rounded-2xl p-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your spending…"
          aria-label="Message"
          className="flex-1 bg-transparent px-3 text-sm text-white/90 placeholder:text-white/30 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send"
          className="p-2.5 rounded-xl bg-white text-black disabled:bg-white/[0.05] disabled:text-white/40 transition-colors"
        >
          <SendIcon size={16} />
        </button>
      </form>
    </div>
  )
}
