import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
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

function SwipeableRow({ expense, onEdit, onDelete }: {
  expense: Expense
  onEdit: (e: Expense) => void
  onDelete: (e: Expense) => void
}) {
  const [dragging, setDragging] = useState(false)
  const color = expense.category?.color || '#6b7280'
  return (
    <div className="relative overflow-hidden">
      {dragging && (
        <div className="absolute inset-y-0 right-0 flex items-center justify-center w-20 bg-red-500/20">
          <Trash2 size={18} className="text-red-300" aria-hidden />
        </div>
      )}

      <motion.div
        className="relative flex items-center gap-2.5 pl-3 pr-1 py-1 bg-dark-card hover:bg-dark-border transition-colors"
        drag="x"
        dragDirectionLock
        dragSnapToOrigin
        dragConstraints={{ left: -120, right: 0 }}
        dragElastic={0.1}
        onDragStart={() => setDragging(true)}
        onDragEnd={(_: unknown, info: PanInfo) => {
          setDragging(false)
          if (info.offset.x < -80) onDelete(expense)
        }}
      >
        <CategoryIcon
          icon={expense.category?.icon || 'tag'}
          color={color}
          size={18}
          className="shrink-0"
        />

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="shrink-0 max-w-full truncate text-sm font-medium text-ink">
              {expense.category?.name || 'Uncategorized'}
            </span>
            {expense.note && (
              <span className="min-w-0 truncate text-xs text-muted">{expense.note}</span>
            )}
          </div>
          <p className="text-xs text-muted">
            {formatTime(expense.expense_date)} · {expense.payment_mode === 'cash' ? 'Cash' : 'Online'}
          </p>
        </div>

        <span className="text-sm font-semibold tabular-nums text-ink whitespace-nowrap">
          {formatINR(expense.amount)}
        </span>

        <div className="flex shrink-0">
          <button
            type="button"
            aria-label={`Edit ${expense.category?.name || 'expense'}, ${formatINR(expense.amount)}`}
            onClick={() => onEdit(expense)}
            className="flex items-center justify-center w-11 h-11 rounded-lg text-muted hover:text-ink transition-colors"
          >
            <Pencil size={16} aria-hidden />
          </button>
          <button
            type="button"
            aria-label={`Delete ${expense.category?.name || 'expense'}, ${formatINR(expense.amount)}`}
            onClick={() => onDelete(expense)}
            className="flex items-center justify-center w-11 h-11 rounded-lg text-muted hover:text-red-300 transition-colors"
          >
            <Trash2 size={16} aria-hidden />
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
              <div className="flex items-baseline justify-between mb-2 px-1">
                <span className="text-sm font-medium text-muted">
                  {getDayLabel(dateKey)}
                </span>
                <span className="text-sm font-medium tabular-nums text-muted">
                  {formatINR(dayTotal)}
                </span>
              </div>
              <div className="bg-dark-card border border-dark-border rounded-2xl overflow-hidden divide-y divide-dark-border">
                {groupExpenses.map(expense => (
                  <SwipeableRow
                    key={expense.id}
                    expense={expense}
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
        title="Delete expense"
        message={`Are you sure you want to delete this ${formatINR(deletingExpense?.amount || 0)} expense?`}
        loading={deleteLoading}
      />
    </>
  )
}
