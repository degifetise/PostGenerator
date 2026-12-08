import { useQuery } from '@tanstack/react-query'
import { Bookmark, CalendarClock, CalendarX, FileText, Sparkles, Wand2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CardSkeleton, CountdownBadge, EmptyState, ErrorState, LangBadge, PageHeader } from '../components/ui'
import { useSettings } from '../hooks/useSettings'
import { api } from '../services/api'
import { formatDateOnly, formatDateTime } from '../utils/format'

function Stat({ icon, label, value, tone }: { icon: ReactNode; label: string; value: number; tone: string }) {
  const [displayValue, setDisplayValue] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplayValue(value)
      return
    }
    let frame = 0
    const started = performance.now()
    const animate = (now: number) => {
      const progress = Math.min(1, (now - started) / 350)
      setDisplayValue(Math.round(value * progress))
      if (progress < 1) frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [value])

  return (
    <div className="card flex items-center gap-4 p-5">
      <div className={`rounded-xl p-3 ${tone}`}>{icon}</div>
      <div>
        <div className="text-2xl font-bold text-ink tabular-nums">{displayValue}</div>
        <div className="text-xs font-medium text-muted">{label}</div>
      </div>
    </div>
  )
}

export function Dashboard() {
  const settings = useSettings()
  const tz = settings.data?.timezone
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['dashboard'], queryFn: api.dashboard })

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Paste. Generate. Copy. Publish."
        actions={
          <>
            <Link to="/posts" className="btn-outline">
              <Bookmark className="h-4 w-4" /> Saved Posts
            </Link>
            <Link to="/generate" className="btn-gold">
              <Sparkles className="h-4 w-4" /> Quick Generate
            </Link>
          </>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading || !data ? (
        <div className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <CardSkeleton key={i} rows={1} />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat icon={<FileText className="h-5 w-5" />} label="Total posts" value={data.total_posts} tone="bg-surface-2 text-ink" />
            <Stat icon={<Wand2 className="h-5 w-5" />} label="Created this month" value={data.posts_this_month} tone="bg-accent-soft text-accent" />
            <Stat icon={<CalendarClock className="h-5 w-5" />} label="Upcoming deadlines" value={data.upcoming_count} tone="bg-green-50 text-green-700" />
            <Stat icon={<CalendarX className="h-5 w-5" />} label="Expired opportunities" value={data.expired_count} tone="bg-surface-2 text-muted" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card p-5">
              <h2 className="mb-3 font-semibold text-ink">Recently updated posts</h2>
              {data.recent_posts.length === 0 ? (
                <EmptyState title="No posts yet" text="Generate your first Telegram post." action={<Link to="/generate" className="btn-gold btn-sm">Generate a post</Link>} />
              ) : (
                <ul className="stagger divide-y divide-line">
                  {data.recent_posts.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <Link to="/posts" state={{ openPostId: p.id }} className="block truncate text-sm font-medium text-ink hover:text-accent">
                          {p.title}
                        </Link>
                        <p className="text-xs text-muted">Updated {formatDateTime(p.updated_at, tz)}</p>
                      </div>
                      <LangBadge lang={p.language} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card p-5">
              <h2 className="mb-3 font-semibold text-ink">Upcoming deadlines</h2>
              {data.upcoming_deadlines.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">No upcoming deadlines.</p>
              ) : (
                <ul className="stagger divide-y divide-line">
                  {data.upcoming_deadlines.map((d) => (
                    <li key={d.opportunity_id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">
                          {d.scholarship_name || d.program_name || d.post_title || d.university || 'Opportunity'}
                        </p>
                        <p className="text-xs text-muted">
                          {d.university ?? d.country ?? ''} {d.deadline_date ? `- ${formatDateOnly(d.deadline_date)}` : ''}
                        </p>
                      </div>
                      <CountdownBadge countdown={d.countdown} />
                    </li>
                  ))}
                </ul>
              )}
              <Link to="/deadlines" className="mt-3 inline-block text-xs font-semibold text-accent hover:underline">
                Open deadline tracker
              </Link>
            </section>
          </div>

          <section className="card p-5">
            <h2 className="mb-3 font-semibold text-ink">Recent activity</h2>
            {data.recent_activity.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted">Nothing yet. Your activity will appear here.</p>
            ) : (
              <ul className="space-y-2">
                {data.recent_activity.map((a, i) => (
                  <li key={`${a.kind}-${a.at}-${i}`} className="flex items-center gap-3 text-sm">
                    <span className="badge bg-surface-2 text-ink capitalize">{a.kind}</span>
                    <span className="min-w-0 flex-1 truncate text-ink">{a.title}</span>
                    <span className="shrink-0 text-xs text-muted">{formatDateTime(a.at, tz)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  )
}
