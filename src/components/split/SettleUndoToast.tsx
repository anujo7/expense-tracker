import toast from 'react-hot-toast'
import { Undo2 } from 'lucide-react'
import { formatINR } from '../../utils/format'
import type { NewPayment } from '../../hooks/useSplitBills'
import type { SplitBill, SplitPayment } from '../../types'

export interface SettledEntry {
  title: string
  bill: SplitBill
  payment: SplitPayment
}

type RecordPayments = (entries: { bill: SplitBill; payment: NewPayment }[]) => Promise<{ error: unknown }[]>

// Undo appends the same payment negated — payments are append-only, so nothing
// is deleted and a payment the other side made meanwhile is left untouched.
async function undo(entries: SettledEntry[], recordPayments: RecordPayments) {
  toast.dismiss('settle-undo')
  const results = await recordPayments(
    entries.map(e => ({
      bill: e.bill,
      payment: { from_id: e.payment.from_id, to_id: e.payment.to_id, amount: -e.payment.amount },
    }))
  )
  const failed = entries.filter((_, i) => results[i].error).map(e => e.title)
  if (failed.length) toast.error(`Could not undo: ${failed.join(', ')}`)
  else toast.success('Undone')
}

// One toast id, so settling again replaces the undo rather than stacking a
// stale one that would reverse the wrong batch.
export function fireSettleUndoToast(
  name: string,
  entries: SettledEntry[],
  recordPayments: RecordPayments,
  partial = false
) {
  if (entries.length === 0) return
  const total = entries.reduce((sum, e) => sum + Math.abs(e.payment.amount), 0)

  toast.custom(
    () => (
      <div className="flex items-center gap-3 bg-dark-card border border-dark-border rounded-2xl pl-4 pr-2 py-1">
        <span className="text-sm text-zinc-200 py-2">
          {entries.length === 1 ? (
            <>Paid <span className="font-semibold text-ink">{formatINR(total)}</span> · {entries[0].title}</>
          ) : partial ? (
            <>Recorded <span className="font-semibold text-ink">{formatINR(total)}</span> with {name} · {entries.length} bills</>
          ) : (
            <>Settled up with <span className="font-semibold text-ink">{name}</span> · {entries.length} bills</>
          )}
        </span>
        <button
          onClick={() => undo(entries, recordPayments)}
          className="shrink-0 flex items-center justify-center gap-1 min-h-11 min-w-11 px-2 text-sm font-medium text-accent hover:text-accent-hover"
        >
          <Undo2 size={14} aria-hidden />
          Undo
        </button>
      </div>
    ),
    { id: 'settle-undo', duration: 6000 }
  )
}
