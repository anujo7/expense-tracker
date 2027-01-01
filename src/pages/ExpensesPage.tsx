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

  return (
    <motion.div
      className="p-4 sm:p-8 max-w-2xl mx-auto space-y-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white/90 to-white/50">
            Expenses
          </h1>
          <p className="text-sm text-white/30">
            {filteredExpenses.length} of {expenses.length} expenses · {formatINR(total)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleExport}>
            <Download size={14} />
            Export
          </Button>
          <Button
            variant={showFilters ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter size={14} />
            Filter
          </Button>
        </div>
      </div>

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30" />
        <input
          type="text"
          placeholder="Search by note, category, or amount..."
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          className="w-full backdrop-blur-xl bg-white/[0.03] border border-white/[0.08] rounded-xl pl-9 pr-4 py-2.5 text-sm text-white/90 placeholder:text-white/20 focus:outline-none focus:border-violet-500/50 transition-all duration-200"
        />
      </div>

      {showFilters && (
        <motion.div
          className="backdrop-blur-xl bg-white/[0.05] border border-white/[0.09] rounded-xl p-4 space-y-3"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-white/30 mb-1">From</label>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="w-full backdrop-blur-xl bg-white/[0.03] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white/90 focus:outline-none focus:border-violet-500/50 transition-all duration-200"
              />
            </div>
            <div>
              <label className="block text-xs text-white/30 mb-1">To</label>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="w-full backdrop-blur-xl bg-white/[0.03] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white/90 focus:outline-none focus:border-violet-500/50 transition-all duration-200"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-white/30 mb-1">Category</label>
            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="w-full backdrop-blur-xl bg-white/[0.03] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white/90 focus:outline-none focus:border-violet-500/50 transition-all duration-200"
            >
              <option value="">All Categories</option>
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
    </motion.div>
  )
}
