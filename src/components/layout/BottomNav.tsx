import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Receipt, BarChart3, Settings, Users, Sparkles } from 'lucide-react'
import { FAB } from '../expenses/FAB'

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
    <nav aria-label="Main" className="fixed bottom-0 left-0 right-0 bg-dark-card border-t border-dark-border pb-[env(safe-area-inset-bottom)] z-40">
      <div className="flex items-stretch h-16 px-1 max-w-2xl mx-auto">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `relative flex-1 min-w-0 flex flex-col items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                isActive ? 'text-ink' : 'text-muted hover:text-ink'
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span aria-hidden className="absolute top-0 left-1/2 h-0.5 w-6 -translate-x-1/2 rounded-full bg-accent" />}
                <Icon size={20} aria-hidden />
                <span className="text-[11px] leading-4 font-medium">{label}</span>
              </>
            )}
          </NavLink>
        ))}
        {/* Slot stays reserved so links do not shift on /split, where FAB renders nothing */}
        <div className="w-13 shrink-0 flex items-center justify-center">
          <FAB />
        </div>
      </div>
    </nav>
  )
}
