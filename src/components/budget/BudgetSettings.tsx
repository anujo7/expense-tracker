import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Input } from '../ui/Input'
import { Button } from '../ui/Button'
import { CategoryIcon } from '../ui/CategoryIcon'
import { ProgressBar } from '../ui/ProgressBar'
import { useBudgets } from '../../hooks/useBudgets'
import { useCategories } from '../../hooks/useCategories'
import { formatINR, getCurrentMonth, getMonthLabel } from '../../utils/format'
import type { Expense } from '../../types'

interface BudgetSettingsProps {
  expenses: Expense[]
}

export function BudgetSettings({ expenses }: BudgetSettingsProps) {
  const { budget, categoryBudgets, setBudgetAmount, setCategoryBudgetAmount } = useBudgets()
  const { categories } = useCategories()
  const [totalInput, setTotalInput] = useState(budget?.total_budget?.toString() || '')
  const [catInputs, setCatInputs] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)

  useEffect(() => {
    if (budget?.total_budget != null) setTotalInput(budget.total_budget.toString())
  }, [budget?.total_budget])

  const currentMonth = getCurrentMonth()

  const handleSaveTotal = async () => {
    const amount = parseFloat(totalInput)
    if (isNaN(amount) || amount < 0) {
      toast.error('Please enter a valid amount')
      return
    }
    setSaving('total')
    const { error } = await setBudgetAmount(amount)
    setSaving(null)
    if (error) toast.error('Failed to save budget')
    else toast.success('Budget updated')
  }

  const handleSaveCategoryBudget = async (categoryId: string) => {
    const input = catInputs[categoryId]
    const amount = parseFloat(input)
    if (isNaN(amount) || amount < 0) {
      toast.error('Please enter a valid amount')
      return
    }
    setSaving(categoryId)
    const { error } = await setCategoryBudgetAmount(categoryId, amount)
    setSaving(null)
    if (error) toast.error('Failed to save category budget')
    else toast.success('Category budget updated')
  }

  const getSpentForCategory = (categoryId: string) =>
    expenses
      .filter(e => e.category_id === categoryId)
      .reduce((sum, e) => sum + e.amount, 0)

  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-ink">Budget for {getMonthLabel(currentMonth)}</h2>
        <p className="text-sm text-muted">Set your spending limits</p>
      </div>

      <div className="bg-dark-card border border-dark-border rounded-2xl divide-y divide-dark-border">
        <div className="p-4 space-y-3">
          <h3 className="text-sm font-medium text-zinc-200">Overall monthly budget</h3>
          <div className="flex gap-3">
            <Input
              type="number"
              inputMode="decimal"
              placeholder="e.g. 30000"
              aria-label="Overall monthly budget"
              value={totalInput}
              onChange={e => setTotalInput(e.target.value)}
              className="flex-1"
            />
            <Button onClick={handleSaveTotal} loading={saving === 'total'}>
              Save
            </Button>
          </div>
        </div>

        {categories.map(cat => {
          const catBudget = categoryBudgets.find(cb => cb.category_id === cat.id)
          const spent = getSpentForCategory(cat.id)
          const budgetVal = catBudget?.budget_amount || 0
          const inputVal = catInputs[cat.id] ?? (catBudget?.budget_amount?.toString() || '')

          return (
            <div key={cat.id} className="p-4 space-y-3">
              <div className="flex items-center gap-3">
                <CategoryIcon icon={cat.icon} color={cat.color} size={16} />
                <span className="text-sm text-zinc-200 flex-1">{cat.name}</span>
                {budgetVal > 0 && (
                  <span className="text-xs text-muted">
                    {formatINR(spent)} / {formatINR(budgetVal)}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Input
                  type="number"
                  inputMode="decimal"
                  placeholder="No limit"
                  aria-label={`${cat.name} budget`}
                  value={inputVal}
                  onChange={e =>
                    setCatInputs(prev => ({ ...prev, [cat.id]: e.target.value }))
                  }
                  className="flex-1"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`Set ${cat.name} budget`}
                  onClick={() => handleSaveCategoryBudget(cat.id)}
                  loading={saving === cat.id}
                >
                  Set
                </Button>
              </div>
              {budgetVal > 0 && <ProgressBar value={spent} max={budgetVal} />}
            </div>
          )
        })}
      </div>
    </section>
  )
}
