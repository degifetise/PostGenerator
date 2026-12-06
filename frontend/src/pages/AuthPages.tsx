import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Spinner } from '../components/ui'
import { useAuth } from '../context/AuthContext'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  )
}

// ---------------------------------------------------------------- Login
const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid e-mail address'),
  password: z.string().min(1, 'Enter your password'),
})
type LoginValues = z.infer<typeof loginSchema>

export function Login() {
  const { signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) })

  async function onSubmit(values: LoginValues) {
    try {
      await signIn(values.email, values.password)
      navigate(from, { replace: true })
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div>
        <h1 className="text-xl font-bold text-navy-900">Welcome back</h1>
        <p className="text-sm text-slate-500">Sign in to your studio.</p>
      </div>
      <Field label="E-mail" error={errors.email?.message}>
        <input type="email" autoComplete="email" className="input" {...register('email')} />
      </Field>
      <Field label="Password" error={errors.password?.message}>
        <input type="password" autoComplete="current-password" className="input" {...register('password')} />
      </Field>
      <div className="text-right">
        <Link to="/forgot-password" className="text-xs font-semibold text-gold-700 hover:underline">
          Forgot password?
        </Link>
      </div>
      <button className="btn-primary w-full" disabled={isSubmitting}>
        {isSubmitting && <Spinner />} Sign in
      </button>
      <p className="text-center text-sm text-slate-500">
        New here?{' '}
        <Link to="/signup" className="font-semibold text-gold-700 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  )
}

// ---------------------------------------------------------------- Sign up
const signupSchema = z
  .object({
    full_name: z.string().trim().min(2, 'Enter your name').max(120),
    email: z.string().trim().email('Enter a valid e-mail address'),
    password: z.string().min(8, 'Use at least 8 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] })
type SignupValues = z.infer<typeof signupSchema>

export function Signup() {
  const { signUp } = useAuth()
  const navigate = useNavigate()
  const [needsConfirm, setNeedsConfirm] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({ resolver: zodResolver(signupSchema) })

  async function onSubmit(values: SignupValues) {
    try {
      const confirm = await signUp(values.email, values.password, values.full_name)
      if (confirm) setNeedsConfirm(true)
      else navigate('/', { replace: true })
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  if (needsConfirm) {
    return (
      <div className="space-y-3 text-center">
        <MailCheck className="mx-auto h-10 w-10 text-gold-600" />
        <h1 className="text-xl font-bold text-navy-900">Check your e-mail</h1>
        <p className="text-sm text-slate-600">
          We sent a confirmation link. Open it, then come back and sign in.
        </p>
        <Link to="/login" className="btn-primary">
          Go to sign in
        </Link>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div>
        <h1 className="text-xl font-bold text-navy-900">Create your account</h1>
        <p className="text-sm text-slate-500">Paste. Generate. Copy. Publish.</p>
      </div>
      <Field label="Full name" error={errors.full_name?.message}>
        <input autoComplete="name" className="input" {...register('full_name')} />
      </Field>
      <Field label="E-mail" error={errors.email?.message}>
        <input type="email" autoComplete="email" className="input" {...register('email')} />
      </Field>
      <Field label="Password" error={errors.password?.message}>
        <input type="password" autoComplete="new-password" className="input" {...register('password')} />
      </Field>
      <Field label="Confirm password" error={errors.confirm?.message}>
        <input type="password" autoComplete="new-password" className="input" {...register('confirm')} />
      </Field>
      <button className="btn-primary w-full" disabled={isSubmitting}>
        {isSubmitting && <Spinner />} Create account
      </button>
      <p className="text-center text-sm text-slate-500">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-gold-700 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  )
}

// ---------------------------------------------------------------- Forgot password
const emailSchema = z.object({ email: z.string().trim().email('Enter a valid e-mail address') })
type EmailValues = z.infer<typeof emailSchema>

export function ForgotPassword() {
  const { sendResetEmail } = useAuth()
  const [sent, setSent] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EmailValues>({ resolver: zodResolver(emailSchema) })

  async function onSubmit(values: EmailValues) {
    try {
      await sendResetEmail(values.email)
      setSent(true)
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  if (sent) {
    return (
      <div className="space-y-3 text-center">
        <MailCheck className="mx-auto h-10 w-10 text-gold-600" />
        <h1 className="text-xl font-bold text-navy-900">Check your e-mail</h1>
        <p className="text-sm text-slate-600">If an account exists for that address, a reset link is on its way.</p>
        <Link to="/login" className="btn-outline">
          Back to sign in
        </Link>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div>
        <h1 className="text-xl font-bold text-navy-900">Reset your password</h1>
        <p className="text-sm text-slate-500">We will e-mail you a reset link.</p>
      </div>
      <Field label="E-mail" error={errors.email?.message}>
        <input type="email" autoComplete="email" className="input" {...register('email')} />
      </Field>
      <button className="btn-primary w-full" disabled={isSubmitting}>
        {isSubmitting && <Spinner />} Send reset link
      </button>
      <p className="text-center text-sm">
        <Link to="/login" className="font-semibold text-gold-700 hover:underline">
          Back to sign in
        </Link>
      </p>
    </form>
  )
}

// ---------------------------------------------------------------- Reset password
const resetSchema = z
  .object({
    password: z.string().min(8, 'Use at least 8 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] })
type ResetValues = z.infer<typeof resetSchema>

export function ResetPassword() {
  const { session, loading, updatePassword } = useAuth()
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({ resolver: zodResolver(resetSchema) })

  async function onSubmit(values: ResetValues) {
    try {
      await updatePassword(values.password)
      toast.success('Password updated')
      navigate('/', { replace: true })
    } catch (error) {
      toast.error(errorMessage(error))
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-6">
        <Spinner className="h-6 w-6" />
      </div>
    )
  }
  if (!session) {
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-xl font-bold text-navy-900">Reset link expired</h1>
        <p className="text-sm text-slate-600">Open the link from your e-mail again, or request a new one.</p>
        <Link to="/forgot-password" className="btn-primary">
          Request a new link
        </Link>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div>
        <h1 className="text-xl font-bold text-navy-900">Choose a new password</h1>
      </div>
      <Field label="New password" error={errors.password?.message}>
        <input type="password" autoComplete="new-password" className="input" {...register('password')} />
      </Field>
      <Field label="Confirm new password" error={errors.confirm?.message}>
        <input type="password" autoComplete="new-password" className="input" {...register('confirm')} />
      </Field>
      <button className="btn-primary w-full" disabled={isSubmitting}>
        {isSubmitting && <Spinner />} Update password
      </button>
    </form>
  )
}
