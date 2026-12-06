import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bookmark, ChevronLeft, ChevronRight, Copy as CopyIcon, Search, Sparkles, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { PostDialog } from '../components/PostDialog'
import {
  CardSkeleton,
  ConfirmDialog,
  CopyButton,
  CountdownBadge,
  EmptyState,
  ErrorState,
  LangBadge,
  PageHeader,
} from '../components/ui'
import { useDebounce } from '../hooks/useDebounce'
import { useSettings } from '../hooks/useSettings'
import { api } from '../services/api'
import type { Post, PostFilters } from '../types'
import { formatDateTime, formatDeadline } from '../utils/format'

const DEFAULTS: PostFilters = {
  q: '',
  university: '',
  country: '',
  language: '',
  scholarship_type: '',
  date_preset: '',
  date_from: '',
  date_to: '',
  sort: 'newest',
  page: 1,
}

/** Filters live in the URL, so a filtered list can be bookmarked or refreshed. */
function readFilters(params: URLSearchParams): PostFilters {
  const get = (k: keyof PostFilters) => params.get(k) ?? ''
  return {
    q: get('q'),
    university: get('university'),
    country: get('country'),
    language: get('language') as PostFilters['language'],
    scholarship_type: get('scholarship_type'),
    date_preset: get('date_preset') as PostFilters['date_preset'],
    date_from: get('date_from'),
    date_to: get('date_to'),
    sort: (get('sort') || 'newest') as PostFilters['sort'],
    page: Math.max(1, Number(params.get('page')) || 1),
  }
}

