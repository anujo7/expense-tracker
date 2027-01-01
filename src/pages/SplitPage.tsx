import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Users, Pencil, Trash2, Send, ChevronRight, Check } from 'lucide-react'
import toast from 'react-hot-toast'
import { ListSkeleton } from '../components/ui/Skeleton'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { SplitBillModal, BillSummary } from '../components/split/SplitBillModal'
import { PartialPay } from '../components/split/PartialPay'
import { fireSettleUndoToast, type SettledEntry } from '../components/split/SettleUndoToast'
import { useSplitBills } from '../hooks/useSplitBills'
import { useAuth } from '../hooks/useAuth'
import { billTotal, findSelf, myBillPosition, myTotalPosition, myPeopleTotals, type MyPosition, type PersonTotal } from '../utils/split'
import { formatINR, formatDate } from '../utils/format'
import type { SplitBill } from '../types'

const iconBtn =
  'flex items-center justify-center w-11 h-11 rounded-full text-muted hover:bg-dark-border transition-colors'

// What the signed-in user owes or is owed on this bill, after payments.
function YourPosition({ bill, email }: { bill: SplitBill; email?: string | null }) {
  const me = myBillPosition(bill, email)
  if (!me || (me.owes === 0 && me.getsBack === 0)) return null

  return (
    <div className="border-t border-dark-border pt-3 space-y-1 text-sm text-zinc-200">
      {me.owes > 0 && (
        <p>
          Your share <span className="font-semibold text-ink">{formatINR(me.share)}</span> · paid{' '}
          <span className="text-emerald-300">{formatINR(me.paid)}</span> ·{' '}
          {me.remaining < 0.005 ? (
            <span className="text-emerald-300 font-semibold">all settled</span>
          ) : (
            <span className="text-amber-400 font-semibold">{formatINR(me.remaining)} left to pay</span>
          )}
        </p>
      )}
      {me.getsBack > 0 && (
        <p>
          You're owed <span className="font-semibold text-ink">{formatINR(me.getsBack)}</span> · received{' '}
          <span className="text-emerald-300">{formatINR(me.received)}</span> ·{' '}
          {me.toReceive < 0.005 ? (
            <span className="text-emerald-300 font-semibold">all settled</span>
          ) : (
            <span className="text-amber-400 font-semibold">{formatINR(me.toReceive)} to come back</span>
          )}
        </p>
      )}
    </div>
  )
}

// Your money across a set of bills: the whole list, or one trip.
function PositionTotals({ pos }: { pos: MyPosition }) {
  const nothing = pos.share === 0 && pos.getsBack === 0
  if (nothing) return <span className="text-sm text-muted">you're not on these</span>

  return (
    <span className="text-sm">
      <span className="text-muted">your split </span>
      <span className="font-semibold text-ink">{formatINR(pos.share)}</span>
      {pos.remaining >= 0.005 && (
        <>
          {' · '}
          <span className="whitespace-nowrap text-amber-400">{formatINR(pos.remaining)} to pay</span>
        </>
      )}
      {pos.toReceive >= 0.005 && (
        <>
          {' · '}
          <span className="whitespace-nowrap text-emerald-300">{formatINR(pos.toReceive)} to collect</span>
        </>
      )}
      {pos.remaining < 0.005 && pos.toReceive < 0.005 && (
        <>
          {' · '}
          <span className="whitespace-nowrap text-emerald-300">all settled</span>
        </>
      )}
    </span>
  )
}

