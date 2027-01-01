import { lazy, Suspense, useRef, useState } from 'react'
import { Wallet } from 'lucide-react'
import toast from 'react-hot-toast'
import { Input } from '../ui/Input'
import { Button } from '../ui/Button'
import { useAuth } from '../../hooks/useAuth'

// Decoration only: if it can't load, signing in still works.
const FriendsScene = lazy(() => import('./FriendsScene').catch(() => ({ default: () => <></> })))

export function AuthForm() {
  const { signIn, signUp, resetPassword, updatePassword, recovering } = useAuth()
  const stage = useRef<HTMLDivElement>(null)
  const [isSignUp, setIsSignUp] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const handleForgot = async () => {
    if (!email) {
      toast.error('Enter your email first')
      return
    }
    setLoading(true)
    const { error } = await resetPassword(email)
    setLoading(false)
    if (error) toast.error(error.message)
    else toast.success('Check your email for a reset link.')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (recovering) {
      if (password.length < 6) {
        toast.error('Password must be at least 6 characters')
        return
      }
      setLoading(true)
      const { error } = await updatePassword(password)
      setLoading(false)
      if (error) toast.error(error.message)
      else toast.success('Password updated!')
      return
    }
    if (!email || !password) {
      toast.error('Please fill in all fields')
      return
    }
    if (password.length < 6) {
      toast.error('Password must be at least 6 characters')
      return
    }

    setLoading(true)
    const { error } = isSignUp
      ? await signUp(email, password)
      : await signIn(email, password)

    setLoading(false)
    if (error) {
      toast.error(error.message)
    } else if (isSignUp) {
      toast.success('Account created! Check your email to confirm.')
    }
  }

  return (
    <main className="relative min-h-dvh bg-dark-bg flex flex-col items-center text-ink">
      <Suspense>
        <FriendsScene stage={stage} />
      </Suspense>
      <section className="relative w-full max-w-sm my-auto p-5 space-y-6">
        <header className="text-center">
          <Wallet size={32} className="mx-auto mb-3 text-accent" aria-hidden />
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Expense Tracker</h1>
          <p className="text-sm text-muted mt-1">
            {recovering ? 'Set a new password' : isSignUp ? 'Create your account' : 'Sign in to your account'}
          </p>
        </header>
        <form onSubmit={handleSubmit} className="space-y-4">
          {!recovering && (
            <Input
              label="Email"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
            />
          )}
          <Input
            label={recovering ? 'New password' : 'Password'}
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={e => setPassword(e.target.value)}
            autoComplete={isSignUp || recovering ? 'new-password' : 'current-password'}
          />
          {!isSignUp && !recovering && (
            <button
              type="button"
              onClick={handleForgot}
              disabled={loading}
              className="min-h-11 -mt-2 text-sm text-accent hover:text-ink transition-colors"
            >
              Forgot password?
            </button>
          )}
          <Button type="submit" loading={loading} className="w-full" size="lg">
            {recovering ? 'Update password' : isSignUp ? 'Create account' : 'Sign in'}
          </Button>
        </form>

        {!recovering && <p className="text-center text-sm text-muted">
          {isSignUp ? 'Already have an account?' : "Don't have an account?"}{' '}
          <button
            onClick={() => setIsSignUp(!isSignUp)}
            className="min-h-11 px-1 text-accent hover:text-ink transition-colors font-medium"
          >
            {isSignUp ? 'Sign in' : 'Sign up'}
          </button>
        </p>}
      </section>
      <div ref={stage} className="w-full shrink-0 h-[clamp(150px,calc(100dvh-517px),320px)]" />
    </main>
  )
}
