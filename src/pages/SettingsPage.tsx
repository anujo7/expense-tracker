import { LoadError } from '../components/ui/LoadError'
import { LogOut } from 'lucide-react'
import { CategoryManager } from '../components/categories/CategoryManager'
import { BudgetSettings } from '../components/budget/BudgetSettings'
import { Button } from '../components/ui/Button'
import { useAuth } from '../hooks/useAuth'
import { useExpenses } from '../hooks/useExpenses'
import { startOfMonth, endOfMonth } from 'date-fns'

export function SettingsPage() {
  const { user, signOut } = useAuth()

  const now = new Date()
  const monthStart = startOfMonth(now).toISOString()
  const monthEnd = endOfMonth(now).toISOString()

  const { expenses, loadError } = useExpenses({
    startDate: monthStart,
    endDate: monthEnd,
  })

  if (loadError) return <LoadError />

  return (
    <div className="p-4 sm:p-8 max-w-2xl mx-auto space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Settings</h1>

      <BudgetSettings expenses={expenses} />

      <CategoryManager />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight text-ink">Account</h2>
        <div className="bg-dark-card border border-dark-border rounded-2xl divide-y divide-dark-border">
          <p className="p-4 text-sm text-muted break-all">{user?.email}</p>
          <div className="p-4">
            <Button variant="danger" onClick={signOut}>
              <LogOut size={16} />
              Sign out
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
