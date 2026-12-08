import { Navigate, Outlet } from 'react-router-dom'
import { Logo, ThemeToggle } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { supabaseConfigured } from '../lib/supabase'

/** Centered card used by the login / sign-up / password pages. */
export function AuthLayout() {
  const { session, loading } = useAuth()
  if (!loading && session) return <Navigate to="/" replace />

  return (
    <div className="auth-backdrop relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="absolute right-4 top-4 rounded-lg bg-surface/10 text-white backdrop-blur">
        <ThemeToggle inverse />
      </div>
      <div className="mb-6 animate-page-enter">
        <Logo light />
      </div>
      <div className="w-full max-w-md animate-page-enter rounded-2xl border border-white/10 bg-surface p-6 shadow-2xl sm:p-8">
        {!supabaseConfigured && (
          <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900" role="alert">
            Supabase is not configured yet. Fill in <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>{' '}
            in <code>frontend/.env</code>, then restart the frontend.
          </div>
        )}
        <Outlet />
      </div>
      <p className="mt-6 text-center text-xs text-navy-200">Paste. Generate. Copy. Publish.</p>
    </div>
  )
}
