import { useQuery } from '@tanstack/react-query'
import { CalendarClock } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CardSkeleton, CountdownBadge, EmptyState, ErrorState, PageHeader } from '../components/ui'
import { useSettings } from '../hooks/useSettings'
import { api } from '../services/api'
import { formatDateOnly, localTime } from '../utils/format'

type Filter = 'all' | 'upcoming' | 'due_today' | 'expired'

const TABS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'due_today', label: 'Due today' },
  { id: 'expired', label: 'Expired' },
]

const STATUS_TEXT: Record<string, string> = {
  upcoming: 'Open',
  due_today: 'Due today',
  expired: 'Expired',
  none: '-',
}

export function DeadlineTracker() {
  const tz = useSettings().data?.timezone
  const [filter, setFilter] = useState<Filter>('upcoming')
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['deadlines', filter],
    queryFn: () => api.deadlines(filter),
  })

  return (
    <>
      <PageHeader
        title="Deadline Tracker"
        subtitle={`Days remaining are calculated from the real dates in your time zone${tz ? ` (${tz})` : ''}.`}
      />

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Deadline filter">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            role="tab"
            aria-selected={filter === tab.id}
            onClick={() => setFilter(tab.id)}
            className={`btn btn-sm ${filter === tab.id ? 'bg-navy-900 text-white' : 'border border-slate-300 bg-white text-navy-900 hover:bg-slate-50'}`}
          >
            {tab.label}
            {data?.counts && <span className="rounded-full bg-white/20 px-1.5 text-[10px]">{data.counts[tab.id] ?? 0}</span>}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <CardSkeleton rows={5} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-6 w-6" />}
          title="Nothing here"
          text={
            filter === 'all'
              ? 'Opportunities with a deadline appear here automatically when you save a post that has one.'
              : 'No opportunities match this filter.'
          }
        />
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">University</th>
                <th className="px-4 py-3">Scholarship</th>
                <th className="px-4 py-3">Country</th>
                <th className="px-4 py-3">Deadline</th>
                <th className="px-4 py-3">Days remaining</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Saved post</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((d) => (
                <tr key={d.opportunity_id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-navy-900">{d.university ?? '-'}</td>
                  <td className="px-4 py-3">{d.scholarship_name || d.program_name || '-'}</td>
                  <td className="px-4 py-3">{d.country ?? '-'}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {d.deadline_date ? formatDateOnly(d.deadline_date) : '-'}
                    {d.deadline_has_time && d.deadline_at ? `, ${localTime(d.deadline_at, tz)}` : ''}
                  </td>
                  <td className="px-4 py-3">
                    <CountdownBadge countdown={d.countdown} />
                  </td>
                  <td className="px-4 py-3">{STATUS_TEXT[d.countdown.status]}</td>
                  <td className="px-4 py-3">
                    {d.post_id ? (
                      <Link to="/posts" state={{ openPostId: d.post_id }} className="font-medium text-gold-700 hover:underline">
                        {d.post_title ?? 'Open post'}
                      </Link>
                    ) : (
                      '-'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
