import { supabase } from '../lib/supabase'
import type {
  Dashboard,
  DeadlineItem,
  Facets,
  GenerateRequest,
  GenerateResponse,
  HistoryItem,
  OpportunityMeta,
  Paginated,
  Post,
  PostFilters,
  Profile,
  Settings,
  Style,
  Template,
  TemplateInput,
  Lang,
  LangSetting,
} from '../types'

const BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

type Query = Record<string, string | number | boolean | null | undefined>

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Query
  signal?: AbortSignal
}

function errorText(payload: unknown): string {
  const detail = (payload as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((d) => (typeof d === 'object' && d && 'msg' in d ? String((d as { msg: unknown }).msg) : ''))
      .filter(Boolean)
      .join('; ')
  }
  return 'Something went wrong. Please try again.'
}

async function request<T>(path: string, { method = 'GET', body, query, signal }: Options = {}): Promise<T> {
  let token: string | undefined
  try {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    token = data.session?.access_token
  } catch {
    throw new ApiError('Could not read your sign-in session. Check your connection and try again.', 0)
  }

  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  const qs = params.toString()
  const url = `${BASE}${path}${qs ? `?${qs}` : ''}`

  let response: Response
  try {
    response = await fetch(url, {
      method,
      signal,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error
    throw new ApiError('Cannot reach the server. Is the backend running on port 8000?', 0)
  }

  if (response.status === 204) return undefined as T
  let payload: unknown = null
  try {
    payload = await response.json()
  } catch {
    /* empty body */
  }
  if (!response.ok) throw new ApiError(errorText(payload), response.status)
  return payload as T
}

export const api = {
  health: () => request<{ status: string; supabase_configured: boolean; gemini_configured: boolean }>('/health'),

  // scholarship discovery
  runDiscovery: () => request<{ status: string }>('/discovery/run-manual', { method: 'POST' }),

  // settings + profile
  getSettings: () => request<Settings>('/settings'),
  updateSettings: (patch: Partial<Settings>) => request<Settings>('/settings', { method: 'PUT', body: patch }),
  getProfile: () => request<Profile>('/profile'),
  updateProfile: (full_name: string) => request<Profile>('/profile', { method: 'PUT', body: { full_name } }),

  // templates
  listTemplates: () => request<Template[]>('/templates'),
  createTemplate: (body: TemplateInput) => request<Template>('/templates', { method: 'POST', body }),
  updateTemplate: (id: string, body: TemplateInput) => request<Template>(`/templates/${id}`, { method: 'PUT', body }),
  deleteTemplate: (id: string) => request<void>(`/templates/${id}`, { method: 'DELETE' }),
  setDefaultTemplate: (id: string) => request<Template>(`/templates/${id}/default`, { method: 'POST' }),
  clearDefaultTemplate: () => request<void>('/templates-clear-default', { method: 'POST' }),

  // generation
  generate: (body: GenerateRequest, signal?: AbortSignal) =>
    request<GenerateResponse>('/generate', { method: 'POST', body, signal }),
  regenerate: (
    id: string,
    body: {
      temporary_instruction: string | null
      template_id: string | null
      language: LangSetting | null
      style: Style | null
    },
  ) => request<GenerateResponse>(`/posts/${id}/regenerate`, { method: 'POST', body }),

  // posts
  listPosts: (f: PostFilters) =>
    request<Paginated<Post>>('/posts', {
      query: {
        q: f.q,
        university: f.university,
        country: f.country,
        language: f.language,
        scholarship_type: f.scholarship_type,
        date_preset: f.date_preset,
        date_from: f.date_preset === 'custom' ? f.date_from : '',
        date_to: f.date_preset === 'custom' ? f.date_to : '',
        sort: f.sort,
        page: f.page,
        page_size: 12,
      },
    }),
  facets: () => request<Facets>('/posts/facets'),
  getPost: (id: string) => request<Post>(`/posts/${id}`),
  createPost: (body: {
    title: string
    content: string
    source_text: string | null
    language: Lang
    style: Style
    template_id: string | null
    ai_model: string | null
    history_id: string | null
    metadata: OpportunityMeta
  }) => request<Post>('/posts', { method: 'POST', body }),
  updatePost: (
    id: string,
    body: { title?: string; content?: string; language?: Lang; metadata?: OpportunityMeta },
  ) => request<Post>(`/posts/${id}`, { method: 'PUT', body }),
  deletePost: (id: string) => request<void>(`/posts/${id}`, { method: 'DELETE' }),
  duplicatePost: (id: string) => request<Post>(`/posts/${id}/duplicate`, { method: 'POST' }),

  // history / deadlines / dashboard
  listHistory: (page: number) => request<Paginated<HistoryItem>>('/history', { query: { page, page_size: 15 } }),
  deleteHistory: (id: string) => request<void>(`/history/${id}`, { method: 'DELETE' }),
  deadlines: (filter: 'all' | 'upcoming' | 'due_today' | 'expired') =>
    request<{ items: DeadlineItem[]; counts: Record<string, number> }>('/deadlines', { query: { filter } }),
  dashboard: () => request<Dashboard>('/dashboard'),
}
