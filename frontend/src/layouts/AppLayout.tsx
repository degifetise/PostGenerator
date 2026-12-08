import {
  Bookmark,
  CalendarClock,
  FileText,
  History,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings as SettingsIcon,
  Sparkles,
  User,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Logo, ThemeToggle } from '../components/ui'
import { NotificationBell } from '../components/NotificationBell'
import { useAuth } from '../context/AuthContext'
import { usePendingDiscoveryCount } from '../hooks/usePendingDiscoveryCount'

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/generate', label: 'Generate Post', icon: Sparkles },
  { to: '/discovery-inbox', label: 'Discovery Inbox', icon: Inbox },
  { to: '/posts', label: 'Saved Posts', icon: Bookmark },
  { to: '/history', label: 'Post History', icon: History },
  { to: '/templates', label: 'Templates & Instructions', icon: FileText },
  { to: '/deadlines', label: 'Deadline Tracker', icon: CalendarClock },
  { to: '/settings', label: 'AI & App Settings', icon: SettingsIcon },
  { to: '/profile', label: 'Profile', icon: User },
]

export function AppLayout() {
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const { user, signOut } = useAuth()
  const pendingDiscoveryCount = usePendingDiscoveryCount(user?.id)
  const location = useLocation()
  const navigate = useNavigate()
  const activeIndex = Math.max(0, NAV.findIndex(({ to, end }) => end ? location.pathname === to : location.pathname.startsWith(to)))

  function closeDrawer() {
    if (!open || closing) return
    setClosing(true)
    window.setTimeout(() => {
      setOpen(false)
      setClosing(false)
    }, 220)
  }

  async function handleSignOut() {
    try {
      await signOut()
      navigate('/login')
    } catch {
      toast.error('Could not sign out. Please try again.')
    }
  }

  const sidebar = (
    <nav className="flex h-full flex-col bg-navy-900 text-white" aria-label="Main navigation">
      <div className="border-b border-white/10 px-5 py-5">
        <Logo light />
      </div>
      <ul className="relative flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <span className="nav-active-indicator" style={{ transform: `translateY(${activeIndex * 44}px)` }} aria-hidden="true" />
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              onClick={closeDrawer}
              className={({ isActive }) =>
                `sidebar-link relative z-10 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                  isActive ? 'bg-gold-500 text-navy-950' : 'text-navy-100 hover:bg-white/10'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{label}</span>
              {to === '/discovery-inbox' && pendingDiscoveryCount > 0 && (
                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-navy-950">
                  {pendingDiscoveryCount > 99 ? '99+' : pendingDiscoveryCount}
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
      <div className="border-t border-white/10 p-4">
        <ThemeToggle inverse />
        <p className="mb-2 truncate text-xs text-navy-200" title={user?.email ?? ''}>
          {user?.email}
        </p>
        <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-navy-100 hover:bg-white/10" onClick={handleSignOut}>
          <LogOut className="h-4 w-4" /> Sign out
        </button>
        <p className="mt-3 text-[10px] leading-snug text-navy-300">Dream Big. We Guide You There.</p>
      </div>
    </nav>
  )

  return (
    <div className="min-h-screen lg:flex">
      <aside className="fixed inset-y-0 left-0 hidden w-64 lg:block">{sidebar}</aside>

      {open && (
        <div className={`fixed inset-0 z-40 lg:hidden ${closing ? 'mobile-overlay-out' : 'animate-fade-in'}`}>
          <div className="absolute inset-0 bg-navy-950/60" onClick={closeDrawer} />
          <div className={`absolute inset-y-0 left-0 w-72 max-w-[85%] ${closing ? 'mobile-drawer-out' : 'mobile-drawer'}`}>
            <button className="absolute right-2 top-2 z-10 rounded p-1 text-white" onClick={closeDrawer} aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            {sidebar}
          </div>
        </div>
      )}

      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-surface/90 px-4 py-3 backdrop-blur lg:hidden">
          <button className="rounded-md p-1.5 text-ink hover:bg-surface-2" onClick={() => { setClosing(false); setOpen(true) }} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <Logo small />
          <div className="ml-auto flex items-center gap-2"><NotificationBell /><ThemeToggle compact /></div>
        </header>
        <header className="sticky top-0 z-30 hidden items-center justify-end gap-3 border-b border-line bg-surface/90 px-8 py-2 backdrop-blur lg:flex">
          <NotificationBell />
        </header>
        <main key={location.pathname} className="page-enter mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
        <footer className="px-6 py-4 text-center text-xs text-muted">
          Paste. Generate. Copy. Publish. - EAGLE PATHWAY GLOBAL
        </footer>
      </div>
    </div>
  )
}
