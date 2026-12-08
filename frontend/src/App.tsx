import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { ProtectedRoute } from './components/ProtectedRoute'
import { Logo, ThemeToggle } from './components/ui'
import { AppLayout } from './layouts/AppLayout'
import { AuthLayout } from './layouts/AuthLayout'
import { Dashboard } from './pages/Dashboard'
import { DeadlineTracker } from './pages/DeadlineTracker'
import { DiscoveryInbox } from './pages/DiscoveryInbox'
import { ForgotPassword, Login, ResetPassword, Signup } from './pages/AuthPages'
import { GeneratePost } from './pages/GeneratePost'
import { PostHistory } from './pages/PostHistory'
import { Profile } from './pages/Profile'
import { SavedPosts } from './pages/SavedPosts'
import { SettingsPage } from './pages/SettingsPage'
import { Templates } from './pages/Templates'

export default function App() {
  return (
    <Routes>
      {/* Public pages */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
      </Route>
      {/* The reset page must stay reachable while Supabase signs the user in from the e-mail link */}
      <Route element={<AuthLayoutNoRedirect />}>
        <Route path="/reset-password" element={<ResetPassword />} />
      </Route>

      {/* Protected dashboard */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/generate" element={<GeneratePost />} />
          <Route path="/discovery-inbox" element={<DiscoveryInbox />} />
          <Route path="/posts" element={<SavedPosts />} />
          <Route path="/history" element={<PostHistory />} />
          <Route path="/templates" element={<Templates />} />
          <Route path="/deadlines" element={<DeadlineTracker />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

/** Like AuthLayout but does not bounce signed-in users (needed by /reset-password). */
function AuthLayoutNoRedirect() {
  return (
    <div className="auth-backdrop relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="absolute right-4 top-4 rounded-lg bg-surface/10 text-white backdrop-blur">
        <ThemeToggle inverse />
      </div>
      <div className="mb-6 animate-page-enter">
        <Logo light />
      </div>
      <div className="w-full max-w-md animate-page-enter rounded-2xl border border-white/10 bg-surface p-6 shadow-2xl sm:p-8">
        <Outlet />
      </div>
    </div>
  )
}
