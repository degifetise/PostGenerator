import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, History as HistoryIcon, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { CardSkeleton, ConfirmDialog, CopyButton, EmptyState, ErrorState, LangBadge, Modal, PageHeader } from '../components/ui'
import { useSettings } from '../hooks/useSettings'
import { api } from '../services/api'
import type { HistoryItem } from '../types'
import { formatDateTime } from '../utils/format'

export function PostHistory() {
  const tz = useSettings().data?.timezone
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<HistoryItem | null>(null)
  const [toDelete, setToDelete] = useState<HistoryItem | null>(null)

  const { data, isLoading, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ['history', page],
    queryFn: () => api.listHistory(page),
    placeholderData: keepPreviousData,
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteHistory(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['history'] })
      toast.success('History entry deleted')
      setToDelete(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1

  return (
    <>
      <PageHeader title="Post History" subtitle="Every generation, saved or not: the source, the result and the instructions used." />

      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<HistoryIcon className="h-6 w-6" />}
          title="No history yet"
          text="Each time you generate a post it is recorded here."
          action={
            <Link to="/generate" className="btn-gold">
              Generate a post
            </Link>
          }
        />
      ) : (
        <>
          <ul className={`space-y-3 ${isPlaceholderData ? 'opacity-60' : ''}`}>
            {data.items.map((item) => (
              <li key={item.id} className="card p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <LangBadge lang={item.language} />
                  <span>{formatDateTime(item.created_at, tz)}</span>
                  {item.ai_model && <span>- {item.ai_model}</span>}
                  {item.post_id && <span className="badge bg-green-100 text-green-800">Saved post</span>}
                  {item.instructions_used.temporary_instruction && (
                    <span className="badge bg-gold-50 text-gold-800">Temporary instruction used</span>
                  )}
                </div>
                <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm text-navy-900">{item.output_text}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button className="btn-primary btn-sm" onClick={() => setSelected(item)}>
                    Review
                  </button>
                  <CopyButton text={item.output_text} small />
                  {item.post_id && (
                    <Link to="/posts" state={{ openPostId: item.post_id }} className="btn-outline btn-sm">
                      Open saved post
                    </Link>
                  )}
                  <button className="btn-ghost btn-sm ml-auto text-red-600 hover:bg-red-50" onClick={() => setToDelete(item)} aria-label="Delete history entry">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav className="mt-6 flex items-center justify-center gap-3" aria-label="Pagination">
              <button className="btn-outline btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                <ChevronLeft className="h-4 w-4" /> Previous
              </button>
              <span className="text-sm text-slate-600">
                Page {page} of {pages}
              </span>
              <button className="btn-outline btn-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                Next <ChevronRight className="h-4 w-4" />
              </button>
            </nav>
          )}
        </>
      )}

      <Modal open={selected !== null} onClose={() => setSelected(null)} title="Generation details" wide>
        {selected && (
          <div className="space-y-4">
            <div className="grid gap-3 text-sm sm:grid-cols-2">
              <Info label="Date" value={formatDateTime(selected.created_at, tz)} />
              <Info label="AI model" value={selected.ai_model ?? '-'} />
              <Info label="Language" value={selected.language === 'am' ? 'Amharic' : 'English'} />
              <Info label="Template" value={selected.instructions_used.template ?? 'Saved defaults'} />
              <Info label="Language setting" value={String(selected.instructions_used.language_setting ?? '-')} />
              <Info label="Style" value={String(selected.instructions_used.style ?? '-')} />
              <div className="sm:col-span-2">
                <Info label="Temporary instruction" value={selected.instructions_used.temporary_instruction ?? 'None'} />
              </div>
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="label !mb-0">Generated post</span>
                <CopyButton text={selected.output_text} small />
              </div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-sm text-navy-900">{selected.output_text}</pre>
            </div>
            <div>
              <span className="label">Original source</span>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-xs text-slate-600">{selected.source_text}</pre>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this history entry?"
        message="Only the history record is removed. Any saved post stays untouched."
        busy={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        onCancel={() => setToDelete(null)}
      />
    </>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="label !mb-0">{label}</div>
      <div className="text-navy-900">{value}</div>
    </div>
  )
}
