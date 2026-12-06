import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy as CopyIcon, RefreshCw, Save, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useSettings } from '../hooks/useSettings'
import { api } from '../services/api'
import type { Lang } from '../types'
import { emptyMetaForm, formatDateTime, formToMeta, metaToForm, postToMeta, type MetaForm } from '../utils/format'
import { MetadataForm } from './MetadataForm'
import { ConfirmDialog, CopyButton, CountdownBadge, ErrorState, Modal, Skeleton, Spinner } from './ui'

function refresh(queryClient: ReturnType<typeof useQueryClient>) {
  for (const key of ['posts', 'dashboard', 'facets', 'deadlines', 'history']) {
    void queryClient.invalidateQueries({ queryKey: [key] })
  }
}

/** Full detail view of one saved post: edit, copy, duplicate, regenerate, delete. */
export function PostDialog({
  postId,
  onClose,
  onOpenOther,
}: {
  postId: string | null
  onClose: () => void
  onOpenOther: (id: string) => void
}) {
  const queryClient = useQueryClient()
  const tz = useSettings().data?.timezone
  const open = postId !== null
  const { data: post, isLoading, error, refetch } = useQuery({
    queryKey: ['post', postId],
    queryFn: () => api.getPost(postId as string),
    enabled: open,
  })

  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [language, setLanguage] = useState<Lang>('en')
  const [meta, setMeta] = useState<MetaForm>(emptyMetaForm)
  const [instruction, setInstruction] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  // Load the form whenever a (new version of a) post arrives.
  useEffect(() => {
    if (!post) return
    setTitle(post.title)
    setContent(post.content)
    setLanguage(post.language)
    setMeta(metaToForm(postToMeta(post, tz)))
    setInstruction('')
  }, [post, tz])

  const save = useMutation({
    mutationFn: () =>
      api.updatePost(postId as string, { title: title.trim(), content, language, metadata: formToMeta(meta) }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['post', postId], updated)
      refresh(queryClient)
      toast.success('Post updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const duplicate = useMutation({
    mutationFn: () => api.duplicatePost(postId as string),
    onSuccess: (copy) => {
      refresh(queryClient)
      toast.success('Post duplicated')
      onOpenOther(copy.id)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const regenerate = useMutation({
    mutationFn: () =>
      api.regenerate(postId as string, {
        temporary_instruction: instruction.trim() || null,
        template_id: null,
        language: null,
        style: null,
      }),
    onSuccess: (res) => {
      setContent(res.content)
      setLanguage(res.language)
      void queryClient.invalidateQueries({ queryKey: ['history'] })
      toast.success('Regenerated. Review the new text, then press "Save changes".')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const remove = useMutation({
    mutationFn: () => api.deletePost(postId as string),
    onSuccess: () => {
      refresh(queryClient)
      toast.success('Post deleted')
      setConfirmDelete(false)
      onClose()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const dirty =
    !!post &&
    (title !== post.title ||
      content !== post.content ||
      language !== post.language ||
      JSON.stringify(meta) !== JSON.stringify(metaToForm(postToMeta(post, tz))))
  const busy = save.isPending || duplicate.isPending || regenerate.isPending

  function requestClose() {
    if (dirty && !window.confirm('You have unsaved changes. Close anyway?')) return
    onClose()
  }

  return (
    <>
      <Modal open={open} onClose={requestClose} title="Post details" wide>
        {error ? (
          <ErrorState error={error} onRetry={() => refetch()} />
        ) : isLoading || !post ? (
          <div className="space-y-3" role="status" aria-label="Loading">
            <Skeleton className="h-8 w-1/2" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <CountdownBadge countdown={post.countdown} />
              <span>Created {formatDateTime(post.created_at, tz)}</span>
              <span>-</span>
              <span>Updated {formatDateTime(post.updated_at, tz)}</span>
              {post.ai_model && <span>- {post.ai_model}</span>}
            </div>

            <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
              <div>
                <label className="label" htmlFor="pd-title">
                  Title
                </label>
                <input id="pd-title" className="input" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="pd-lang">
                  Language
                </label>
                <select id="pd-lang" className="input" value={language} onChange={(e) => setLanguage(e.target.value as Lang)}>
                  <option value="en">English</option>
                  <option value="am">አማርኛ</option>
                </select>
              </div>
            </div>

            <div>
              <label className="label" htmlFor="pd-content">
                Post content
              </label>
              <textarea id="pd-content" className="input min-h-[300px] resize-y" value={content} onChange={(e) => setContent(e.target.value)} />
              <p className="mt-1 text-xs text-slate-500">{content.length.toLocaleString()} / 4096 characters (Telegram limit)</p>
            </div>

            <details className="rounded-lg border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-navy-900">Opportunity details</summary>
              <div className="mt-3">
                <MetadataForm value={meta} onChange={setMeta} timezone={tz} />
              </div>
            </details>

            {post.source_text && (
              <details className="rounded-lg border border-slate-200 p-3">
                <summary className="cursor-pointer text-sm font-semibold text-navy-900">Original source text</summary>
                <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap text-xs text-slate-600">{post.source_text}</pre>
              </details>
            )}

            <div className="rounded-lg bg-slate-50 p-3">
              <label className="label" htmlFor="pd-regen">
                Regenerate with Gemini (optional temporary instruction)
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="pd-regen"
                  className="input"
                  placeholder="e.g. Make it shorter"
                  value={instruction}
                  maxLength={1000}
                  onChange={(e) => setInstruction(e.target.value)}
                />
                <button
                  className="btn-outline shrink-0"
                  onClick={() => regenerate.mutate()}
                  disabled={busy || !post.source_text}
                  title={post.source_text ? '' : 'This post has no saved source text'}
                >
                  {regenerate.isPending ? <Spinner /> : <RefreshCw className="h-4 w-4" />} Regenerate
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Uses the saved opportunity details. The new text only replaces the old one after you press Save changes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4">
              <button className="btn-primary" onClick={() => save.mutate()} disabled={busy || !dirty || !title.trim() || !content.trim()}>
                {save.isPending ? <Spinner /> : <Save className="h-4 w-4" />} Save changes
              </button>
              <CopyButton text={content} />
              <button className="btn-outline" onClick={() => duplicate.mutate()} disabled={busy}>
                {duplicate.isPending ? <Spinner /> : <CopyIcon className="h-4 w-4" />} Duplicate
              </button>
              <button className="btn-ghost ml-auto text-red-600 hover:bg-red-50" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this post?"
        message="This permanently removes the post and its deadline entry. Generation history is kept. This cannot be undone."
        busy={remove.isPending}
        onConfirm={() => remove.mutate()}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  )
}
