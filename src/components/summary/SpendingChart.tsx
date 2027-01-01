import { BarChart3 } from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { EmptyState } from '../ui/EmptyState'
import { formatINRCompact } from '../../utils/format'

interface SpendingChartProps {
  data: { label: string; amount: number }[]
  height?: number
}

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number }>; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-dark-card border border-dark-border rounded-xl px-3 py-2.5">
      <p className="text-xs text-muted mb-0.5">{label}</p>
      <p className="text-sm font-semibold text-ink">₹{payload[0].value.toLocaleString('en-IN')}</p>
    </div>
  )
}

export function SpendingChart({ data, height = 220 }: SpendingChartProps) {
  if (data.length === 0) {
    return (
      <EmptyState
        title="No data to display"
        subtitle="Add expenses to see your spending trend"
        icon={<BarChart3 size={28} className="text-muted" />}
      />
    )
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-dark-border)" vertical={false} />
        <XAxis
          dataKey="label"
          // Fixed steps, so phone and desktop show the same labels.
          interval={data.length > 12 ? 2 : data.length > 7 ? 1 : 0}
          tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
          axisLine={{ stroke: 'var(--color-dark-border)' }}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={v => formatINRCompact(v as number)}
        />
        <Tooltip content={<CustomTooltip />} cursor={{ fill: 'var(--color-dark-border)', fillOpacity: 0.5 }} />
        <Bar dataKey="amount" fill="var(--color-accent)" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  )
}
