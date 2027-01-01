import { useState } from 'react'
import { Plus } from 'lucide-react'
import { motion } from 'framer-motion'
import { useLocation } from 'react-router-dom'
import { ExpenseModal } from './ExpenseModal'

export function FAB() {
  const [isOpen, setIsOpen] = useState(false)
  const { pathname } = useLocation()

  if (pathname.startsWith('/split')) return null

  return (
    <>
      <motion.button
        type="button"
        aria-label="Add expense"
        onClick={() => setIsOpen(true)}
        className="btn-pill flex items-center justify-center w-11 h-11"
        whileTap={{ scale: 0.9 }}
      >
        <Plus size={24} className="text-ink" aria-hidden />
      </motion.button>
      <ExpenseModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  )
}
