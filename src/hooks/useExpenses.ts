import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import type { Expense, ExpenseFormData } from '../types'

interface UseExpensesOptions {
  startDate?: string
  endDate?: string
  categoryId?: string
}

export function useExpenses(options: UseExpensesOptions = {}) {
  const { user } = useAuth()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [loadError, setLoadError] = useState(false)
  const [loading, setLoading] = useState(true)
  const request = useRef(0)
  const channelId = useId()

  const fetchExpenses = useCallback(async (silent = false) => {
    if (!user) return
    const version = ++request.current
    if (!silent) setLoading(true)

    const rows: Expense[] = []
    const pageSize = 500
    for (;;) {
      let query = supabase.from('expenses').select('*, category:categories(*)', { count: 'exact' })
        .eq('user_id', user.id).order('expense_date', { ascending: false }).order('id')
      if (options.startDate) query = query.gte('expense_date', options.startDate)
      if (options.endDate) query = query.lte('expense_date', options.endDate)
      if (options.categoryId) query = query.eq('category_id', options.categoryId)
      const { data, error, count } = await query.range(rows.length, rows.length + pageSize - 1)
      if (version !== request.current) return
      if (error || !data) {
        setLoadError(true)
        setLoading(false)
        return
      }
      rows.push(...data)
      if (!data.length || rows.length >= (count ?? rows.length)) break
    }
    setExpenses(rows)
    setLoadError(false)
    setLoading(false)
  }, [user, options.startDate, options.endDate, options.categoryId])

  useEffect(() => {
    fetchExpenses()
  }, [fetchExpenses])

  // ponytail: realtime via supabase channel, refetches on any change
  useEffect(() => {
    if (!user) return
    const channel = supabase
      .channel(`expenses-${channelId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expenses', filter: `user_id=eq.${user.id}` },
        () => fetchExpenses(true)
      )
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [user, channelId, fetchExpenses])

  return { expenses, loading, loadError, refetch: fetchExpenses }
}

// Editors write only. The page owns the query and realtime subscription.
export function useExpenseActions() {
  const { user } = useAuth()
  const save = async (form: ExpenseFormData, id?: string) => {
    if (!user) return { error: new Error('Not authenticated') }
    const row = { ...form, amount: Number(form.amount), category_id: form.category_id || null }
    const table = supabase.from('expenses')
    return (id ? table.update(row).eq('id', id) : table.insert({ ...row, user_id: user.id }))
      .select('id').single()
  }
  return {
    addExpense: (form: ExpenseFormData) => save(form),
    updateExpense: (id: string, form: ExpenseFormData) => save(form, id),
    deleteExpense: (id: string) => supabase.from('expenses').delete().eq('id', id).select('id').single(),
  }
}
