import type { CSSProperties } from 'react'
import { ProgressBar } from '../ui/ProgressBar'
import { formatINR } from '../../utils/format'

interface BudgetCardProps {
  spent: number
  budget: number
}

// No box, no `relative`: the .budget-light must be positioned against AppLayout's root, so
// this renders a fragment and the content sits above the light via `relative z-10`.
export function BudgetCard({ spent, budget }: BudgetCardProps) {
  const remaining = budget - spent
  const percentage = budget > 0 ? (spent / budget) * 100 : 0
  const [light, stateText, state] = percentage > 100
    ? ['#ef4444', 'text-red-300', 'Over budget']
    : percentage > 80
      ? ['#f59e0b', 'text-amber-400', 'Over 80%']
      : ['#2563eb', 'text-accent', 'On track']
  const amount = formatINR(spent)
  const dot = amount.lastIndexOf('.')

  return (
    <>
      {budget > 0 && <div className="budget-light" style={{ '--light': light } as CSSProperties} aria-hidden />}
      <div className="relative z-10">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm text-muted">Spent this month</h2>
          {budget > 0 && <span className={`text-sm font-medium ${stateText}`}>{state}</span>}
        </div>

        <div className="flex items-baseline justify-between gap-3">
          <p className="text-4xl font-semibold tracking-[-0.04em] tabular-nums break-words text-ink">
            {amount.slice(0, dot)}
            <span className="text-xl font-medium tracking-[-0.02em]">{amount.slice(dot)}</span>
          </p>
          {budget > 0 && (
            <span className="text-sm text-muted whitespace-nowrap">{Math.round(percentage)}% used</span>
          )}
        </div>

        {budget > 0 ? (
          <>
            <ProgressBar value={spent} max={budget} className="my-3" />
            <div className="flex flex-wrap justify-between gap-x-3 text-sm">
              <span className={`font-medium ${remaining >= 0 ? 'text-ink' : 'text-red-300'}`}>
                {formatINR(Math.abs(remaining))} {remaining >= 0 ? 'left' : 'over budget'}
              </span>
              <span className="text-muted">of {formatINR(budget)}</span>
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">No budget set for this month</p>
        )}
      </div>
    </>
  )
}
