import { LoadError } from '../components/ui/LoadError'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { motion } from 'framer-motion'
import { SpentCard } from '../components/dashboard/SpentCard'
import { BudgetCard } from '../components/dashboard/BudgetCard'
import { ExpenseList } from '../components/expenses/ExpenseList'
import { CardSkeleton, ListSkeleton } from '../components/ui/Skeleton'
import { useExpenses } from '../hooks/useExpenses'
import { useBudgets } from '../hooks/useBudgets'
import { getCurrentMonth } from '../utils/format'
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  startOfDay,
  endOfDay,
  subMonths,
  getDate,
  format,
} from 'date-fns'

export function DashboardPage() {
  const now = useMemo(() => new Date(), [])
  const monthStart = startOfMonth(now).toISOString()
  const monthEnd = endOfMonth(now).toISOString()

  const { expenses, loadError, loading: expLoading, refetch } = useExpenses({
    startDate: monthStart,
    endDate: monthEnd,
  })
  const lastMonthStart = startOfMonth(subMonths(now, 1)).toISOString()
  const lastMonthEnd = endOfMonth(subMonths(now, 1)).toISOString()
  const { expenses: lastMonthExpenses, loadError: lastFailed, loading: lastMonthLoading } = useExpenses({
    startDate: lastMonthStart,
    endDate: lastMonthEnd,
  })
  const { budget, loadError: budgetFailed, loading: budgetLoading } = useBudgets(getCurrentMonth())

  const totalThisMonth = useMemo(
    () => expenses.reduce((sum, e) => sum + e.amount, 0),
    [expenses]
  )

  const totalLastMonth = useMemo(
    () => lastMonthExpenses.reduce((sum, e) => sum + e.amount, 0),
    [lastMonthExpenses]
  )

  const totalThisWeek = useMemo(() => {
    const weekStart = startOfWeek(now, { weekStartsOn: 1 })
    const weekEnd = endOfWeek(now, { weekStartsOn: 1 })
    return [...lastMonthExpenses, ...expenses]
      .filter(e => {
        const d = new Date(e.expense_date)
        return d >= weekStart && d <= weekEnd
      })
      .reduce((sum, e) => sum + e.amount, 0)
  }, [expenses, lastMonthExpenses, now])

  const totalToday = useMemo(() => {
    const dayStart = startOfDay(now)
    const dayEnd = endOfDay(now)
    return expenses
      .filter(e => {
        const d = new Date(e.expense_date)
        return d >= dayStart && d <= dayEnd
      })
      .reduce((sum, e) => sum + e.amount, 0)
  }, [expenses, now])

  const avgDailySpend = useMemo(() => {
    const dayOfMonth = getDate(now)
    return dayOfMonth > 0 ? totalThisMonth / dayOfMonth : 0
  }, [totalThisMonth, now])

  const momChange = useMemo(() => {
    if (totalLastMonth === 0) return undefined
    return ((totalThisMonth - totalLastMonth) / totalLastMonth) * 100
  }, [totalThisMonth, totalLastMonth])

  const recentExpenses = expenses.slice(0, 15)
  const loading = expLoading || budgetLoading || lastMonthLoading

  if (loadError || lastFailed || budgetFailed) return <LoadError />

  return (
    <motion.div
      className="p-4 pb-12 sm:p-8 sm:pb-24 max-w-2xl mx-auto space-y-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <header>
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-sm text-slate-400">{format(now, 'MMMM yyyy')}</p>
      </header>

      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <div className="grid grid-cols-2 gap-3">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        </div>
      ) : (
        <section aria-label="Spending overview" className="space-y-3">
          <BudgetCard spent={totalThisMonth} budget={budget?.total_budget || 0} />
          <div className="grid grid-cols-2 gap-3">
            <SpentCard total={totalToday} label="Today" />
            <SpentCard total={totalThisWeek} label="This week" />
            <SpentCard total={avgDailySpend} label="Daily average" />
            <SpentCard total={totalLastMonth} label="Last month" change={momChange} />
          </div>
        </section>
      )}

      <section aria-labelledby="recent-heading">
        <div className="flex items-center justify-between mb-2">
          <h2 id="recent-heading" className="text-base font-semibold text-slate-100">Recent expenses</h2>
          <Link
            to="/expenses"
            className="flex items-center gap-1 py-2 text-sm font-medium text-teal-300 hover:text-teal-200 transition-colors"
          >
            View all <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
        {loading ? <ListSkeleton /> : <ExpenseList expenses={recentExpenses} onUpdate={refetch} />}
      </section>
    </motion.div>
  )
}
