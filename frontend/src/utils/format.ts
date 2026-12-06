import type { OpportunityMeta, Post } from '../types'

const FALLBACK_TZ = 'Africa/Addis_Ababa'

function safeTz(tz: string | undefined): string {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz || FALLBACK_TZ })
    return tz || FALLBACK_TZ
  } catch {
    return 'UTC'
  }
}

/** Timestamps are stored in UTC and shown in the user's selected time zone. */
export function formatDateTime(iso: string, tz?: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTz(tz),
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function formatDateOnly(isoDate: string): string {
  // isoDate is a calendar date (YYYY-MM-DD); build it in UTC so it never shifts a day.
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, d)),
  )
}

/** Wall-clock HH:MM of a UTC instant in the given zone. */
export function localTime(iso: string, tz?: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTz(tz),
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso))
}

export function formatDeadline(post: Pick<Post, 'deadline_date' | 'deadline_at' | 'deadline_has_time'>, tz?: string): string {
  if (!post.deadline_date) return 'No deadline'
  const day = formatDateOnly(post.deadline_date)
  return post.deadline_has_time && post.deadline_at ? `${day}, ${localTime(post.deadline_at, tz)}` : day
}

export function daysLabel(status: string, days: number | null): string {
  if (status === 'none') return '-'
  if (status === 'expired') return 'Expired'
  if (status === 'due_today') return 'Today'
  return days === 1 ? '1 day left' : `${days} days left`
}

// ---- metadata <-> form helpers ----------------------------------------
export type MetaForm = Record<keyof OpportunityMeta, string>

export const emptyMetaForm: MetaForm = {
  university: '',
  organization: '',
  country: '',
  scholarship_name: '',
  program_name: '',
  scholarship_type: '',
  duration: '',
  application_link: '',
  deadline_date: '',
  deadline_time: '',
}

export function metaToForm(meta: OpportunityMeta | null | undefined): MetaForm {
  const form: MetaForm = { ...emptyMetaForm }
  if (!meta) return form
  for (const key of Object.keys(form) as (keyof OpportunityMeta)[]) {
    const value = meta[key]
    form[key] = value ? (key === 'deadline_time' ? value.slice(0, 5) : value) : ''
  }
  return form
}

export function formToMeta(form: MetaForm): OpportunityMeta {
  const get = (key: keyof MetaForm) => form[key].trim() || null
  return {
    university: get('university'),
    organization: get('organization'),
    country: get('country'),
    scholarship_name: get('scholarship_name'),
    program_name: get('program_name'),
    scholarship_type: get('scholarship_type'),
    duration: get('duration'),
    application_link: get('application_link'),
    deadline_date: get('deadline_date'),
    // A time without a date makes no sense, so drop it.
    deadline_time: form.deadline_date.trim() ? get('deadline_time') : null,
  }
}

export function postToMeta(post: Post, tz?: string): OpportunityMeta {
  return {
    university: post.university,
    organization: post.organization,
    country: post.country,
    scholarship_name: post.scholarship_name,
    program_name: post.program_name,
    scholarship_type: post.scholarship_type,
    duration: post.duration,
    application_link: post.application_link,
    deadline_date: post.deadline_date,
    deadline_time: post.deadline_has_time && post.deadline_at ? localTime(post.deadline_at, tz) : null,
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Fallback for browsers/pages without clipboard permission
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  }
}

export function timezoneList(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
  const zones = intl.supportedValuesOf ? intl.supportedValuesOf('timeZone') : []
  const list = zones.length ? zones : ['UTC', 'Africa/Addis_Ababa', 'Africa/Nairobi', 'Europe/London', 'America/New_York']
  return list.includes('Africa/Addis_Ababa') ? list : ['Africa/Addis_Ababa', ...list]
}
