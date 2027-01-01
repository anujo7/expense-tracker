import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: ReactNode
}

export function Modal({ isOpen, onClose, title, children }: ModalProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })

  useEffect(() => {
    if (!isOpen) return
    const opener = document.activeElement as HTMLElement | null
    const root = document.getElementById('root')!
    const wasInert = root.inert
    const overflow = document.body.style.overflow
    root.inert = true // modals portal to <body>, so this keeps focus off the page behind
    document.body.style.overflow = 'hidden'
    // data-autofocus, not autoFocus: that one runs before the opener is captured above.
    const panel = panelRef.current!
    ;(panel.querySelector<HTMLElement>('[data-autofocus]') ?? panel).focus()
    const onKey = (e: KeyboardEvent) => {
      const active = document.activeElement
      if (active !== document.body && !panel.contains(active)) return
      if (e.key === 'Escape') closeRef.current()
      if (e.key !== 'Tab') return
      const fields = panel.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)',
      )
      const first = fields[0], last = fields[fields.length - 1]
      const outside = active === document.body || active === panel
      if (e.shiftKey ? outside || active === first : active === document.body || active === last) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      root.inert = wasInert
      opener?.focus()
    }
  }, [isOpen])

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
          <motion.div
            className="absolute inset-0 bg-black/75"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="relative w-full max-w-lg bg-dark-card border border-dark-border rounded-2xl p-6 max-h-[calc(100dvh-2rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-y-auto"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          >
            <div className="flex items-center justify-between mb-6">
              <h2 id={titleId} className="text-lg font-semibold text-ink">{title}</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                className="flex items-center justify-center w-11 h-11 -m-2 rounded-full text-muted hover:text-ink hover:bg-dark-border transition-colors"
              >
                <X size={20} aria-hidden />
              </button>
            </div>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  )
}
