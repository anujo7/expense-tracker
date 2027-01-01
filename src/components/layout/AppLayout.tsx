import { Outlet } from 'react-router-dom'
import { BottomNav } from './BottomNav'

export function AppLayout() {
  return (
    // relative: containing block for the page's .budget-light
    <div className="relative min-h-screen bg-dark-bg text-ink">
      <a href="#main" className="fixed top-3 left-3 z-[70] -translate-y-[200%] focus:translate-y-0 rounded-full border border-zinc-700 bg-dark-card px-4 py-2.5 text-ink">
        Skip to content
      </a>
      <main id="main" tabIndex={-1} className="pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  )
}
