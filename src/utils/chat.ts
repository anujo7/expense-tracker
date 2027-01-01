import { endOfMonth, format, startOfMonth, subDays } from 'date-fns'
import { formatINR } from './format'
import type { PersonTotal } from './split'
import type { Budget, Category, CategoryBudget, Expense } from '../types'

export const STARTERS = [
  'How much did I spend this month?',
  'What is my biggest category lately?',
  'Am I on track with my budget?',
  'Who owes me money?',
] as const

export interface ChatData {
  expenses: Expense[]
  categories: Category[]
  budget: Budget | null
  categoryBudgets: CategoryBudget[]
  people: PersonTotal[]
}

// Sums in paise so totals don't pick up floating point drift.
const sum = (xs: number[]) => xs.reduce((a, x) => a + Math.round(x * 100), 0) / 100

const categoryName = (data: ChatData, id: string | null) =>
  data.categories.find((c) => c.id === id)?.name ?? 'Uncategorized'

// Same local-time month window as the dashboard.
const thisMonth = (data: ChatData, now: Date) =>
  data.expenses.filter((e) => {
    const d = new Date(e.expense_date)
    return d >= startOfMonth(now) && d <= endOfMonth(now)
  })

function byCategory(data: ChatData, expenses: Expense[]) {
  const groups = new Map<string, number>()
  for (const e of expenses) {
    const name = e.category?.name ?? categoryName(data, e.category_id)
    groups.set(name, sum([groups.get(name) ?? 0, e.amount]))
  }
  return groups
}

/** Exact answer for a starter question, computed on-device; null for anything else. */
export function localAnswer(question: string, data: ChatData, now = new Date()): string | null {
  const month = thisMonth(data, now)
  const spent = sum(month.map((e) => e.amount))

  const normalized = question.trim().toLowerCase().replace(/\?$/, '')
  switch (STARTERS.find(s => s.slice(0, -1).toLowerCase() === normalized)) {
    case STARTERS[0]:
      return `You spent ${formatINR(spent)} in ${format(now, 'MMMM yyyy')}, across ${month.length} expense${month.length === 1 ? '' : 's'}.`

    case STARTERS[1]: {
      const from = subDays(now, 30)
      const totals = byCategory(data, data.expenses.filter((e) => {
        const d = new Date(e.expense_date)
        return d >= from && d <= now
      }))
      if (!totals.size) return 'No expenses in the last 30 days.'
      const top = Math.max(...totals.values())
      const names = [...totals].filter(([, total]) => total === top).map(([name]) => name)
      const all = sum([...totals.values()])
      const share = all > 0 ? ` (${Math.round((top / all) * 100)}% of ${formatINR(all)})` : ''
      return `Over the last 30 days: ${names.join(' and ')}, ${formatINR(top)}${names.length > 1 ? ' each' : ''}${share}.`
    }

    case STARTERS[2]: {
      const totals = byCategory(data, month)
      const over = data.categoryBudgets.flatMap((b) => {
        const name = categoryName(data, b.category_id)
        const diff = sum([totals.get(name) ?? 0, -b.budget_amount])
        return diff > 0 ? [`${name}: over by ${formatINR(diff)}`] : []
      })
      const categories = over.length
        ? `\nCategories over budget:\n${over.join('\n')}`
        : data.categoryBudgets.length ? '\nNo category is over its budget.' : ''
      const total = data.budget?.total_budget
      if (!total) return `No monthly budget is set. Spent so far: ${formatINR(spent)}. You can set one in Settings.${categories}`

      const left = sum([total, -spent])
      if (left < 0) return `No. You spent ${formatINR(spent)} of ${formatINR(total)}, ${formatINR(-left)} over budget.${categories}`
      // ponytail: straight-line pace, so a rent payment on the 1st reads as "ahead of pace"
      const pace = Math.round((total * now.getDate() * 100) / endOfMonth(now).getDate()) / 100
      const verdict = spent <= pace ? 'Yes, you are on track overall.' : 'Not quite, you are ahead of an even daily pace.'
      return `${verdict}\nSpent ${formatINR(spent)} of ${formatINR(total)}, ${formatINR(left)} left.\nEven pace by today: ${formatINR(pace)}.${categories}`
    }

    case STARTERS[3]: {
      const owing = data.people.filter((p) => p.net > 0)
      if (!owing.length) return 'Nobody owes you money on your split bills right now.'
      return [
        `You are owed ${formatINR(sum(owing.map((p) => p.net)))} in total:`,
        ...owing.map((p) => `${p.name}: ${formatINR(p.net)}`),
      ].join('\n')
    }

    default:
      return null
  }
}

/** The data sent to the model. Notes, people's names and bill titles only with `includePrivate`. */
export function buildContext(data: ChatData, includePrivate = false, now = new Date()): string {
  return [
    `Today: ${format(now, 'yyyy-MM-dd')}`,
    `Current month total (calculated): ${sum(thisMonth(data, now).map(e => e.amount))}`,
    `Monthly budget (current month): ${data.budget?.total_budget ?? 'not set'}`,
    'Category budgets: ' + (data.categoryBudgets.map((b) => `${categoryName(data, b.category_id)}=${b.budget_amount}`).join(', ') || 'none'),
    'Categories: ' + data.categories.map((c) => c.name).join(', '),
    `Expense notes, people's names and bill titles: ${includePrivate ? 'included' : 'withheld by the user'}`,
    '',
    // Before the expenses: the server truncates long context from the end.
    'Split bills, unsettled balances (positive = they owe the user, negative = user owes them):',
    ...data.people.map((p, i) =>
      includePrivate
        ? `${p.name}: ${p.net} (bills: ${p.bills.map((b) => `${b.title} ${b.net}`).join('; ')})`
        : `Person ${i + 1}: ${p.net}`
    ),
    '',
    `Expenses, last 90 days (date | amount | category | payment mode${includePrivate ? ' | note' : ''}):`,
    ...data.expenses.map((e) =>
      [
        format(new Date(e.expense_date), 'yyyy-MM-dd'),
        e.amount,
        e.category?.name ?? categoryName(data, e.category_id),
        e.payment_mode,
        ...(includePrivate ? [e.note] : []),
      ].join(' | ')
    ),
  ].join('\n')
}

export interface Msg {
  role: 'user' | 'assistant'
  content: string
  local?: boolean   // answered on-device; never sent to the model
  error?: boolean   // failed request; never sent to the model
  private?: boolean // exchanged while sharing was on; dropped from history once it's off
}

export const modelHistory = (messages: Msg[], includePrivate: boolean) =>
  messages
    .filter((m) => !m.local && !m.error && (includePrivate || !m.private))
    .map(({ role, content }) => ({ role, content }))
