import { formatINR } from '../../utils/format'

interface SpentCardProps {
  total: number
  label: string
  prominent?: boolean
  /** % change of the current period vs. this one; positive means spending went up */
  change?: number
}

export function SpentCard({ total, label, prominent, change }: SpentCardProps) {
  return (
    <div className={`min-w-0 bg-dark-card border border-dark-border rounded-2xl ${prominent ? 'p-5' : 'p-3.5 sm:p-4'}`}>
      <h3 className="text-xs font-medium text-slate-400 mb-1">{label}</h3>
      <p className={`font-semibold tabular-nums break-words text-slate-100 ${prominent ? 'text-2xl' : 'text-lg'}`}>
        {formatINR(total)}
      </p>
      {change !== undefined && (
        <p className={`text-xs mt-1 ${change > 0 ? 'text-red-300' : 'text-teal-300'}`}>
          This month {change > 0 ? '↑' : '↓'} {Math.abs(change).toFixed(1)}%
        </p>
      )}
    </div>
  )
}
