import { useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '../ui/Button'
import { paymentDelta } from '../../utils/split'
import { formatINR } from '../../utils/format'

// Pay any part of the whole balance with one person (net signed like PersonTotal.net).
export function PartialPay({ net, onPay }: { net: number; onPay: (amount: number) => Promise<unknown> }) {
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const owed = Math.abs(net)
  if (owed < 0.005) return null

  const label = `${net < 0 ? 'Amount you paid' : 'Amount you received'}, out of ${formatINR(owed)}`

  return (
    <form
      className="flex items-center gap-2"
      noValidate
      onSubmit={async e => {
        e.preventDefault()
        if (busy) return
        if ((parseFloat(amount) || 0) > owed + 0.005) return void toast.error(`Only ${formatINR(owed)} is left`)
        const value = paymentDelta(amount, owed)
        if (value < 0.005) return void toast.error('Enter an amount')
        setBusy(true)
        await onPay(value)
        setBusy(false)
        setAmount('')
      }}
    >
      <input
        type="number"
        inputMode="decimal"
        step="0.01"
        min="0"
        aria-label={label}
        value={amount}
        onChange={e => setAmount(e.target.value)}
        placeholder={`Part of ${formatINR(owed)}`}
        className="flex-1 min-w-0 bg-white/[0.03] border border-white/[0.08] rounded-lg px-3 py-2 text-sm text-white/90 placeholder-white/20 focus:outline-none focus:border-violet-500/50 transition-colors"
      />
      <Button type="submit" size="sm" variant="secondary" loading={busy}>
        {net < 0 ? 'Pay part' : 'Received part'}
      </Button>
    </form>
  )
}
