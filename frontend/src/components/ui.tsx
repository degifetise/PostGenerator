import { AlertTriangle, Check, Copy, Inbox, Loader2, Moon, Sun, Monitor, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { useTheme, type ThemePreference } from '../context/ThemeContext'
import type { Countdown } from '../types'
import { copyToClipboard, daysLabel } from '../utils/format'

export function Logo({ light = false, small = false }: { light?: boolean; small?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" className={small ? 'h-8 w-8' : 'h-10 w-10'} />
      <div className="leading-tight">
        <div className={`text-sm font-bold tracking-wide ${light ? 'text-white' : 'text-ink'}`}>EAGLE AI POST STUDIO</div>
        <div className="text-[10px] font-semibold uppercase tracking-widest text-accent">Eagle Pathway Global</div>
      </div>
    </div>
  )
}

const THEME_ORDER: ThemePreference[] = ['system', 'light', 'dark']
const THEME_ICON = { system: Monitor, light: Sun, dark: Moon }

export function ThemeToggle({ compact = false, inverse = false }: { compact?: boolean; inverse?: boolean }) {
  const { preference, setPreference } = useTheme()
  const Icon = THEME_ICON[preference]
  const next = THEME_ORDER[(THEME_ORDER.indexOf(preference) + 1) % THEME_ORDER.length]

  return (
    <button
      type="button"
      className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline ${
        inverse ? 'text-white hover:bg-white/10' : 'text-ink hover:bg-surface-2'
      }`}
      onClick={() => setPreference(next)}
      aria-label={`Theme: ${preference}. Switch to ${next} theme.`}
      title={`Theme: ${preference}`}
    >
      <Icon key={preference} className="h-4 w-4 animate-icon-swap text-accent" aria-hidden="true" />
      {!compact && <span className="capitalize">{preference}</span>}
    </button>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-label="Loading" />
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`skeleton rounded-md ${className}`} aria-hidden="true" />
}

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="card space-y-3 p-5" role="status" aria-label="Loading">
      <Skeleton className="h-5 w-1/3" />
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-4 w-full" />
      ))}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  text,
  action,
}: {
  icon?: ReactNode
  title: string
  text?: string
  action?: ReactNode
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-accent-soft p-3 text-gold-600">{icon ?? <Inbox className="h-6 w-6" />}</div>
      <h3 className="text-base font-semibold text-ink">{title}</h3>
      {text && <p className="mt-1 max-w-md text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : 'Something went wrong.'
  return (
    <div className="card flex flex-col items-center border-red-200 px-6 py-10 text-center" role="alert">
      <AlertTriangle className="mb-2 h-6 w-6 text-red-500" />
      <h3 className="font-semibold text-ink">Could not load this page</h3>
      <p className="mt-1 max-w-md text-sm text-muted">{message}</p>
      {onRetry && (
        <button className="btn-outline btn-sm mt-4" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide = false,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  wide?: boolean
}) {
  const [rendered, setRendered] = useState(open)
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    if (open) {
      setRendered(true)
      setExiting(false)
      return
    }
    if (!rendered) return
    setExiting(true)
    const timeout = window.setTimeout(() => {
      setRendered(false)
      setExiting(false)
    }, 220)
    return () => window.clearTimeout(timeout)
  }, [open, rendered])

  useEffect(() => {
    if (!rendered) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [rendered, onClose])

  if (!rendered) return null
  return (
    <div
      className={`modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-navy-950/60 p-0 sm:items-center sm:p-4 ${exiting ? 'modal-backdrop-exit' : ''}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`modal-panel flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-surface shadow-2xl sm:rounded-2xl ${exiting ? 'modal-panel-exit' : ''} ${wide ? 'sm:max-w-4xl' : 'sm:max-w-md'}`}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          <button className="rounded-md p-1 text-muted hover:bg-surface-2" onClick={onClose} aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  )
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <p className="text-sm text-muted">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-outline" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button className="btn-danger" onClick={onConfirm} disabled={busy}>
          {busy && <Spinner />} {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}

export function CopyButton({ text, label = 'Copy', small = false }: { text: string; label?: string; small?: boolean }) {
  const [done, setDone] = useState(false)
  async function handle() {
    const ok = await copyToClipboard(text)
    if (ok) {
      setDone(true)
      toast.success('Copied to clipboard')
      window.setTimeout(() => setDone(false), 1800)
    } else {
      toast.error('Copy failed. Select the text and copy it manually.')
    }
  }
  return (
    <button className={`btn-outline ${small ? 'btn-sm' : ''}`} onClick={handle} disabled={!text.trim()}>
      {done ? <Check className="h-4 w-4 animate-copy-pop text-green-600" /> : <Copy className="h-4 w-4 transition-transform duration-200 group-hover:scale-105" />}
      {done ? 'Copied' : label}
    </button>
  )
}

const COUNTDOWN_STYLE: Record<string, string> = {
  none: 'bg-surface-2 text-muted',
  open: 'bg-green-100 text-green-800',
  soon15: 'bg-amber-100 text-amber-800',
  soon8: 'bg-orange-100 text-orange-800',
  today: 'bg-red-100 text-red-700',
  passed: 'bg-surface-2 text-muted',
}

export function CountdownBadge({ countdown }: { countdown: Countdown | null | undefined }) {
  if (!countdown || countdown.status === 'none') {
    return <span className={`badge ${COUNTDOWN_STYLE.none}`}>No deadline</span>
  }
  const urgent = countdown.urgency === 'today' || countdown.urgency === 'soon8'
  return (
    <span className={`badge ${COUNTDOWN_STYLE[countdown.urgency] ?? COUNTDOWN_STYLE.none}`}>
      {urgent && <span className="h-1.5 w-1.5 rounded-full bg-current animate-soft-pulse" aria-hidden="true" />}
      {daysLabel(countdown.status, countdown.days_left)}
    </span>
  )
}

export function LangBadge({ lang }: { lang: string }) {
  return (
    <span className="badge bg-surface-2 text-ink">{lang === 'am' ? 'አማርኛ' : 'English'}</span>
  )
}
