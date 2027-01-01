import { LoadError } from '../components/ui/LoadError'
import { useState, useMemo } from 'react'
import { Download, Filter, Search } from 'lucide-react'
import { motion } from 'framer-motion'
import { ExpenseList } from '../components/expenses/ExpenseList'
import { ListSkeleton } from '../components/ui/Skeleton'
import { Button } from '../components/ui/Button'
import { useExpenses } from '../hooks/useExpenses'
import { useCategories } from '../hooks/useCategories'
import { formatINR, toLocalDatetimeString } from '../utils/format'

export function ExpensesPage() {
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const { expenses, loadError, loading, refetch } = useExpenses({
    startDate: startDate ? new Date(startDate + 'T00:00:00').toISOString() : undefined,
    endDate: endDate ? new Date(endDate + 'T23:59:59.999').toISOString() : undefined,
    categoryId: categoryFilter || undefined,
  })
  const { categories } = useCategories()

  const filteredExpenses = useMemo(() => {
    if (!searchQuery.trim()) return expenses
    const query = searchQuery.toLowerCase()
    return expenses.filter(
      e =>
        (e.note ?? '').toLowerCase().includes(query) ||
        (e.category?.name || '').toLowerCase().includes(query) ||
        e.amount.toString().includes(query)
    )
  }, [expenses, searchQuery])

  const total = useMemo(
    () => filteredExpenses.reduce((sum, e) => sum + e.amount, 0),
    [filteredExpenses]
  )

  const clearFilters = () => {
    setStartDate('')
    setEndDate('')
    setCategoryFilter('')
    setSearchQuery('')
  }

  const handleExport = () => {
    if (filteredExpenses.length === 0) return

    const escape = (value: string) => {
      const str = value.replace(/"/g, '""')
      return str.includes(',') || str.includes('\n') || str.includes('"') ? `"${str}"` : str
    }

    const rows = [
      ['Date', 'Category', 'Note', 'Amount'],
      ...filteredExpenses.map(e => [
        new Date(e.expense_date).toLocaleDateString('en-IN'),
        e.category?.name || 'Uncategorized',
        e.note || '',
        e.amount.toString(),
      ]),
    ]

    const csv = rows.map(row => row.map(escape).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `expenses_${toLocalDatetimeString(new Date()).slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const hasFilters = startDate || endDate || categoryFilter || searchQuery

  if (loadError) return <LoadError />

  const field = 'w-full bg-dark-bg border border-zinc-500 rounded-xl px-3 text-ink focus:border-accent transition-colors'

  return (
    <div className="p-4 sm:p-8 max-w-2xl mx-auto space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Expenses</h1>
          <p className="text-sm text-muted">
            {filteredExpenses.length} of {expenses.length} expenses · {formatINR(total)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleExport}>
            <Download size={14} aria-hidden />
            Export
          </Button>
          <Button
            variant={showFilters ? 'primary' : 'secondary'}
            size="sm"
            aria-expanded={showFilters}
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter size={14} aria-hidden />
            Filter
          </Button>
        </div>
      </div>

      <div className="relative">
        <Search size={16} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="text"
          aria-label="Search expenses"
          placeholder="Search by note, category, or amount..."
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          className={`${field} pl-10 pr-4 placeholder:text-muted`}
        />
      </div>

      {showFilters && (
        <motion.div
          className="bg-dark-card border border-dark-border rounded-2xl p-4 space-y-3"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="filter-from" className="block text-sm text-zinc-200 mb-1">From</label>
              <input
                id="filter-from"
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className={field}
              />
            </div>
            <div>
              <label htmlFor="filter-to" className="block text-sm text-zinc-200 mb-1">To</label>
              <input
                id="filter-to"
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className={field}
              />
            </div>
          </div>
          <div>
            <label htmlFor="filter-category" className="block text-sm text-zinc-200 mb-1">Category</label>
            <select
              id="filter-category"
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className={field}
            >
              <option value="">All categories</option>
              {categories.map(cat => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
          {hasFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </motion.div>
      )}

      {loading ? <ListSkeleton count={8} /> : <ExpenseList expenses={filteredExpenses} onUpdate={refetch} />}
    </div>
  )
}
