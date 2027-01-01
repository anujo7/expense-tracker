import { ProgressBar } from '../ui/ProgressBar'
import { formatINR } from '../../utils/format'

interface BudgetCardProps {
  spent: number
  budget: number
}

export function BudgetCard({ spent, budget }: BudgetCardProps) {
  const remaining = budget - spent
  const percentage = budget > 0 ? (spent / budget) * 100 : 0
  const badge = percentage > 100
    ? 'bg-red-500/15 text-red-300'
    : percentage > 80
      ? 'bg-amber-500/15 text-amber-300'
      : 'bg-teal-400/15 text-teal-300'

  return (
    <div className="bg-linear-to-br from-indigo-950 to-dark-card border border-indigo-400/30 rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h2 className="text-sm font-medium text-slate-300">Spent this month</h2>
        {budget > 0 && (
          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${badge}`}>
            {Math.round(percentage)}% used
          </span>
        )}
      </div>

      <p className="text-3xl sm:text-4xl font-bold tabular-nums break-words text-white">{formatINR(spent)}</p>

      {budget > 0 ? (
        <>
          <ProgressBar value={spent} max={budget} className="my-3" />
          <div className="flex flex-wrap justify-between gap-x-3 text-sm">
            <span className={`font-semibold ${remaining >= 0 ? 'text-teal-300' : 'text-red-300'}`}>
              {formatINR(Math.abs(remaining))} {remaining >= 0 ? 'left' : 'over budget'}
            </span>
            <span className="text-slate-400">of {formatINR(budget)}</span>
          </div>
        </>
      ) : (
        <p className="mt-2 text-sm text-slate-400">No budget set for this month</p>
      )}
    </div>
  )
}
