import { Bell, ExternalLink, Inbox } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import type { DiscoveredOpportunity } from '../types/discovery'

export function NotificationBell() {
  const { user } = useAuth()
  const userId = user?.id
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [items, setItems] = useState<DiscoveredOpportunity[]>([])

  useEffect(() => {
    if (!userId) {
      setItems([])
      setUnreadCount(0)
      return
    }

    let active = true
    const refresh = async () => {
      const [countResult, itemsResult] = await Promise.all([
        supabase
          .from('discovered_opportunities')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('status', 'pending')
          .eq('is_read', false),
        supabase
          .from('discovered_opportunities')
          .select('*')
          .eq('user_id', userId)
          .eq('status', 'pending')
          .eq('is_read', false)
          .order('created_at', { ascending: false })
          .limit(10),
      ])
      const error = countResult.error ?? itemsResult.error
      if (error) {
        if (active) toast.error(`Could not load notifications: ${error.message}`)
        return
      }
      if (active) {
        setUnreadCount(countResult.count ?? 0)
        setItems((itemsResult.data ?? []) as DiscoveredOpportunity[])
      }
    }

    void refresh()
    const channel = supabase
      .channel(`discovery-notifications-${userId}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'discovered_opportunities', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType !== 'INSERT') {
            void refresh()
            return
          }
          const item = payload.new as DiscoveredOpportunity
          if (item.status !== 'pending' || item.is_read) return
          setUnreadCount((count) => count + 1)
          setItems((current) => [item, ...current.filter(({ id }) => id !== item.id)].slice(0, 10))
        },
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' && active) {
          toast.error('Live notifications are unavailable. Refresh the page to retry.')
        }
      })

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [userId])

  async function markRead(item: DiscoveredOpportunity): Promise<boolean> {
    if (!user) return false
    const { error } = await supabase
      .from('discovered_opportunities')
      .update({ is_read: true })
      .eq('id', item.id)
      .eq('user_id', user.id)
    if (error) {
      toast.error(`Could not mark notification as read: ${error.message}`)
      return false
    }
    setItems((current) => current.filter(({ id }) => id !== item.id))
    setUnreadCount((count) => Math.max(0, count - 1))
    return true
  }

  async function openInbox(item?: DiscoveredOpportunity) {
    if (item && !(await markRead(item))) return
    setOpen(false)
    navigate('/discovery-inbox')
  }

  async function toggleNotifications() {
    if (!userId) return
    setOpen((value) => !value)
    if (!open) {
      setLoading(true)
      try {
        const { data, error } = await supabase
          .from('discovered_opportunities')
          .select('*')
          .eq('user_id', userId)
          .eq('status', 'pending')
          .eq('is_read', false)
          .order('created_at', { ascending: false })
          .limit(10)
        if (error) throw error
        setItems((data ?? []) as DiscoveredOpportunity[])
      } catch (error) {
        toast.error(`Could not refresh notifications: ${(error as Error).message}`)
      } finally {
        setLoading(false)
      }
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        className="relative rounded-lg p-2 text-ink hover:bg-surface-2"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
        aria-expanded={open}
        onClick={() => void toggleNotifications()}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-amber-500 px-1 text-center text-[10px] font-bold leading-5 text-navy-950">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-semibold text-ink">New scholarships</h2>
            <button type="button" className="text-xs font-medium text-accent hover:underline" onClick={() => void openInbox()}>
              View inbox
            </button>
          </div>
          {loading ? (
            <p className="px-4 py-5 text-sm text-muted">Loading notifications...</p>
          ) : items.length ? (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto">
              {items.map((item) => (
                <li key={item.id} className="px-4 py-3">
                  <p className="line-clamp-2 text-sm font-medium text-ink">{item.title}</p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <a
                      className="inline-flex items-center gap-1 text-xs text-accent hover:underline"
                      href={item.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Official link <ExternalLink className="h-3 w-3" />
                    </a>
                    <button type="button" className="text-xs text-muted hover:text-ink" onClick={() => void openInbox(item)}>
                      Mark read & review
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-4 py-6 text-center">
              <Inbox className="mx-auto h-5 w-5 text-muted" />
              <p className="mt-2 text-sm text-muted">No unread scholarship alerts.</p>
            </div>
          )}
          <Link
            to="/discovery-inbox"
            className="block border-t border-line px-4 py-3 text-center text-sm font-medium text-accent hover:bg-surface-2"
            onClick={() => setOpen(false)}
          >
            Open Discovery Inbox
          </Link>
        </section>
      )}
    </div>
  )
}
