import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Inbox, LoaderCircle, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { PageHeader } from '../components/ui'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { api } from '../services/api'
import type { OpportunityMeta } from '../types'
import type { DiscoveredOpportunity } from '../types/discovery'
import { formatDateOnly } from '../utils/format'

function detectPostLanguage(text: string): 'en' | 'am' {
  const cleaned = text.replace(/https?:\/\/\S+|www\.\S+|\S+@\S+|#\w+/g, ' ')
  let ethiopic = 0
  let latin = 0
  for (const character of cleaned) {
    const code = character.codePointAt(0) ?? 0
    if ((code >= 0x1200 && code <= 0x139f) || (code >= 0x2d80 && code <= 0x2ddf)) ethiopic++
    else if (character.toLowerCase() !== character.toUpperCase() && code < 0x250) latin++
  }
  const total = ethiopic + latin
  return total && ethiopic / total > 0.4 ? 'am' : 'en'
}

export function DiscoveryInbox() {
  const { user } = useAuth()
  const userId = user?.id
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [approvingId, setApprovingId] = useState<string | null>(null)
  const opportunities = useQuery({
    queryKey: ['discovery-opportunities', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('discovered_opportunities')
        .select('*')
        .eq('user_id', userId!)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data ?? []) as DiscoveredOpportunity[]
    },
  })

  useEffect(() => {
    if (!opportunities.data) return
    setDrafts((current) => {
      const next = { ...current }
      for (const item of opportunities.data) next[item.id] ??= item.draft_content
      return next
    })
  }, [opportunities.data])

  useEffect(() => {
    if (!userId) return
    const channel = supabase
      .channel(`discovery-inbox-${userId}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'discovered_opportunities', filter: `user_id=eq.${userId}` },
        () => void queryClient.invalidateQueries({ queryKey: ['discovery-opportunities', userId] }),
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [queryClient, userId])

  async function refreshDiscoveryViews() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['discovery-opportunities'] }),
      queryClient.invalidateQueries({ queryKey: ['discovery-pending-count'] }),
      queryClient.invalidateQueries({ queryKey: ['posts'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['facets'] }),
      queryClient.invalidateQueries({ queryKey: ['deadlines'] }),
    ])
  }

  const findScholarships = useMutation({
    mutationFn: api.runDiscovery,
    onSuccess: () => toast.success('Scholarship search started. New matches will appear in your inbox.'),
    onError: (error: Error) => toast.error(error.message),
  })

  const reject = useMutation({
    mutationFn: async (item: DiscoveredOpportunity) => {
      const { error } = await supabase
        .from('discovered_opportunities')
        .update({ status: 'rejected', reviewed_at: new Date().toISOString() })
        .eq('id', item.id)
        .eq('user_id', user!.id)
      if (error) throw error
    },
    onSuccess: async () => {
      toast.success('Scholarship rejected.')
      await refreshDiscoveryViews()
    },
    onError: (error: Error) => toast.error(`Could not reject scholarship: ${error.message}`),
  })

  async function approve(item: DiscoveredOpportunity) {
    if (approvingId) return
    setApprovingId(item.id)
    const metadata: OpportunityMeta = {
      university: null,
      organization: item.organization,
      country: item.country,
      scholarship_name: item.title,
      program_name: item.study_level,
      scholarship_type: item.funding_type,
      duration: null,
      application_link: item.source_url,
      deadline_date: item.deadline,
      deadline_time: null,
    }
    try {
      try {
        const content = drafts[item.id] ?? item.draft_content
        await api.createPost({
          title: item.title,
          content,
          source_text: item.draft_content,
          language: detectPostLanguage(content),
          style: 'standard',
          template_id: null,
          ai_model: null,
          history_id: null,
          metadata,
        })
      } catch (error) {
        toast.error(`Could not save post: ${(error as Error).message}`)
        return
      }

      const { error } = await supabase
        .from('discovered_opportunities')
        .update({ status: 'approved', reviewed_at: new Date().toISOString() })
        .eq('id', item.id)
        .eq('user_id', user!.id)
      if (error) {
        toast.error(`Post was saved, but the inbox item could not be marked approved: ${error.message}`)
        await refreshDiscoveryViews()
        return
      }
      toast.success('Post saved to Saved Posts.')
      await refreshDiscoveryViews()
    } finally {
      setApprovingId(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Discovery Inbox"
        subtitle="Review official scholarship opportunities and edit each post before saving."
        actions={
          <button
            type="button"
            className="btn-gold"
            onClick={() => findScholarships.mutate()}
            disabled={findScholarships.isPending}
          >
            {findScholarships.isPending ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            Find Scholarships Now
          </button>
        }
      />

      {opportunities.isLoading ? (
        <div className="card flex items-center justify-center gap-2 p-10 text-muted">
          <LoaderCircle className="h-5 w-5 animate-spin" /> Loading your discovery inbox...
        </div>
      ) : opportunities.error ? (
        <section className="card p-6 text-center">
          <p className="text-sm text-red-600">Could not load the discovery inbox: {(opportunities.error as Error).message}</p>
          <button type="button" className="btn-outline mt-4" onClick={() => void opportunities.refetch()}>
            Retry
          </button>
        </section>
      ) : opportunities.data?.length ? (
        <div className="space-y-4">
          {opportunities.data.map((item) => (
            <article key={item.id} className="card space-y-4 p-5">
              <div className="flex flex-col justify-between gap-3 sm:flex-row">
                <div>
                  <div className="mb-2 flex flex-wrap gap-2">
                    {item.funding_type && <span className="badge bg-amber-500/10 text-amber-600">{item.funding_type}</span>}
                    {item.deadline && (
                      <span className="badge bg-surface-2 text-muted">Deadline: {formatDateOnly(item.deadline)}</span>
                    )}
                  </div>
                  <h2 className="text-lg font-semibold text-ink">{item.title}</h2>
                  <p className="mt-1 text-sm text-muted">
                    {[item.organization, item.country, item.study_level].filter(Boolean).join(' · ') || 'Details on official page'}
                  </p>
                </div>
                <a
                  className="btn-outline btn-sm h-fit shrink-0"
                  href={item.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Verify Direct Link <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div>
                <label className="label" htmlFor={`draft-${item.id}`}>Editable post draft</label>
                <textarea
                  id={`draft-${item.id}`}
                  className="input min-h-48 resize-y"
                  maxLength={20000}
                  value={drafts[item.id] ?? item.draft_content}
                  onChange={(event) => setDrafts((current) => ({ ...current, [item.id]: event.target.value }))}
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-3">
                <button
                  type="button"
                  className="btn-outline text-red-600 hover:border-red-300 hover:bg-red-50"
                  onClick={() => reject.mutate(item)}
                  disabled={reject.isPending || approvingId !== null}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="btn-gold"
                  onClick={() => void approve(item)}
                  disabled={reject.isPending || approvingId !== null || !(drafts[item.id] ?? item.draft_content).trim()}
                >
                  Approve &amp; Save Post
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className="card px-6 py-12 text-center">
          <Inbox className="mx-auto h-8 w-8 text-amber-500" />
          <h2 className="mt-3 font-semibold text-ink">Your inbox is clear</h2>
          <p className="mt-1 text-sm text-muted">Run a search to find new open scholarships tailored to your saved post instructions.</p>
        </section>
      )}
    </>
  )
}
