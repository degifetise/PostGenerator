export type OpportunityStatus = 'pending' | 'approved' | 'rejected'

export interface DiscoveredOpportunity {
  id: string
  user_id: string
  title: string
  source_url: string
  organization: string | null
  country: string | null
  study_level: string | null
  funding_type: string | null
  deadline: string | null
  draft_content: string
  status: OpportunityStatus
  is_read: boolean
  created_at: string
  reviewed_at: string | null
}
