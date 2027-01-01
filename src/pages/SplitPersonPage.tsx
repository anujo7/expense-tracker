import { useState, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Check, Users } from 'lucide-react'
import toast from 'react-hot-toast'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { ListSkeleton } from '../components/ui/Skeleton'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { PartialPay } from '../components/split/PartialPay'
import { fireSettleUndoToast, type SettledEntry } from '../components/split/SettleUndoToast'
import { useSplitBills } from '../hooks/useSplitBills'
import { useAuth } from '../hooks/useAuth'
import { myPeopleTotals, paymentDelta, paymentHistory, type PersonBillShare } from '../utils/split'
import { formatINR, formatDate } from '../utils/format'
import type { SplitBill } from '../types'

// One open tab: what it is, which way it runs, and a field to pay part of it.
function PersonBillRow({
  share,
  bill,
  onPay,
}: {
  share: PersonBillShare
  bill?: SplitBill
  onPay: (share: PersonBillShare, bill: SplitBill, amount: number) => Promise<void>
}) {
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const owed = Math.abs(share.net)
  const iPay = share.net < 0

  const submit = async (value: string) => {
    if (!bill) return
    const delta = paymentDelta(value, owed)
    if (delta < 0.005) return toast.error('Enter an amount to pay')
    setBusy(true)
    await onPay(share, bill, delta)
    setBusy(false)
    setAmount('')
  }

  return (
    <div className="bg-dark-card border border-dark-border rounded-2xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-medium text-ink break-words">{share.title}</h3>
          <p className="text-sm text-muted">
            {bill ? formatDate(bill.bill_date) : '—'}
            {share.trip && ` · ${share.trip}`}
          </p>
        </div>
        <span className={`text-base font-semibold text-right shrink-0 ${iPay ? 'text-amber-400' : 'text-emerald-300'}`}>
          {iPay ? 'you owe ' : 'owes you '}
          {formatINR(owed)}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          max={owed}
          value={amount}
          onChange={e => setAmount(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && submit(amount)}
          placeholder={`Part of ${formatINR(owed)}`}
          aria-label={`Amount ${iPay ? 'you paid' : 'you received'} on ${share.title}`}
          className="flex-1 min-w-0 bg-dark-bg border border-zinc-500 rounded-xl px-3 text-base text-ink placeholder:text-muted focus:border-accent transition-colors"
        />
        <Button size="sm" variant="secondary" loading={busy} onClick={() => submit(amount)} className="shrink-0">
          Pay
        </Button>
        <Button size="sm" variant="ghost" loading={busy} onClick={() => submit(String(owed))} className="shrink-0">
          All
        </Button>
      </div>
    </div>
  )
}

export function SplitPersonPage() {
  const { key = '' } = useParams()
  const personKey = decodeURIComponent(key)
  const { bills, loading, recordPayment, recordPayments, settleAll } = useSplitBills()
  const { user } = useAuth()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [settleLoading, setSettleLoading] = useState(false)

  const person = useMemo(
    () => myPeopleTotals(bills, user?.email).find(p => p.key === personKey),
    [bills, user?.email, personKey]
  )

  const history = useMemo(
    () => paymentHistory(bills, user?.email, personKey),
    [bills, user?.email, personKey]
  )
  const paidTotal = history.reduce((a, h) => a + (h.iPaid ? h.amount : 0), 0)
  const receivedTotal = history.reduce((a, h) => a + (h.iPaid ? 0 : h.amount), 0)

  // Paying one tab: post the delta, then offer to take it straight back.
  const handlePay = async (share: PersonBillShare, bill: SplitBill, amount: number) => {
    const { error, payment } = await recordPayment(bill, {
      from_id: share.from_id,
      to_id: share.to_id,
      amount,
    })
    if (error || !payment) return void toast.error('Could not record that payment')
    fireSettleUndoToast(person?.name ?? '', [{ title: share.title, bill, payment }], recordPayments)
  }

  const handleSettleAll = async () => {
    setSettleLoading(true)
    await settlePerson()
    setSettleLoading(false)
    setConfirmOpen(false)
  }

  // No amount means everything that is open.
  const settlePerson = async (amount?: number) => {
    const { name, results } = await settleAll(personKey, user?.email, amount)

    if (results.length === 0) return void toast('Nothing left to settle')
    const failed = results.filter(r => r.error)
    if (failed.length) toast.error(`Could not settle: ${failed.map(r => r.title).join(', ')}`)

    const done = results.filter(r => !r.error && r.bill && r.payment) as SettledEntry[]
    fireSettleUndoToast(name ?? '', done, recordPayments, amount !== undefined)
  }

  const iPay = (person?.net ?? 0) < 0
  const square = Math.abs(person?.net ?? 0) < 0.005

  return (
    <div className="p-4 sm:p-8 max-w-2xl mx-auto space-y-4">
      <Link to="/split" className="inline-flex items-center gap-1.5 min-h-11 -my-2 text-sm text-muted hover:text-ink transition-colors">
        <ArrowLeft size={14} aria-hidden />
        Split
      </Link>

      {loading ? (
        <ListSkeleton count={3} />
      ) : !person ? (
        <EmptyState
          title="Nothing outstanding"
          subtitle="Every bill with this person is settled"
          icon={<Users size={28} className="text-muted" />}
        />
      ) : (
        <>
          <h1 className="text-2xl font-semibold tracking-tight text-ink break-words">{person.name}</h1>

          <div className="bg-dark-card border border-dark-border rounded-2xl p-4 space-y-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm text-muted">
                {person.bills.length} open {person.bills.length === 1 ? 'tab' : 'tabs'}
              </p>
              <p className={`text-lg font-semibold tracking-tight text-right ${square ? 'text-muted' : iPay ? 'text-amber-400' : 'text-emerald-300'}`}>
                {square ? 'square' : `${iPay ? 'you pay ' : 'you collect '}${formatINR(Math.abs(person.net))}`}
              </p>
            </div>
            <PartialPay net={person.net} onPay={settlePerson} />
          </div>

          <div className="space-y-3">
            {person.bills.map(share => (
              <PersonBillRow
                key={share.billId}
                share={share}
                bill={bills.find(b => b.id === share.billId)}
                onPay={handlePay}
              />
            ))}
          </div>

          <Button className="w-full" onClick={() => setConfirmOpen(true)}>
            <Check size={14} aria-hidden />
            Settle all {person.bills.length} {person.bills.length === 1 ? 'tab' : 'tabs'}
          </Button>
        </>
      )}

      {!loading && history.length > 0 && (
        <div className="bg-dark-card border border-dark-border rounded-2xl p-4">
          <h2 className="text-lg font-semibold tracking-tight text-ink">Payment history</h2>
          <p className="text-sm text-muted">
            {[
              paidTotal >= 0.005 && `you paid ${formatINR(paidTotal)}`,
              receivedTotal >= 0.005 && `you received ${formatINR(receivedTotal)}`,
            ].filter(Boolean).join(' · ')}
          </p>
          <div className="mt-2 divide-y divide-dark-border">
            {history.map(h => (
              <div key={`${h.date}|${h.iPaid}`} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="text-zinc-200">
                    {h.iPaid ? 'You paid' : 'You received'}
                    {h.amount < 0 && ' (correction)'}
                  </p>
                  <p className="text-sm text-muted break-words">{formatDate(h.date)} · {h.titles.join(', ')}</p>
                </div>
                <span className={`shrink-0 font-semibold ${h.iPaid ? 'text-ink' : 'text-emerald-300'}`}>{formatINR(h.amount)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleSettleAll}
        title="Settle up"
        confirmLabel="Settle up"
        confirmVariant="primary"
        message={`Record full payment on every open tab with ${person?.name ?? 'this person'}?`}
        loading={settleLoading}
      />
    </div>
  )
}
