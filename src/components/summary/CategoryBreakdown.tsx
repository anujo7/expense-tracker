import { PieChart } from 'lucide-react'
import { CategoryIcon } from '../ui/CategoryIcon'
import { EmptyState } from '../ui/EmptyState'
import { formatINR } from '../../utils/format'
import type { Category } from '../../types'

interface CategoryBreakdownProps {
  data: {
    category: Pick<Category, 'id' | 'name' | 'color' | 'icon'>
    amount: number
    percentage: number
  }[]
}

export function CategoryBreakdown({ data }: CategoryBreakdownProps) {
  if (data.length === 0) {
    return (
      <EmptyState
        title="No spending data"
        subtitle="Add expenses to see your category breakdown"
        icon={<PieChart size={28} className="text-muted" />}
      />
    )
  }

  return (
    <div className="space-y-3.5 overflow-hidden">
      {data.map(({ category, amount, percentage }) => (
        <div key={category.id} className="space-y-2 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <CategoryIcon icon={category.icon} color={category.color} size={16} className="shrink-0" />
            <span className="text-sm text-zinc-200 flex-1 truncate">{category.name}</span>
            <span className="text-sm font-semibold tabular-nums text-ink shrink-0">{formatINR(amount)}</span>
            <span className="text-xs text-muted w-9 text-right shrink-0">
              {Math.round(percentage)}%
            </span>
          </div>
          {/* dark track + hairline keeps dark category colours (e.g. #57534e) readable on the card */}
          <div className="h-2.5 bg-dark-bg border border-zinc-700 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{ width: `${percentage}%`, backgroundColor: category.color }}
            />
          </div>
        </div>
      ))}
    </div>
  )
}
