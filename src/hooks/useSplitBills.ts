import { useCallback, useEffect, useId, useState } from 'react'
import { toLocalDatetimeString } from '../utils/format'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabase'
import { billTotal, billBalances, settle, itemShares, myPeopleTotals, spreadPayment, findSelf, reduceExpenses } from '../utils/split'
import { useAuth } from './useAuth'
import type { SplitBill, SplitPerson, SplitItem, SplitPayment } from '../types'

export interface SettleResult {
  title: string
  bill?: SplitBill
  payment?: SplitPayment
  error: unknown
}

export type NewPayment = Omit<SplitPayment, 'id' | 'paid_on'>

export interface SplitBillInput {
  title: string
  bill_date: string
  trip: string | null
  people: SplitPerson[]
  items: SplitItem[]
}

export function useSplitBills() {
  const { user } = useAuth()
  const channelId = useId()
  const [bills, setBills] = useState<SplitBill[]>([])
  const [loadError, setLoadError] = useState(false)
  const [loading, setLoading] = useState(true)

  const fetchBills = useCallback(async () => {
    if (!user) return
    try { localStorage.removeItem(`split-bills:${user.id}`) } catch { /* storage disabled */ }

    // No user_id filter: RLS returns bills you own *and* bills you're listed on
    // (matched on your email in people[]), so a shared trip shows up for everyone.
    const { data, error } = await supabase
      .from('split_bills')
      .select('*')
      .order('bill_date', { ascending: false })

    if (!error && data) {
      const next = data.map(b => ({ ...b, payments: b.payments ?? [], trip: b.trip ?? null }))
      setBills(next)
    }
    setLoadError(Boolean(error))
    setLoading(false)
  }, [user])

  useEffect(() => {
    fetchBills()
  }, [fetchBills])

  // ponytail: realtime via supabase channel, refetches on any change — so a
  // friend settling up shows on your screen without a reload.
  useEffect(() => {
    if (!user) return
    const channel = supabase
      .channel(`split-bills-${channelId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'split_bills' }, () => {
        fetchBills()
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [user, channelId, fetchBills])

  const addBill = async (input: SplitBillInput) => {
    if (!user) return { data: null, error: new Error('Not authenticated') }
    const { data, error } = await supabase
      .from('split_bills')
      .insert({ ...input, user_id: user.id })
      .select()
      .single()

    if (!error && data) setBills(prev => [data, ...prev])
    return { data, error }
  }

  const updateBill = async (id: string, input: SplitBillInput) => {
    const { data, error } = await supabase
      .from('split_bills')
      .update(input)
      .eq('id', id)
      .select()
      .single()

    if (!error && data) {
      setBills(prev => prev.map(b => (b.id === id ? data : b)))
    }
    return { data, error }
  }

  // Appends in the database (see append_split_payment) rather than writing back
  // a locally-built array: two people settling at once must not overwrite each
  // other's payment.
  // Returns the payment it posted, so it can be reversed later: undo appends
  // the same payment negated (see settle(), which clamps the running total).
  const postPayment = async (bill: SplitBill, payment: NewPayment) => {
    const posted: SplitPayment = {
      ...payment,
      id: crypto.randomUUID(),
      paid_on: toLocalDatetimeString(new Date()).slice(0, 10),
    }
    const { data, error } = await supabase
      .rpc('append_split_payment', { bill_id: bill.id, payment: posted })
      .single<SplitBill>()

    if (!error && data) setBills(prev => prev.map(b => (b.id === bill.id ? data : b)))
    return { error, payment: error ? undefined : posted, updated: data }
  }

  // Money you pay out on a split is also an expense. The expense reuses the
  // payment's id, which is what lets an undo or edit find it again.
  // ponytail: only covers payments you record yourself (RLS keeps the other
  // person from writing your expenses); a trigger on split_bills would cover both.
  const syncExpense = async (bill: SplitBill, payment: SplitPayment): Promise<unknown> => {
    const self = findSelf(bill.people, user?.email)
    if (!user || !self || payment.from_id !== self.id) return null

    if (payment.amount > 0) {
      const { data: cats } = await supabase.from('categories').select('id, name').eq('user_id', user.id)
      const named = (name: string) => cats?.find(c => c.name.trim().toLowerCase() === name)?.id
      const to = bill.people.find(p => p.id === payment.to_id)?.name ?? 'someone'
      const { error } = await supabase.from('expenses').insert({
        id: payment.id,
        user_id: user.id,
        amount: payment.amount,
        category_id: named('split') ?? named('other') ?? null,
        note: `Split: ${bill.title} (paid ${to})`,
        payment_mode: 'online',
      })
      return error
    }

    const ids = bill.payments.filter(p => p.from_id === payment.from_id && p.to_id === payment.to_id).map(p => p.id)
    const { data: rows, error } = await supabase
      .from('expenses')
      .select('id, amount')
      .eq('user_id', user.id)
      .in('id', ids)
      .order('created_at', { ascending: false })
    if (error) return error
    const results = await Promise.all(
      reduceExpenses(rows, -payment.amount).map(({ id, amount }) =>
        amount === null
          ? supabase.from('expenses').delete().eq('id', id)
          : supabase.from('expenses').update({ amount }).eq('id', id)
      )
    )
    return results.find(r => r.error)?.error ?? null
  }

  // Every payment, part or full, correction or undo, goes through here: record
  // the batch, then send the other side one email covering all of it. The email
  // is not awaited — the payment is saved whether or not it gets through.
  const recordPayments = async (entries: { bill: SplitBill; payment: NewPayment }[]) => {
    const results = await Promise.all(entries.map(e => postPayment(e.bill, e.payment)))
    // Awaited, so the expense exists before the Undo button is offered.
    const synced = await Promise.all(
      results.map(r => (r.payment && r.updated ? syncExpense(r.updated, r.payment) : null))
    )
    if (synced.some(Boolean)) toast.error('Payment saved, but your expenses could not be updated')

    const payments = results.flatMap(({ payment, updated }) => {
      if (!payment || !updated) return []
      const left = settle(billBalances(updated.people, updated.items), updated.payments ?? [])
        .find(s => s.from_id === payment.from_id && s.to_id === payment.to_id)?.remaining
      return [{ billId: updated.id, paymentId: payment.id, left }]
    })
    if (payments.length) {
      postNotify({ payments })
        .catch(() => ({ sent: 0, error: 'network error' }))
        .then(({ error }) => {
          if (error) toast(`Payment saved, but not emailed: ${error}`)
          else toast.success('They have been emailed')
        })
    }
    return results
  }

  const recordPayment = async (bill: SplitBill, payment: NewPayment) =>
    (await recordPayments([{ bill, payment }]))[0]

  // Pay off every open tab with one person, or just `amount` of the total. The amounts are re-derived from the
  // current bills at call time, never from a snapshot taken when the row was
  // expanded — a realtime refetch in between would otherwise overpay.
  const settleAll = async (personKey: string, email?: string | null, amount?: number) => {
    const person = myPeopleTotals(bills, email).find(p => p.key === personKey)
    if (!person) return { name: null, results: [] as SettleResult[] }

    const entries = (amount === undefined ? person.bills : spreadPayment(person, amount)).flatMap(share => {
      const bill = bills.find(b => b.id === share.billId)
      return bill
        ? [{ bill, payment: { from_id: share.from_id, to_id: share.to_id, amount: Math.abs(share.net) } }]
        : []
    })
    const posted = await recordPayments(entries)
    const results = posted.map(({ error, payment }, i): SettleResult => (
      { title: entries[i].bill.title, bill: entries[i].bill, error, payment }
    ))
    return { name: person.name, results }
  }

  const postNotify = async (body: Record<string, unknown>) => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return { sent: 0, error: 'Not authenticated' }
    const res = await fetch('/api/split-notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify(body),
    })
    const json = await res.json().catch(() => ({}))
    const sent = (json.sent as number) ?? 0
    if (!res.ok || sent === 0) {
      return { sent: 0, error: (json.error as string) || `Failed to send (HTTP ${res.status})` }
    }
    return { sent }
  }

  // The API function cannot import the money math (it lives outside api/, so it
  // is never in the function bundle), so the split is computed here and posted.
  const computeSplit = (bill: SplitBill) => {
    const balances = billBalances(bill.people, bill.items)
    return {
      total: billTotal(bill.items),
      balances,
      settlements: settle(balances, bill.payments ?? []),
      items: bill.items.map(item => ({
        label: item.label,
        amount: item.amount,
        payer_id: item.payer_id,
        shares: Object.fromEntries(
          Object.entries(itemShares(item)).map(([id, paise]) => [id, paise / 100])
        ),
      })),
    }
  }

  const notifyPeople = (bill: SplitBill) => postNotify({ billId: bill.id, computed: computeSplit(bill) })

  // Invite one person: same email, framed as an invitation if they have no account yet.
  const invitePerson = (bill: SplitBill, personId: string) =>
    postNotify({ billId: bill.id, personId, invite: true, computed: computeSplit(bill) })

  // Registered users matching what you have typed, for the people picker.
  const searchPeople = async (q: string) => {
    if (q.trim().length < 2) return []
    const { data, error } = await supabase.rpc('search_app_users', { q: q.trim() })
    if (error) return []
    return (data ?? []) as { email: string; display_name: string }[]
  }

  const deleteBill = async (id: string) => {
    const { error } = await supabase.from('split_bills').delete().eq('id', id)
    if (!error) setBills(prev => prev.filter(b => b.id !== id))
    return { error }
  }

  return { bills, loading, loadError, addBill, updateBill, deleteBill, recordPayment, recordPayments, settleAll, notifyPeople, invitePerson, searchPeople, refetch: fetchBills }
}