export function SavedPosts() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const queryClient = useQueryClient()
  const tz = useSettings().data?.timezone
  const filters = useMemo(() => readFilters(params), [params])

  const [searchText, setSearchText] = useState(filters.q)
  const debouncedSearch = useDebounce(searchText, 400)
  const [openId, setOpenId] = useState<string | null>(
    (location.state as { openPostId?: string } | null)?.openPostId ?? null,
  )
  const [toDelete, setToDelete] = useState<Post | null>(null)

  function update(patch: Partial<PostFilters>, resetPage = true) {
    const next = { ...filters, ...patch, ...(resetPage && !('page' in patch) ? { page: 1 } : {}) }
    const out = new URLSearchParams()
    for (const [key, value] of Object.entries(next)) {
      const isDefault = value === '' || (key === 'sort' && value === 'newest') || (key === 'page' && value === 1)
      if (!isDefault) out.set(key, String(value))
    }
    setParams(out, { replace: true })
  }

  // Apply the debounced search box to the URL filter.
  useEffect(() => {
    if (debouncedSearch.trim() !== filters.q) update({ q: debouncedSearch.trim() })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch])

  // Keep the box in sync when filters are cleared elsewhere.
  useEffect(() => {
    if (filters.q === '' && searchText !== '' && debouncedSearch === '') setSearchText('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.q])

  const facets = useQuery({ queryKey: ['facets'], queryFn: api.facets })
  const list = useQuery({
    queryKey: ['posts', filters],
    queryFn: () => api.listPosts(filters),
    placeholderData: keepPreviousData,
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.deletePost(id),
    onSuccess: () => {
      for (const key of ['posts', 'dashboard', 'facets', 'deadlines']) {
        void queryClient.invalidateQueries({ queryKey: [key] })
      }
      toast.success('Post deleted')
      setToDelete(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const duplicate = useMutation({
    mutationFn: (id: string) => api.duplicatePost(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['posts'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      toast.success('Post duplicated')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const activeCount = [
    filters.q,
    filters.university,
    filters.country,
    filters.language,
    filters.scholarship_type,
    filters.date_preset,
  ].filter(Boolean).length
  const total = list.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / 12))

  function clearAll() {
    setSearchText('')
    setParams(new URLSearchParams(), { replace: true })
  }

  return (
    <>
      <PageHeader
        title="Saved Posts"
        subtitle="Search, filter, edit and reuse everything you have saved."
        actions={
          <Link to="/generate" className="btn-gold">
            <Sparkles className="h-4 w-4" /> New post
          </Link>
        }
      />

      {/* ------------------------------ filters ------------------------------ */}
      <section className="card mb-5 space-y-3 p-4" aria-label="Search and filters">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-9"
            type="search"
            placeholder="Search university, country, scholarship, program, title or post text..."
            aria-label="Search posts"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FilterSelect label="University" value={filters.university} options={facets.data?.universities ?? []} onChange={(v) => update({ university: v })} />
          <FilterSelect label="Country" value={filters.country} options={facets.data?.countries ?? []} onChange={(v) => update({ country: v })} />
          <FilterSelect
            label="Scholarship type"
            value={filters.scholarship_type}
            options={facets.data?.scholarship_types ?? []}
            onChange={(v) => update({ scholarship_type: v })}
          />
          <div>
            <label className="label" htmlFor="f-lang">
              Language
            </label>
            <select id="f-lang" className="input" value={filters.language} onChange={(e) => update({ language: e.target.value as PostFilters['language'] })}>
              <option value="">All languages</option>
              <option value="en">English</option>
              <option value="am">አማርኛ (Amharic)</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="f-date">
              Created
            </label>
            <select id="f-date" className="input" value={filters.date_preset} onChange={(e) => update({ date_preset: e.target.value as PostFilters['date_preset'] })}>
              <option value="">Any time</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="month">This month</option>
              <option value="custom">Custom range</option>
            </select>
          </div>
          {filters.date_preset === 'custom' && (
            <>
              <div>
                <label className="label" htmlFor="f-from">
                  From
                </label>
                <input id="f-from" type="date" className="input" value={filters.date_from} max={filters.date_to || undefined} onChange={(e) => update({ date_from: e.target.value })} />
              </div>
              <div>
                <label className="label" htmlFor="f-to">
                  To
                </label>
                <input id="f-to" type="date" className="input" value={filters.date_to} min={filters.date_from || undefined} onChange={(e) => update({ date_to: e.target.value })} />
              </div>
            </>
          )}
          <div>
            <label className="label" htmlFor="f-sort">
              Sort by
            </label>
            <select id="f-sort" className="input" value={filters.sort} onChange={(e) => update({ sort: e.target.value as PostFilters['sort'] })}>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="updated">Recently updated</option>
              <option value="deadline">Deadline (soonest)</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-slate-600" aria-live="polite">
            {list.isLoading ? 'Loading...' : `${total.toLocaleString()} ${total === 1 ? 'post' : 'posts'}`}
            {activeCount > 0 && ` (${activeCount} ${activeCount === 1 ? 'filter' : 'filters'} active)`}
          </p>
          {(activeCount > 0 || filters.sort !== 'newest') && (
            <button className="btn-ghost btn-sm" onClick={clearAll}>
              <X className="h-3.5 w-3.5" /> Clear all filters
            </button>
          )}
        </div>
      </section>

      {/* ------------------------------ results ------------------------------ */}
      {list.error ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : list.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : list.data && list.data.items.length === 0 ? (
        activeCount > 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title="No posts match your search"
            text="Try a different word, or remove some filters. Filters are combined, so each one narrows the results."
            action={
              <button className="btn-outline" onClick={clearAll}>
                Clear all filters
              </button>
            }
          />
        ) : (
          <EmptyState
            icon={<Bookmark className="h-6 w-6" />}
            title="No saved posts yet"
            text="Generate a post and press Save to keep it here."
            action={
              <Link to="/generate" className="btn-gold">
                Generate a post
              </Link>
            }
          />
        )
      ) : (
        <div className={`grid gap-4 md:grid-cols-2 xl:grid-cols-3 ${list.isPlaceholderData ? 'opacity-60' : ''}`}>
          {list.data?.items.map((post) => (
            <article key={post.id} className="card flex flex-col p-4">
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                <LangBadge lang={post.language} />
                <CountdownBadge countdown={post.countdown} />
                {post.scholarship_type && <span className="badge bg-gold-50 text-gold-800">{post.scholarship_type}</span>}
              </div>
              <button className="text-left" onClick={() => setOpenId(post.id)}>
                <h3 className="line-clamp-2 font-semibold text-navy-900 hover:text-gold-700">{post.title}</h3>
              </button>
              <p className="mt-0.5 text-xs text-slate-500">
                {[post.university, post.country].filter(Boolean).join(' - ') || 'No details'}
              </p>
              <p className="mt-2 line-clamp-3 flex-1 whitespace-pre-line text-sm text-slate-600">{post.content}</p>
              <dl className="mt-3 space-y-0.5 text-xs text-slate-500">
                <div>Deadline: {formatDeadline(post, tz)}</div>
                <div>Created {formatDateTime(post.created_at, tz)}</div>
                <div>Updated {formatDateTime(post.updated_at, tz)}</div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                <button className="btn-primary btn-sm" onClick={() => setOpenId(post.id)}>
                  Open
                </button>
                <CopyButton text={post.content} small />
                <button className="btn-outline btn-sm" onClick={() => duplicate.mutate(post.id)} disabled={duplicate.isPending} aria-label="Duplicate post">
                  <CopyIcon className="h-3.5 w-3.5" /> Duplicate
                </button>
                <button className="btn-ghost btn-sm ml-auto text-red-600 hover:bg-red-50" onClick={() => setToDelete(post)} aria-label="Delete post">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {total > 12 && (
        <nav className="mt-6 flex items-center justify-center gap-3" aria-label="Pagination">
          <button className="btn-outline btn-sm" disabled={filters.page <= 1} onClick={() => update({ page: filters.page - 1 }, false)}>
            <ChevronLeft className="h-4 w-4" /> Previous
          </button>
          <span className="text-sm text-slate-600">
            Page {filters.page} of {pages}
          </span>
          <button className="btn-outline btn-sm" disabled={filters.page >= pages} onClick={() => update({ page: filters.page + 1 }, false)}>
            Next <ChevronRight className="h-4 w-4" />
          </button>
        </nav>
      )}

      <PostDialog postId={openId} onClose={() => setOpenId(null)} onOpenOther={(id) => setOpenId(id)} />
      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this post?"
        message={`"${toDelete?.title ?? ''}" will be permanently deleted, together with its deadline entry. This cannot be undone.`}
        busy={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        onCancel={() => setToDelete(null)}
      />
    </>
  )
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  const id = `f-${label.replace(/\s+/g, '-').toLowerCase()}`
  // Keep a currently selected value visible even if it is no longer in the list.
  const all = value && !options.includes(value) ? [value, ...options] : options
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">All</option>
        {all.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  )
}
