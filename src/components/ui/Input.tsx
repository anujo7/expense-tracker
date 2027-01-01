import type { InputHTMLAttributes } from 'react'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
}

export function Input({ label, error, className = '', id, ...props }: InputProps) {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, '-')

  return (
    <div className="w-full min-w-0 space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-zinc-200">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full bg-dark-bg border border-zinc-500 rounded-xl px-4 py-3 text-base text-ink placeholder:text-muted focus:border-accent transition-colors ${error ? '!border-red-400' : ''} ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
        {...props}
      />
      {error && <p id={`${inputId}-error`} className="text-red-300 text-xs mt-1">{error}</p>}
    </div>
  )
}
