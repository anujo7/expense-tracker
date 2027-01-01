import { LoadError } from '../components/ui/LoadError'
import { useRef, useState, useEffect } from 'react'
import { ChevronDown, SendIcon, LoaderIcon, Sparkles, RotateCcw, Trash2, Check } from 'lucide-react'
import { subDays } from 'date-fns'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useExpenses } from '../hooks/useExpenses'
import { useBudgets } from '../hooks/useBudgets'
import { useCategories } from '../hooks/useCategories'
import { useSplitBills } from '../hooks/useSplitBills'
import { myPeopleTotals } from '../utils/split'
import { STARTERS, buildContext, localAnswer, modelHistory, type Msg } from '../utils/chat'

export function ChatPage() {
  const { user } = useAuth()
  // ponytail: last 90 days sent as plain text; move to server-side tool calls if history needs to go further back
  const [since] = useState(() => subDays(new Date(), 90).toISOString())
  const { expenses, loading: expensesLoading, loadError: expensesError } = useExpenses({ startDate: since })
  const { budget, categoryBudgets, loading: budgetsLoading, loadError: budgetsError } = useBudgets()
  const { categories, loading: categoriesLoading, loadError: categoriesError } = useCategories()
  const { bills, loading: billsLoading, loadError: billsError } = useSplitBills()
  const failed = expensesError || budgetsError || categoriesError || billsError
  const loading = expensesLoading || budgetsLoading || categoriesLoading || billsLoading

  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [includePrivate, setIncludePrivate] = useState(false)
  // Bumped by Clear so a reply still in flight is thrown away.
  const generation = useRef(0)
  const endRef = useRef<HTMLDivElement>(null)

  // Braces matter: scrollIntoView returns a Promise in newer browsers, and React would call it as a cleanup and crash.
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const data = () => ({ expenses, categories, budget, categoryBudgets, people: myPeopleTotals(bills, user?.email) })

  // `history` ends with the user message being answered.
  const askModel = async (history: Msg[]) => {
    const mine = ++generation.current
    setMessages(history)
    setSending(true)
    let reply: Msg
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token ?? ''}` },
        body: JSON.stringify({
          messages: modelHistory(history, includePrivate),
          context: buildContext(data(), includePrivate),
        }),
      })
      const json = await res.json().catch(() => ({}))
      reply = res.ok && json.reply
        ? { role: 'assistant', content: json.reply, private: includePrivate }
        : { role: 'assistant', content: json.error || `Request failed (HTTP ${res.status})`, error: true }
    } catch {
      reply = { role: 'assistant', content: 'Network error.', error: true }
    }
    if (mine !== generation.current) return
    setMessages([...history, reply])
    setSending(false)
  }

  const send = (text: string) => {
    const content = text.trim()
    if (!content || sending || failed || loading) return
    setInput('')
    const answer = localAnswer(content, data())
    if (answer) {
      setMessages([...messages, { role: 'user', content, local: true }, { role: 'assistant', content: answer, local: true }])
      return
    }
    // A failed question that was not retried is left out of the history.
    const kept = messages.at(-1)?.error ? messages.slice(0, -2) : messages
    askModel([...kept, { role: 'user', content, private: includePrivate }])
  }

  const retry = () => {
    const history = messages.slice(0, -1)
    const question = history[history.length - 1]
    askModel([...history.slice(0, -1), { ...question, private: includePrivate }])
  }

  const clear = () => {
    generation.current++
    setIncludePrivate(false)
    setMessages([])
    setSending(false)
  }

  return (
    <div className="p-4 sm:p-8 max-w-2xl mx-auto flex flex-col h-[calc(100dvh-6rem-env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-3 mb-3">
        <h1 className="text-2xl font-semibold tracking-tight text-ink flex items-center gap-2">
          <Sparkles size={20} className="text-accent" aria-hidden /> Ask AI
        </h1>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={clear}
            className="flex items-center gap-1.5 px-4 min-h-11 rounded-full text-sm text-muted hover:text-ink hover:bg-dark-border transition-colors"
          >
            <Trash2 size={14} aria-hidden /> Clear
          </button>
        )}
      </header>

      <details className="group mb-3 rounded-2xl border border-dark-border bg-dark-card px-4 text-xs text-muted">
        <summary className="cursor-pointer min-h-11 flex items-center text-sm text-zinc-200">
          What gets shared with AI{includePrivate ? ' (notes and names on)' : ''}
          <ChevronDown size={16} className="ml-auto shrink-0 text-muted group-open:rotate-180" aria-hidden />
        </summary>
        <div className="pb-3 space-y-2">
          <p>The four suggested questions are answered on this device and are not sent to the AI.</p>
          <p>
            Anything else goes to an AI model through OpenRouter, with your typed messages, budgets, category names,
            90 days of expenses (date, amount, category, payment mode) and unsettled split amounts.
            Expense notes, people's names and bill titles stay out unless you turn them on.
          </p>
          <label className="relative flex items-center gap-3 min-h-11 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={includePrivate}
              onChange={(e) => setIncludePrivate(e.target.checked)}
              disabled={sending}
              className="peer absolute inset-0 size-full opacity-0 cursor-pointer"
            />
            <span aria-hidden className="size-5 shrink-0 flex items-center justify-center rounded border border-zinc-500 peer-checked:border-accent peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent peer-disabled:opacity-50 text-dark-bg peer-checked:[&_svg]:opacity-100">
              <Check size={14} strokeWidth={3} className="opacity-0" />
            </span>
            Include notes, names and bill titles
          </label>
        </div>
      </details>

      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pb-4" aria-live="polite">
        {messages.length === 0 && (
          <div className="bg-dark-card border border-dark-border rounded-2xl divide-y divide-dark-border overflow-hidden">
            {STARTERS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => send(s)}
                disabled={loading || failed}
                className="block w-full min-h-11 px-4 py-3 text-left text-sm text-zinc-200 hover:bg-dark-border hover:text-ink transition-colors disabled:text-muted"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {failed && <LoadError />}
        {loading && <p className="text-xs text-muted">Loading your data…</p>}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`w-fit max-w-[85%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap break-words ${
              m.role === 'user'
                ? 'ml-auto bg-dark-border text-ink'
                : m.error
                  ? 'bg-red-500/10 border border-red-400/40 text-red-300'
                  : 'bg-dark-card border border-dark-border text-zinc-200'
            }`}
          >
            {m.content}
            {m.local && m.role === 'assistant' && (
              <span className="block mt-1.5 text-xs text-muted">Calculated on this device</span>
            )}
            {m.error && i === messages.length - 1 && (
              <button type="button" disabled={failed || loading} onClick={retry} className="mt-1 -mb-2 min-h-11 flex items-center gap-1.5 font-medium text-ink hover:underline">
                <RotateCcw size={14} aria-hidden /> Retry
              </button>
            )}
          </div>
        ))}
        {sending && <LoaderIcon className="w-4 h-4 text-accent animate-spin" aria-label="Thinking" />}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
        className="flex gap-2 bg-dark-card border border-zinc-500 focus-within:border-accent rounded-full p-1.5 pl-4"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your spending…"
          aria-label="Message"
          maxLength={2000}
          className="flex-1 min-w-0 bg-transparent text-ink placeholder:text-muted outline-none"
        />
        <button
          type="submit"
          disabled={sending || failed || loading || !input.trim()}
          aria-label="Send"
          className="btn-pill size-11 shrink-0 flex items-center justify-center disabled:text-muted"
        >
          <SendIcon size={16} />
        </button>
      </form>
    </div>
  )
}
