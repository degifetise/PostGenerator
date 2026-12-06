export type Lang = 'en' | 'am'
export type LangSetting = 'auto' | 'en' | 'am'
export type Style = 'compact' | 'standard' | 'detailed'

export interface Countdown {
  status: 'none' | 'upcoming' | 'due_today' | 'expired'
  urgency: 'none' | 'open' | 'soon15' | 'soon8' | 'today' | 'passed'
  days_left: number | null
  headline: string
}

/** Opportunity facts. Deadline is the user's LOCAL date (YYYY-MM-DD) and time (HH:MM). */
export interface OpportunityMeta {
  university: string | null
  organization: string | null
  country: string | null
  scholarship_name: string | null
  program_name: string | null
  scholarship_type: string | null
  duration: string | null
  application_link: string | null
  deadline_date: string | null
  deadline_time: string | null
}

export interface Post {
  id: string
  title: string
  content: string
  language: Lang
  style: Style
  template_id: string | null
  ai_model: string | null
  created_at: string
  updated_at: string
  opportunity_id: string | null
  university: string | null
  organization: string | null
  country: string | null
  scholarship_name: string | null
  program_name: string | null
  scholarship_type: string | null
  duration: string | null
  application_link: string | null
  deadline_date: string | null
  deadline_at: string | null
  deadline_has_time: boolean | null
  source_text: string | null
  countdown: Countdown | null
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface Settings {
  preferred_language: LangSetting
  timezone: string
  default_post_style: Style
  use_emojis: boolean
  emoji_preferences: string
  brand_footer_enabled: boolean
  brand_footer: string
  hashtag_instructions: string
  writing_style: string
  post_structure: string
  custom_instructions: string
  temperature: number
  auto_generate: boolean
}

export interface Template {
  id: string
  name: string
  description: string | null
  post_structure: string | null
  writing_style: string | null
  instructions: string | null
  is_default: boolean
  created_at: string
  updated_at: string
}

export type TemplateInput = Pick<
  Template,
  'name' | 'description' | 'post_structure' | 'writing_style' | 'instructions' | 'is_default'
>

export interface GenerateRequest {
  source_text: string
  temporary_instruction: string | null
  template_id: string | null
  language: LangSetting | null
  style: Style | null
  metadata: OpportunityMeta | null
}

export interface GenerateResponse {
  content: string
  title: string
  metadata: OpportunityMeta
  countdown: Countdown
  language: Lang
  style: Style
  ai_model: string
  template_id: string | null
  history_id: string | null
  missing_info: string[]
  warnings: string[]
}

export interface Facets {
  universities: string[]
  countries: string[]
  scholarship_types: string[]
}

export interface HistoryItem {
  id: string
  post_id: string | null
  source_text: string
  output_text: string
  instructions_used: {
    temporary_instruction?: string | null
    template?: string | null
    language_setting?: string
    style?: string
    [key: string]: unknown
  }
  language: Lang
  ai_model: string | null
  created_at: string
}

export interface DeadlineItem {
  opportunity_id: string
  university: string | null
  scholarship_name: string | null
  program_name: string | null
  country: string | null
  deadline_date: string | null
  deadline_at: string | null
  deadline_has_time: boolean
  countdown: Countdown
  post_id: string | null
  post_title: string | null
}

export interface Activity {
  kind: 'generated' | 'saved' | 'updated'
  title: string
  at: string
  post_id: string | null
}

export interface Dashboard {
  total_posts: number
  posts_this_month: number
  upcoming_count: number
  expired_count: number
  recent_posts: Post[]
  upcoming_deadlines: DeadlineItem[]
  recent_activity: Activity[]
}

export interface Profile {
  id: string
  email: string | null
  full_name: string | null
  created_at: string | null
}

export interface PostFilters {
  q: string
  university: string
  country: string
  language: '' | Lang
  scholarship_type: string
  date_preset: '' | 'today' | '7d' | '30d' | 'month' | 'custom'
  date_from: string
  date_to: string
  sort: 'newest' | 'oldest' | 'updated' | 'deadline'
  page: number
}
