import { useState, useEffect } from 'react'
import toast from 'react-hot-toast'
import { Plus, X, Trash2, Check, Send } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { useSplitBills } from '../../hooks/useSplitBills'
import { useAuth } from '../../hooks/useAuth'
import { billTotal, billBalances, settle, itemShares, findSelf, personPosition, paymentDelta } from '../../utils/split'
import { formatINR, toLocalDatetimeString } from '../../utils/format'
import type { SplitBill, SplitPerson, SplitItem, SplitMode, SplitPayment } from '../../types'

interface SplitBillModalProps {
  isOpen: boolean
  onClose: () => void
  bill?: SplitBill | null
  onSaved?: () => void
}

function emptyItem(peopleIds: string[] = []): SplitItem {
  // Default to splitting between everyone: an item with nobody selected is
  // charged entirely to its payer, which nets to zero and reads as "settled".
  return {
    id: crypto.randomUUID(),
    label: '',
    amount: 0,
    payer_id: '',
    mode: 'equal',
    participant_ids: [...peopleIds],
    exact: {},
  }
}

function todayStr(): string {
  return toLocalDatetimeString(new Date()).slice(0, 10)
}

export function BillSummary({
  people,
  items,
  payments = [],
  onPay,
  selfId,
}: {
  people: SplitPerson[]
  items: SplitItem[]
  payments?: SplitPayment[]
  onPay?: (from_id: string, to_id: string, amount: number) => void | Promise<unknown>
  selfId?: string
}) {
  const [payingKey, setPayingKey] = useState<string | null>(null)
  const [editingPaid, setEditingPaid] = useState(false)
  const [payAmount, setPayAmount] = useState('')
  const balances = billBalances(people, items)
  const settlements = settle(balances, payments)
  const nameOf = (id: string) => (id === selfId ? 'You' : people.find(p => p.id === id)?.name || '—')

  // Settling up posts the amount typed. Editing posts the *difference* against
  // what was already paid, so a mistaken settle-up is undone with a negative
  // payment — payments are append-only, corrections included.
  const submitPay = async (from: string, to: string, max: number, current = 0) => {
    const delta = paymentDelta(payAmount, max, current)
    if (Math.abs(delta) >= 0.005) await onPay?.(from, to, delta)
    setPayingKey(null)
    setPayAmount('')
  }

  const openPay = (key: string, edit: boolean, prefill: number) => {
    setPayingKey(key)
    setEditingPaid(edit)
    setPayAmount(prefill.toFixed(2))
  }

  return (
    <div className="space-y-2">
      <div className="space-y-1.5">
        {balances.map(b => {
          // After payments, so this agrees with the transfer rows below.
          const pos = personPosition(settlements, b.person_id)
          return (
            <div key={b.person_id} className="flex items-baseline justify-between gap-3 text-sm">
              <span className={`shrink-0 max-w-[40%] break-words ${b.person_id === selfId ? 'text-ink font-medium' : 'text-zinc-200'}`}>
                {nameOf(b.person_id)}
              </span>
              {pos.remaining >= 0.005 ? (
                <span className="min-w-0 text-red-300 text-right">
                  {formatINR(pos.remaining)} owes
                  {pos.paid >= 0.005 && (
                    <span className="text-muted"> · {formatINR(pos.paid)} paid</span>
                  )}
                </span>
              ) : pos.toReceive >= 0.005 ? (
                <span className="min-w-0 text-emerald-300 text-right">
                  {formatINR(pos.toReceive)} gets back
                  {pos.received >= 0.005 && (
                    <span className="text-muted"> · {formatINR(pos.received)} received</span>
                  )}
                </span>
              ) : (
                <span className="text-muted">settled</span>
              )}
            </div>
          )
        })}
      </div>
      {settlements.length > 0 && (
        <div className="pt-2 mt-2 border-t border-dark-border">
          {settlements.map(s => {
            const key = `${s.from_id}>${s.to_id}`
            const done = s.remaining < 0.005
            return (
              <div key={key}>
                <div className="flex items-center justify-between gap-2 text-sm min-h-11">
                  <span className="text-zinc-200 min-w-0 break-words py-1">
                    {nameOf(s.from_id)} → {nameOf(s.to_id)}{' '}
                    <span className={done ? 'text-emerald-300' : 'text-ink'}>{formatINR(s.amount)}</span>
                  </span>
                  {onPay && payingKey !== key && (
                    <span className="shrink-0 flex items-center -mr-2">
                      {!done && (
                        <button
                          type="button"
                          onClick={() => openPay(key, false, s.remaining)}
                          className="min-h-11 min-w-11 px-2 text-sm font-medium text-accent hover:text-accent-hover"
                        >
                          Settle up
                        </button>
                      )}
                      {s.paid > 0 && (
                        <button
                          type="button"
                          onClick={() => openPay(key, true, s.paid)}
                          className="min-h-11 min-w-11 px-2 text-sm text-muted hover:text-ink"
                        >
                          Edit paid
                        </button>
                      )}
                    </span>
                  )}
                </div>
                {s.paid > 0 || done ? (
                  <div className="-mt-2 mb-2 text-sm text-muted">
                    paid {formatINR(s.paid)} ·{' '}
                    {done ? (
                      <span className="text-emerald-300">fully settled</span>
                    ) : (
                      <span className="text-amber-400">{formatINR(s.remaining)} left</span>
                    )}
                  </div>
                ) : null}
                {payingKey === key && (
                  <div className="flex flex-wrap items-center gap-2 pb-2">
                    <label htmlFor={`pay-${key}`} className="text-sm text-muted">
                      {editingPaid ? 'total paid' : 'paying'}
                    </label>
                    <input
                      id={`pay-${key}`}
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      autoFocus
                      value={payAmount}
                      onChange={e => setPayAmount(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          submitPay(s.from_id, s.to_id, editingPaid ? s.amount : s.remaining, editingPaid ? s.paid : 0)
                        }
                      }}
                      className="w-32 bg-dark-bg border border-zinc-500 rounded-xl px-3 text-base text-ink focus:border-accent"
                    />
                    <button
                      type="button"
                      aria-label="Save payment"
                      onClick={() => submitPay(s.from_id, s.to_id, editingPaid ? s.amount : s.remaining, editingPaid ? s.paid : 0)}
                      className="flex items-center justify-center min-h-11 min-w-11 rounded-full text-emerald-300 hover:bg-dark-border"
                    >
                      <Check size={18} aria-hidden />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel"
                      onClick={() => setPayingKey(null)}
                      className="flex items-center justify-center min-h-11 min-w-11 rounded-full text-muted hover:text-ink hover:bg-dark-border"
                    >
                      <X size={18} aria-hidden />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export function SplitBillModal({ isOpen, onClose, bill, onSaved }: SplitBillModalProps) {
  const { bills, addBill, updateBill, invitePerson, searchPeople } = useSplitBills()
  const { user } = useAuth()
  const [title, setTitle] = useState('')
  const [billDate, setBillDate] = useState(todayStr())
  const [trip, setTrip] = useState('')
  const [people, setPeople] = useState<SplitPerson[]>([])
  const [items, setItems] = useState<SplitItem[]>([])
  const [newPersonName, setNewPersonName] = useState('')
  const [loading, setLoading] = useState(false)
  const [inviting, setInviting] = useState<string | null>(null)
  const [matches, setMatches] = useState<{ email: string; display_name: string }[]>([])

  useEffect(() => {
    if (!isOpen) return
    if (bill) {
      setTitle(bill.title)
      setBillDate(bill.bill_date.slice(0, 10))
      setTrip(bill.trip ?? '')
      setPeople(bill.people)
      setItems(bill.items)
    } else {
      setTitle('')
      setBillDate(todayStr())
      setTrip('')
      // Put yourself on the bill by default so the app can recognise your share.
      const self = user?.email
        ? [{ id: crypto.randomUUID(), name: user.email.split('@')[0], email: user.email }]
        : []
      setPeople(self)
      setItems([emptyItem(self.map(p => p.id))])
    }
    setNewPersonName('')
  }, [isOpen, bill, user?.email])

  // Suggest registered users as you type, so an email rarely has to be typed out.
  useEffect(() => {
    const q = newPersonName.trim()
    const timer = setTimeout(async () => {
      if (q.length < 2) {
        setMatches([])
        return
      }
      const found = await searchPeople(q)
      setMatches(found.filter(m => !people.some(p => p.email?.toLowerCase() === m.email.toLowerCase())))
    }, 250)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newPersonName, people])

  // Joining a person to the bill also joins them to every item that is currently
  // split between everyone — otherwise items added earlier quietly exclude them
  // and the bill nets to zero, which reads as "settled".
  const addPersonRecord = (person: SplitPerson) => {
    const splitByEveryone = (ids: string[]) =>
      ids.length === people.length && people.every(p => ids.includes(p.id))
    setItems(prev =>
      prev.map(item =>
        splitByEveryone(item.participant_ids)
          ? { ...item, participant_ids: [...item.participant_ids, person.id] }
          : item
      )
    )
    setPeople(prev => [...prev, person])
    setNewPersonName('')
    setMatches([])
  }

  const addKnownPerson = (match: { email: string; display_name: string }) =>
    addPersonRecord({ id: crypto.randomUUID(), name: match.display_name, email: match.email })

  const addPerson = () => {
    const name = newPersonName.trim()
    if (!name) return
    addPersonRecord({ id: crypto.randomUUID(), name })
  }

  const removePerson = (id: string) => {
    const remaining = people.filter(p => p.id !== id)
    setPeople(remaining)
    setItems(prev =>
      prev.map(item => {
        const participant_ids = item.participant_ids.filter(pid => pid !== id)
        const exact = { ...item.exact }
        delete exact[id]
        const payer_id = item.payer_id === id ? remaining[0]?.id || '' : item.payer_id
        return { ...item, participant_ids, exact, payer_id }
      })
    )
  }

  const knownTrips = [...new Set(bills.map(b => b.trip).filter((t): t is string => !!t))].sort()

  const savedEmailOf = (personId: string) => bill?.people.find(p => p.id === personId)?.email || ''

  const sendInvite = async (person: SplitPerson) => {
    if (!bill) return
    setInviting(person.id)
    const { error } = await invitePerson(bill, person.id)
    setInviting(null)
    if (error) toast.error(error)
    else toast.success(`Invite sent to ${person.email}`)
  }

  const addItem = () => setItems(prev => [...prev, emptyItem(people.map(p => p.id))])
  const removeItem = (id: string) => setItems(prev => prev.filter(i => i.id !== id))
  const updateItem = (id: string, patch: Partial<SplitItem>) =>
    setItems(prev => prev.map(i => (i.id === id ? { ...i, ...patch } : i)))

  const toggleParticipant = (item: SplitItem, personId: string) => {
    const participant_ids = item.participant_ids.includes(personId)
      ? item.participant_ids.filter(id => id !== personId)
      : [...item.participant_ids, personId]
    updateItem(item.id, { participant_ids })
  }

  const updateExact = (item: SplitItem, personId: string, value: string) => {
    const num = value === '' ? 0 : parseFloat(value)
    updateItem(item.id, { exact: { ...item.exact, [personId]: num } })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return toast.error('Please enter a title')
    if (people.length === 0) return toast.error('Add at least one person')
    if (items.length === 0) return toast.error('Add at least one item')
    for (const item of items) {
      if (!item.amount || item.amount <= 0) return toast.error('Each item needs an amount')
      if (!item.payer_id) return toast.error('Each item needs a payer')
      if (item.participant_ids.length === 0) {
        return toast.error(`"${item.label || 'Item'}" isn't split between anyone — tap All`)
      }
    }

    setLoading(true)
    const input = { title: title.trim(), bill_date: billDate, trip: trip.trim() || null, people, items }
    const { data, error } = bill ? await updateBill(bill.id, input) : await addBill(input)
    setLoading(false)

    if (error || !data) {
      toast.error(`Failed to ${bill ? 'update' : 'add'} bill`)
      return
    }

    toast.success('Bill saved')
    onSaved?.()
    onClose()

    // Anyone whose email is new to this bill gets invited — that is the only
    // moment an email goes out automatically.
    const before = new Set(
      (bill?.people ?? []).map(p => (p.email || '').toLowerCase()).filter(Boolean)
    )
    const fresh = people.filter(
      p =>
        p.email &&
        p.email.includes('@') &&
        !before.has(p.email.toLowerCase()) &&
        p.email.toLowerCase() !== user?.email?.toLowerCase()
    )
    if (fresh.length === 0) return

    const sent = await Promise.all(fresh.map(p => invitePerson(data, p.id)))
    const ok = sent.filter(r => !r.error).length
    if (ok > 0) toast.success(`Invited ${ok} ${ok === 1 ? 'friend' : 'friends'} by email`)
    if (ok < fresh.length) toast.error(`Could not invite ${fresh.length - ok} of them`)
  }

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={bill ? 'Edit bill' : 'New bill'}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 gap-3">
          <Input label="Title" value={title} onChange={e => setTitle(e.target.value)} placeholder="Dinner at..." />
          <Input label="Date" type="date" value={billDate} onChange={e => setBillDate(e.target.value)} />
          <div>
            <Input
              label="Trip (optional)"
              value={trip}
              onChange={e => setTrip(e.target.value)}
              placeholder="Goa, Manali..."
              list="split-trips"
            />
            {/* native picker over trips you have already used — no new entity to manage */}
            <datalist id="split-trips">
              {knownTrips.map(t => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>
        </div>

        <div>
          <label htmlFor="split-new-person" className="block text-sm font-medium text-zinc-200 mb-2">People</label>
          <div className="relative mb-2">
            <div className="flex flex-wrap gap-2">
              <input
                id="split-new-person"
                type="text"
                value={newPersonName}
                onChange={e => setNewPersonName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    // A single match is almost always the one you meant.
                    if (matches.length === 1) addKnownPerson(matches[0])
                    else addPerson()
                  }
                  if (e.key === 'Escape') setMatches([])
                }}
                placeholder="Name, or find a user"
                autoComplete="off"
                className="flex-1 min-w-0 bg-dark-bg border border-zinc-500 rounded-xl px-4 text-base text-ink placeholder:text-muted focus:border-accent transition-colors"
              />
              <Button type="button" variant="secondary" onClick={addPerson}>
                Add
              </Button>
            </div>

            {matches.length > 0 && (
              <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-zinc-700 bg-dark-card">
                {matches.map(m => (
                  <li key={m.email}>
                    <button
                      type="button"
                      onClick={() => addKnownPerson(m)}
                      className="flex w-full flex-col items-start justify-center min-h-11 px-3 py-2 text-left hover:bg-dark-border focus:bg-dark-border transition-colors"
                    >
                      <span className="max-w-full text-base text-ink truncate">{m.display_name}</span>
                      <span className="max-w-full text-sm text-muted truncate">{m.email}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="divide-y divide-dark-border">
            {people.map(p => (
              <div key={p.id} className="py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-sm font-medium text-ink">
                    {p.name}
                    {p.email && p.email.toLowerCase() === user?.email?.toLowerCase() && (
                      <span className="text-muted font-normal"> (you)</span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center -mr-2.5">
                    {bill && p.email && p.email === savedEmailOf(p.id) && p.email.toLowerCase() !== user?.email?.toLowerCase() && (
                      <button
                        type="button"
                        onClick={() => sendInvite(p)}
                        disabled={inviting === p.id}
                        title="Send them the invite again"
                        aria-label={`Send ${p.name} the invite again`}
                        className="flex items-center justify-center min-h-11 min-w-11 rounded-full text-muted hover:text-ink hover:bg-dark-border transition-colors disabled:opacity-50"
                      >
                        <Send size={16} aria-hidden />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removePerson(p.id)}
                      aria-label={`Remove ${p.name}`}
                      className="flex items-center justify-center min-h-11 min-w-11 rounded-full text-muted hover:text-red-300 hover:bg-dark-border transition-colors"
                    >
                      <X size={16} aria-hidden />
                    </button>
                  </span>
                </div>
                <input
                  type="email"
                  value={p.email ?? ''}
                  onChange={e =>
                    setPeople(prev => prev.map(x => (x.id === p.id ? { ...x, email: e.target.value.trim() } : x)))
                  }
                  placeholder="email (optional, to notify)"
                  aria-label={`Email for ${p.name}`}
                  className="w-full min-w-0 bg-dark-bg border border-zinc-500 rounded-xl px-3 text-base text-ink placeholder:text-muted focus:border-accent transition-colors"
                />
              </div>
            ))}
          </div>
        </div>

        <div>
          <h3 className="block text-sm font-medium text-zinc-200 mb-2">Items</h3>
          <div className="space-y-3">
            {items.map(item => {
              const shares = itemShares(item)
              const assigned = item.participant_ids.reduce((sum, id) => sum + (item.exact[id] || 0), 0)
              const remaining = item.amount - assigned
              return (
                <div key={item.id} className="border border-dark-border rounded-2xl p-3 space-y-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.label}
                      onChange={e => updateItem(item.id, { label: e.target.value })}
                      placeholder="Drinks, Food, Tip..."
                      aria-label="Item name"
                      className="flex-1 min-w-0 bg-dark-bg border border-zinc-500 rounded-xl px-3 text-base text-ink placeholder:text-muted focus:border-accent transition-colors"
                    />
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label="Remove item"
                        className="shrink-0 flex items-center justify-center min-h-11 min-w-11 rounded-full text-muted hover:text-red-300 hover:bg-dark-border transition-colors"
                      >
                        <Trash2 size={16} aria-hidden />
                      </button>
                    )}
                  </div>

                  <label className="block">
                    <span className="block text-sm text-zinc-200 mb-1">Amount</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      value={item.amount || ''}
                      onChange={e => updateItem(item.id, { amount: parseFloat(e.target.value) || 0 })}
                      placeholder="0.00"
                      className="w-full bg-dark-bg border border-zinc-500 rounded-xl px-3 text-base text-ink placeholder:text-muted focus:border-accent transition-colors"
                    />
                  </label>

                  <label className="block">
                    <span className="block text-sm text-zinc-200 mb-1">Paid by</span>
                    <select
                      value={item.payer_id}
                      onChange={e => updateItem(item.id, { payer_id: e.target.value })}
                      className="w-full bg-dark-bg border border-zinc-500 rounded-xl px-3 text-base text-ink focus:border-accent transition-colors"
                    >
                      <option value="">Select payer</option>
                      {people.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="block text-sm text-zinc-200">Split between</span>
                      <button
                        type="button"
                        onClick={() => updateItem(item.id, { participant_ids: people.map(p => p.id) })}
                        className="min-h-11 min-w-11 -mr-2 px-2 text-sm font-medium text-accent hover:text-accent-hover"
                      >
                        All
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {people.map(p => {
                        const active = item.participant_ids.includes(p.id)
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => toggleParticipant(item, p.id)}
                            aria-pressed={active}
                            className={`min-h-11 px-4 rounded-full text-sm font-medium border transition-colors ${
                              active
                                ? 'border-accent bg-dark-border text-ink'
                                : 'border-zinc-600 text-zinc-200 hover:border-zinc-500'
                            }`}
                          >
                            {p.name}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    {(['equal', 'exact'] as SplitMode[]).map(mode => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => updateItem(item.id, { mode })}
                        aria-pressed={item.mode === mode}
                        className={`flex-1 min-h-11 rounded-full border text-sm font-medium transition-colors ${
                          item.mode === mode
                            ? 'border-accent bg-dark-border text-ink'
                            : 'border-zinc-600 text-zinc-200 hover:border-zinc-500'
                        }`}
                      >
                        {mode === 'equal' ? 'Equally' : 'Custom'}
                      </button>
                    ))}
                  </div>

                  {item.mode === 'exact' ? (
                    <div className="space-y-2">
                      {item.participant_ids.map(pid => (
                        <div key={pid} className="flex items-center gap-2">
                          <span className="flex-1 min-w-0 text-sm text-zinc-200 truncate">
                            {people.find(p => p.id === pid)?.name}
                          </span>
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.01"
                            aria-label={`Amount for ${people.find(p => p.id === pid)?.name}`}
                            value={item.exact[pid] ?? ''}
                            onChange={e => updateExact(item, pid, e.target.value)}
                            placeholder="0.00"
                            className="w-28 shrink-0 bg-dark-bg border border-zinc-500 rounded-xl px-3 text-base text-ink placeholder:text-muted focus:border-accent transition-colors"
                          />
                        </div>
                      ))}
                      <p className={`text-sm text-right ${Math.abs(remaining) < 0.005 ? 'text-emerald-300' : 'text-muted'}`}>
                        {remaining >= 0
                          ? `${formatINR(remaining)} left to assign`
                          : `over by ${formatINR(Math.abs(remaining))}`}
                      </p>
                    </div>
                  ) : (
                    (item.participant_ids.length > 0 ? (
                      <div className="space-y-0.5">
                        {item.participant_ids.map(pid => (
                          <p key={pid} className="text-sm text-muted break-words">
                            {people.find(p => p.id === pid)?.name}: {formatINR((shares[pid] || 0) / 100)}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-amber-400">
                        Nobody selected — this would be charged entirely to whoever paid.
                      </p>
                    ))
                  )}
                </div>
              )
            })}
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={addItem} className="mt-3">
            <Plus size={14} />
            Add item
          </Button>
        </div>

        {people.length > 0 && items.length > 0 && (
          <div className="border-t border-dark-border pt-4 space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-base font-medium text-zinc-200">Total</span>
              <span className="text-base font-semibold text-ink">{formatINR(billTotal(items))}</span>
            </div>
            <BillSummary
              people={people}
              items={items}
              payments={bill?.payments ?? []}
              selfId={findSelf(people, user?.email)?.id}
            />
          </div>
        )}

        <div className="flex gap-3 pt-4 pb-1 border-t border-dark-border -mx-6 px-6">
          <Button variant="secondary" type="button" onClick={onClose} className="flex-1">
            Cancel
          </Button>
          <Button type="submit" loading={loading} className="flex-1">
            {bill ? 'Update' : 'Save bill'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
