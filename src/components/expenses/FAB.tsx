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
        className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] sm:right-8 sm:bottom-8 z-50 w-14 h-14 bg-violet-500 hover:bg-violet-600 rounded-full flex items-center justify-center shadow-lg shadow-black/40 transition-colors duration-200"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.9 }}
      >
        <Plus size={24} className="text-white" aria-hidden />
      </motion.button>
      <ExpenseModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  )
}
