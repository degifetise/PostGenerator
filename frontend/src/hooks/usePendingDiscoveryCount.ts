import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'

export function usePendingDiscoveryCount(userId: string | undefined): number {
  const [count, setCount] = useState(0)

  useEffect(() => {
    if (!userId) {
      setCount(0)
      return
    }

    let active = true
    const refresh = async () => {
      const { count: pendingCount, error } = await supabase
        .from('discovered_opportunities')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('status', 'pending')
      if (error) {
        if (active) toast.error(`Could not load discovery count: ${error.message}`)
        return
      }
      if (active) setCount(pendingCount ?? 0)
    }

    void refresh()
    const channel = supabase
      .channel(`discovery-pending-count-${userId}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'discovered_opportunities', filter: `user_id=eq.${userId}` },
        () => void refresh(),
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' && active) {
          toast.error('Live discovery count is unavailable. Refresh the page to retry.')
        }
      })

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [userId])

  return count
}
