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
import { motion } from 'framer-motion'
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

  const rangeLabel = range === 'week' ? 'This Week' : range === 'month' ? 'This Month' : 'This Year'

  if (loadError) return <LoadError />

  return (
    <motion.div
      className="p-4 sm:p-8 max-w-2xl mx-auto space-y-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white/90 to-white/50">
        Spending Summary
      </h1>

      <div className="flex bg-dark-card border border-dark-border rounded-xl p-1">
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setRange(tab.key)}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all duration-200 ${
              range === tab.key
                ? 'bg-violet-500 text-white shadow-lg shadow-violet-500/20'
                : 'text-white/30 hover:text-white/60'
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

          <motion.div
            className="bg-dark-card border border-dark-border rounded-2xl p-5"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1 }}
          >
            <h3 className="text-sm font-medium text-slate-300 mb-4">
              {range === 'year' ? 'Monthly Trend' : 'Daily Spending'}
            </h3>
            <SpendingChart data={chartData} />
          </motion.div>

          <motion.div
            className="bg-dark-card border border-dark-border rounded-2xl p-5"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.2 }}
          >
            <h3 className="text-sm font-medium text-slate-300 mb-4">Category Breakdown</h3>
            <CategoryBreakdown data={categoryData} />
          </motion.div>
        </>
      )}
    </motion.div>
  )
}
