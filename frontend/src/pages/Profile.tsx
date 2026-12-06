import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { CardSkeleton, ErrorState, PageHeader, Spinner } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../hooks/useSettings'
import { api } from '../services/api'
import { formatDateTime } from '../utils/format'

const nameSchema = z.object({ full_name: z.string().trim().max(120, 'Name is too long') })
type NameValues = z.infer<typeof nameSchema>

const passwordSchema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] })
type PasswordValues = z.infer<typeof passwordSchema>

export function Profile() {
  const queryClient = useQueryClient()
  const { updatePassword } = useAuth()
  const tz = useSettings().data?.timezone
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['profile'], queryFn: api.getProfile })

  const nameForm = useForm<NameValues>({ resolver: zodResolver(nameSchema), defaultValues: { full_name: '' } })
  const passForm = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema) })

  useEffect(() => {
    if (data) nameForm.reset({ full_name: data.full_name ?? '' })
  }, [data, nameForm])

  async function saveName(values: NameValues) {
    try {
      const updated = await api.updateProfile(values.full_name)
      queryClient.setQueryData(['profile'], updated)
      nameForm.reset({ full_name: updated.full_name ?? '' })
      toast.success('Profile updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the profile.')
    }
  }

  async function savePassword(values: PasswordValues) {
    try {
      await updatePassword(values.password)
      passForm.reset({ password: '', confirm: '' })
      toast.success('Password changed')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change the password.')
    }
  }

  if (error) return <ErrorState error={error} onRetry={() => refetch()} />
  if (isLoading || !data) {
    return (
      <>
        <PageHeader title="Profile" />
        <CardSkeleton rows={3} />
      </>
    )
  }

  return (
    <>
      <PageHeader title="Profile" subtitle="Your account details." />
      <div className="grid max-w-3xl gap-5">
        <form onSubmit={nameForm.handleSubmit(saveName)} className="card space-y-4 p-5" noValidate>
          <h2 className="font-semibold text-navy-900">Account</h2>
          <div>
            <label className="label" htmlFor="p-email">
              E-mail
            </label>
            <input id="p-email" className="input" value={data.email ?? ''} disabled readOnly />
          </div>
          <div>
            <label className="label" htmlFor="p-name">
              Full name
            </label>
            <input id="p-name" className="input" autoComplete="name" {...nameForm.register('full_name')} />
            {nameForm.formState.errors.full_name && <p className="field-error">{nameForm.formState.errors.full_name.message}</p>}
          </div>
          {data.created_at && <p className="text-xs text-slate-500">Member since {formatDateTime(data.created_at, tz)}</p>}
          <button className="btn-primary" disabled={nameForm.formState.isSubmitting || !nameForm.formState.isDirty}>
            {nameForm.formState.isSubmitting && <Spinner />} Save profile
          </button>
        </form>

        <form onSubmit={passForm.handleSubmit(savePassword)} className="card space-y-4 p-5" noValidate>
          <h2 className="font-semibold text-navy-900">Change password</h2>
          <div>
            <label className="label" htmlFor="p-pass">
              New password
            </label>
            <input id="p-pass" type="password" autoComplete="new-password" className="input" {...passForm.register('password')} />
            {passForm.formState.errors.password && <p className="field-error">{passForm.formState.errors.password.message}</p>}
          </div>
          <div>
            <label className="label" htmlFor="p-confirm">
              Confirm new password
            </label>
            <input id="p-confirm" type="password" autoComplete="new-password" className="input" {...passForm.register('confirm')} />
            {passForm.formState.errors.confirm && <p className="field-error">{passForm.formState.errors.confirm.message}</p>}
          </div>
          <button className="btn-outline" disabled={passForm.formState.isSubmitting}>
            {passForm.formState.isSubmitting && <Spinner />} Change password
          </button>
        </form>
      </div>
    </>
  )
}
