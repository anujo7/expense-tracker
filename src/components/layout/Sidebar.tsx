import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Receipt, BarChart3, Settings, Wallet, Users, Sparkles } from 'lucide-react'

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/expenses', icon: Receipt, label: 'Expenses' },
  { to: '/split', icon: Users, label: 'Split' },
  { to: '/summary', icon: BarChart3, label: 'Summary' },
  { to: '/chat', icon: Sparkles, label: 'Ask AI' },
  { to: '/settings', icon: Settings, label: 'Settings' },
]

export function Sidebar() {
  return (
    <aside className="hidden sm:flex flex-col w-64 h-screen bg-dark-card border-r border-dark-border fixed left-0 top-0 z-20">
      <div className="flex items-center gap-2.5 px-6 h-16 border-b border-dark-border">
        <div className="w-8 h-8 rounded-xl bg-violet-600 flex items-center justify-center">
          <Wallet size={16} className="text-white" />
        </div>
        <span className="font-semibold text-white/90 text-base">Expense Tracker</span>
      </div>

      <nav aria-label="Main" className="flex-1 px-3 py-4 space-y-1">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-violet-500/20 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-dark-hover'
              }`
            }
          >
            <Icon size={18} aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}
