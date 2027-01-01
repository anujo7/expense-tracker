import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Receipt, BarChart3, Settings, Users, Sparkles } from 'lucide-react'

const navItems = [
  { to: '/', icon: LayoutDashboard, label: 'Home' },
  { to: '/expenses', icon: Receipt, label: 'Expenses' },
  { to: '/split', icon: Users, label: 'Split' },
  { to: '/summary', icon: BarChart3, label: 'Summary' },
  { to: '/chat', icon: Sparkles, label: 'AI' },
  { to: '/settings', icon: Settings, label: 'Settings' },
]

export function BottomNav() {
  return (
    <nav aria-label="Main" className="fixed bottom-0 left-0 right-0 bg-dark-card border-t border-dark-border pb-[env(safe-area-inset-bottom)] z-40 sm:hidden">
      <div className="flex items-center gap-1 h-16 px-2 max-w-lg mx-auto">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex-1 min-w-0 flex flex-col items-center justify-center gap-1 h-12 rounded-xl transition-colors ${
                isActive
                  ? 'text-teal-300 bg-teal-400/10'
                  : 'text-slate-400 hover:text-white'
              }`
            }
          >
            <Icon size={20} aria-hidden />
            <span className="text-[11px] font-medium">{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