// What is left between you and each person, summed over every bill. Tap a
// person to see which bills make up the total, and settle the lot in one go.
function PeopleTotals({
  people,
  onSettleAll,
  onPayPart,
}: {
  people: PersonTotal[]
  onSettleAll: (person: PersonTotal) => void
  onPayPart: (person: PersonTotal, amount: number) => Promise<unknown>
}) {
  const [openKey, setOpenKey] = useState<string | null>(null)
  if (people.length === 0) return null

  return (
    <div className="bg-dark-card border border-dark-border rounded-2xl px-4 py-3">
      <h2 className="text-sm font-medium text-muted">Person by person</h2>
      <div className="divide-y divide-dark-border">
        {people.map(p => {
          const open = openKey === p.key
          const square = Math.abs(p.net) < 0.005
          return (
            <div key={p.key} className="py-1">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center min-w-0">
                  <button
                    onClick={() => setOpenKey(open ? null : p.key)}
                    aria-expanded={open}
                    className="flex items-center gap-1 shrink-0 min-h-11 -ml-1 pl-1 pr-1.5 text-left text-zinc-200 hover:text-ink transition-colors"
                  >
                    <ChevronRight
                      size={14}
                      aria-hidden
                      className={`shrink-0 text-muted transition-transform ${open ? 'rotate-90' : ''}`}
                    />
                    {square ? 'Square with' : p.net < 0 ? 'You pay' : 'You collect from'}
                  </button>
                  <Link
                    to={`/split/person/${encodeURIComponent(p.key)}`}
                    className="inline-flex items-center min-h-11 min-w-11 px-1 font-medium text-ink truncate underline decoration-zinc-600 underline-offset-2 hover:decoration-zinc-300"
                  >
                    {p.name}
                  </Link>
                </span>
                <span
                  className={`font-semibold shrink-0 ${square ? 'text-muted' : p.net < 0 ? 'text-amber-400' : 'text-emerald-300'}`}
                >
                  {square ? `${p.bills.length} open` : formatINR(Math.abs(p.net))}
                </span>
              </div>

              {open && (
                <div className="ml-2.5 mb-2 pl-4 border-l border-dark-border space-y-2">
                  {p.bills.map(b => (
                    <div key={b.billId} className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-zinc-200 min-w-0 break-words">
                        {b.title}
                        {b.trip && <span className="text-muted"> · {b.trip}</span>}
                      </span>
                      <span className={`shrink-0 ${b.net < 0 ? 'text-amber-400' : 'text-emerald-300'}`}>
                        {b.net < 0 ? '-' : '+'}
                        {formatINR(Math.abs(b.net))}
                      </span>
                    </div>
                  ))}
                  <PartialPay net={p.net} onPay={amount => onPayPart(p, amount)} />
                  <Button size="sm" variant="secondary" onClick={() => onSettleAll(p)}>
                    <Check size={14} aria-hidden />
                    Settle all {p.bills.length === 1 ? 'of it' : `${p.bills.length} bills`}
                  </Button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function SplitPage() {
  const { bills, loading, deleteBill, recordPayment, recordPayments, settleAll, notifyPeople, refetch } = useSplitBills()
  const { user } = useAuth()
  const [modalOpen, setModalOpen] = useState(false)
  const [editingBill, setEditingBill] = useState<SplitBill | null>(null)
  const [deletingBill, setDeletingBill] = useState<SplitBill | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [notifyingId, setNotifyingId] = useState<string | null>(null)
  const [settlingPerson, setSettlingPerson] = useState<PersonTotal | null>(null)
  const [settleLoading, setSettleLoading] = useState(false)

  const isOwner = (bill: SplitBill) => bill.user_id === user?.id

  const total = useMemo(() => bills.reduce((sum, b) => sum + billTotal(b.items), 0), [bills])
  const myTotal = useMemo(() => myTotalPosition(bills, user?.email), [bills, user?.email])
  const peopleTotals = useMemo(() => myPeopleTotals(bills, user?.email), [bills, user?.email])

  // Bills grouped by trip, trips first (most recent bill wins the ordering),
  // loose bills last.
  const groups = useMemo(() => {
    const byTrip = new Map<string, SplitBill[]>()
    for (const bill of bills) {
      const key = bill.trip?.trim() || ''
      byTrip.set(key, [...(byTrip.get(key) ?? []), bill])
    }
    return [...byTrip.entries()]
      .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : 0))
      .map(([trip, tripBills]) => ({
        trip,
        bills: tripBills,
        pos: myTotalPosition(tripBills, user?.email),
        total: tripBills.reduce((sum, b) => sum + billTotal(b.items), 0),
      }))
  }, [bills, user?.email])

  const openCreate = () => {
    setEditingBill(null)
    setModalOpen(true)
  }

  const openEdit = (bill: SplitBill) => {
    setEditingBill(bill)
    setModalOpen(true)
  }

  const handleDelete = async () => {
    if (!deletingBill) return
    setDeleteLoading(true)
    const { error } = await deleteBill(deletingBill.id)
    setDeleteLoading(false)
    if (error) {
      toast.error('Failed to delete bill')
    } else {
      toast.success('Bill deleted')
    }
    setDeletingBill(null)
  }

  // Amounts are re-derived inside settleAll from the live bills, so a realtime
  // refetch between opening this dialog and confirming cannot overpay.
  const handleSettleAll = async () => {
    if (!settlingPerson) return
    setSettleLoading(true)
    await settlePerson(settlingPerson)
    setSettleLoading(false)
    setSettlingPerson(null)
  }

  // No amount means everything that is open.
  const settlePerson = async (person: PersonTotal, amount?: number) => {
    const { name, results } = await settleAll(person.key, user?.email, amount)

    if (results.length === 0) return toast('Nothing left to settle')
    const failed = results.filter(r => r.error)
    if (failed.length) toast.error(`Could not settle: ${failed.map(r => r.title).join(', ')}`)

    const done = results.filter(r => !r.error && r.bill && r.payment) as SettledEntry[]
    fireSettleUndoToast(name ?? person.name, done, recordPayments, amount !== undefined)
  }

  const handleNotify = async (bill: SplitBill) => {
    if (!bill.people.some(p => p.email)) {
      return toast.error('Add an email to at least one person first (edit the bill)')
    }
    setNotifyingId(bill.id)
    const { sent, error } = await notifyPeople(bill)
    setNotifyingId(null)
    if (error) toast.error(error)
    else toast.success(`Split sent to ${sent} ${sent === 1 ? 'person' : 'people'}`)
  }

  return (
    <div className="p-4 sm:p-8 max-w-2xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Split</h1>
          <p className="text-sm text-muted">
            {bills.length} bills · {formatINR(total)}
          </p>
        </div>
        <Button size="sm" onClick={openCreate} className="shrink-0">
          <Plus size={14} aria-hidden />
          New bill
        </Button>
      </div>
      {bills.length > 0 && (
        <p className="-mt-3">
          <PositionTotals pos={myTotal} />
        </p>
      )}

      {loading ? (
        <ListSkeleton count={4} />
      ) : bills.length === 0 ? (
        <EmptyState
          title="No bills yet"
          subtitle="Split a bill with friends to get started"
          icon={<Users size={28} className="text-muted" />}
        />
      ) : (
        <div className="space-y-8">
          <PeopleTotals people={peopleTotals} onSettleAll={setSettlingPerson} onPayPart={settlePerson} />

          {groups.map(group => (
            <section key={group.trip || '__loose'} className="space-y-3">
              {(group.trip || groups.length > 1) && (
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-ink break-words">
                    {group.trip || 'Not in a trip'}
                  </h2>
                  <p className="text-sm text-muted">
                    {group.bills.length} {group.bills.length === 1 ? 'bill' : 'bills'} · {formatINR(group.total)}
                  </p>
                  <p>
                    <PositionTotals pos={group.pos} />
                  </p>
                </div>
              )}

              {group.bills.map(bill => (
                <div key={bill.id} className="bg-dark-card border border-dark-border rounded-2xl p-4 space-y-3">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="min-w-0 text-base font-medium text-ink break-words">{bill.title}</h3>
                      <span className="text-base font-semibold text-ink shrink-0">
                        {formatINR(billTotal(bill.items))}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm text-muted">
                        {formatDate(bill.bill_date)} · {bill.items.length} items · {bill.people.length}&nbsp;people
                        {!isOwner(bill) && ' · shared with you'}
                      </p>
                      <div className="flex items-center shrink-0 -mr-3">
                        <button
                          onClick={() => handleNotify(bill)}
                          disabled={notifyingId === bill.id}
                          title="Email the split to everyone"
                          aria-label={`Email the split for ${bill.title} to everyone`}
                          className={iconBtn + ' hover:text-ink disabled:opacity-50'}
                        >
                          <Send size={16} aria-hidden />
                        </button>
                        <button onClick={() => openEdit(bill)} aria-label={`Edit ${bill.title}`} className={iconBtn + ' hover:text-ink'}>
                          <Pencil size={16} aria-hidden />
                        </button>
                        {isOwner(bill) && (
                          <button
                            onClick={() => setDeletingBill(bill)}
                            aria-label={`Delete ${bill.title}`}
                            className={iconBtn + ' hover:text-red-300'}
                          >
                            <Trash2 size={16} aria-hidden />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <YourPosition bill={bill} email={user?.email} />

                  <BillSummary
                    people={bill.people}
                    items={bill.items}
                    payments={bill.payments}
                    onPay={async (from_id, to_id, amount) => {
                      const { error } = await recordPayment(bill, { from_id, to_id, amount })
                      if (error) toast.error('Could not record that payment')
                    }}
                    selfId={findSelf(bill.people, user?.email)?.id}
                  />
                </div>
              ))}
            </section>
          ))}
        </div>
      )}

      <SplitBillModal isOpen={modalOpen} onClose={() => setModalOpen(false)} bill={editingBill} onSaved={refetch} />

      <ConfirmDialog
        isOpen={!!settlingPerson}
        onClose={() => setSettlingPerson(null)}
        onConfirm={handleSettleAll}
        title="Settle up"
        confirmLabel="Settle up"
        confirmVariant="primary"
        message={
          settlingPerson
            ? `Record full payment on ${settlingPerson.bills.length} ${settlingPerson.bills.length === 1 ? 'bill' : 'bills'} with ${settlingPerson.name}?`
            : ''
        }
        loading={settleLoading}
      />

      <ConfirmDialog
        isOpen={!!deletingBill}
        onClose={() => setDeletingBill(null)}
        onConfirm={handleDelete}
        title="Delete bill"
        message={`Are you sure you want to delete "${deletingBill?.title}"?`}
        loading={deleteLoading}
      />
    </div>
  )
}
