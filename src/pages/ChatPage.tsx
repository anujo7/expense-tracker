import { LoadError } from '../components/ui/LoadError'
import { useRef, useState, useEffect } from 'react'
import { SendIcon, LoaderIcon, Sparkles, RotateCcw, Trash2 } from 'lucide-react'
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
    <div className="p-4 sm:p-8 max-w-2xl mx-auto flex flex-col h-[calc(100dvh-6rem-env(safe-area-inset-bottom))] sm:h-[calc(100dvh-2rem)]">
      <header className="flex items-center justify-between gap-3 mb-3">
        <h1 className="text-xl font-bold text-white/90 flex items-center gap-2">
          <Sparkles size={18} className="text-indigo-400" aria-hidden /> Ask AI
        </h1>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={clear}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm text-white/60 hover:text-white hover:bg-indigo-500/15 transition-colors"
          >
            <Trash2 size={14} aria-hidden /> Clear
          </button>
        )}
      </header>

      <details className="mb-3 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-3 py-2 text-xs text-white/60">
        <summary className="cursor-pointer text-indigo-200">
          What gets shared with AI{includePrivate ? ' (notes and names on)' : ''}
        </summary>
        <div className="mt-2 space-y-2">
          <p>The four suggested questions are answered on this device and are not sent to the AI.</p>
          <p>
            Anything else goes to an AI model through OpenRouter, with your typed messages, budgets, category names,
            90 days of expenses (date, amount, category, payment mode) and unsettled split amounts.
            Expense notes, people's names and bill titles stay out unless you turn them on.
          </p>
          <label className="flex items-center gap-2 text-white/80 cursor-pointer">
            <input
              type="checkbox"
              checked={includePrivate}
              onChange={(e) => setIncludePrivate(e.target.checked)}
              disabled={sending}
              className="size-4 accent-indigo-500"
            />
            Include notes, names and bill titles
          </label>
        </div>
      </details>

      <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pb-4" aria-live="polite">
        {messages.length === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {STARTERS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => send(s)}
                disabled={loading || failed}
                className="p-3 text-left bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-400/20 rounded-xl text-sm text-white/70 hover:text-white transition-colors disabled:opacity-40"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {failed && <LoadError />}
        {loading && <p className="text-xs text-white/40">Loading your data…</p>}
        {messages.map((m, i) => (
          <div
            key={i}
            className={`w-fit max-w-[85%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap break-words ${
              m.role === 'user'
                ? 'ml-auto bg-indigo-500/30 text-white/90'
                : m.error
                  ? 'bg-red-500/10 border border-red-400/20 text-red-200'
                  : 'bg-indigo-950/40 border border-indigo-400/15 text-white/80'
            }`}
          >
            {m.content}
            {m.local && m.role === 'assistant' && (
              <span className="block mt-1.5 text-[11px] text-indigo-300/70">Calculated on this device</span>
            )}
            {m.error && i === messages.length - 1 && (
              <button type="button" disabled={failed || loading} onClick={retry} className="mt-2 flex items-center gap-1.5 font-medium text-white hover:underline">
                <RotateCcw size={14} aria-hidden /> Retry
              </button>
            )}
          </div>
        ))}
        {sending && <LoaderIcon className="w-4 h-4 text-indigo-300 animate-spin" aria-label="Thinking" />}
        <div ref={endRef} />
      </div>

      {/* Right margin keeps Send clear of the floating add button. */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
        className="flex gap-2 mr-16 lg:mr-0 backdrop-blur-xl bg-indigo-950/40 border border-indigo-400/20 focus-within:border-indigo-400/60 rounded-2xl p-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about your spending…"
          aria-label="Message"
          maxLength={2000}
          className="flex-1 min-w-0 bg-transparent px-3 text-base sm:text-sm text-white/90 placeholder:text-white/30 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || failed || loading || !input.trim()}
          aria-label="Send"
          className="p-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white disabled:bg-white/[0.05] disabled:text-white/40 transition-colors"
        >
          <SendIcon size={16} />
        </button>
      </form>
    </div>
  )
}
