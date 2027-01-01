import { useState } from 'react'
import { Pencil, Trash2, Wifi, Banknote } from 'lucide-react'
import { format, isSameDay, subDays } from 'date-fns'
import toast from 'react-hot-toast'
import { motion, type PanInfo } from 'framer-motion'
import { CategoryIcon } from '../ui/CategoryIcon'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { EmptyState } from '../ui/EmptyState'
import { ExpenseModal } from './ExpenseModal'
import { useExpenseActions } from '../../hooks/useExpenses'
import { formatINR, formatTime } from '../../utils/format'
import type { Expense } from '../../types'

interface ExpenseListProps {
  expenses: Expense[]
  onUpdate?: () => void
}

function SwipeableRow({ expense, index, onEdit, onDelete }: {
  expense: Expense
  index: number
  onEdit: (e: Expense) => void
  onDelete: (e: Expense) => void
}) {
  return (
    <div className="relative overflow-hidden rounded-xl">
      <div className="absolute inset-y-0 right-0 flex items-center justify-center w-20 bg-red-500/20 sm:hidden">
        <Trash2 size={18} className="text-red-300" aria-hidden />
      </div>

      <motion.div
        className="flex items-center gap-2.5 sm:gap-3 p-3 sm:p-3.5 bg-dark-card rounded-xl border border-dark-border hover:bg-dark-hover transition-colors group relative"
        initial={{ opacity: 0, y: 5 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: index * 0.03 }}
        drag="x"
        dragDirectionLock
        dragSnapToOrigin
        dragConstraints={{ left: -120, right: 0 }}
        dragElastic={0.1}
        onDragEnd={(_: unknown, info: PanInfo) => {
          if (info.offset.x < -80) onDelete(expense)
        }}
      >
        <CategoryIcon
          icon={expense.category?.icon || 'tag'}
          color={expense.category?.color || '#6b7280'}
          size={18}
        />

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-medium text-slate-100 truncate">
              {expense.category?.name || 'Uncategorized'}
            </span>
            {expense.note && (
              <span className="text-xs text-slate-400 truncate">{expense.note}</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-400">{formatTime(expense.expense_date)}</span>
            {expense.payment_mode === 'cash'
              ? <Banknote size={12} className="text-teal-300" aria-label="Cash" />
              : <Wifi size={12} className="text-violet-400" aria-label="Online" />}
          </div>
        </div>

        <span className="text-sm font-semibold text-white/90 whitespace-nowrap">
          {formatINR(expense.amount)}
        </span>

        <div className="flex -mr-1 sm:gap-1 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
          <button
            type="button"
            aria-label={`Edit ${expense.category?.name || 'expense'}, ${formatINR(expense.amount)}`}
            onClick={() => onEdit(expense)}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
          >
            <Pencil size={14} />
          </button>
          <button
            type="button"
            aria-label={`Delete ${expense.category?.name || 'expense'}, ${formatINR(expense.amount)}`}
            onClick={() => onDelete(expense)}
            className="p-2 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/10 transition-colors"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </motion.div>
    </div>
  )
}

export function ExpenseList({ expenses, onUpdate }: ExpenseListProps) {
  const { deleteExpense } = useExpenseActions()
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [deletingExpense, setDeletingExpense] = useState<Expense | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const handleDelete = async () => {
    if (!deletingExpense) return
    setDeleteLoading(true)
    const { error } = await deleteExpense(deletingExpense.id)
    setDeleteLoading(false)
    if (error) {
      toast.error('Failed to delete expense')
    } else {
      toast.success('Expense deleted')
      onUpdate?.()
    }
    setDeletingExpense(null)
  }

  const today = new Date()
  const yesterday = subDays(today, 1)

  const grouped = (() => {
    const map = new Map<string, Expense[]>()
    for (const expense of expenses) {
      const key = format(new Date(expense.expense_date), 'yyyy-MM-dd')
      const group = map.get(key) || []
      group.push(expense)
      map.set(key, group)
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  })()

  const getDayLabel = (dateStr: string) => {
    const date = new Date(dateStr)
    if (isSameDay(date, today)) return 'Today'
    if (isSameDay(date, yesterday)) return 'Yesterday'
    return format(date, 'EEEE, d MMM')
  }

  if (expenses.length === 0) {
    return (
      <EmptyState
        title="No expenses yet"
        subtitle="Tap the + button to add your first expense"
      />
    )
  }

  return (
    <>
      <div className="space-y-6">
        {grouped.map(([dateKey, groupExpenses]) => {
          const dayTotal = groupExpenses.reduce((sum, e) => sum + e.amount, 0)
          return (
            <div key={dateKey}>
              <div className="flex items-center justify-between mb-2 px-1">
                <span className="text-xs font-medium text-slate-400 uppercase tracking-wide">
                  {getDayLabel(dateKey)}
                </span>
                <span className="text-xs font-medium text-slate-400">
                  {formatINR(dayTotal)}
                </span>
              </div>
              <div className="space-y-2">
                {groupExpenses.map((expense, index) => (
                  <SwipeableRow
                    key={expense.id}
                    expense={expense}
                    index={index}
                    onEdit={setEditingExpense}
                    onDelete={setDeletingExpense}
                  />
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <ExpenseModal
        isOpen={!!editingExpense}
        onClose={() => setEditingExpense(null)}
        expense={editingExpense}
        onSaved={onUpdate}
      />

      <ConfirmDialog
        isOpen={!!deletingExpense}
        onClose={() => setDeletingExpense(null)}
        onConfirm={handleDelete}
        title="Delete Expense"
        message={`Are you sure you want to delete this ${formatINR(deletingExpense?.amount || 0)} expense?`}
        loading={deleteLoading}
      />
    </>
  )
}
