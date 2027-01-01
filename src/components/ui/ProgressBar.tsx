interface ProgressBarProps {
  value: number
  max: number
  className?: string
  showLabel?: boolean
}

export function ProgressBar({ value, max, className = '', showLabel = false }: ProgressBarProps) {
  const percentage = max > 0 ? Math.min((value / max) * 100, 100) : 0
  const overBudget = value > max && max > 0

  const getColor = () => {
    if (overBudget) return 'bg-red-500'
    if (percentage > 80) return 'bg-amber-500'
    return 'bg-teal-400'
  }

  return (
    <div className={className}>
      <div
        role="progressbar"
        aria-label="Budget used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percentage)}
        className="w-full h-2.5 bg-slate-700/60 rounded-full overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ${getColor()}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
      {showLabel && (
        <div className="flex justify-between mt-1.5 text-xs text-slate-400">
          <span>{Math.round(percentage)}% used</span>
          {overBudget && <span className="text-red-400 font-medium">Over budget!</span>}
        </div>
      )}
    </div>
  )
}
