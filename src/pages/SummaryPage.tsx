import { LoadError } from '../components/ui/LoadError'
import { useState, useMemo } from 'react'
import {
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  eachDayOfInterval,
  eachMonthOfInterval,
  format,

} from 'date-fns'
import { SpentCard } from '../components/dashboard/SpentCard'
import { CategoryBreakdown } from '../components/summary/CategoryBreakdown'
import { SpendingChart } from '../components/summary/SpendingChart'
import { CardSkeleton } from '../components/ui/Skeleton'
import { useExpenses } from '../hooks/useExpenses'
import type { TimeRange, Category } from '../types'

const tabs: { key: TimeRange; label: string }[] = [
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
]

function getDateRange(range: TimeRange): { start: Date; end: Date } {
  const now = new Date()
  switch (range) {
    case 'week':
      return { start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) }
    case 'month':
      return { start: startOfMonth(now), end: endOfMonth(now) }
    case 'year':
      return { start: startOfYear(now), end: endOfYear(now) }
  }
}

export function SummaryPage() {
  const [range, setRange] = useState<TimeRange>('month')
  const { start, end } = getDateRange(range)

  const { expenses, loadError, loading } = useExpenses({
    startDate: start.toISOString(),
    endDate: end.toISOString(),
  })

  const total = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount, 0),
    [expenses]
  )

  const categoryData = useMemo(() => {
    const map = new Map<string, { category: Pick<Category, 'id' | 'name' | 'color' | 'icon'>; amount: number }>()
    for (const e of expenses) {
      const category = e.category ?? { id: 'other', name: 'Uncategorized', color: '#94a3b8', icon: 'tag' }
      const key = category.id
      const existing = map.get(key)
      if (existing) {
        existing.amount += e.amount
      } else {
        map.set(key, { category, amount: e.amount })
      }
    }
    const items = Array.from(map.values()).sort((a, b) => b.amount - a.amount)
    return items.map(item => ({
      ...item,
      percentage: total > 0 ? (item.amount / total) * 100 : 0,
    }))
  }, [expenses, total])

  const intervals = range === 'year' ? eachMonthOfInterval({ start, end }) : eachDayOfInterval({ start, end })
  const key = range === 'year' ? 'yyyy-MM' : 'yyyy-MM-dd'
  const amounts = new Map<string, number>()
  for (const expense of expenses) {
    const period = format(new Date(expense.expense_date), key)
    amounts.set(period, (amounts.get(period) ?? 0) + Math.round(expense.amount * 100))
  }
  const chartData = intervals.map(date => ({
    label: format(date, range === 'year' ? 'MMM' : range === 'week' ? 'EEE' : 'd'),
    amount: (amounts.get(format(date, key)) ?? 0) / 100,
  }))

  const rangeLabel = range === 'week' ? 'This week' : range === 'month' ? 'This month' : 'This year'

  if (loadError) return <LoadError />

  return (
    <div className="p-4 sm:p-8 max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Spending summary</h1>

      <div role="group" aria-label="Time range" className="flex bg-dark-card border border-dark-border rounded-xl p-1">
        {tabs.map(tab => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={range === tab.key}
            onClick={() => setRange(tab.key)}
            className={`flex-1 min-h-11 text-sm font-medium rounded-lg transition-colors ${
              range === tab.key ? 'bg-dark-border text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <>
          <SpentCard total={total} label={rangeLabel} prominent />

          <section className="bg-dark-card border border-dark-border rounded-2xl p-5">
            <h2 className="text-lg font-semibold tracking-tight text-ink mb-4">
              {range === 'year' ? 'Monthly trend' : 'Daily spending'}
            </h2>
            <SpendingChart data={chartData} />
          </section>

          <section className="bg-dark-card border border-dark-border rounded-2xl p-5">
            <h2 className="text-lg font-semibold tracking-tight text-ink mb-4">Category breakdown</h2>
            <CategoryBreakdown data={categoryData} />
          </section>
        </>
      )}
    </div>
  )
}
