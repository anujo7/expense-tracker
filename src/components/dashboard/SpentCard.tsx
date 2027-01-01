import { formatINR } from '../../utils/format'

interface SpentCardProps {
  total: number
  label: string
  prominent?: boolean
  /** % change of the current period vs. this one; positive means spending went up */
  change?: number
}

export function SpentCard({ total, label, prominent, change }: SpentCardProps) {
  const amount = formatINR(total)
  const dot = amount.lastIndexOf('.')
  return (
    <div className="min-w-0">
      <h3 className="text-sm text-muted mb-1">{label}</h3>
      <p className={`font-semibold tracking-tight tabular-nums break-words text-ink ${prominent ? 'text-3xl' : 'text-lg'}`}>
        {amount.slice(0, dot)}
        <span className={`font-medium ${prominent ? 'text-xl' : 'text-sm'}`}>{amount.slice(dot)}</span>
      </p>
      {change !== undefined && (
        <p className={`text-xs mt-1 ${change > 0 ? 'text-red-300' : 'text-emerald-300'}`}>
          This month {change > 0 ? '↑' : '↓'} {Math.abs(change).toFixed(1)}%
        </p>
      )}
    </div>
  )
}
