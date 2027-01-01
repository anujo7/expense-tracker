import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { CategoryIcon } from '../ui/CategoryIcon'
import { useCategories } from '../../hooks/useCategories'
import { useExpenseActions } from '../../hooks/useExpenses'
import { toLocalDatetimeString } from '../../utils/format'
import { Wifi, Banknote } from 'lucide-react'
import type { Expense, ExpenseFormData } from '../../types'

interface ExpenseModalProps {
  isOpen: boolean
  onClose: () => void
  expense?: Expense | null
  onSaved?: () => void
}

export function ExpenseModal({ isOpen, onClose, expense, onSaved }: ExpenseModalProps) {
  const { categories } = useCategories()
  const { addExpense, updateExpense } = useExpenseActions()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState<ExpenseFormData>({
    amount: '',
    category_id: '',
    note: '',
    expense_date: toLocalDatetimeString(new Date()),
    payment_mode: 'online',
  })

  useEffect(() => {
    if (isOpen) {
      if (expense) {
        setForm({
          amount: String(expense.amount),
          category_id: expense.category_id || '',
          note: expense.note || '',
          expense_date: toLocalDatetimeString(new Date(expense.expense_date)),
          payment_mode: expense.payment_mode || 'online',
        })
      } else {
        setForm({
          amount: '',
          category_id: categories[0]?.id || '',
          note: '',
          expense_date: toLocalDatetimeString(new Date()),
          payment_mode: 'online',
        })
      }
    }
  }, [isOpen, expense, categories])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.amount || parseFloat(form.amount) <= 0) {
      toast.error('Please enter a valid amount')
      return
    }

    setLoading(true)
    const formData = {
      ...form,
      expense_date: new Date(form.expense_date).toISOString(),
    }

    const { error } = expense
      ? await updateExpense(expense.id, formData)
      : await addExpense(formData)

    setLoading(false)
    if (error) {
      toast.error(`Failed to ${expense ? 'update' : 'add'} expense`)
    } else {
      toast.success(`Expense ${expense ? 'updated' : 'added'}`)
      onSaved?.()
      onClose()
    }
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={expense ? 'Edit expense' : 'Add expense'}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1.5">
          <label htmlFor="expense-amount" className="block text-sm font-medium text-zinc-200">Amount (₹)</label>
          <input
            id="expense-amount"
            type="number"
            inputMode="decimal"
            step="0.01"
            placeholder="0.00"
            value={form.amount}
            onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
            className="w-full bg-dark-bg border border-zinc-500 rounded-xl px-4 py-4 text-ink text-2xl font-semibold placeholder:text-muted focus:border-accent transition-colors"
            data-autofocus
          />
        </div>

        <fieldset>
          <legend className="block text-sm font-medium text-zinc-200 mb-2">Category</legend>
          <div className="grid grid-cols-4 gap-2">
            {categories.map(cat => (
              <button
                key={cat.id}
                type="button"
                aria-pressed={form.category_id === cat.id}
                onClick={() => setForm(f => ({ ...f, category_id: cat.id }))}
                className={`flex flex-col items-center gap-1.5 min-h-11 py-2.5 rounded-xl border transition-colors ${
                  form.category_id === cat.id
                    ? 'border-accent bg-dark-border'
                    : 'border-dark-border hover:border-zinc-700'
                }`}
              >
                <CategoryIcon icon={cat.icon} color={cat.color} size={18} />
                <span className={`text-xs break-words w-full text-center ${form.category_id === cat.id ? 'text-ink' : 'text-muted'}`}>
                  {cat.name}
                </span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="block text-sm font-medium text-zinc-200 mb-2">Payment mode</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['online', 'cash'] as const).map(mode => (
              <button
                key={mode}
                type="button"
                aria-pressed={form.payment_mode === mode}
                onClick={() => setForm(f => ({ ...f, payment_mode: mode }))}
                className={`flex items-center justify-center gap-2 min-h-11 rounded-xl border text-sm font-medium transition-colors ${
                  form.payment_mode === mode
                    ? 'border-accent bg-dark-border text-ink'
                    : 'border-dark-border text-muted hover:border-zinc-700'
                }`}
              >
                {mode === 'online' ? <Wifi size={15} aria-hidden /> : <Banknote size={15} aria-hidden />}
                {mode === 'online' ? 'Online' : 'Cash'}
              </button>
            ))}
          </div>
        </fieldset>

        <Input
          label="Note (optional)"
          type="text"
          placeholder="What was this for?"
          value={form.note}
          onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
        />

        <Input
          label="Date and time"
          type="datetime-local"
          value={form.expense_date}
          onChange={e => setForm(f => ({ ...f, expense_date: e.target.value }))}
        />

        <div className="flex gap-3 pt-2 pb-1 border-t border-dark-border -mx-6 px-6">
          <Button variant="secondary" type="button" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button type="submit" loading={loading} className="flex-1">
            {expense ? 'Update' : 'Add expense'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
