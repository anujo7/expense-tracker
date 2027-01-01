import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { BottomNav } from './BottomNav'
import { FAB } from '../expenses/FAB'

export function AppLayout() {
  return (
    <div className="min-h-screen bg-dark-bg text-slate-100">
      <Sidebar />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:rounded-lg focus:bg-violet-600 focus:px-4 focus:py-2">
        Skip to content
      </a>
      <main id="main" tabIndex={-1} className="sm:ml-64 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:pb-8">
        <Outlet />
      </main>
      <BottomNav />
      <FAB />
    </div>
  )
}
