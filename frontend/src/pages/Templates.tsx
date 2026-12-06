import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileText, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { CardSkeleton, ConfirmDialog, EmptyState, ErrorState, Modal, PageHeader, Spinner } from '../components/ui'
import { useTemplates } from '../hooks/useSettings'
import { api } from '../services/api'
import type { Template } from '../types'

const schema = z.object({
  name: z.string().trim().min(1, 'Give the template a name').max(100),
  description: z.string().max(500),
  post_structure: z.string().max(4000),
  writing_style: z.string().max(2000),
  instructions: z.string().max(4000),
  is_default: z.boolean(),
})
type Values = z.infer<typeof schema>

const empty: Values = { name: '', description: '', post_structure: '', writing_style: '', instructions: '', is_default: false }

function toValues(t: Template): Values {
  return {
    name: t.name,
    description: t.description ?? '',
    post_structure: t.post_structure ?? '',
    writing_style: t.writing_style ?? '',
    instructions: t.instructions ?? '',
    is_default: t.is_default,
  }
}

export function Templates() {
  const queryClient = useQueryClient()
  const { data, isLoading, error, refetch } = useTemplates()
  const [editing, setEditing] = useState<Template | 'new' | null>(null)
  const [toDelete, setToDelete] = useState<Template | null>(null)

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['templates'] })

  const remove = useMutation({
    mutationFn: (id: string) => api.deleteTemplate(id),
    onSuccess: () => {
      void refresh()
      toast.success('Template deleted')
      setToDelete(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const makeDefault = useMutation({
    mutationFn: (id: string) => api.setDefaultTemplate(id),
    onSuccess: () => {
      void refresh()
      toast.success('Default template updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  return (
    <>
      <PageHeader
        title="Templates & Instructions"
        subtitle="Reusable instruction sets. They are separate from the one-off temporary instruction on the Generate page."
        actions={
          <button className="btn-gold" onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" /> New template
          </button>
        }
      />

      <div className="mb-5 rounded-lg border border-gold-200 bg-gold-50 p-3 text-sm text-gold-900">
        Your <strong>default instructions</strong> (structure, style, footer, hashtags) are set once under{' '}
        <strong>AI &amp; App Settings</strong>. A template overrides the structure, style and extra instructions for the
        posts that use it. Leave a template field empty to keep your saved default for that part.
      </div>

      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title="No templates yet"
          text="Create a template, for example one for fully funded Masters scholarships or a short style for quick posts."
          action={
            <button className="btn-gold" onClick={() => setEditing('new')}>
              Create a template
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.map((t) => (
            <article key={t.id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-navy-900">{t.name}</h3>
                {t.is_default && (
                  <span className="badge bg-gold-100 text-gold-800">
                    <Star className="h-3 w-3" /> Default
                  </span>
                )}
              </div>
              {t.description && <p className="mt-1 text-sm text-slate-600">{t.description}</p>}
              <p className="mt-2 line-clamp-3 flex-1 whitespace-pre-line text-xs text-slate-500">
                {t.instructions || t.post_structure || t.writing_style || 'Uses your saved defaults.'}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button className="btn-outline btn-sm" onClick={() => setEditing(t)}>
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                {!t.is_default && (
                  <button className="btn-outline btn-sm" onClick={() => makeDefault.mutate(t.id)} disabled={makeDefault.isPending}>
                    <Star className="h-3.5 w-3.5" /> Set as default
                  </button>
                )}
                <button className="btn-ghost btn-sm ml-auto text-red-600 hover:bg-red-50" onClick={() => setToDelete(t)} aria-label={`Delete ${t.name}`}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <TemplateDialog
        key={editing === null ? 'closed' : editing === 'new' ? 'new' : editing.id}
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          void refresh()
          setEditing(null)
        }}
      />

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this template?"
        message={`"${toDelete?.name ?? ''}" will be deleted. Posts that used it keep their text.`}
        busy={remove.isPending}
        onConfirm={() => toDelete && remove.mutate(toDelete.id)}
        onCancel={() => setToDelete(null)}
      />
    </>
  )
}

function TemplateDialog({
  editing,
  onClose,
  onSaved,
}: {
  editing: Template | 'new' | null
  onClose: () => void
  onSaved: () => void
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: editing && editing !== 'new' ? toValues(editing) : empty,
  })

  async function onSubmit(values: Values) {
    const body = {
      name: values.name.trim(),
      description: values.description.trim() || null,
      post_structure: values.post_structure.trim() || null,
      writing_style: values.writing_style.trim() || null,
      instructions: values.instructions.trim() || null,
      is_default: values.is_default,
    }
    try {
      if (editing && editing !== 'new') await api.updateTemplate(editing.id, body)
      else await api.createTemplate(body)
      toast.success('Template saved')
      onSaved()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the template.')
    }
  }

  return (
    <Modal open={editing !== null} onClose={onClose} title={editing === 'new' ? 'New template' : 'Edit template'} wide>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div>
          <label className="label" htmlFor="t-name">
            Name
          </label>
          <input id="t-name" className="input" {...register('name')} />
          {errors.name && <p className="field-error">{errors.name.message}</p>}
        </div>
        <div>
          <label className="label" htmlFor="t-desc">
            Description
          </label>
          <input id="t-desc" className="input" {...register('description')} />
        </div>
        <div>
          <label className="label" htmlFor="t-struct">
            Post structure (optional)
          </label>
          <textarea id="t-struct" rows={6} className="input" placeholder="1. Headline&#10;2. University&#10;..." {...register('post_structure')} />
        </div>
        <div>
          <label className="label" htmlFor="t-style">
            Writing style (optional)
          </label>
          <textarea id="t-style" rows={2} className="input" {...register('writing_style')} />
        </div>
        <div>
          <label className="label" htmlFor="t-inst">
            Extra instructions (optional)
          </label>
          <textarea id="t-inst" rows={3} className="input" {...register('instructions')} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 rounded border-slate-300" {...register('is_default')} />
          Use this template by default
        </label>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-outline" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={isSubmitting}>
            {isSubmitting && <Spinner />} Save template
          </button>
        </div>
      </form>
    </Modal>
  )
}
