import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
  children: ReactNode
  loading?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  children,
  loading,
  className = '',
  disabled,
  ...props
}: ButtonProps) {
  const base = 'inline-flex items-center whitespace-nowrap justify-center font-medium rounded-full transition-colors duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:text-muted disabled:bg-dark-card'

  const variants = {
    primary: 'btn-pill',
    secondary: 'bg-dark-border text-zinc-200 hover:text-ink hover:bg-zinc-700',
    danger: 'bg-red-500/10 text-red-300 border border-red-400/40 hover:bg-red-500/20',
    ghost: 'text-muted hover:text-ink hover:bg-dark-border',
  }

  const sizes = {
    sm: 'px-4 min-h-11 text-sm gap-1.5',
    md: 'px-5 min-h-11 text-base gap-2',
    lg: 'px-6 min-h-12 text-base gap-2',
  }

  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading && (
        <svg aria-hidden className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
    </button>
  )
}
